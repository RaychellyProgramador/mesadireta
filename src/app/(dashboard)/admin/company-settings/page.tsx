
"use client"

import { useState, useEffect } from 'react';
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
import { Loader2, Save, LayoutGrid, Trash2, CheckCircle2, AlertCircle, Percent, Eraser } from "lucide-react";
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

  const generateTables = async () => {
    if (!db || !profile?.companyId) return null;
    setIsGenerating(true);
    try {
      const batch = writeBatch(db);
      
      // Criamos mesas usando um ID determinístico: companyId_table_number
      // Isso impede fisicamente a duplicidade de mesas com o mesmo número
      let created = 0;
      for (let i = 1; i <= tableCount; i++) {
        const tableId = `${profile.companyId}_table_${i}`;
        const tableDocRef = doc(db, 'tables', tableId);
        
        // Verificamos se já existe nos dados locais para evitar escritas desnecessárias, 
        // mas o ID determinístico é a nossa principal proteção.
        const existingTable = tables?.find(t => t.number === i);
        
        if (!existingTable) {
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
      toast({ title: created > 0 ? `${created} mesas sincronizadas!` : "Mesas já estão sincronizadas." });
    } catch (e) {
      toast({ variant: "destructive", title: "Erro ao sincronizar mesas" });
    } finally {
      setIsGenerating(false);
    }
  };

  const removeExtraTables = async () => {
    if (!db || !tables || !profile?.companyId) return;
    const extras = tables.filter(t => t.number > tableCount);
    
    if (extras.length === 0) {
      toast({ title: "Não há mesas excedentes." });
      return;
    }

    const availableExtras = extras.filter(t => t.status === 'available');
    const occupiedExtras = extras.filter(t => t.status !== 'available');

    if (occupiedExtras.length > 0) {
      toast({ 
        variant: "destructive", 
        title: "Mesas ocupadas detectadas", 
        description: `Existem ${occupiedExtras.length} mesas extras em uso que não podem ser removidas agora.` 
      });
      return;
    }

    if (!confirm(`Deseja remover ${availableExtras.length} mesas que excedem o limite de ${tableCount}?`)) return;

    setIsGenerating(true);
    try {
      const batch = writeBatch(db);
      availableExtras.forEach(t => {
        batch.delete(doc(db, 'tables', t.id));
      });
      await batch.commit();
      toast({ title: `${availableExtras.length} mesas removidas com sucesso.` });
    } catch (e) {
      toast({ variant: "destructive", title: "Erro ao remover mesas" });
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

  if (companyLoading) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin" /></div>;

  const extraCount = (tables?.filter(t => t.number > tableCount).length) || 0;

  return (
    <div className="p-4 md:p-6 lg:p-8 space-y-8">
      <header>
        <h1 className="text-2xl font-bold md:text-3xl text-primary uppercase font-headline">Configurações do Local</h1>
        <p className="text-sm text-muted-foreground mt-1">Gerencie pagamentos e infraestrutura de mesas.</p>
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
                  <p className="text-[9px] text-muted-foreground text-center uppercase">Percentual de gorjeta apresentado no fechamento.</p>
                </div>
              </div>
              <Button className="w-full h-12 rounded-xl font-bold gap-2" onClick={handleSaveSettings} disabled={isSaving}>
                {isSaving ? <Loader2 className="animate-spin h-4 w-4" /> : <Save className="h-4 w-4" />}
                Salvar Configurações
              </Button>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-border/50 shadow-sm">
            <CardHeader>
              <CardTitle className="text-lg font-bold">Sincronização de Mesas</CardTitle>
              <CardDescription>Mantenha o painel do garçom atualizado.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label className="text-[10px] font-bold uppercase text-muted-foreground">Quantidade de Mesas</Label>
                <div className="flex gap-2">
                  <Input type="number" value={tableCount} onChange={e => setTableCount(Number(e.target.value))} min={1} max={100} className="h-11" />
                  <Button 
                    variant="secondary" 
                    className="h-11 px-6 rounded-xl gap-2 font-bold"
                    onClick={generateTables}
                    disabled={isGenerating}
                  >
                    {isGenerating ? <Loader2 className="animate-spin h-4 w-4" /> : <LayoutGrid className="h-4 w-4" />}
                    Sincronizar
                  </Button>
                </div>
                <p className="text-[10px] text-muted-foreground italic">Cria mesas faltantes até o número #{tableCount}.</p>
              </div>

              {extraCount > 0 && (
                <div className="p-4 bg-destructive/5 border border-destructive/20 rounded-xl space-y-3 animate-in fade-in">
                  <div className="flex items-center gap-2 text-destructive">
                    <AlertCircle className="h-4 w-4" />
                    <span className="text-[10px] font-bold uppercase">Mesas Excedentes: {extraCount}</span>
                  </div>
                  <p className="text-[9px] text-muted-foreground uppercase leading-relaxed">Existem mesas com número maior que {tableCount} no sistema. Elas não aparecerão para os garçons.</p>
                  <Button 
                    variant="destructive" 
                    className="w-full h-10 rounded-lg gap-2 font-bold text-[10px] uppercase"
                    onClick={removeExtraTables}
                    disabled={isGenerating}
                  >
                    <Eraser className="h-4 w-4" /> Remover Excedentes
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
                <CardTitle className="text-lg font-bold">Gestão Individual de Mesas</CardTitle>
                <CardDescription>Monitore, libere ou exclua mesas do sistema.</CardDescription>
              </div>
              <Badge variant="outline" className="font-bold">{tables?.length || 0} Total</Badge>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-muted/10 border-b">
                    <tr className="text-[10px] uppercase font-bold text-muted-foreground">
                      <th className="px-6 py-4">Nº</th>
                      <th className="px-6 py-4">Status</th>
                      <th className="px-6 py-4">Ocupação</th>
                      <th className="px-6 py-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {tables?.map((table) => (
                      <tr key={table.id} className={cn("hover:bg-muted/5 transition-colors", table.number > tableCount && "bg-destructive/5")}>
                        <td className="px-6 py-4 font-black text-lg">
                          #{table.number}
                          {table.number > tableCount && (
                            <Badge variant="destructive" className="ml-2 text-[8px] h-4">EXCEDENTE</Badge>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <Badge 
                            variant={table.status === 'available' ? "outline" : "default"} 
                            className={cn(
                              "text-[10px] font-bold uppercase",
                              table.status === 'available' ? "text-emerald-500 border-emerald-500/20 bg-emerald-500/5" : 
                              table.status === 'billing' ? "bg-amber-500 text-white" : "bg-primary text-white"
                            )}
                          >
                            {table.status === 'available' ? 'Livre' : table.status === 'billing' ? 'Conta' : 'Ocupada'}
                          </Badge>
                        </td>
                        <td className="px-6 py-4">
                          {table.status !== 'available' ? (
                            <div className="flex flex-col">
                              <span className="text-xs font-bold">{table.waiterName || 'Sem Atendente'}</span>
                              <span className="text-[10px] text-muted-foreground">{table.guestsCount} pessoas</span>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">-</span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex justify-end gap-2">
                            {table.status !== 'available' && (
                              <Button 
                                variant="outline" 
                                size="sm" 
                                className="h-8 rounded-lg border-emerald-500/30 text-emerald-500 hover:bg-emerald-500 hover:text-white"
                                onClick={() => releaseTable(table)}
                                title="Liberar Mesa Manualmente"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Liberar
                              </Button>
                            )}
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              className="h-8 w-8 p-0 rounded-lg text-muted-foreground hover:text-destructive"
                              onClick={() => deleteTable(table)}
                              title="Excluir Mesa"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {(!tables || tables.length === 0) && !tablesLoading && (
                      <tr>
                        <td colSpan={4} className="px-6 py-12 text-center">
                          <div className="flex flex-col items-center opacity-40">
                            <AlertCircle className="h-10 w-10 mb-2" />
                            <p className="text-sm font-bold uppercase">Nenhuma mesa cadastrada</p>
                            <p className="text-xs">Use o gerador ao lado para começar.</p>
                          </div>
                        </td>
                      </tr>
                    )}
                    {tablesLoading && (
                      <tr>
                        <td colSpan={4} className="px-6 py-12 text-center">
                          <Loader2 className="animate-spin h-6 w-6 mx-auto text-primary" />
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
