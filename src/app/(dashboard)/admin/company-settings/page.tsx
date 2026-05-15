
"use client"

import { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUser, useDoc, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { doc, updateDoc, collection, query, where, writeBatch, deleteDoc, orderBy } from 'firebase/firestore';
import { Company, User, Table } from '@/lib/types';
import { useToast } from "@/hooks/use-toast";
import { Loader2, Save, LayoutGrid, Trash2, Percent, Eraser, ShieldAlert, Sparkles, Building2, MapPin, Phone, Instagram, Image as ImageIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export default function CompanySettingsPage() {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  const userDocRef = db && user ? doc(db, 'users', user.uid) : null;
  const { data: profile } = useDoc<User>(userDocRef);

  const companyRef = db && profile?.companyId ? doc(db, 'companies', profile.companyId) : null;
  const { data: company, loading: companyLoading } = useDoc<Company>(companyRef);

  const tablesQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(collection(db, 'tables'), where('companyId', '==', profile.companyId), orderBy('number', 'asc'));
  }, [db, profile?.companyId]);
  const { data: tables, loading: tablesLoading } = useCollection<Table>(tablesQuery);

  // Estados dos formulários
  const [methods, setMethods] = useState({ pix: true, card: true, cash: true });
  const [pixDetails, setPixDetails] = useState({ key: '', qrCode: '' });
  const [tableCount, setTableCount] = useState(10);
  const [serviceCharge, setServiceCharge] = useState(10);
  
  const [profileData, setProfileData] = useState({
    name: '',
    logo: '',
    street: '',
    number: '',
    neighborhood: '',
    city: '',
    zip: '',
    phone: '',
    whatsapp: '',
    instagram: ''
  });

  useEffect(() => {
    if (company?.settings) {
      setMethods(company.settings.paymentMethods || { pix: true, card: true, cash: true });
      setPixDetails({
        key: company.settings.pixKey || '',
        qrCode: company.settings.pixQrCode || ''
      });
      setTableCount(company.settings.maxTables || 10);
      setServiceCharge(company.settings.serviceCharge ?? 10);
      
      setProfileData({
        name: company.name || '',
        logo: company.settings.logo || '',
        street: company.settings.address?.street || '',
        number: company.settings.address?.number || '',
        neighborhood: company.settings.address?.neighborhood || '',
        city: company.settings.address?.city || '',
        zip: company.settings.address?.zip || '',
        phone: company.settings.contact?.phone || '',
        whatsapp: company.settings.contact?.whatsapp || '',
        instagram: company.settings.social?.instagram || ''
      });
    }
  }, [company]);

  const irregularTables = useMemo(() => {
    if (!tables || !profile?.companyId) return [];
    const seenNumbers = new Set();
    return tables.filter(t => {
      const expectedId = `${profile.companyId}_table_${t.number}`;
      const isDuplicate = seenNumbers.has(t.number);
      const isWrongId = t.id !== expectedId;
      const isOverLimit = t.number > tableCount;
      
      seenNumbers.add(t.number);
      return isDuplicate || isWrongId || isOverLimit;
    });
  }, [tables, profile?.companyId, tableCount]);

  const handleSaveSettings = async () => {
    if (!db || !companyRef) return;
    setIsSaving(true);
    const updateData = {
      name: profileData.name,
      'settings.logo': profileData.logo,
      'settings.paymentMethods': methods,
      'settings.pixKey': pixDetails.key,
      'settings.pixQrCode': pixDetails.qrCode,
      'settings.maxTables': tableCount,
      'settings.serviceCharge': serviceCharge,
      'settings.address': {
        street: profileData.street,
        number: profileData.number,
        neighborhood: profileData.neighborhood,
        city: profileData.city,
        zip: profileData.zip
      },
      'settings.contact': {
        phone: profileData.phone,
        whatsapp: profileData.whatsapp
      },
      'settings.social': {
        instagram: profileData.instagram
      }
    };
    
    try {
      await updateDoc(companyRef, updateData);
      toast({ title: "Configurações Atualizadas!", description: "Os dados foram salvos e já estão ativos no sistema." });
    } catch (e) {
      toast({ variant: "destructive", title: "Erro ao salvar" });
    } finally {
      setIsSaving(false);
    }
  };

  const syncTables = async () => {
    if (!db || !profile?.companyId) return null;
    setIsGenerating(true);
    try {
      const batch = writeBatch(db);
      let created = 0;

      for (let i = 1; i <= tableCount; i++) {
        const tableId = `${profile.companyId}_table_${i}`;
        const tableDocRef = doc(db, 'tables', tableId);
        const alreadyHasCorrectDoc = tables?.some(t => t.id === tableId);
        
        if (!alreadyHasCorrectDoc) {
          const newTable: Omit<Table, 'id'> = {
            number: i,
            capacity: 4,
            guestsCount: 0,
            status: 'available',
            companyId: profile.companyId,
            lastUpdated: Date.now()
          };
          batch.set(tableDocRef, newTable);
          created++;
        }
      }

      await batch.commit();
      toast({ title: created > 0 ? `${created} mesas sincronizadas!` : "A sequência já está correta." });
    } catch (e) {
      toast({ variant: "destructive", title: "Erro na sincronização" });
    } finally {
      setIsGenerating(false);
    }
  };

  const cleanupIrregularTables = async () => {
    if (!db || irregularTables.length === 0) return;
    const occupiedIrregulars = irregularTables.filter(t => t.status !== 'available');
    if (occupiedIrregulars.length > 0) {
      toast({ variant: "destructive", title: "Limpeza Bloqueada", description: "Existem mesas duplicadas ocupadas." });
      return;
    }

    if (!confirm(`Deseja excluir ${irregularTables.length} mesas irregulares?`)) return;

    setIsGenerating(true);
    try {
      const batch = writeBatch(db);
      irregularTables.forEach(t => batch.delete(doc(db, 'tables', t.id)));
      await batch.commit();
      toast({ title: `${irregularTables.length} mesas corrigidas.` });
    } catch (e) {
      toast({ variant: "destructive", title: "Erro ao limpar" });
    } finally {
      setIsGenerating(false);
    }
  };

  if (companyLoading) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;

  return (
    <div className="p-4 md:p-6 lg:p-8 space-y-8 max-w-7xl mx-auto">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold md:text-3xl text-primary uppercase font-headline">Configurações do Estabelecimento</h1>
          <p className="text-sm text-muted-foreground mt-1">Gerencie perfil, pagamentos e o mapa de mesas.</p>
        </div>
        <Button className="h-14 px-8 rounded-2xl gap-2 font-black uppercase text-xs tracking-widest shadow-xl shadow-primary/20" onClick={handleSaveSettings} disabled={isSaving}>
          {isSaving ? <Loader2 className="animate-spin h-5 w-5" /> : <Save className="h-5 w-5" />}
          Salvar Alterações
        </Button>
      </header>

      <Tabs defaultValue="profile" className="space-y-6">
        <TabsList className="bg-muted/50 p-1 rounded-2xl h-14 w-full md:w-auto">
          <TabsTrigger value="profile" className="rounded-xl font-bold uppercase text-[10px] tracking-widest h-12 px-6">
            <Building2 className="h-4 w-4 mr-2" /> Perfil & Impressão
          </TabsTrigger>
          <TabsTrigger value="operation" className="rounded-xl font-bold uppercase text-[10px] tracking-widest h-12 px-6">
            <LayoutGrid className="h-4 w-4 mr-2" /> Operação & Mesas
          </TabsTrigger>
          <TabsTrigger value="payment" className="rounded-xl font-bold uppercase text-[10px] tracking-widest h-12 px-6">
            <Percent className="h-4 w-4 mr-2" /> Pagamentos
          </TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="animate-in fade-in duration-500">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 space-y-6">
              <Card className="rounded-[2.5rem] border-none shadow-xl bg-card/60 backdrop-blur-sm">
                <CardHeader className="bg-muted/10 border-b border-dashed p-8">
                  <CardTitle className="text-lg font-black uppercase font-headline flex items-center gap-3">
                    <MapPin className="h-5 w-5 text-primary" /> Endereço & Localização
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-8 space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                    <div className="md:col-span-12 space-y-1.5">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Nome Comercial (Exibição)</Label>
                      <Input value={profileData.name} onChange={e => setProfileData({...profileData, name: e.target.value})} className="h-12 rounded-xl bg-background border-none shadow-inner font-bold" />
                    </div>
                    <div className="md:col-span-9 space-y-1.5">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Logradouro / Rua</Label>
                      <Input value={profileData.street} onChange={e => setProfileData({...profileData, street: e.target.value})} placeholder="Rua das Flores" className="h-12 rounded-xl bg-background border-none shadow-inner" />
                    </div>
                    <div className="md:col-span-3 space-y-1.5">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Número</Label>
                      <Input value={profileData.number} onChange={e => setProfileData({...profileData, number: e.target.value})} placeholder="123" className="h-12 rounded-xl bg-background border-none shadow-inner" />
                    </div>
                    <div className="md:col-span-5 space-y-1.5">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Bairro</Label>
                      <Input value={profileData.neighborhood} onChange={e => setProfileData({...profileData, neighborhood: e.target.value})} placeholder="Centro" className="h-12 rounded-xl bg-background border-none shadow-inner" />
                    </div>
                    <div className="md:col-span-4 space-y-1.5">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Cidade</Label>
                      <Input value={profileData.city} onChange={e => setProfileData({...profileData, city: e.target.value})} placeholder="São Paulo" className="h-12 rounded-xl bg-background border-none shadow-inner" />
                    </div>
                    <div className="md:col-span-3 space-y-1.5">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">CEP</Label>
                      <Input value={profileData.zip} onChange={e => setProfileData({...profileData, zip: e.target.value})} placeholder="00000-000" className="h-12 rounded-xl bg-background border-none shadow-inner" />
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="rounded-[2.5rem] border-none shadow-xl bg-card/60 backdrop-blur-sm">
                <CardHeader className="bg-muted/10 border-b border-dashed p-8">
                  <CardTitle className="text-lg font-black uppercase font-headline flex items-center gap-3">
                    <Phone className="h-5 w-5 text-primary" /> Contato & Social
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-8">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Telefone Principal</Label>
                      <Input value={profileData.phone} onChange={e => setProfileData({...profileData, phone: e.target.value})} placeholder="(00) 0000-0000" className="h-12 rounded-xl bg-background border-none shadow-inner" />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">WhatsApp</Label>
                      <Input value={profileData.whatsapp} onChange={e => setProfileData({...profileData, whatsapp: e.target.value})} placeholder="(00) 00000-0000" className="h-12 rounded-xl bg-background border-none shadow-inner" />
                    </div>
                    <div className="md:col-span-2 space-y-1.5">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1 flex items-center gap-1"><Instagram className="h-3 w-3" /> Instagram (@usuario)</Label>
                      <Input value={profileData.instagram} onChange={e => setProfileData({...profileData, instagram: e.target.value})} placeholder="@seurestaurante" className="h-12 rounded-xl bg-background border-none shadow-inner" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="lg:col-span-4 space-y-6">
              <Card className="rounded-[2.5rem] border-none shadow-xl bg-primary text-primary-foreground overflow-hidden">
                <CardHeader className="p-8 pb-4">
                  <CardTitle className="text-lg font-black uppercase font-headline flex items-center gap-3">
                    <ImageIcon className="h-5 w-5" /> Identidade Visual
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-8 space-y-6">
                   <div className="flex flex-col items-center gap-6">
                      <div className="h-32 w-32 rounded-3xl bg-white/20 backdrop-blur-md flex items-center justify-center border-4 border-dashed border-white/30 overflow-hidden group relative">
                        {profileData.logo ? (
                          <img src={profileData.logo} className="h-full w-full object-cover" alt="Logo" />
                        ) : (
                          <ImageIcon className="h-10 w-10 opacity-40" />
                        )}
                      </div>
                      <div className="w-full space-y-1.5">
                         <Label className="text-[10px] font-black uppercase opacity-70">URL da Logomarca (PNG/JPG)</Label>
                         <Input 
                           value={profileData.logo} 
                           onChange={e => setProfileData({...profileData, logo: e.target.value})} 
                           placeholder="https://link-da-imagem.com/logo.png" 
                           className="h-10 rounded-xl bg-white/10 border-none shadow-inner text-white placeholder:text-white/30" 
                         />
                      </div>
                   </div>
                   <div className="p-4 bg-white/10 rounded-2xl border border-white/20">
                      <p className="text-[9px] font-black uppercase leading-tight italic">Essa logo e o endereço serão exibidos automaticamente em todos os comprovantes térmicos de pagamento e comandas da cozinha.</p>
                   </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="operation" className="animate-in fade-in duration-500">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-6">
               <Card className="rounded-[2.5rem] border-none shadow-xl bg-card/60 backdrop-blur-sm border-primary/20">
                <CardHeader className="p-8">
                  <CardTitle className="text-lg font-bold flex items-center gap-2">
                    <LayoutGrid className="h-5 w-5 text-primary" />
                    Sincronizar Sequência
                  </CardTitle>
                  <CardDescription className="text-[10px] font-bold uppercase tracking-widest">Define quantas mesas seu salão possui.</CardDescription>
                </CardHeader>
                <CardContent className="p-8 pt-0 space-y-4">
                  <div className="space-y-2">
                    <Label className="text-[10px] font-bold uppercase text-muted-foreground">Quantidade de Mesas</Label>
                    <div className="flex gap-2">
                      <Input type="number" value={tableCount} onChange={e => setTableCount(Number(e.target.value))} min={1} max={100} className="h-12 text-lg font-black bg-background border-none shadow-inner" />
                      <Button className="h-12 px-6 rounded-xl gap-2 font-black uppercase text-[10px] tracking-widest shadow-lg shadow-primary/20" onClick={syncTables} disabled={isGenerating}>
                        {isGenerating ? <Loader2 className="animate-spin h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
                        Sync
                      </Button>
                    </div>
                  </div>

                  {irregularTables.length > 0 && (
                    <div className="p-5 bg-destructive/10 border-2 border-destructive/20 rounded-2xl space-y-3">
                      <div className="flex items-center gap-2 text-destructive">
                        <ShieldAlert className="h-5 w-5" />
                        <span className="text-[11px] font-black uppercase">Detectamos {irregularTables.length} irregularidades</span>
                      </div>
                      <Button variant="destructive" className="w-full h-11 rounded-xl font-black uppercase text-[10px] tracking-widest shadow-xl shadow-destructive/20" onClick={cleanupIrregularTables} disabled={isGenerating}>
                        <Eraser className="h-4 w-4 mr-2" /> Corrigir Agora
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            <div className="lg:col-span-8">
              <Card className="rounded-[2.5rem] border-none shadow-xl bg-card/60 backdrop-blur-sm overflow-hidden h-full">
                <CardHeader className="bg-muted/10 flex flex-row items-center justify-between p-8 border-b border-dashed">
                  <div>
                    <CardTitle className="text-lg font-bold">Mapa Técnico de Mesas</CardTitle>
                    <CardDescription className="text-[10px] font-bold uppercase tracking-widest">Registros de sincronização ativos.</CardDescription>
                  </div>
                  <Badge variant="outline" className="font-black text-[10px] px-3 py-1">{tables?.length || 0} Registros</Badge>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-muted/10 border-b">
                        <tr className="text-[10px] uppercase font-bold text-muted-foreground">
                          <th className="px-8 py-5">Nº Mesa</th>
                          <th className="px-8 py-5">Status</th>
                          <th className="px-8 py-5">ID de Registro</th>
                          <th className="px-8 py-5 text-right">Ação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/40">
                        {tables?.map((table) => {
                          const isIrregular = irregularTables.some(it => it.id === table.id);
                          return (
                            <tr key={table.id} className={cn("hover:bg-muted/5 transition-colors", isIrregular && "bg-destructive/5")}>
                              <td className="px-8 py-5"><span className="font-black text-xl">#{table.number}</span></td>
                              <td className="px-8 py-5">
                                <Badge variant={table.status === 'available' ? "outline" : "default"} className={cn("text-[9px] font-black uppercase", table.status === 'available' ? "text-emerald-500 border-emerald-500/20 bg-emerald-500/5" : "bg-primary text-white")}>
                                  {table.status === 'available' ? 'Livre' : 'Ocupada'}
                                </Badge>
                              </td>
                              <td className="px-8 py-5 font-mono text-[9px] opacity-40">{table.id}</td>
                              <td className="px-8 py-5 text-right">
                                 <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl text-muted-foreground hover:text-destructive hover:bg-destructive/5" onClick={async () => { if(confirm('Excluir registro?')) await deleteDoc(doc(db, 'tables', table.id)) }}>
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="payment" className="animate-in fade-in duration-500">
           <Card className="rounded-[2.5rem] border-none shadow-xl bg-card/60 backdrop-blur-sm max-w-2xl mx-auto">
              <CardHeader className="bg-muted/10 border-b border-dashed p-8">
                 <CardTitle className="text-lg font-bold">Pagamentos & PIX</CardTitle>
                 <CardDescription className="text-[10px] font-bold uppercase tracking-widest">Defina como seus clientes pagam no caixa.</CardDescription>
              </CardHeader>
              <CardContent className="p-8 space-y-6">
                <div className="space-y-4">
                  <div className="flex items-center justify-between p-6 bg-background rounded-3xl shadow-inner">
                    <div className="space-y-0.5">
                      <Label className="text-sm font-black uppercase">PIX Ativo</Label>
                      <p className="text-[9px] text-muted-foreground font-bold uppercase">Habilita a exibição do QR Code no caixa</p>
                    </div>
                    <Switch checked={methods.pix} onCheckedChange={v => setMethods({...methods, pix: v})} />
                  </div>
                  {methods.pix && (
                    <div className="p-6 bg-primary/5 border border-primary/20 rounded-3xl space-y-4">
                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Chave PIX (E-mail, CPF ou Aleatória)</Label>
                        <Input value={pixDetails.key} onChange={e => setPixDetails({...pixDetails, key: e.target.value})} className="h-12 rounded-xl bg-background border-none shadow-inner" />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">URL da Imagem do QR Code</Label>
                        <Input value={pixDetails.qrCode} onChange={e => setPixDetails({...pixDetails, qrCode: e.target.value})} placeholder="https://..." className="h-12 rounded-xl bg-background border-none shadow-inner" />
                      </div>
                    </div>
                  )}
                  <div className="flex items-center justify-between p-6 bg-background rounded-3xl shadow-inner">
                    <Label className="text-sm font-black uppercase">Cartão de Débito/Crédito</Label>
                    <Switch checked={methods.card} onCheckedChange={v => setMethods({...methods, card: v})} />
                  </div>
                  <div className="flex items-center justify-between p-6 bg-background rounded-3xl shadow-inner">
                    <Label className="text-sm font-black uppercase">Dinheiro (Espécie)</Label>
                    <Switch checked={methods.cash} onCheckedChange={v => setMethods({...methods, cash: v})} />
                  </div>

                  <div className="p-6 bg-amber-500/5 border border-amber-500/20 rounded-3xl space-y-3">
                    <div className="flex items-center justify-between">
                      <Label className="text-sm font-black uppercase flex items-center gap-2">
                        <Percent className="h-4 w-4 text-amber-500" /> Taxa de Serviço (%)
                      </Label>
                      <Badge variant="outline" className="font-bold border-amber-500/30 text-amber-600">{serviceCharge}%</Badge>
                    </div>
                    <Input type="number" value={serviceCharge} onChange={e => setServiceCharge(Number(e.target.value))} className="h-12 text-center font-black text-xl bg-background border-none shadow-inner" />
                  </div>
                </div>
              </CardContent>
           </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
