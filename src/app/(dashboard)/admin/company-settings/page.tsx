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
import { Loader2, Save, LayoutGrid, Trash2, Percent, Eraser, Sparkles, Building2, MapPin, ImageIcon, DatabaseZap, Phone, Instagram, MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export default function CompanySettingsPage() {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  const userDocRef = useMemo(() => db && user ? doc(db, 'users', user.uid) : null, [db, user?.uid]);
  const { data: profile } = useDoc<User>(userDocRef);

  const companyRef = useMemo(() => db && profile?.companyId ? doc(db, 'companies', profile.companyId) : null, [db, profile?.companyId]);
  const { data: company, loading: companyLoading } = useDoc<Company>(companyRef);

  const tablesQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(collection(db, 'tables'), where('companyId', '==', profile.companyId), orderBy('number', 'asc'));
  }, [db, profile?.companyId]);
  const { data: tables, loading: tablesLoading } = useCollection<Table>(tablesQuery);

  const [methods, setMethods] = useState({ pix: true, card: true, cash: true });
  const [pixDetails, setPixDetails] = useState({ key: '', qrCode: '' });
  const [tableCount, setTableCount] = useState(10);
  const [serviceCharge, setServiceCharge] = useState(10);
  
  const [profileData, setProfileData] = useState({
    name: '', logo: '', street: '', number: '', neighborhood: '', city: '', zip: '', phone: '', whatsapp: '', instagram: ''
  });

  useEffect(() => {
    if (company?.settings) {
      setMethods(company.settings.paymentMethods || { pix: true, card: true, cash: true });
      setPixDetails({ key: company.settings.pixKey || '', qrCode: company.settings.pixQrCode || '' });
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
      return reason ? { ...t, irregularReason: reason } : null;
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
      'settings.address': { street: profileData.street, number: profileData.number, neighborhood: profileData.neighborhood, city: profileData.city, zip: profileData.zip },
      'settings.contact': { phone: profileData.phone, whatsapp: profileData.whatsapp },
      'settings.social': { instagram: profileData.instagram }
    };
    try {
      await updateDoc(companyRef, updateData);
      toast({ title: "Configurações Atualizadas!" });
    } catch (e) {
      toast({ variant: "destructive", title: "Erro ao salvar" });
    } finally { setIsSaving(false); }
  };

  const syncTables = async () => {
    if (!db || !profile?.companyId) return;
    setIsGenerating(true);
    try {
      const batch = writeBatch(db);
      let created = 0;
      for (let i = 1; i <= tableCount; i++) {
        const tableId = `${profile.companyId}_table_${i}`;
        const tableDocRef = doc(db, 'tables', tableId);
        if (!tables?.some(t => t.id === tableId)) {
          batch.set(tableDocRef, { 
            id: tableId,
            number: i, 
            capacity: 4, 
            guestsCount: 0, 
            status: 'available', 
            companyId: profile.companyId, 
            lastUpdated: Date.now() 
          });
          created++;
        }
      }
      await batch.commit();
      toast({ title: created > 0 ? `${created} mesas sincronizadas!` : "Sequência já está correta." });
    } catch (e) { toast({ variant: "destructive", title: "Erro na sincronização" }); }
    finally { setIsGenerating(false); }
  };

  const cleanupIrregularTables = async () => {
    if (!db || irregularTables.length === 0) return;
    if (irregularTables.some(t => t.status !== 'available')) {
      toast({ variant: "destructive", title: "Operação Bloqueada", description: "Libere as mesas ocupadas antes." });
      return;
    }
    if (!confirm(`Remover ${irregularTables.length} registros irregulares?`)) return;
    setIsGenerating(true);
    try {
      const batch = writeBatch(db);
      irregularTables.forEach(t => batch.delete(doc(db, 'tables', t.id)));
      await batch.commit();
      toast({ title: "Mapa Técnico Purificado!" });
    } catch (e) { toast({ variant: "destructive", title: "Erro ao limpar" }); }
    finally { setIsGenerating(false); }
  };

  if (companyLoading) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;
  if (!company) return null;

  return (
    <div className="p-4 md:p-6 lg:p-8 space-y-8 max-w-7xl mx-auto">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold md:text-4xl text-primary uppercase font-headline tracking-tighter">Gestão do Estabelecimento</h1>
          <p className="text-sm text-muted-foreground uppercase font-bold tracking-widest mt-1">Perfil e infraestrutura</p>
        </div>
        <Button className="h-16 px-10 rounded-2xl gap-3 font-black uppercase text-xs shadow-2xl shadow-primary/20" onClick={handleSaveSettings} disabled={isSaving}>
          {isSaving ? <Loader2 className="animate-spin h-5 w-5" /> : <Save className="h-5 w-5" />}
          Salvar Alterações
        </Button>
      </header>

      <Tabs defaultValue="profile" className="space-y-8">
        <TabsList className="bg-muted/50 p-1.5 rounded-[1.5rem] h-16">
          <TabsTrigger value="profile" className="rounded-xl font-black uppercase text-[10px] h-12 px-10"><Building2 className="h-4 w-4 mr-2" /> Perfil</TabsTrigger>
          <TabsTrigger value="operation" className="rounded-xl font-black uppercase text-[10px] h-12 px-10"><LayoutGrid className="h-4 w-4 mr-2" /> Mesas</TabsTrigger>
          <TabsTrigger value="payment" className="rounded-xl font-black uppercase text-[10px] h-12 px-10"><Percent className="h-4 w-4 mr-2" /> Pagamentos</TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-8 space-y-8">
              <Card className="rounded-[3rem] border-none shadow-2xl bg-card/60 backdrop-blur-sm overflow-hidden">
                <CardHeader className="bg-muted/10 border-b border-dashed p-10"><CardTitle className="text-xl font-black uppercase font-headline flex items-center gap-4"><MapPin className="h-6 w-6" /> Endereço</CardTitle></CardHeader>
                <CardContent className="p-10 space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                    <div className="md:col-span-12 space-y-2"><Label className="text-[10px] font-black uppercase text-muted-foreground">Nome Comercial</Label><Input value={profileData.name} onChange={e => setProfileData({...profileData, name: e.target.value})} className="h-14 rounded-2xl bg-background border-none shadow-inner" /></div>
                    <div className="md:col-span-9 space-y-2"><Label className="text-[10px] font-black uppercase text-muted-foreground">Rua</Label><Input value={profileData.street} onChange={e => setProfileData({...profileData, street: e.target.value})} className="h-14 rounded-2xl bg-background border-none shadow-inner" /></div>
                    <div className="md:col-span-3 space-y-2"><Label className="text-[10px] font-black uppercase text-muted-foreground">Nº</Label><Input value={profileData.number} onChange={e => setProfileData({...profileData, number: e.target.value})} className="h-14 rounded-2xl bg-background border-none shadow-inner" /></div>
                  </div>
                </CardContent>
              </Card>

              <Card className="rounded-[3rem] border-none shadow-2xl bg-card/60 backdrop-blur-sm overflow-hidden">
                <CardHeader className="bg-muted/10 border-b border-dashed p-10"><CardTitle className="text-xl font-black uppercase font-headline flex items-center gap-4"><Phone className="h-6 w-6" /> Contato & Redes Sociais</CardTitle></CardHeader>
                <CardContent className="p-10 space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground flex items-center gap-2">
                        <Phone className="h-3 w-3" /> Telefone Comercial
                      </Label>
                      <Input 
                        placeholder="(00) 0000-0000" 
                        value={profileData.phone} 
                        onChange={e => setProfileData({...profileData, phone: e.target.value})} 
                        className="h-14 rounded-2xl bg-background border-none shadow-inner" 
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground flex items-center gap-2">
                        <MessageCircle className="h-3 w-3" /> WhatsApp
                      </Label>
                      <Input 
                        placeholder="(00) 90000-0000" 
                        value={profileData.whatsapp} 
                        onChange={e => setProfileData({...profileData, whatsapp: e.target.value})} 
                        className="h-14 rounded-2xl bg-background border-none shadow-inner" 
                      />
                    </div>
                    <div className="md:col-span-2 space-y-2">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground flex items-center gap-2">
                        <Instagram className="h-3 w-3" /> Instagram (@seu.perfil)
                      </Label>
                      <Input 
                        placeholder="https://instagram.com/seu.perfil" 
                        value={profileData.instagram} 
                        onChange={e => setProfileData({...profileData, instagram: e.target.value})} 
                        className="h-14 rounded-2xl bg-background border-none shadow-inner" 
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
            <div className="lg:col-span-4">
              <Card className="rounded-[3rem] border-none shadow-2xl bg-primary text-primary-foreground p-10"><CardTitle className="text-xl font-black uppercase mb-6 flex items-center gap-4"><ImageIcon className="h-6 w-6" /> Logo</CardTitle>
                <div className="flex flex-col items-center gap-8">
                  <div className="h-40 w-40 rounded-[2.5rem] bg-white/20 flex items-center justify-center border-4 border-dashed border-white/40 overflow-hidden shadow-2xl">
                    {profileData.logo ? <img src={profileData.logo} className="h-full w-full object-cover" alt="Logo" /> : <ImageIcon className="h-12 w-12 opacity-40" />}
                  </div>
                  <Input value={profileData.logo} onChange={e => setProfileData({...profileData, logo: e.target.value})} placeholder="URL da Logo" className="h-12 rounded-xl bg-white/10 border-none text-white placeholder:text-white/30" />
                </div>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="operation" className="animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-4">
               <Card className="rounded-[3rem] border-none shadow-2xl bg-card/60 backdrop-blur-sm p-10 space-y-6">
                <div className="h-14 w-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary mb-6"><DatabaseZap className="h-8 w-8" /></div>
                <CardTitle className="text-2xl font-black uppercase font-headline">Sincronizar Mesas</CardTitle>
                <div className="space-y-4">
                  <Label className="text-[10px] font-black uppercase">Capacidade Total</Label>
                  <div className="flex gap-3"><Input type="number" value={tableCount} onChange={e => setTableCount(Number(e.target.value))} className="h-16 text-2xl font-black" /><Button className="h-16 px-8 rounded-2xl" onClick={syncTables} disabled={isGenerating}>{isGenerating ? <Loader2 className="animate-spin h-5 w-5" /> : <Sparkles className="h-5 w-5" />}</Button></div>
                  {irregularTables.length > 0 && <Button variant="destructive" className="w-full h-14 rounded-2xl font-black uppercase text-[10px]" onClick={cleanupIrregularTables} disabled={isGenerating}><Eraser className="h-5 w-5 mr-2" /> Faxina no Banco</Button>}
                </div>
              </Card>
            </div>
            <div className="lg:col-span-8">
              <Card className="rounded-[3rem] border-none shadow-2xl bg-card/60 backdrop-blur-sm overflow-hidden h-full">
                <CardHeader className="bg-muted/10 p-10 border-b border-dashed flex flex-row items-center justify-between"><CardTitle className="text-xl font-black uppercase font-headline">Mapa Técnico</CardTitle><Badge className="font-black text-xs px-5 py-2">{tables?.length || 0} Mesas</Badge></CardHeader>
                <CardContent className="p-0 overflow-x-auto">
                  <table className="w-full text-left">
                    <thead className="bg-muted/10 border-b"><tr className="text-[10px] uppercase font-black tracking-widest text-muted-foreground"><th className="px-10 py-6">Mesa</th><th className="px-10 py-6">Status</th><th className="px-10 py-6 text-right">Ação</th></tr></thead>
                    <tbody className="divide-y divide-border/40">
                      {tables?.map((table) => {
                        const irregular = irregularTables.find(it => it.id === table.id);
                        return (
                          <tr key={table.id} className={cn("hover:bg-primary/5", irregular && "bg-destructive/5")}>
                            <td className="px-10 py-6 font-black text-3xl">#{table.number} {irregular && <Badge variant="destructive" className="text-[8px] h-4">{irregular.irregularReason}</Badge>}</td>
                            <td className="px-10 py-6"><Badge className={cn("text-[9px]", table.status === 'available' ? "bg-emerald-500/10 text-emerald-600" : "bg-primary text-white")}>{table.status === 'available' ? 'Livre' : 'Ocupada'}</Badge></td>
                            <td className="px-10 py-6 text-right"><Button variant="ghost" size="icon" className="h-12 w-12" onClick={async () => { if(confirm('Excluir?')) await deleteDoc(doc(db, 'tables', table.id)) }}><Trash2 className="h-5 w-5" /></Button></td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="payment" className="animate-in fade-in slide-in-from-bottom-4 duration-500">
           <div className="max-w-3xl mx-auto space-y-8">
              <Card className="rounded-[3rem] border-none shadow-2xl bg-card/60 backdrop-blur-sm overflow-hidden">
                <CardHeader className="bg-muted/10 p-10"><CardTitle className="text-2xl font-black uppercase font-headline">Recebimento & PIX</CardTitle></CardHeader>
                <CardContent className="p-10 space-y-8">
                  <div className="flex items-center justify-between p-8 bg-background rounded-[2rem] shadow-inner">
                    <Label className="text-lg font-black uppercase">PIX Instantâneo</Label>
                    <Switch checked={methods.pix} onCheckedChange={v => setMethods({...methods, pix: v})} />
                  </div>
                  {methods.pix && (
                    <div className="p-8 bg-emerald-500/5 border-2 border-dashed border-emerald-500/20 rounded-[2rem] space-y-6">
                      <div className="space-y-2"><Label className="text-[10px] font-black uppercase">Chave PIX</Label><Input value={pixDetails.key} onChange={e => setPixDetails({...pixDetails, key: e.target.value})} className="h-14 rounded-2xl bg-background" /></div>
                      <div className="space-y-2"><Label className="text-[10px] font-black uppercase">QR Code URL</Label><Input value={pixDetails.qrCode} onChange={e => setPixDetails({...pixDetails, qrCode: e.target.value})} className="h-14 rounded-2xl bg-background" /></div>
                    </div>
                  )}
                  <Card className="rounded-[2.5rem] border-2 border-dashed bg-amber-500/5 p-8">
                    <div className="flex items-center justify-between mb-6"><Label className="text-lg font-black uppercase">Taxa de Serviço (%)</Label><Badge className="text-lg">{serviceCharge}%</Badge></div>
                    <Input type="number" value={serviceCharge} onChange={e => setServiceCharge(Number(e.target.value))} className="h-16 text-center font-black text-4xl" />
                  </Card>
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