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
import { Loader2, Save, LayoutGrid, Trash2, Percent, Eraser, ShieldAlert, Sparkles, Building2, MapPin, Phone, Instagram, Image as ImageIcon, AlertTriangle, DatabaseZap } from "lucide-react";
import { cn } from "@/lib/utils";

export default function CompanySettingsPage() {
  const { user } = userUser();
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

  // Identifica mesas que não seguem o padrão atual de registro ou estão duplicadas
  const irregularTables = useMemo(() => {
    if (!tables || !profile?.companyId) return [];
    const seenNumbers = new Set();
    return tables.map(t => {
      const expectedId = `${profile.companyId}_table_${t.number}`;
      const isDuplicate = seenNumbers.has(t.number);
      const isWrongId = t.id !== expectedId;
      const isOverLimit = t.number > tableCount;
      
      let reason = "";
      if (isDuplicate) reason = "Duplicada";
      else if (isWrongId) reason = "ID Obsoleto";
      else if (isOverLimit) reason = "Acima do Limite";

      seenNumbers.add(t.number);

      if (reason) {
        return { ...t, irregularReason: reason };
      }
      return null;
    }).filter(t => t !== null) as (Table & { irregularReason: string })[];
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
      toast({ 
        variant: "destructive", 
        title: "Operação Bloqueada", 
        description: "Existem mesas irregulares que estão OCUPADAS no momento. Libere-as antes de limpar." 
      });
      return;
    }

    if (!confirm(`Deseja remover permanentemente os ${irregularTables.length} registros irregulares? Isso não afetará as mesas corretas.`)) return;

    setIsGenerating(true);
    try {
      const batch = writeBatch(db);
      irregularTables.forEach(t => batch.delete(doc(db, 'tables', t.id)));
      await batch.commit();
      toast({ title: "Mapa Técnico Purificado!", description: `${irregularTables.length} irregularidades removidas.` });
    } catch (e) {
      toast({ variant: "destructive", title: "Erro ao limpar registros" });
    } finally {
      setIsGenerating(false);
    }
  };

  if (companyLoading) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;
  if (!company) return null;

  return (
    <div className="p-4 md:p-6 lg:p-8 space-y-8 max-w-7xl mx-auto">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold md:text-4xl text-primary uppercase font-headline tracking-tighter">Gestão do Estabelecimento</h1>
          <p className="text-sm text-muted-foreground uppercase font-bold tracking-widest mt-1">Perfil, pagamentos e infraestrutura de salão</p>
        </div>
        <Button className="h-16 px-10 rounded-2xl gap-3 font-black uppercase text-xs tracking-[0.2em] shadow-2xl shadow-primary/20 transition-all hover:scale-105 active:scale-95" onClick={handleSaveSettings} disabled={isSaving}>
          {isSaving ? <Loader2 className="animate-spin h-5 w-5" /> : <Save className="h-5 w-5" />}
          Salvar Alterações
        </Button>
      </header>

      <Tabs defaultValue="profile" className="space-y-8">
        <TabsList className="bg-muted/50 p-1.5 rounded-[1.5rem] h-16 w-full md:w-auto">
          <TabsTrigger value="profile" className="rounded-xl font-black uppercase text-[10px] tracking-widest h-12 px-10 data-[state=active]:shadow-lg">
            <Building2 className="h-4 w-4 mr-2" /> Perfil & Impressão
          </TabsTrigger>
          <TabsTrigger value="operation" className="rounded-xl font-black uppercase text-[10px] tracking-widest h-12 px-10 data-[state=active]:shadow-lg">
            <LayoutGrid className="h-4 w-4 mr-2" /> Infraestrutura (Mesas)
          </TabsTrigger>
          <TabsTrigger value="payment" className="rounded-xl font-black uppercase text-[10px] tracking-widest h-12 px-10 data-[state=active]:shadow-lg">
            <Percent className="h-4 w-4 mr-2" /> Pagamentos PIX
          </TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-8 space-y-8">
              <Card className="rounded-[3rem] border-none shadow-2xl bg-card/60 backdrop-blur-sm overflow-hidden">
                <CardHeader className="bg-muted/10 border-b border-dashed p-10">
                  <CardTitle className="text-xl font-black uppercase font-headline flex items-center gap-4">
                    <div className="h-12 w-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-inner">
                      <MapPin className="h-6 w-6" />
                    </div>
                    Endereço & Localização
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-10 space-y-8">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                    <div className="md:col-span-12 space-y-2">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1 tracking-widest">Nome Comercial (Exibido nos Comprovantes)</Label>
                      <Input value={profileData.name} onChange={e => setProfileData({...profileData, name: e.target.value})} className="h-14 rounded-2xl bg-background border-none shadow-inner font-black text-lg" />
                    </div>
                    <div className="md:col-span-9 space-y-2">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1 tracking-widest">Logradouro / Rua</Label>
                      <Input value={profileData.street} onChange={e => setProfileData({...profileData, street: e.target.value})} placeholder="Ex: Rua das Flores" className="h-14 rounded-2xl bg-background border-none shadow-inner font-bold" />
                    </div>
                    <div className="md:col-span-3 space-y-2">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1 tracking-widest">Número</Label>
                      <Input value={profileData.number} onChange={e => setProfileData({...profileData, number: e.target.value})} placeholder="123" className="h-14 rounded-2xl bg-background border-none shadow-inner font-bold" />
                    </div>
                    <div className="md:col-span-5 space-y-2">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1 tracking-widest">Bairro</Label>
                      <Input value={profileData.neighborhood} onChange={e => setProfileData({...profileData, neighborhood: e.target.value})} placeholder="Centro" className="h-14 rounded-2xl bg-background border-none shadow-inner font-bold" />
                    </div>
                    <div className="md:col-span-4 space-y-2">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1 tracking-widest">Cidade</Label>
                      <Input value={profileData.city} onChange={e => setProfileData({...profileData, city: e.target.value})} placeholder="São Paulo" className="h-14 rounded-2xl bg-background border-none shadow-inner font-bold" />
                    </div>
                    <div className="md:col-span-3 space-y-2">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1 tracking-widest">CEP</Label>
                      <Input value={profileData.zip} onChange={e => setProfileData({...profileData, zip: e.target.value})} placeholder="00000-000" className="h-14 rounded-2xl bg-background border-none shadow-inner font-bold" />
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="rounded-[3rem] border-none shadow-2xl bg-card/60 backdrop-blur-sm overflow-hidden">
                <CardHeader className="bg-muted/10 border-b border-dashed p-10">
                  <CardTitle className="text-xl font-black uppercase font-headline flex items-center gap-4">
                    <div className="h-12 w-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-inner">
                      <Phone className="h-6 w-6" />
                    </div>
                    Contato & Social
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-10">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="space-y-2">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1 tracking-widest">Telefone Principal</Label>
                      <Input value={profileData.phone} onChange={e => setProfileData({...profileData, phone: e.target.value})} placeholder="(00) 0000-0000" className="h-14 rounded-2xl bg-background border-none shadow-inner font-bold" />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1 tracking-widest">WhatsApp Business</Label>
                      <Input value={profileData.whatsapp} onChange={e => setProfileData({...profileData, whatsapp: e.target.value})} placeholder="(00) 00000-0000" className="h-14 rounded-2xl bg-background border-none shadow-inner font-bold" />
                    </div>
                    <div className="md:col-span-2 space-y-2">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1 flex items-center gap-2 tracking-widest">
                        <Instagram className="h-4 w-4" /> Instagram do Restaurante
                      </Label>
                      <Input value={profileData.instagram} onChange={e => setProfileData({...profileData, instagram: e.target.value})} placeholder="@seurestaurante" className="h-14 rounded-2xl bg-background border-none shadow-inner font-bold" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="lg:col-span-4 space-y-8">
              <Card className="rounded-[3rem] border-none shadow-2xl bg-primary text-primary-foreground overflow-hidden">
                <CardHeader className="p-10 pb-4">
                  <CardTitle className="text-xl font-black uppercase font-headline flex items-center gap-4">
                    <ImageIcon className="h-6 w-6" /> Logomarca
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-10 space-y-8">
                   <div className="flex flex-col items-center gap-8">
                      <div className="h-40 w-40 rounded-[2.5rem] bg-white/20 backdrop-blur-md flex items-center justify-center border-4 border-dashed border-white/40 overflow-hidden group relative shadow-2xl transition-transform hover:scale-105">
                        {profileData.logo ? (
                          <img src={profileData.logo} className="h-full w-full object-cover" alt="Logo" />
                        ) : (
                          <ImageIcon className="h-12 w-12 opacity-40 animate-pulse" />
                        )}
                      </div>
                      <div className="w-full space-y-2">
                         <Label className="text-[10px] font-black uppercase opacity-70 tracking-widest ml-1">URL da Logomarca (PNG transparente)</Label>
                         <Input 
                           value={profileData.logo} 
                           onChange={e => setProfileData({...profileData, logo: e.target.value})} 
                           placeholder="https://link.com/logo.png" 
                           className="h-12 rounded-xl bg-white/10 border-none shadow-inner text-white placeholder:text-white/30 font-bold" 
                         />
                      </div>
                   </div>
                   <div className="p-6 bg-white/10 rounded-3xl border border-white/20">
                      <p className="text-[10px] font-black uppercase leading-relaxed italic opacity-80">Esta logo será impressa automaticamente em todos os comprovantes térmicos de pagamento e comandas enviadas para a cozinha.</p>
                   </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="operation" className="animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-4 space-y-8">
               <Card className="rounded-[3rem] border-none shadow-2xl bg-card/60 backdrop-blur-sm border-primary/10">
                <CardHeader className="p-10">
                  <div className="h-14 w-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-inner mb-6">
                    <DatabaseZap className="h-8 w-8" />
                  </div>
                  <CardTitle className="text-2xl font-black uppercase font-headline tracking-tighter">Sincronizar Salão</CardTitle>
                  <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-2">Define o mapa de mesas atual.</CardDescription>
                </CardHeader>
                <CardContent className="p-10 pt-0 space-y-6">
                  <div className="space-y-3">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1 tracking-widest">Capacidade Total (Mesas)</Label>
                    <div className="flex gap-3">
                      <Input type="number" value={tableCount} onChange={e => setTableCount(Number(e.target.value))} min={1} max={100} className="h-16 text-2xl font-black bg-background border-none shadow-inner px-6" />
                      <Button className="h-16 px-8 rounded-2xl gap-3 font-black uppercase text-[10px] tracking-widest shadow-xl shadow-primary/20" onClick={syncTables} disabled={isGenerating}>
                        {isGenerating ? <Loader2 className="animate-spin h-5 w-5" /> : <Sparkles className="h-5 w-5" />}
                        Sincronizar
                      </Button>
                    </div>
                    <p className="text-[9px] font-bold text-muted-foreground uppercase px-1 italic">* O limite máximo é definido pelo seu plano contratado.</p>
                  </div>

                  {irregularTables.length > 0 && (
                    <div className="p-6 bg-destructive/5 border-2 border-dashed border-destructive/30 rounded-[2rem] space-y-4 animate-in zoom-in-95">
                      <div className="flex items-center gap-3 text-destructive">
                        <ShieldAlert className="h-6 w-6" />
                        <span className="text-[11px] font-black uppercase tracking-tight leading-tight">Detectamos {irregularTables.length} registros irregulares ou duplicados.</span>
                      </div>
                      <Button variant="destructive" className="w-full h-14 rounded-2xl font-black uppercase text-[10px] tracking-widest shadow-2xl shadow-destructive/20 transition-all hover:scale-105" onClick={cleanupIrregularTables} disabled={isGenerating}>
                        <Eraser className="h-5 w-5 mr-2" /> Faxina no Banco de Dados
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            <div className="lg:col-span-8">
              <Card className="rounded-[3rem] border-none shadow-2xl bg-card/60 backdrop-blur-sm overflow-hidden h-full">
                <CardHeader className="bg-muted/10 flex flex-row items-center justify-between p-10 border-b border-dashed">
                  <div className="flex items-center gap-4">
                    <div className="h-12 w-12 rounded-2xl bg-primary text-white flex items-center justify-center shadow-lg">
                      <LayoutGrid className="h-6 w-6" />
                    </div>
                    <div>
                      <CardTitle className="text-xl font-black uppercase font-headline">Mapa Técnico de Registros</CardTitle>
                      <CardDescription className="text-[10px] font-bold uppercase tracking-widest">Visualização bruta do banco de dados (Tabela de Mesas).</CardDescription>
                    </div>
                  </div>
                  <Badge variant="outline" className="font-black text-xs px-5 py-2 bg-background shadow-sm border-2 border-primary/20 text-primary">
                    {tables?.length || 0} Mesas Ativas
                  </Badge>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-muted/10 border-b">
                        <tr className="text-[10px] uppercase font-black tracking-widest text-muted-foreground">
                          <th className="px-10 py-6">Posição</th>
                          <th className="px-10 py-6">Status Operacional</th>
                          <th className="px-10 py-6">Identificador Técnico (ID)</th>
                          <th className="px-10 py-6 text-right">Ação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/40">
                        {tables?.map((table) => {
                          const irregular = irregularTables.find(it => it.id === table.id);
                          return (
                            <tr key={table.id} className={cn("hover:bg-primary/5 transition-colors group", irregular && "bg-destructive/5")}>
                              <td className="px-10 py-6">
                                <div className="flex items-center gap-3">
                                  <span className="font-black text-3xl font-headline tracking-tighter">#{table.number}</span>
                                  {irregular && (
                                    <Badge variant="destructive" className="text-[8px] font-black uppercase px-2 h-4 animate-pulse">
                                      {irregular.irregularReason}
                                    </Badge>
                                  )}
                                </div>
                              </td>
                              <td className="px-10 py-6">
                                <Badge variant={table.status === 'available' ? "outline" : "default"} className={cn("text-[9px] font-black uppercase px-3 py-1 border-none", table.status === 'available' ? "text-emerald-600 bg-emerald-500/10" : "bg-primary text-white")}>
                                  {table.status === 'available' ? 'Livre' : 'Em Uso'}
                                </Badge>
                              </td>
                              <td className="px-10 py-6">
                                <code className="font-mono text-[10px] font-bold text-muted-foreground opacity-60 group-hover:opacity-100 transition-opacity">
                                  {table.id}
                                </code>
                              </td>
                              <td className="px-10 py-6 text-right">
                                 <Button variant="ghost" size="icon" className="h-12 w-12 rounded-2xl text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all active:scale-90" onClick={async () => { if(confirm('Excluir registro permanentemente?')) await deleteDoc(doc(db, 'tables', table.id)) }}>
                                  <Trash2 className="h-5 w-5" />
                                </Button>
                              </td>
                            </tr>
                          )
                        })}
                        {tables?.length === 0 && !tablesLoading && (
                          <tr>
                            <td colSpan={4} className="py-32 text-center opacity-30 border-none">
                              <LayoutGrid className="h-16 w-16 mx-auto mb-4" />
                              <p className="font-black uppercase text-sm tracking-widest">Nenhuma mesa sincronizada</p>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="payment" className="animate-in fade-in slide-in-from-bottom-4 duration-500">
           <div className="max-w-3xl mx-auto space-y-8">
              <Card className="rounded-[3rem] border-none shadow-2xl bg-card/60 backdrop-blur-sm overflow-hidden">
                <CardHeader className="bg-muted/10 border-b border-dashed p-10">
                   <div className="flex items-center gap-4">
                      <div className="h-14 w-14 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-lg">
                        <Percent className="h-8 w-8" />
                      </div>
                      <div>
                        <CardTitle className="text-2xl font-black uppercase font-headline tracking-tighter">Recebimento & PIX</CardTitle>
                        <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-2">Configure como seus clientes pagarão no balcão.</CardDescription>
                      </div>
                   </div>
                </CardHeader>
                <CardContent className="p-10 space-y-10">
                  <div className="space-y-6">
                    <div className="flex items-center justify-between p-8 bg-background rounded-[2rem] shadow-inner border-2 border-transparent hover:border-emerald-500/20 transition-all">
                      <div className="space-y-1">
                        <Label className="text-lg font-black uppercase tracking-tight">PIX Instantâneo</Label>
                        <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest">Exibe sua chave e QR Code na hora do fechamento</p>
                      </div>
                      <Switch checked={methods.pix} onCheckedChange={v => setMethods({...methods, pix: v})} />
                    </div>

                    {methods.pix && (
                      <div className="p-8 bg-emerald-500/5 border-2 border-dashed border-emerald-500/20 rounded-[2rem] space-y-6 animate-in slide-in-from-top-4">
                        <div className="space-y-2">
                          <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1 tracking-widest">Sua Chave PIX (E-mail, CNPJ ou Aleatória)</Label>
                          <Input value={pixDetails.key} onChange={e => setPixDetails({...pixDetails, key: e.target.value})} placeholder="Ex: financeiro@pizzaria.com" className="h-14 rounded-2xl bg-background border-none shadow-inner font-black text-lg text-emerald-700" />
                        </div>
                        <div className="space-y-2">
                          <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1 tracking-widest">URL da Imagem do QR Code</Label>
                          <Input value={pixDetails.qrCode} onChange={e => setPixDetails({...pixDetails, qrCode: e.target.value})} placeholder="https://link-da-imagem.com/meu-pix.png" className="h-14 rounded-2xl bg-background border-none shadow-inner font-bold" />
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="flex items-center justify-between p-6 bg-background rounded-3xl shadow-inner">
                        <Label className="text-xs font-black uppercase tracking-widest">Cartão Débito/Crédito</Label>
                        <Switch checked={methods.card} onCheckedChange={v => setMethods({...methods, card: v})} />
                      </div>
                      <div className="flex items-center justify-between p-6 bg-background rounded-3xl shadow-inner">
                        <Label className="text-xs font-black uppercase tracking-widest">Dinheiro Vivo</Label>
                        <Switch checked={methods.cash} onCheckedChange={v => setMethods({...methods, cash: v})} />
                      </div>
                    </div>

                    <Card className="rounded-[2.5rem] border-2 border-dashed bg-amber-500/5 border-amber-500/20 p-8">
                      <div className="flex items-center justify-between mb-6">
                        <div className="space-y-1">
                          <Label className="text-lg font-black uppercase tracking-tight flex items-center gap-3">
                            <Percent className="h-6 w-6 text-amber-500" /> Taxa de Serviço
                          </Label>
                          <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest">Percentual de gorjeta padrão do salão</p>
                        </div>
                        <Badge className="font-black text-lg bg-amber-500 text-white px-4 py-1.5 rounded-xl shadow-lg shadow-amber-500/20">{serviceCharge}%</Badge>
                      </div>
                      <Input type="number" value={serviceCharge} onChange={e => setServiceCharge(Number(e.target.value))} className="h-16 text-center font-black text-4xl bg-background border-none shadow-inner tracking-tighter" />
                      <p className="text-[9px] font-bold text-muted-foreground uppercase text-center mt-4 tracking-[0.2em] italic">O garçom pode optar por remover esta taxa no fechamento caso o cliente solicite.</p>
                    </Card>
                  </div>
                </CardContent>
              </Card>
           </div>
        </TabsContent>
      </Tabs>

      <div className="flex justify-center opacity-30 pt-10 pb-6 border-t border-dashed">
         <p className="text-[9px] font-black uppercase tracking-[0.5em] italic">MesaDireta Global Settings v2.5 — Estabelecimento: {company?.id || '...'}</p>
      </div>
    </div>
  );
}
