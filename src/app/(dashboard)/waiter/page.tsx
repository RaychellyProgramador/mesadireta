"use client"

import { useState, useEffect, Suspense, useMemo, use } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  Loader2, 
  Utensils, 
  Table as TableIcon,
  User as UserIcon,
  Coins,
  Printer,
  ChevronRight,
  Clock,
  History,
  Search,
  Filter,
  CheckCircle2,
  BellRing,
  ShieldAlert,
  Timer,
  Lock,
  Eraser,
  Sparkles,
  SearchX
} from "lucide-react";
import { Table, User as AppUser, Notification, Company, Order } from "@/lib/types";
import { useUser, useDoc, useFirestore, useAuth, useCollection, useMemoFirebase } from '@/firebase';
import { doc, collection, query, where, orderBy, updateDoc, limit } from 'firebase/firestore';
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

function ExpiredLicenseView({ companyName }: { companyName: string }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[80vh] p-8 text-center space-y-8 animate-in fade-in duration-700">
      <div className="relative">
        <div className="absolute -inset-4 bg-destructive/20 rounded-full blur-2xl animate-pulse" />
        <div className="relative h-32 w-32 rounded-[2.5rem] bg-destructive text-white flex items-center justify-center shadow-2xl rotate-3">
          <ShieldAlert className="h-16 w-16 -rotate-3" />
        </div>
      </div>
      
      <div className="max-w-md space-y-4">
        <h1 className="text-4xl font-black uppercase font-headline tracking-tighter">Acesso Suspenso</h1>
        <p className="text-lg font-bold text-muted-foreground uppercase tracking-tight">
          A licença da empresa <span className="text-foreground">{companyName}</span> expirou ou atingiu o limite de dias contratados.
        </p>
        <div className="p-6 bg-destructive/5 rounded-3xl border-2 border-dashed border-destructive/20">
          <p className="text-xs font-black uppercase text-destructive tracking-widest leading-relaxed">
            As funções de operação (Garçom e Cozinha) foram bloqueadas automaticamente para preservar a integridade do faturamento.
          </p>
        </div>
      </div>
      
      <div className="space-y-4">
        <p className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">O que fazer agora?</p>
        <p className="text-sm font-medium">Contate o administrador do sistema para renovar seu plano.</p>
        <Button variant="outline" className="h-14 rounded-2xl border-2 font-black uppercase text-[10px] tracking-widest px-8" onClick={() => window.location.reload()}>
          Tentar Novamente
        </Button>
      </div>
    </div>
  );
}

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
  const [statusFilter, setStatusFilter] = useState<'all' | 'available' | 'occupied' | 'billing' | 'cleaning'>('all');
  const [nowTs, setNowTs] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowTs(Date.now()), 10000);
    return () => clearInterval(timer);
  }, []);

  const userDocRef = useMemo(() => {
    if (!db || !user) return null;
    return doc(db, 'users', user.uid);
  }, [db, user?.uid]);
  
  const { data: profile, loading: loadingProfile } = useDoc<AppUser>(userDocRef);

  const companyRef = useMemo(() => db && profile?.companyId ? doc(db, 'companies', profile.companyId) : null, [db, profile?.companyId]);
  const { data: company, loading: loadingCompany } = useDoc<Company>(companyRef);

  const isExpired = company?.expiresAt ? Date.now() > company.expiresAt : false;

  const tablesQuery = useMemoFirebase(() => {
    if (!db) return null;
    if (profile?.role === 'master') {
      return query(collection(db, 'tables'), limit(100));
    }
    if (!profile?.companyId) return null;
    return query(
      collection(db, 'tables'), 
      where('companyId', '==', profile.companyId)
    );
  }, [db, profile?.companyId, profile?.role]);

  const { data: allTables, loading: loadingTables } = useCollection<Table>(tablesQuery);

  const tipsQuery = useMemoFirebase(() => {
    if (!db || !user?.uid) return null;
    if (profile?.role === 'master') return query(collection(db, 'orders'), where('status', '==', 'closed'), limit(50));
    if (!profile?.companyId) return null;
    return query(
      collection(db, 'orders'),
      where('companyId', '==', profile.companyId),
      where('waiterId', '==', user.uid),
      where('status', '==', 'closed')
    );
  }, [db, user?.uid, profile?.companyId, profile?.role]);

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

  const filteredTables = useMemo(() => {
    if (!allTables) return [];
    const max = company?.settings?.maxTables || 1000;
    
    // 1. Deduplicação por número de mesa (mostra apenas um registro por número)
    const uniqueTablesMap = new Map<number, Table>();
    
    allTables.forEach(t => {
      // Prioriza mesas que já estão com o ID no formato correto se houver colisão
      const isStandardId = t.id === `${t.companyId}_table_${t.number}`;
      if (!uniqueTablesMap.has(t.number) || isStandardId) {
        uniqueTablesMap.set(t.number, t);
      }
    });

    const uniqueTablesList = Array.from(uniqueTablesMap.values());

    // 2. Filtros de busca, status e limite de mesas da empresa
    return uniqueTablesList
      .filter(t => {
        const matchesSearch = searchTerm === '' || t.number.toString().includes(searchTerm);
        const matchesStatus = statusFilter === 'all' || t.status === statusFilter;
        const withinLimit = t.number <= max;
        return matchesSearch && matchesStatus && withinLimit;
      })
      .sort((a, b) => a.number - b.number);
  }, [allTables, searchTerm, statusFilter, company?.settings?.maxTables]);

  const waiterNotifsQuery = useMemoFirebase(() => {
    if (!db || !profile?.role) return null;
    
    const baseQuery = collection(db, 'notifications');
    if (profile.role === 'master') {
      return query(baseQuery, where('read', '==', false), orderBy('createdAt', 'desc'), limit(20));
    }
    
    if (!profile.companyId || !user?.uid) return null;
    return query(
      baseQuery,
      where('companyId', '==', profile.companyId),
      where('targetRole', '==', 'waiter'),
      where('targetUserId', '==', user.uid),
      where('read', '==', false),
      orderBy('createdAt', 'desc')
    );
  }, [db, profile?.companyId, profile?.role, user?.uid]);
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

  const markNotifRead = async (notifId: string) => {
    if (!db) return;
    try {
      await updateDoc(doc(db, 'notifications', notifId), { read: true });
    } catch (e) {}
  };

  const handleTableSelection = (table: Table) => {
    if (table.status === 'cleaning') {
      toast({
        title: "Mesa em Limpeza",
        description: "Aguarde a finalização da higienização para novos clientes."
      });
      return;
    }

    if ((table.status === 'occupied' || table.status === 'billing') && table.waiterId && table.waiterId !== user?.uid && profile?.role !== 'admin' && profile?.role !== 'master') {
      toast({
        variant: "destructive",
        title: "Mesa Bloqueada",
        description: `Esta mesa já está em atendimento por ${table.waiterName || 'outro garçom'}.`
      });
      return;
    }

    router.push(`/waiter/table/${table.number}`);
  };

  if (loadingAuth || loadingProfile || (user && (loadingCompany || loadingTables))) {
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
              <Input type="password" placeholder="••••••" maxLength={6} className="text-center text-5xl h-24 font-mono tracking-[0.3em] bg-muted/50 border-none rounded-3xl shadow-inner focus-visible:ring-primary" value={loginCode} onChange={e => setLoginCode(e.target.value.replace(/\D/g, ''))} required autoFocus />
              <Button type="submit" className="w-full h-20 rounded-3xl font-black text-2xl uppercase tracking-widest shadow-xl shadow-primary/20 transition-all hover:scale-105 active:scale-95" disabled={isLoggingIn}>
                {isLoggingIn ? <Loader2 className="animate-spin" /> : 'Entrar Agora'}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  if (isExpired && profile?.role !== 'master' && profile?.role !== 'admin') {
    return <ExpiredLicenseView companyName={company?.name || 'sua empresa'} />;
  }

  return (
    <div className="p-4 md:p-6 lg:p-10 space-y-8 bg-background min-h-screen pb-24 md:pb-10">
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <Badge className="bg-primary/10 text-primary border-primary/20 hover:bg-primary/20 font-black text-[10px] uppercase tracking-[0.1em]">Shift Online</Badge>
            <span className="text-[10px] font-black uppercase text-muted-foreground tracking-widest flex items-center gap-1">
              <Clock className="h-3 w-3" /> {formatTime(nowTs)}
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
             <p className="text-[10px] font-black uppercase text-emerald-600 tracking-[0.2em] mb-1">Ganhos do Turno</p>
             <div className="flex items-baseline gap-1">
                <span className="text-4xl font-black text-emerald-700 tracking-tighter leading-none">{fmt(todayTipsData.total)}</span>
                <ChevronRight className="h-5 w-5 text-emerald-400 group-hover:translate-x-1 transition-transform" />
             </div>
           </div>
        </Card>
      </header>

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
            { id: 'all', label: 'Todas' },
            { id: 'available', label: 'Livre' },
            { id: 'occupied', label: 'Ocupada' },
            { id: 'billing', label: 'Conta' },
            { id: 'cleaning', label: 'Limpeza' }
          ].map(f => (
            <button
              key={f.id}
              onClick={() => setStatusFilter(f.id as any)}
              className={cn(
                "px-6 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest whitespace-nowrap transition-all border-2",
                statusFilter === f.id ? "bg-primary text-primary-foreground border-primary shadow-lg shadow-primary/10" : "bg-card border-transparent text-muted-foreground hover:bg-muted"
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {filteredTables.length === 0 ? (
        <div className="flex h-[40vh] flex-col items-center justify-center text-center p-6 gap-6 border-4 border-dashed rounded-[4rem] bg-muted/5 opacity-40">
          <SearchX className="h-24 w-24 text-muted-foreground" />
          <h2 className="text-2xl font-black uppercase font-headline tracking-tighter">Nenhuma mesa encontrada</h2>
          <Button variant="ghost" className="uppercase font-black text-[10px] tracking-widest" onClick={() => { setStatusFilter('all'); setSearchTerm(''); }}>Limpar Filtros</Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8 gap-5">
          {filteredTables.map(table => {
            const isReady = waiterNotifs?.some(n => n.tableNumber === table.number);
            const isOccupied = table.status === 'occupied';
            const isBilling = table.status === 'billing';
            const isCleaning = table.status === 'cleaning';
            const isOtherWaiter = (isOccupied || isBilling) && table.waiterId && table.waiterId !== user?.uid;
            
            return (
              <Card
                key={table.id}
                className={cn(
                  "relative cursor-pointer rounded-[3rem] transition-all duration-300 active:scale-90 border-4 min-h-[160px] flex flex-col items-center justify-center shadow-xl group", 
                  table.status === 'available' ? "border-transparent bg-card/40 hover:border-primary/20 shadow-none" : 
                  isBilling ? "border-amber-500 bg-amber-500 text-white animate-pulse shadow-amber-500/30" : 
                  isCleaning ? "border-transparent bg-muted/40 opacity-70 grayscale" :
                  "border-primary bg-primary text-primary-foreground shadow-primary/40 scale-[1.02]"
                )}
                onClick={() => handleTableSelection(table)}
              >
                <CardContent className="flex flex-col items-center justify-center gap-3 p-6 text-center">
                  <span className="text-5xl font-black font-headline tracking-tighter group-hover:scale-110 transition-transform">#{table.number}</span>
                  <Badge 
                    variant={table.status === 'available' ? 'outline' : 'default'} 
                    className={cn(
                      "text-[10px] px-4 py-1 uppercase font-black tracking-widest border-none shadow-sm",
                      table.status === 'available' ? "bg-muted/80 text-muted-foreground" : 
                      isCleaning ? "bg-muted-foreground/20 text-muted-foreground" :
                      "bg-white text-foreground"
                    )}
                  >
                    {table.status === 'available' ? 'LIVRE' : isBilling ? 'CONTA' : isCleaning ? 'LIMPEZA' : 'OCUPADA'}
                  </Badge>
                  
                  {isCleaning && (
                    <Eraser className="h-5 w-5 text-muted-foreground mt-2 animate-bounce" />
                  )}

                  {isOtherWaiter && (
                    <div className="absolute inset-0 bg-black/10 rounded-[2.5rem] flex flex-col items-center justify-center backdrop-blur-[1px] opacity-0 group-hover:opacity-100 transition-opacity">
                      <Lock className="h-8 w-8 text-white/80" />
                      <p className="text-[8px] font-black uppercase text-white mt-2 px-4 leading-tight">{table.waiterName || 'Outro Garçom'}</p>
                    </div>
                  )}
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

      <style jsx global>{`
        @keyframes blob {
          0% { transform: translate(0px, 0px) scale(1); }
          33% { transform: translate(30px, -50px) scale(1.1); }
          66% { transform: translate(-20px, 20px) scale(0.9); }
          100% { transform: translate(0px, 0px) scale(1); }
        }
        .animate-blob { animation: blob 7s infinite; }
        .animation-delay-2000 { animation-delay: 2s; }
      `}</style>

      <Dialog open={showTipsDialog} onOpenChange={setShowTipsDialog}>
        <DialogContent className="sm:max-w-2xl rounded-[3rem] p-0 overflow-hidden border-none shadow-2xl bg-background max-h-[90vh] flex flex-col">
          <DialogHeader className="p-10 pb-6 bg-emerald-500/10 border-b-2 border-emerald-500/20">
             <div className="flex items-center gap-6 mb-2">
                <div className="h-16 w-16 rounded-3xl bg-emerald-500 text-white flex items-center justify-center shadow-xl rotate-3"><History className="h-8 w-8 -rotate-3" /></div>
                <div>
                  <DialogTitle className="text-4xl font-black uppercase font-headline tracking-tighter leading-none">Minha <span className="text-emerald-600">Performance</span></DialogTitle>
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
          </div>

          <div className="p-10 border-t bg-muted/10">
             <Button 
               className="w-full h-20 rounded-[2rem] font-black uppercase tracking-widest text-sm gap-4 shadow-2xl shadow-primary/30 bg-primary hover:bg-primary/90 transition-all"
               onClick={() => window.print()}
               disabled={todayTipsData.orders.length === 0}
             >
                <Printer className="h-6 w-6" /> Gerar PDF de Fechamento
             </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function WaiterPage(props: { params: Promise<any>, searchParams: Promise<any> }) {
  use(props.params);
  use(props.searchParams);
  
  return <Suspense fallback={<div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary h-12 w-12" /></div>}><WaiterContent /></Suspense>;
}
