
"use client"

import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { useUser, useDoc, useFirestore } from '@/firebase';
import { doc, updateDoc, collection, query, where, getDocs, writeBatch } from 'firebase/firestore';
import { Company, User, Table } from '@/lib/types';
import { useToast } from "@/hooks/use-toast";
import { Loader2, Save, LayoutGrid, RefreshCw } from "lucide-react";
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

export default function CompanySettingsPage() {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  const userDocRef = db && user ? doc(db, 'users', user.uid) : null;
  const { data: profile } = useDoc<User>(userDocRef);

  const companyRef = db && profile?.companyId ? doc(db, 'companies', profile.companyId) : null;
  const { data: company, loading } = useDoc<Company>(companyRef);

  const [methods, setMethods] = useState({ pix: true, card: true, cash: true });
  const [pixDetails, setPixDetails] = useState({ key: '', qrCode: '' });
  const [tableCount, setTableCount] = useState(10);

  useEffect(() => {
    if (company?.settings?.paymentMethods) setMethods(company.settings.paymentMethods);
    if (company?.settings) {
      setPixDetails({
        key: company.settings.pixKey || '',
        qrCode: company.settings.pixQrCode || ''
      });
      setTableCount(company.settings.maxTables || 10);
    }
  }, [company]);

  const handleSave = async () => {
    if (!db || !companyRef) return;
    setIsSaving(true);
    const updateData = {
      'settings.paymentMethods': methods,
      'settings.pixKey': pixDetails.key,
      'settings.pixQrCode': pixDetails.qrCode,
      'settings.maxTables': tableCount
    };
    updateDoc(companyRef, updateData)
      .then(() => toast({ title: "Configurações Salvas" }))
      .catch((e) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: companyRef.path, operation: 'update', requestResourceData: updateData
        }));
      })
      .finally(() => setIsSaving(false));
  };

  const generateTables = async () => {
    if (!db || !profile?.companyId) return;
    setIsGenerating(true);
    try {
      const batch = writeBatch(db);
      
      // 1. Buscar mesas existentes para evitar duplicatas (opcional, aqui vamos apenas criar se não existirem)
      const tablesRef = collection(db, 'tables');
      const q = query(tablesRef, where('companyId', '==', profile.companyId));
      const snapshot = await getDocs(q);
      const existingNumbers = snapshot.docs.map(d => (d.data() as Table).number);

      let created = 0;
      for (let i = 1; i <= tableCount; i++) {
        if (!existingNumbers.includes(i)) {
          const newTableRef = doc(tablesRef);
          const newTable: Omit<Table, 'id'> = {
            number: i,
            capacity: 4,
            guestsCount: 0,
            status: 'available',
            companyId: profile.companyId,
            lastUpdated: Date.now()
          };
          batch.set(newTableRef, newTable);
          created++;
        }
      }

      if (created > 0) {
        await batch.commit();
        toast({ title: `${created} Mesas geradas com sucesso!` });
      } else {
        toast({ title: "Todas as mesas já existem." });
      }
    } catch (e) {
      console.error(e);
      toast({ variant: "destructive", title: "Erro ao gerar mesas" });
    } finally {
      setIsGenerating(false);
    }
  };

  if (loading) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin" /></div>;

  return (
    <div className="p-4 md:p-6 lg:p-8">
      <header className="mb-6 md:mb-8 text-center md:text-left">
        <h1 className="text-2xl font-bold md:text-3xl text-primary uppercase font-headline">Configurações do Local</h1>
        <p className="text-sm text-muted-foreground mt-1">Gerencie pagamentos, mesas e integrações.</p>
      </header>

      <div className="mx-auto max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Pagamentos */}
        <Card className="rounded-2xl border-border/50 shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg font-bold">Pagamentos & PIX</CardTitle>
            <CardDescription>Configure como seus clientes pagam.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between p-4 border rounded-xl bg-muted/20">
                <Label>PIX Ativo</Label>
                <Switch checked={methods.pix} onCheckedChange={v => setMethods({...methods, pix: v})} />
              </div>
              {methods.pix && (
                <div className="p-4 bg-primary/5 border border-primary/20 rounded-xl space-y-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold uppercase text-muted-foreground">Chave PIX</Label>
                    <Input placeholder="E-mail, CPF ou Aleatória" value={pixDetails.key} onChange={e => setPixDetails({...pixDetails, key: e.target.value})} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold uppercase text-muted-foreground">URL do QR Code (opcional)</Label>
                    <Input placeholder="Link da imagem do QR Code" value={pixDetails.qrCode} onChange={e => setPixDetails({...pixDetails, qrCode: e.target.value})} />
                  </div>
                </div>
              )}
              <div className="flex items-center justify-between p-4 border rounded-xl bg-muted/20">
                <Label>Cartão (Terminal)</Label>
                <Switch checked={methods.card} onCheckedChange={v => setMethods({...methods, card: v})} />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Gestão de Mesas */}
        <Card className="rounded-2xl border-border/50 shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg font-bold">Gestão de Mesas</CardTitle>
            <CardDescription>Defina a quantidade de mesas do salão.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-4">
              <div className="p-4 bg-muted/20 border rounded-xl space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold uppercase text-muted-foreground">Total de Mesas</Label>
                  <Input type="number" value={tableCount} onChange={e => setTableCount(Number(e.target.value))} min={1} max={100} />
                </div>
                <Button 
                  variant="secondary" 
                  className="w-full h-11 rounded-xl gap-2 font-bold"
                  onClick={generateTables}
                  disabled={isGenerating}
                >
                  {isGenerating ? <Loader2 className="animate-spin" /> : <LayoutGrid className="h-4 w-4" />}
                  Gerar/Sincronizar Mesas
                </Button>
                <p className="text-[10px] text-muted-foreground text-center italic">Isso criará as mesas que ainda não existem até o número definido.</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="md:col-span-2">
          <Button className="h-14 w-full rounded-2xl font-bold text-lg shadow-lg shadow-primary/20" onClick={handleSave} disabled={isSaving}>
            {isSaving ? <Loader2 className="animate-spin" /> : <Save className="mr-2 h-5 w-5" />}
            Salvar Configurações
          </Button>
        </div>
      </div>
    </div>
  );
}
