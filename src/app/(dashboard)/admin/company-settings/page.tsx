
"use client"

import { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useUser, useDoc, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { doc, updateDoc, collection, query, where, writeBatch, deleteDoc, orderBy } from 'firebase/firestore';
import { Company, User, Table } from '@/lib/types';
import { useToast } from "@/hooks/use-toast";
import { Loader2, Save, LayoutGrid, Trash2, CheckCircle2, AlertCircle, Percent, Eraser, ShieldAlert, Sparkles } from "lucide-react";
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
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

  // Listagem de mesas em tempo real
  const tablesQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(collection(db, 'tables'), where('companyId', '==', profile.companyId), orderBy('number', 'asc'));
  }, [db, profile?.companyId]);
  const { data: tables, loading: tablesLoading } = useCollection<Table>(tablesQuery);

  const [methods, setMethods] = useState({ pix: true, card: true, cash: true });
  const [pixDetails, setPixDetails] = useState({ key: '', qrCode: '' });
  const [tableCount, setTableCount] = useState(10);
  const [serviceCharge, setServiceCharge] = useState(10);

  useEffect(() => {
    if (company?.settings?.paymentMethods) setMethods(company.settings.paymentMethods);
    if (company?.settings) {
      setPixDetails({
        key: company.settings.pixKey || '',
        qrCode: company.settings.pixQrCode || ''
      });
      setTableCount(company.settings.maxTables || 10);
      setServiceCharge(company.settings.serviceCharge ?? 10);
    }
  }, [company]);

  // Identifica mesas que não seguem o padrão determinístico ou são duplicadas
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
      'settings.paymentMethods': methods,
      'settings.pixKey': pixDetails.key,
      'settings.pixQrCode': pixDetails.qrCode,
      'settings.maxTables': tableCount,
      'settings.serviceCharge': serviceCharge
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

  const syncTables = async () => {
    if (!db || !profile?.companyId) return null;
    setIsGenerating(true);
    try {
      const batch = writeBatch(db);
      let created = 0;

      // Cria apenas o que falta usando ID determinístico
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
        title: "Limpeza Bloqueada", 
        description: "Existem mesas duplicadas ou excedentes que estão OCUPADAS. Libere-as antes de limpar." 
      });
      return;
    }

    if (!confirm(`Deseja excluir ${irregularTables.length} mesas irregulares ou duplicadas? Isso não afetará as mesas da sequência correta.`)) return;

    setIsGenerating(true);
    try {
      const batch = writeBatch(db);
      irregularTables.forEach(t => {
        batch.delete(doc(db, 'tables', t.id));
      });
      await batch.commit();
      toast({ title: `${irregularTables.length} mesas corrigidas com sucesso.` });
    } catch (e) {
      toast({ variant: "destructive", title: "Erro ao limpar mesas" });
    } finally {
      setIsGenerating(false);
    }
  };

  const releaseTable = async (table: Table) => {
    if (!db) return;
    try {
      await updateDoc(doc(db, 'tables', table.id), {
        status: 'available',
        currentOrderId: null,
        guestsCount: 0,
        waiterId: null,
        waiterName: null,
        lastUpdated: Date.now()
      });
      toast({ title: `Mesa #${table.number} liberada!` });
    } catch (e) {
      toast({ variant: "destructive", title: "Erro ao liberar mesa" });
    }
  };

  const deleteTable = async (table: Table) => {
    if (!db) return;
    if (!confirm(`Deseja realmente excluir a Mesa #${table.number}?`)) return;
    try {
      await deleteDoc(doc(db, 'tables', table.id));
      toast({ title: `Mesa #${table.number} excluída.` });
    } catch (e) {
      toast({ variant: "destructive", title: "Erro ao excluir mesa" });
    }
  };

  if (companyLoading) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;

  return (
    <div className="p-4 md:p-6 lg:p-8 space-y-8">
      <header>
        <h1 className="text-2xl font-bold md:text-3xl text-primary uppercase font-headline">Configurações do Local</h1>
        <p className="text-sm text-muted-foreground mt-1">Gerencie pagamentos e a sequência numérica das mesas.</p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Coluna Configurações */}
        <div className="lg:col-span-4 space-y-6">
          <Card className="rounded-2xl border-border/50 shadow-sm overflow-hidden">
            <CardHeader className="bg-muted/30">
              <CardTitle className="text-lg font-bold">Pagamentos & PIX</CardTitle>
              <CardDescription>Defina como seus clientes pagam.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6 pt-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between p-4 border rounded-xl bg-muted/20">
                  <Label>PIX Ativo</Label>
                  <Switch checked={methods.pix} onCheckedChange={v => setMethods({...methods, pix: v})} />
                </div>
                {methods.pix && (
                  <div className="p-4 bg-primary/5 border border-primary/20 rounded-xl space-y-4 animate-in slide-in-from-top-2">
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-bold uppercase text-muted-foreground">Chave PIX</Label>
                      <Input placeholder="E-mail, CPF ou Aleatória" value={pixDetails.key} onChange={e => setPixDetails({...pixDetails, key: e.target.value})} />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-bold uppercase text-muted-foreground">URL do QR Code (URL Imagem)</Label>
                      <Input placeholder="Link da imagem do seu QR Code" value={pixDetails.qrCode} onChange={e => setPixDetails({...pixDetails, qrCode: e.target.value})} />
                    </div>
                  </div>
                )}
                <div className="flex items-center justify-between p-4 border rounded-xl bg-muted/20">
                  <Label>Cartão (Terminal)</Label>
                  <Switch checked={methods.card} onCheckedChange={v => setMethods({...methods, card: v})} />
                </div>

                <div className="p-4 border rounded-xl bg-muted/20 space-y-3">
                  <div className="flex items-center justify-between">
                    <Label className="flex items-center gap-2">
                      <Percent className="h-4 w-4 text-primary" /> Taxa de Serviço
                    </Label>
                    <Badge variant="outline" className="font-bold">{serviceCharge}%</Badge>
                  </div>
                  <Input 
                    type="number" 
                    value={serviceCharge} 
                    onChange={e => setServiceCharge(Number(e.target.value))} 
                    className="h-10 text-center font-bold"
                  />
                </div>
              </div>
              <Button className="w-full h-12 rounded-xl font-bold gap-2" onClick={handleSaveSettings} disabled={isSaving}>
                {isSaving ? <Loader2 className="animate-spin h-4 w-4" /> : <Save className="h-4 w-4" />}
                Salvar Configurações
              </Button>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-border/50 shadow-sm bg-primary/5 border-primary/20">
            <CardHeader>
              <CardTitle className="text-lg font-bold flex items-center gap-2">
                <LayoutGrid className="h-5 w-5 text-primary" />
                Sincronizar Sequência
              </CardTitle>
              <CardDescription>Garante mesas de 1 até #{tableCount} sem repetições.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label className="text-[10px] font-bold uppercase text-muted-foreground">Limite Máximo de Mesas</Label>
                <div className="flex gap-2">
                  <Input type="number" value={tableCount} onChange={e => setTableCount(Number(e.target.value))} min={1} max={100} className="h-12 text-lg font-black" />
                  <Button 
                    className="h-12 px-6 rounded-xl gap-2 font-black uppercase text-[10px] tracking-widest shadow-lg shadow-primary/20"
                    onClick={syncTables}
                    disabled={isGenerating}
                  >
                    {isGenerating ? <Loader2 className="animate-spin h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
                    Sincronizar
                  </Button>
                </div>
              </div>

              {irregularTables.length > 0 && (
                <div className="p-5 bg-destructive/10 border-2 border-destructive/20 rounded-2xl space-y-3 animate-in shake-1">
                  <div className="flex items-center gap-2 text-destructive">
                    <ShieldAlert className="h-5 w-5" />
                    <span className="text-[11px] font-black uppercase tracking-tight">Detectamos {irregularTables.length} irregularidades</span>
                  </div>
                  <p className="text-[10px] text-destructive/80 font-bold uppercase leading-tight">Existem mesas duplicadas ou fora da sequência que podem confundir os garçons.</p>
                  <Button 
                    variant="destructive" 
                    className="w-full h-11 rounded-xl gap-2 font-black uppercase text-[10px] tracking-widest shadow-xl shadow-destructive/20"
                    onClick={cleanupIrregularTables}
                    disabled={isGenerating}
                  >
                    <Eraser className="h-4 w-4" /> Corrigir e Limpar Agora
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Coluna Gestão de Mesas */}
        <div className="lg:col-span-8">
          <Card className="rounded-2xl border-border/50 shadow-sm overflow-hidden h-full">
            <CardHeader className="bg-muted/30 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-lg font-bold">Mapa de Mesas Ativo</CardTitle>
                <CardDescription>Visualização técnica de todos os registros de mesa.</CardDescription>
              </div>
              <Badge variant="outline" className="font-black text-[10px] px-3 py-1">{tables?.length || 0} Registros</Badge>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-muted/10 border-b">
                    <tr className="text-[10px] uppercase font-bold text-muted-foreground">
                      <th className="px-6 py-4">Nº Mesa</th>
                      <th className="px-6 py-4">Status</th>
                      <th className="px-6 py-4">ID de Registro</th>
                      <th className="px-6 py-4 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {tables?.map((table) => {
                      const isIrregular = irregularTables.some(it => it.id === table.id);
                      return (
                        <tr key={table.id} className={cn("hover:bg-muted/5 transition-colors", isIrregular && "bg-destructive/5")}>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-2">
                              <span className="font-black text-xl">#{table.number}</span>
                              {isIrregular && (
                                <Badge variant="destructive" className="text-[8px] h-4 font-black">IRREGULAR</Badge>
                              )}
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <Badge 
                              variant={table.status === 'available' ? "outline" : "default"} 
                              className={cn(
                                "text-[10px] font-bold uppercase",
                                table.status === 'available' ? "text-emerald-500 border-emerald-500/20 bg-emerald-500/5" : "bg-primary text-white"
                              )}
                            >
                              {table.status === 'available' ? 'Livre' : 'Ocupada'}
                            </Badge>
                          </td>
                          <td className="px-6 py-4 font-mono text-[10px] opacity-40 uppercase">
                            {table.id}
                          </td>
                          <td className="px-6 py-4 text-right">
                             <Button 
                              variant="ghost" 
                              size="icon" 
                              className="h-9 w-9 rounded-xl text-muted-foreground hover:text-destructive hover:bg-destructive/5"
                              onClick={() => deleteTable(table)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </td>
                        </tr>
                      )
                    })}
                    {(!tables || tables.length === 0) && !tablesLoading && (
                      <tr>
                        <td colSpan={4} className="px-6 py-20 text-center opacity-30">
                           <LayoutGrid className="h-12 w-12 mx-auto mb-4" />
                           <p className="font-black uppercase text-sm">Nenhum registro encontrado</p>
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
    </div>
  );
}
