
"use client"

import { useState, useEffect, Suspense, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  Loader2, 
  Utensils, 
  Table as TableIcon,
  AlertTriangle,
  User as UserIcon,
  Coins,
  Printer,
  ChevronRight,
  Clock,
  History,
  Search,
  Filter,
  CheckCircle2,
  BellRing
} from "lucide-react";
import { Table, User as AppUser, Notification, Company, Order } from "@/lib/types";
import { useUser, useDoc, useFirestore, useAuth, useCollection, useMemoFirebase } from '@/firebase';
import { doc, collection, query, where, orderBy, updateDoc } from 'firebase/firestore';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { useToast } from '@/hooks/use-toast';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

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
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'available' | 'occupied' | 'billing'>('all');

  const userDocRef = useMemo(() => {
    if (!db || !user) return null;
    return doc(db, 'users', user.uid);
  }, [db, user?.uid]);
  
  const { data: profile, loading: loadingProfile } = useDoc<AppUser>(userDocRef);

  const companyRef = useMemo(() => db && profile?.companyId ? doc(db, 'companies', profile.companyId) : null, [db, profile?.companyId]);
  const { data: company, loading: loadingCompany } = useDoc<Company>(companyRef);

  // Consulta de Mesas
  const tablesQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(
      collection(db, 'tables'), 
      where('companyId', '==', profile.companyId)
    );
  }, [db, profile?.companyId]);

  const { data: allTables, loading: loadingTables } = useCollection<Table>(tablesQuery);

  // Consulta de Gorjetas (Pedidos Fechados do Garçom)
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

  // Filtros de Mesas
  const filteredTables = useMemo(() => {
    if (!allTables) return [];
    const maxTables = company?.settings?.maxTables || 999;
    
    return allTables
      .filter(t => t.number <= maxTables)
      .filter(t => {
        const matchesSearch = t.number.toString().includes(searchTerm);
        const matchesStatus = statusFilter === 'all' || t.status === statusFilter;
        return matchesSearch && matchesStatus;
      })
      .sort((a, b) => a.number - b.number);
  }, [allTables, company?.settings?.maxTables, searchTerm, statusFilter]);

  // Notificações para o garçom logado
  const waiterNotifsQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId || !user?.uid) return null;
    return query(
      collection(db, 'notifications'),
      where('companyId', '==', profile.companyId),
      where('targetRole', '==', 'waiter'),
      where('targetUserId', '==', user.uid),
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

  const markNotifRead = async (notifId: string) => {
    if (!db) return;
    try {
      await updateDoc(doc(db, 'notifications', notifId), { read: true });
    } catch (e) {}
  };

  if (loadingAuth || loadingProfile || (user && (loadingTables || loadingCompany))) {
    return (
      <div className="flex h-[70vh] flex-col items-center justify-center gap-4">
        <Loader2 className="animate-spin text-primary h-12 w-12" />
        <p className="text-sm font-black text-muted-foreground animate-pulse uppercase tracking-[0.2em]">Sincronizando Salão...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4 overflow-hidden relative">
        <div className="absolute top-0 -left-4 w-96 h-96 bg-primary/20 rounded-full blur-3xl opacity-30 animate-blob" />
        <div className="absolute bottom-0 -right-4 w-96 h-96 bg-accent/20 rounded-full blur-3xl opacity-30 animate-blob animation-delay-2000" />
        
        <Dialog open={true}>
          <DialogContent className="sm:max-w-[400px] rounded-[2.5rem] border-none shadow-2xl bg-card/60 backdrop-blur-2xl">
            <DialogHeader className="text-center">
              <div className="mx-auto mb-6 flex h-24 w-24 items-center justify-center rounded-[2rem] bg-primary shadow-2xl shadow-primary/30 rotate-3">
                <Utensils className="h-12 w-12 text-primary-foreground -rotate-3" />
              </div>
              <DialogTitle className="text-3xl font-black uppercase font-headline tracking-tighter">Área do Garçom</DialogTitle>
              <DialogDescription className="text-xs uppercase font-bold text-muted-foreground tracking-widest mt-2">Olá {loginName || 'integrante'}, digite seu código.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleWaiterLogin} className="space-y-8 py-6">
              <div className="relative">
                 <Input type="password" placeholder="••••••" maxLength={6} className="text-center text-5xl h-24 font-mono tracking-[0.3em] bg-muted/50 border-none rounded-3xl shadow-inner focus-visible:ring-primary" value={loginCode} onChange={e => setLoginCode(e.target.value.replace(/\D/g, ''))} required autoFocus />
                 <div className="absolute inset-x-0 bottom-[-10px] flex justify-center opacity-30">
                    <div className="h-1 w-20 bg-primary rounded-full" />
                 </div>
              </div>
              <Button type="submit" className="w-full h-20 rounded-3xl font-black text-2xl uppercase tracking-widest shadow-xl shadow-primary/20 transition-all hover:scale-105 active:scale-95" disabled={isLoggingIn}>
                {isLoggingIn ? <Loader2 className="animate-spin" /> : 'Entrar Agora'}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 lg:p-10 space-y-8 bg-background min-h-screen">
      {/* Header Premium */}
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <Badge className="bg-primary/10 text-primary border-primary/20 hover:bg-primary/20 font-black text-[10px] uppercase tracking-[0.1em]">Shift Online</Badge>
            <span className="text-[10px] font-black uppercase text-muted-foreground tracking-widest flex items-center gap-1">
              <Clock className="h-3 w-3" /> {formatTime(Date.now())}
            </span>
          </div>
          <h1 className="text-3xl font-black md:text-5xl text-primary uppercase font-headline leading-none tracking-tighter">
            Olá, {profile?.name.split(' ')[0]}!
          </h1>
          <p className="text-sm font-bold text-muted-foreground uppercase tracking-[0.2em]">O seu salão está pronto para novos pedidos.</p>
        </div>
        
        <Card 
          className="rounded-[3rem] bg-emerald-500/5 border-2 border-emerald-500/20 px-10 py-6 flex items-center gap-8 shadow-2xl shadow-emerald-500/5 transition-all hover:border-emerald-500/40 hover:scale-[1.02] active:scale-95 cursor-pointer backdrop-blur-sm group"
          onClick={() => setShowTipsDialog(true)}
        >
           <div className="h-16 w-16 rounded-[1.5rem] bg-emerald-500 text-white flex items-center justify-center shadow-lg transition-transform group-hover:rotate-6">
             <Coins className="h-8 w-8" />
           </div>
           <div className="space-y-1">
             <p className="text-[10px] font-black uppercase text-emerald-600 tracking-[0.2em] leading-none mb-1">Ganhos do Turno</p>
             <div className="flex items-baseline gap-1">
                <span className="text-4xl font-black text-emerald-700 tracking-tighter leading-none">{fmt(todayTipsData.total)}</span>
                <ChevronRight className="h-5 w-5 text-emerald-400 group-hover:translate-x-1 transition-transform" />
             </div>
           </div>
        </Card>
      </header>

      {/* Alertas Rápidos (Pedidos Prontos) */}
      {waiterNotifs && waiterNotifs.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 animate-in slide-in-from-top-4 duration-500">
          {waiterNotifs.map(notif => (
            <div key={notif.id} className="flex items-center justify-between p-4 rounded-3xl bg-emerald-500/10 border-2 border-emerald-500/20 shadow-lg shadow-emerald-500/5 group">
              <div className="flex items-center gap-4">
                <div className="h-12 w-12 rounded-2xl bg-emerald-500 text-white flex items-center justify-center animate-bounce">
                  <BellRing className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-[11px] font-black uppercase tracking-tight text-emerald-900 leading-none mb-1">Pedido Pronto!</p>
                  <p className="text-[10px] font-bold text-emerald-700 uppercase">Mesa #{notif.tableNumber} aguarda entrega.</p>
                </div>
              </div>
              <Button size="sm" variant="ghost" className="h-10 w-10 rounded-xl hover:bg-emerald-500 hover:text-white" onClick={() => markNotifRead(notif.id)}>
                <CheckCircle2 className="h-5 w-5" />
              </Button>
            </div>
          ))}
        </div>
      )}

      {/* Ferramentas de Busca e Filtro */}
      <div className="flex flex-col md:flex-row gap-4 items-center justify-between bg-muted/20 p-4 rounded-[2.5rem] border border-dashed border-muted-foreground/30">
        <div className="relative w-full md:max-w-xs">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
          <Input 
            placeholder="Nº da mesa..." 
            className="h-14 rounded-2xl pl-12 bg-background border-none shadow-inner font-bold text-base"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
        </div>
        
        <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-1 md:pb-0 scrollbar-none">
          <Filter className="h-4 w-4 text-muted-foreground shrink-0 hidden md:block" />
          {[
            { id: 'all', label: 'Todas', color: 'bg-muted' },
            { id: 'available', label: 'Livre', color: 'bg-emerald-500' },
            { id: 'occupied', label: 'Ocupada', color: 'bg-primary' },
            { id: 'billing', label: 'Conta', color: 'bg-amber-500' }
          ].map(f => (
            <button
              key={f.id}
              onClick={() => setStatusFilter(f.id as any)}
              className={cn(
                "px-6 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest whitespace-nowrap transition-all border-2",
                statusFilter === f.id ? "bg-primary text-primary-foreground border-primary" : "bg-card border-transparent text-muted-foreground hover:bg-muted"
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Grade de Mesas */}
      {filteredTables.length === 0 ? (
        <div className="flex h-[40vh] flex-col items-center justify-center text-center p-6 gap-6 border-4 border-dashed rounded-[4rem] bg-muted/5 opacity-40">
          <TableIcon className="h-24 w-24 text-muted-foreground" />
          <div>
            <h2 className="text-2xl font-black uppercase font-headline tracking-tighter">Nenhuma mesa encontrada</h2>
            <p className="text-[10px] font-black uppercase tracking-[0.3em] mt-2">Ajuste os filtros ou o número da busca.</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8 gap-5">
          {filteredTables.map(table => {
            const isReady = waiterNotifs?.some(n => n.tableNumber === table.number);
            
            return (
              <Card
                key={table.id}
                className={cn(
                  "relative cursor-pointer rounded-[3rem] transition-all duration-300 active:scale-90 border-4 min-h-[160px] flex flex-col items-center justify-center shadow-xl group", 
                  table.status === 'available' ? "border-transparent bg-card/40 hover:border-primary/30" : 
                  table.status === 'billing' ? "border-amber-500/40 bg-amber-500/10 animate-pulse" : "border-primary/20 bg-primary/5 shadow-primary/10"
                )}
                onClick={() => router.push(`/waiter/table/${table.number}`)}
              >
                <CardContent className="flex flex-col items-center justify-center gap-3 p-6 text-center">
                  <span className="text-5xl font-black font-headline tracking-tighter group-hover:scale-110 transition-transform">#{table.number}</span>
                  <div className="space-y-2 flex flex-col items-center">
                    <Badge 
                      variant={table.status === 'available' ? 'outline' : 'default'} 
                      className={cn(
                        "text-[9px] px-4 py-1 uppercase font-black tracking-widest border-none shadow-sm",
                        table.status === 'available' ? "bg-muted/80 text-muted-foreground" : 
                        table.status === 'billing' ? "bg-amber-500 text-white" : "bg-primary text-primary-foreground"
                      )}
                    >
                      {table.status === 'available' ? 'Livre' : table.status === 'billing' ? 'Conta' : 'Ocupada'}
                    </Badge>
                    
                    {table.status !== 'available' && (
                      <div className="flex flex-col items-center gap-1">
                        <p className="text-[8px] font-black uppercase text-muted-foreground truncate max-w-[90px]">{table.clientName || 'Consumidor'}</p>
                        <div className="flex items-center gap-1 text-[8px] font-black text-primary">
                          <UserIcon className="h-2.5 w-2.5" /> {table.guestsCount}
                        </div>
                      </div>
                    )}
                  </div>
                </CardContent>
                
                {isReady && (
                  <div className="absolute -top-2 -right-2 flex h-8 w-8 rounded-2xl bg-emerald-500 border-4 border-background animate-bounce shadow-xl items-center justify-center">
                    <CheckCircle2 className="h-4 w-4 text-white" />
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}

      {/* Janela de Histórico e Relatórios */}
      <Dialog open={showTipsDialog} onOpenChange={setShowTipsDialog}>
        <DialogContent className="sm:max-w-2xl rounded-[3rem] p-0 overflow-hidden border-none shadow-2xl bg-background max-h-[90vh] flex flex-col">
          <DialogHeader className="p-10 pb-6 bg-emerald-500/10 border-b-2 border-emerald-500/20">
             <div className="flex items-center gap-6 mb-2">
                <div className="h-16 w-16 rounded-3xl bg-emerald-500 text-white flex items-center justify-center shadow-xl rotate-3"><History className="h-8 w-8 -rotate-3" /></div>
                <div>
                  <DialogTitle className="text-4xl font-black uppercase font-headline tracking-tighter leading-none">Minha <span className="text-emerald-600">Performance</span></DialogTitle>
                  <DialogDescription className="text-[10px] font-black uppercase text-muted-foreground tracking-[0.3em] mt-2">Detalhamento de comissões e atendimentos</DialogDescription>
                </div>
             </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-10 space-y-8 scrollbar-none">
            <div className="grid grid-cols-2 gap-6">
              <Card className="rounded-[2.5rem] p-8 bg-muted/20 border-none shadow-inner flex flex-col items-center justify-center text-center">
                <span className="text-[10px] font-black uppercase text-muted-foreground tracking-widest mb-2">Atendimentos</span>
                <span className="text-5xl font-black font-headline leading-none">{todayTipsData.orders.length}</span>
              </Card>
              <Card className="rounded-[2.5rem] p-8 bg-emerald-500 text-white shadow-2xl shadow-emerald-500/30 flex flex-col items-center justify-center text-center">
                <span className="text-[10px] font-black uppercase opacity-70 tracking-widest mb-2">Comissões Hoje</span>
                <span className="text-4xl font-black font-headline leading-none">{fmt(todayTipsData.total)}</span>
              </Card>
            </div>

            <div className="space-y-4">
              <h3 className="text-xs font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2 px-2">
                <Clock className="h-4 w-4" /> Atendimentos Concluídos
              </h3>
              <div className="space-y-4">
                {todayTipsData.orders.map(order => (
                  <div key={order.id} className="group flex items-center justify-between p-6 rounded-[2rem] bg-card border-2 border-border/40 hover:border-emerald-500/40 transition-all hover:shadow-lg">
                    <div className="flex items-center gap-5">
                      <div className="h-14 w-14 rounded-2xl bg-muted/50 flex items-center justify-center font-black text-xl transition-transform group-hover:scale-110">#{order.tableNumber}</div>
                      <div>
                        <p className="text-[11px] font-black uppercase leading-none mb-1.5">{order.clientName || 'Consumidor'}</p>
                        <p className="text-[9px] font-bold text-muted-foreground uppercase flex items-center gap-2">
                           <span className="bg-emerald-500/10 text-emerald-600 px-2 py-0.5 rounded-full">{order.paymentMethod?.toUpperCase()}</span>
                           • {formatTime(order.closedAt || order.updatedAt)}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-xl font-black text-emerald-600 leading-none mb-1">{fmt(order.serviceChargePaid || 0)}</p>
                      <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest">Sua Comissão</p>
                    </div>
                  </div>
                ))}
                {todayTipsData.orders.length === 0 && (
                  <div className="py-20 text-center opacity-30 border-4 border-dashed rounded-[3.5rem] bg-muted/5">
                    <p className="text-[10px] font-black uppercase tracking-widest italic leading-relaxed">Nenhuma mesa foi fechada<br/>por você ainda hoje.</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="p-10 border-t bg-muted/10">
             <Button 
               className="w-full h-20 rounded-[2rem] font-black uppercase tracking-widest text-sm gap-4 shadow-2xl shadow-primary/30 bg-primary hover:bg-primary/90 transition-all hover:scale-[1.02] active:scale-95"
               onClick={handlePrintReport}
               disabled={todayTipsData.orders.length === 0}
             >
                <Printer className="h-6 w-6" /> Gerar PDF de Fechamento
             </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Relatório Impresso Otimizado */}
      <div id="waiter-report-print" className="hidden print:block fixed inset-0 bg-white text-black p-10 font-mono text-sm">
        <div className="text-center border-b-4 border-black pb-8 mb-8">
          <h1 className="text-4xl font-black uppercase tracking-tighter mb-2">{company?.name || 'MesaDireta'}</h1>
          <p className="text-base font-bold uppercase tracking-[0.3em] opacity-80">Extrato de Turno • Atendente</p>
          <div className="mt-8 grid grid-cols-2 gap-8 text-xs font-bold uppercase border-t border-black/10 pt-4">
             <p className="text-left">Responsável: {profile?.name}</p>
             <p className="text-right">Data: {formatDate(Date.now())}</p>
          </div>
        </div>

        <div className="mb-10 p-8 border-4 border-black bg-gray-50 flex justify-between items-center">
           <div className="text-center">
             <p className="text-[9px] font-black uppercase opacity-60 mb-1">Faturamento Bruto</p>
             <p className="text-3xl font-black">{fmt(todayTipsData.orders.reduce((acc, o) => acc + o.total, 0))}</p>
           </div>
           <div className="h-12 w-px bg-black/20" />
           <div className="text-center">
             <p className="text-[9px] font-black uppercase opacity-60 mb-1">Mesa Atendidas</p>
             <p className="text-3xl font-black">{todayTipsData.orders.length}</p>
           </div>
           <div className="h-12 w-px bg-black/20" />
           <div className="text-center">
             <p className="text-[9px] font-black uppercase opacity-60 mb-1">Total Comissões</p>
             <p className="text-3xl font-black">{fmt(todayTipsData.total)}</p>
           </div>
        </div>

        <table className="w-full text-left mb-10">
           <thead className="border-b-2 border-black">
              <tr className="text-[10px] uppercase font-black">
                 <th className="py-4">Mesa</th>
                 <th className="py-4">Hora</th>
                 <th className="py-4">Cliente</th>
                 <th className="py-4">Pagamento</th>
                 <th className="py-4 text-right">Comissão</th>
              </tr>
           </thead>
           <tbody className="divide-y divide-black/20">
              {todayTipsData.orders.map(order => (
                <tr key={order.id} className="text-[12px] font-bold">
                  <td className="py-4">#{order.tableNumber}</td>
                  <td className="py-4">{formatTime(order.closedAt || order.updatedAt)}</td>
                  <td className="py-4 uppercase truncate max-w-[150px]">{order.clientName || 'Consumidor'}</td>
                  <td className="py-4 uppercase">{order.paymentMethod}</td>
                  <td className="py-4 text-right font-black">{fmt(order.serviceChargePaid || 0)}</td>
                </tr>
              ))}
           </tbody>
        </table>

        <div className="mt-20 border-t-2 border-black pt-10 flex justify-between items-end">
           <div className="text-[9px] uppercase font-bold opacity-60 leading-relaxed">
             <p>Relatório Gerado via MesaDireta v2.0</p>
             <p>Data/Hora: {new Date().toLocaleString('pt-BR')}</p>
           </div>
           <div className="text-center space-y-4">
              <div className="h-px w-64 bg-black"></div>
              <p className="text-xs font-black uppercase tracking-widest">Assinatura do Atendente</p>
           </div>
        </div>
      </div>

      <style jsx global>{`
        @keyframes blob {
          0% { transform: translate(0px, 0px) scale(1); }
          33% { transform: translate(30px, -50px) scale(1.1); }
          66% { transform: translate(-20px, 20px) scale(0.9); }
          100% { transform: translate(0px, 0px) scale(1); }
        }
        .animation-delay-2000 { animation-delay: 2s; }
        .animate-blob { animation: blob 7s infinite; }
        
        @media print {
          @page { margin: 15mm; size: auto; }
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
        }
      `}</style>
    </div>
  );
}

export default function WaiterPage() {
  return <Suspense fallback={<div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary h-12 w-12" /></div>}><WaiterContent /></Suspense>;
}
    