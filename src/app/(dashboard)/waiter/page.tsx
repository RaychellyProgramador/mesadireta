
"use client"

import { useState, useEffect, Suspense, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  Loader2, 
  Utensils, 
  Table as TableIcon,
  AlertTriangle,
  RefreshCw,
  User as UserIcon,
  Coins,
  TrendingUp,
  FileText,
  Printer,
  ChevronRight,
  Clock,
  History
} from "lucide-react";
import { Table, User as AppUser, Notification, Company, Order } from "@/lib/types";
import { useUser, useDoc, useFirestore, useAuth, useCollection, useMemoFirebase } from '@/firebase';
import { doc, collection, query, where, orderBy } from 'firebase/firestore';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { useToast } from '@/hooks/use-toast';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { ScrollArea } from '@/components/ui/scroll-area';

const fmt = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const formatTime = (ts: number) => 
  new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

const formatDate = (ts: number) => 
  new Date(ts).toLocaleDateString('pt-BR');

function WaiterContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: loadingAuth } = useUser();
  const auth = useAuth();
  const db = useFirestore();
  const { toast } = useToast();

  const [loginEmail] = useState(searchParams.get('email') || '');
  const [loginName] = useState(searchParams.get('name') || '');
  const [loginCode, setLoginCode] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [showTipsDialog, setShowTipsDialog] = useState(false);

  const userDocRef = useMemo(() => {
    if (!db || !user) return null;
    return doc(db, 'users', user.uid);
  }, [db, user?.uid]);
  
  const { data: profile, loading: loadingProfile } = useDoc<AppUser>(userDocRef);

  const companyRef = useMemo(() => db && profile?.companyId ? doc(db, 'companies', profile.companyId) : null, [db, profile?.companyId]);
  const { data: company, loading: loadingCompany } = useDoc<Company>(companyRef);

  const tablesQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(
      collection(db, 'tables'), 
      where('companyId', '==', profile.companyId)
    );
  }, [db, profile?.companyId]);

  const { data: allTables, loading: loadingTables } = useCollection<Table>(tablesQuery);

  const tipsQuery = useMemoFirebase(() => {
    if (!db || !user?.uid || !profile?.companyId) return null;
    return query(
      collection(db, 'orders'),
      where('companyId', '==', profile.companyId),
      where('waiterId', '==', user.uid),
      where('status', '==', 'closed')
    );
  }, [db, user?.uid, profile?.companyId]);

  const { data: myClosedOrders } = useCollection<Order>(tipsQuery);

  const todayTipsData = useMemo(() => {
    if (!myClosedOrders) return { total: 0, orders: [] };
    const startOfDay = new Date(); 
    startOfDay.setHours(0,0,0,0);
    const startTs = startOfDay.getTime();
    
    const orders = myClosedOrders
      .filter(o => (o.closedAt || 0) >= startTs)
      .sort((a, b) => (b.closedAt || 0) - (a.closedAt || 0));

    const total = orders.reduce((acc, o) => acc + (o.serviceChargePaid || 0), 0);
    
    return { total, orders };
  }, [myClosedOrders]);

  const tables = useMemo(() => {
    if (!allTables) return [];
    const maxTables = company?.settings?.maxTables || 999;
    const uniqueTablesMap = new Map<number, Table>();
    
    allTables.forEach(t => {
      if (t.number <= maxTables) {
        const existing = uniqueTablesMap.get(t.number);
        if (!existing || (existing.status === 'available' && t.status !== 'available')) {
          uniqueTablesMap.set(t.number, t);
        }
      }
    });

    return Array.from(uniqueTablesMap.values())
      .sort((a, b) => a.number - b.number);
  }, [allTables, company?.settings?.maxTables]);

  const waiterNotifsQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(
      collection(db, 'notifications'),
      where('companyId', '==', profile.companyId),
      where('targetRole', '==', 'waiter'),
      where('targetUserId', '==', user?.uid ?? ''),
      where('read', '==', false),
      orderBy('createdAt', 'desc')
    );
  }, [db, profile?.companyId, user?.uid]);
  const { data: waiterNotifs } = useCollection<Notification>(waiterNotifsQuery);

  const handleWaiterLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth || !loginEmail) return;
    setIsLoggingIn(true);
    try {
      await signInWithEmailAndPassword(auth, loginEmail, loginCode);
    } catch (error) {
      toast({ variant: "destructive", title: "Código Inválido" });
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handlePrintReport = () => {
    window.print();
  };

  if (loadingAuth || loadingProfile || (user && (loadingTables || loadingCompany))) {
    return (
      <div className="flex h-[70vh] flex-col items-center justify-center gap-4">
        <Loader2 className="animate-spin text-primary h-10 w-10" />
        <p className="text-sm font-bold text-muted-foreground animate-pulse uppercase tracking-widest">Iniciando Salão...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Dialog open={true}>
          <DialogContent className="sm:max-w-[400px] rounded-3xl">
            <DialogHeader className="text-center relative">
              <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-3xl bg-primary shadow-xl shadow-primary/20"><Utensils className="h-10 w-10 text-primary-foreground" /></div>
              <DialogTitle className="text-2xl font-black uppercase font-headline">Área do Garçom</DialogTitle>
              <DialogDescription className="text-xs uppercase font-bold text-muted-foreground">Olá {loginName || 'integrante'}, digite seu código de turno.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleWaiterLogin} className="space-y-6 py-4">
              <Input type="password" placeholder="000000" maxLength={6} className="text-center text-4xl h-20 font-mono tracking-widest bg-muted/50 border-none rounded-2xl" value={loginCode} onChange={e => setLoginCode(e.target.value.replace(/\D/g, ''))} required autoFocus />
              <Button type="submit" className="w-full h-16 rounded-2xl font-black text-xl shadow-lg shadow-primary/20" disabled={isLoggingIn}>ENTRAR NO TURNO</Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  if (!profile?.companyId) {
    return (
      <div className="flex h-[70vh] flex-col items-center justify-center text-center p-6 gap-4">
        <AlertTriangle className="h-16 w-16 text-amber-500 opacity-50" />
        <h2 className="text-xl font-black uppercase font-headline">Vínculo não encontrado</h2>
        <p className="text-sm text-muted-foreground max-w-xs">Seu usuário ainda não está vinculado a nenhuma empresa. Contate seu administrador.</p>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 lg:p-8 space-y-6 bg-background min-h-screen">
      <header className="flex flex-col md:flex-row md:items-center md:justify-between border-b pb-6 gap-4 border-dashed">
        <div className="flex items-center gap-4">
           <div className="h-12 w-12 rounded-2xl bg-primary flex items-center justify-center text-primary-foreground shadow-lg shadow-primary/20">
              <Utensils className="h-6 w-6" />
           </div>
           <div>
              <h1 className="text-2xl font-black md:text-3xl text-primary uppercase font-headline leading-none">Salão Principal</h1>
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Gestão de Mesas em Tempo Real</p>
           </div>
        </div>
        
        <Card 
          className="rounded-[2rem] bg-emerald-500/10 border-emerald-500/20 px-8 py-4 flex items-center gap-6 shadow-xl shadow-emerald-500/5 transition-all hover:scale-105 active:scale-95 cursor-pointer border-2"
          onClick={() => setShowTipsDialog(true)}
        >
           <div className="h-12 w-12 rounded-2xl bg-emerald-500 flex items-center justify-center text-white shadow-lg">
             <Coins className="h-6 w-6" />
           </div>
           <div>
             <p className="text-[10px] font-black uppercase text-emerald-600 tracking-widest leading-none mb-1">Meus Ganhos Hoje</p>
             <p className="text-3xl font-black text-emerald-700 tracking-tighter leading-none">{fmt(todayTipsData.total)}</p>
           </div>
           <ChevronRight className="h-5 w-5 text-emerald-400 ml-2" />
        </Card>
      </header>

      {tables?.length === 0 ? (
        <div className="flex h-[50vh] flex-col items-center justify-center text-center p-6 gap-6 border-2 border-dashed rounded-[3rem] bg-muted/5 opacity-40">
          <TableIcon className="h-20 w-20 text-muted-foreground" />
          <div>
            <h2 className="text-xl font-black uppercase font-headline">Mapa de Mesas Vazio</h2>
            <p className="text-xs font-bold uppercase tracking-widest mt-2">Peça ao administrador para configurar as mesas.</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-4">
          {tables?.map(table => (
            <Card
              key={table.id}
              className={cn(
                "relative cursor-pointer rounded-[2.5rem] transition-all duration-300 active:scale-95 border-2 min-h-[140px] flex flex-col items-center justify-center shadow-md group", 
                table.status === 'available' ? "border-border/50 hover:border-primary/50 bg-card/60" : 
                table.status === 'billing' ? "border-amber-500/50 bg-amber-500/10" : "border-primary/40 bg-primary/5 shadow-primary/5"
              )}
              onClick={() => router.push(`/waiter/table/${table.number}`)}
            >
              <CardContent className="flex flex-col items-center justify-center gap-2 p-4 text-center">
                <span className="text-4xl font-black font-headline tracking-tighter group-hover:scale-110 transition-transform">#{table.number}</span>
                <div className="space-y-1.5 flex flex-col items-center">
                  <Badge 
                    variant={table.status === 'available' ? 'outline' : 'default'} 
                    className={cn(
                      "text-[9px] px-3 py-0.5 uppercase font-black tracking-widest border-none",
                      table.status === 'available' ? "bg-muted text-muted-foreground" : 
                      table.status === 'billing' ? "bg-amber-500 text-white" : "bg-primary text-primary-foreground"
                    )}
                  >
                    {table.status === 'available' ? 'Livre' : table.status === 'billing' ? 'Conta' : 'Ocupada'}
                  </Badge>
                  {table.status !== 'available' && (
                    <div className="flex flex-col items-center opacity-70">
                      <p className="text-[8px] font-black uppercase text-muted-foreground truncate max-w-[80px]">{table.waiterName || 'Sem garçom'}</p>
                      <p className="text-[8px] font-black text-primary uppercase">{table.guestsCount} Pessoas</p>
                    </div>
                  )}
                </div>
              </CardContent>
              {waiterNotifs?.some(n => n.tableNumber === table.number) && (
                <span className="absolute -top-1 -right-1 flex h-6 w-6 rounded-full bg-emerald-500 border-4 border-background animate-pulse shadow-lg items-center justify-center">
                  <Badge className="h-2 w-2 rounded-full p-0 bg-white" />
                </span>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Janela de Detalhes de Gorjetas e Relatório */}
      <Dialog open={showTipsDialog} onOpenChange={setShowTipsDialog}>
        <DialogContent className="sm:max-w-2xl rounded-[3rem] p-0 overflow-hidden border-none shadow-2xl bg-background max-h-[90vh] flex flex-col">
          <DialogHeader className="p-8 pb-4 bg-emerald-500/10 border-b border-emerald-500/20">
             <div className="flex items-center gap-4 mb-2">
                <div className="h-10 w-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center shadow-lg"><History className="h-6 w-6" /></div>
                <DialogTitle className="text-3xl font-black uppercase font-headline tracking-tighter leading-none">Meu Relatório <span className="text-emerald-600">de Hoje</span></DialogTitle>
             </div>
             <DialogDescription className="text-[10px] font-black uppercase text-muted-foreground tracking-[0.2em] ml-14">Detalhamento de atendimentos e comissões</DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-8 space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <Card className="rounded-[2rem] p-6 bg-muted/20 border-none shadow-inner flex flex-col items-center justify-center text-center">
                <span className="text-[9px] font-black uppercase text-muted-foreground tracking-widest mb-1">Atendimentos Pagos</span>
                <span className="text-3xl font-black font-headline leading-none">{todayTipsData.orders.length}</span>
              </Card>
              <Card className="rounded-[2rem] p-6 bg-emerald-500 text-white shadow-xl shadow-emerald-500/20 flex flex-col items-center justify-center text-center">
                <span className="text-[9px] font-black uppercase opacity-70 tracking-widest mb-1">Total Comissões</span>
                <span className="text-3xl font-black font-headline leading-none">{fmt(todayTipsData.total)}</span>
              </Card>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2 px-2">
                <Clock className="h-3 w-3" /> Histórico de Mesas Pagas
              </h3>
              <div className="space-y-3">
                {todayTipsData.orders.map(order => (
                  <div key={order.id} className="flex items-center justify-between p-4 rounded-2xl bg-card border-2 border-border/40 hover:border-emerald-500/30 transition-all">
                    <div className="flex items-center gap-4">
                      <div className="h-10 w-10 rounded-xl bg-muted flex items-center justify-center font-black text-sm">#{order.tableNumber}</div>
                      <div>
                        <p className="text-[10px] font-black uppercase leading-none mb-1">{order.clientName || 'Consumidor'}</p>
                        <p className="text-[9px] font-bold text-muted-foreground uppercase">{formatTime(order.closedAt || order.updatedAt)} • {order.paymentMethod?.toUpperCase()}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-black text-emerald-600 leading-none mb-1">{fmt(order.serviceChargePaid || 0)}</p>
                      <p className="text-[8px] font-bold text-muted-foreground uppercase">Serviço Recebido</p>
                    </div>
                  </div>
                ))}
                {todayTipsData.orders.length === 0 && (
                  <div className="py-12 text-center opacity-30 border-2 border-dashed rounded-3xl">
                    <p className="text-[10px] font-black uppercase tracking-widest italic">Nenhuma mesa fechada ainda hoje.</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="p-8 border-t bg-muted/10">
             <Button 
               className="w-full h-16 rounded-2xl font-black uppercase tracking-widest text-xs gap-3 shadow-xl shadow-primary/20 bg-primary hover:bg-primary/90"
               onClick={handlePrintReport}
               disabled={todayTipsData.orders.length === 0}
             >
                <Printer className="h-5 w-5" /> Gerar Relatório de Fechamento (PDF)
             </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Versão para Impressão do Relatório */}
      <div id="waiter-report-print" className="hidden print:block fixed inset-0 bg-white text-black p-8 font-mono text-sm">
        <div className="text-center border-b-2 border-black pb-6 mb-6">
          <h1 className="text-2xl font-black uppercase tracking-tighter mb-1">{company?.name || 'MesaDireta'}</h1>
          <p className="text-sm font-bold uppercase tracking-widest opacity-70">Relatório de Fechamento - Garçom</p>
          <div className="mt-4 grid grid-cols-2 gap-4 text-xs font-bold uppercase">
             <p className="text-left">Garçom: {profile?.name}</p>
             <p className="text-right">Data: {formatDate(Date.now())}</p>
          </div>
        </div>

        <div className="mb-8 p-6 border-2 border-black bg-gray-50 rounded-lg grid grid-cols-3 gap-4 text-center">
           <div>
             <p className="text-[9px] font-bold uppercase opacity-60">Total Vendas</p>
             <p className="text-xl font-black">{fmt(todayTipsData.orders.reduce((acc, o) => acc + o.total, 0))}</p>
           </div>
           <div>
             <p className="text-[9px] font-bold uppercase opacity-60">Qtd. Mesas</p>
             <p className="text-xl font-black">{todayTipsData.orders.length}</p>
           </div>
           <div>
             <p className="text-[9px] font-bold uppercase opacity-60">Minha Comissão</p>
             <p className="text-xl font-black">{fmt(todayTipsData.total)}</p>
           </div>
        </div>

        <table className="w-full text-left mb-8">
           <thead className="border-b-2 border-black">
              <tr className="text-[10px] uppercase font-bold">
                 <th className="py-2">Mesa</th>
                 <th className="py-2">Hora</th>
                 <th className="py-2">Cliente</th>
                 <th className="py-2">Total</th>
                 <th className="py-2 text-right">Comissão</th>
              </tr>
           </thead>
           <tbody className="divide-y divide-black/10">
              {todayTipsData.orders.map(order => (
                <tr key={order.id} className="text-[11px] font-medium">
                  <td className="py-3 font-bold">#{order.tableNumber}</td>
                  <td className="py-3">{formatTime(order.closedAt || order.updatedAt)}</td>
                  <td className="py-3 truncate max-w-[120px]">{order.clientName || 'Consumidor'}</td>
                  <td className="py-3">{fmt(order.total)}</td>
                  <td className="py-3 text-right font-bold">{fmt(order.serviceChargePaid || 0)}</td>
                </tr>
              ))}
           </tbody>
        </table>

        <div className="border-t-2 border-black pt-6 flex justify-between items-end">
           <div className="text-[8px] uppercase font-bold opacity-50">
             <p>Gerado em: {new Date().toLocaleString('pt-BR')}</p>
             <p>Sistema: MesaDireta v2.0</p>
           </div>
           <div className="text-right">
              <p className="text-xs font-bold uppercase opacity-70 mb-1">Assinatura Responsável</p>
              <div className="h-10 w-48 border-b border-black"></div>
           </div>
        </div>
      </div>

      <style jsx global>{`
        @media print {
          @page { margin: 10mm; size: auto; }
          body * { visibility: hidden !important; }
          #waiter-report-print, #waiter-report-print * { 
            visibility: visible !important; 
            display: block !important;
          }
          #waiter-report-print {
            position: absolute !important;
            top: 0 !important;
            left: 0 !important;
            width: 100% !important;
            background: white !important;
            color: black !important;
          }
          #waiter-report-print table { display: table !important; }
          #waiter-report-print table * { display: table-cell !important; }
          #waiter-report-print tr { display: table-row !important; }
          .bg-emerald-500 { background-color: #10b981 !important; color: white !important; }
          .bg-emerald-500\/10 { background-color: #ecfdf5 !important; }
          .text-emerald-600 { color: #059669 !important; }
        }
      `}</style>
    </div>
  );
}

export default function WaiterPage() {
  return <Suspense fallback={<div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>}><WaiterContent /></Suspense>;
}
