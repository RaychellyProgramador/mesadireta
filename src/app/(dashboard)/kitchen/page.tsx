"use client"

import { useState, useEffect, Suspense, useMemo, use, useRef } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  ChefHat, 
  Loader2, 
  Volume2, 
  VolumeX, 
  Volume1,
  UtensilsCrossed, 
  Printer, 
  History, 
  CheckCircle2,
  Clock,
  ChevronLeft,
  X,
  Play,
  User as UserIcon,
  PackageCheck,
  Zap,
  Timer,
  ShieldAlert,
  RefreshCw
} from "lucide-react";
import { Order, OrderStatus, OrderItem, Company, User as AppUser } from "@/lib/types";
import { useUser, useDoc, useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { doc, updateDoc, query, collection, where, addDoc, limit } from 'firebase/firestore';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";

const formatTime = (ts: number) => 
  new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

const getElapsedTime = (start: number, end: number) => {
  const diff = Math.floor((end - start) / 60000);
  if (diff < 1) return 'Agora';
  return `${diff} min`;
};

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
            As funções de operação (Cozinha e Garçom) foram bloqueadas automaticamente para preservar a integridade do faturamento.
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

function KitchenContent() {
  const searchParams = useSearchParams();
  const { user, loading: loadingAuth } = useUser();
  const auth = useAuth();
  const db = useFirestore();
  const { toast } = useToast();
  
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [volume, setVolume] = useState([80]);
  const [view, setView] = useState<'active' | 'completed'>('active');
  const [loginEmail] = useState(searchParams.get('email') || '');
  const [loginCode, setLoginCode] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [printingOrder, setPrintingOrder] = useState<Order | null>(null);
  const [currentDate, setCurrentDate] = useState('');

  useEffect(() => {
    setCurrentDate(new Date().toLocaleDateString('pt-BR'));
  }, []);

  const userDocRef = useMemo(() => {
    if (!db || !user) return null;
    return doc(db, 'users', user.uid);
  }, [db, user?.uid]);
  
  const { data: profile, loading: loadingProfile } = useDoc<AppUser>(userDocRef);

  const companyRef = useMemo(() => db && profile?.companyId ? doc(db, 'companies', profile.companyId) : null, [db, profile?.companyId]);
  const { data: company, loading: loadingCompany } = useDoc<Company>(companyRef);

  const isExpired = company?.expiresAt ? Date.now() > company.expiresAt : false;

  const ordersQuery = useMemoFirebase(() => {
    if (!db) return null;
    if (profile?.role === 'master') {
      return query(collection(db, 'orders'), limit(100));
    }
    if (!profile?.companyId) return null;
    return query(
      collection(db, 'orders'), 
      where('companyId', '==', profile.companyId)
    );
  }, [db, profile?.companyId, profile?.role]);

  const { data: allOrders, loading: loadingOrders } = useCollection<Order>(ordersQuery);

  const productionOrders = useMemo(() => {
    if (!allOrders) return [];
    return allOrders
      .filter(order => 
        (order.status === 'open' || order.status === 'billing') &&
        order.items.some(item => item.status === 'pending' || item.status === 'preparing')
      )
      .sort((a, b) => a.createdAt - b.createdAt);
  }, [allOrders]);

  const finishedOrders = useMemo(() => {
    if (!allOrders) return [];
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const startTs = startOfDay.getTime();

    return allOrders
      .filter(order => {
        const isToday = (order.updatedAt || 0) >= startTs || (order.createdAt || 0) >= startTs;
        if (!isToday) return false;

        const allItemsReady = order.items.length > 0 && order.items.every(item => 
          item.status === 'ready' || item.status === 'delivered' || item.status === 'cancelled'
        );
        const isClosed = order.status === 'closed';

        return allItemsReady || isClosed;
      })
      .sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));
  }, [allOrders]);

  // Lógica de Som: Toca ao receber novos itens para preparar
  const totalItemsToPrepare = useMemo(() => {
    return productionOrders.reduce((acc, order) => {
      return acc + order.items.filter(i => i.status === 'pending' || i.status === 'preparing').length;
    }, 0);
  }, [productionOrders]);

  const lastItemsCount = useRef(0);
  const isFirstLoad = useRef(true);

  useEffect(() => {
    if (!loadingOrders && totalItemsToPrepare > lastItemsCount.current) {
      // Evita tocar na primeira carga se já houver itens
      if (!isFirstLoad.current && soundEnabled) {
        const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
        audio.volume = volume[0] / 100;
        audio.play().catch(e => console.warn("Áudio bloqueado pelo navegador. Interação necessária."));
      }
      lastItemsCount.current = totalItemsToPrepare;
      isFirstLoad.current = false;
    } else if (!loadingOrders) {
      lastItemsCount.current = totalItemsToPrepare;
      isFirstLoad.current = false;
    }
  }, [totalItemsToPrepare, soundEnabled, volume, loadingOrders]);

  const handleKitchenLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth || !loginEmail) return;
    setIsLoggingIn(true);
    try {
      await signInWithEmailAndPassword(auth, loginEmail, loginCode);
    } catch (error) {
      toast({ variant: "destructive", title: "Código incorreto" });
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleOrderAction = async (order: Order) => {
    if (!db) return;
    
    const hasPending = order.items.some(i => i.status === 'pending');
    const nextStatus: OrderStatus = hasPending ? 'preparing' : 'ready';
    
    const updatedItems = order.items.map(item => {
      if (hasPending) {
        return item.status === 'pending' ? { ...item, status: nextStatus } : item;
      } else {
        return item.status === 'preparing' ? { ...item, status: nextStatus } : item;
      }
    });

    const orderRef = doc(db, 'orders', order.id);
    const now = Date.now();
    
    try {
      await updateDoc(orderRef, { items: updatedItems, updatedAt: now });
      
      if (nextStatus === 'ready') {
        await addDoc(collection(db, 'notifications'), {
          companyId: order.companyId,
          type: 'order_ready',
          targetRole: 'waiter',
          targetUserId: order.waiterId,
          tableNumber: order.tableNumber,
          tableId: order.tableId,
          orderId: order.id,
          message: `✅ Pedido da Mesa ${order.tableNumber} está pronto para entrega!`,
          read: false,
          createdAt: now,
        });
        toast({ title: `Mesa #${order.tableNumber} pronta!` });
      } else {
        toast({ title: `Preparando Mesa #${order.tableNumber}...` });
      }
    } catch (error) {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: orderRef.path,
        operation: 'update',
        requestResourceData: { items: updatedItems }
      }));
    }
  };

  const handlePrint = (order: Order) => {
    setPrintingOrder(order);
    setTimeout(() => {
      window.print();
      setTimeout(() => setPrintingOrder(null), 500);
    }, 250);
  };

  if (loadingAuth || loadingProfile || loadingCompany) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4 relative overflow-hidden">
        <div className="absolute top-0 -left-10 w-96 h-96 bg-primary/10 rounded-full blur-3xl animate-blob" />
        <div className="absolute bottom-0 -right-10 w-96 h-96 bg-accent/10 rounded-full blur-3xl animate-blob animation-delay-2000" />
        
        <Dialog open={true}>
          <DialogContent className="sm:max-w-[400px] rounded-[3rem] border-none bg-card/60 backdrop-blur-2xl shadow-2xl">
            <DialogHeader className="text-center relative">
              <div className="mx-auto mb-6 flex h-24 w-24 items-center justify-center rounded-[2rem] bg-primary shadow-2xl shadow-primary/30 rotate-3">
                <ChefHat className="h-12 w-12 text-primary-foreground -rotate-3" />
              </div>
              <DialogTitle className="text-3xl font-black uppercase font-headline tracking-tighter">Monitor Cozinha</DialogTitle>
              <DialogDescription className="text-xs uppercase font-bold text-muted-foreground tracking-[0.2em] mt-2">Olá {loginEmail}, digite seu código.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleKitchenLogin} className="space-y-6 py-6">
              <Input 
                type="password" 
                placeholder="••••••" 
                maxLength={6} 
                className="text-center text-5xl h-24 font-mono tracking-[0.3em] bg-muted/50 border-none rounded-3xl shadow-inner focus-visible:ring-primary/40" 
                value={loginCode} 
                onChange={e => setLoginCode(e.target.value.replace(/\D/g, ''))} 
                required 
                autoFocus 
              />
              <Button type="submit" className="w-full h-20 rounded-3xl font-black text-2xl uppercase tracking-widest shadow-xl shadow-primary/20 transition-all hover:scale-[1.02] active:scale-95" disabled={isLoggingIn}>
                {isLoggingIn ? <Loader2 className="animate-spin" /> : 'Entrar'}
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
    <div className="p-4 md:p-6 lg:p-10 space-y-10 min-h-screen bg-background relative pb-24 md:pb-10">
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 border-b-2 border-dashed border-muted pb-8">
        <div className="flex items-center gap-6">
          <div className="flex h-16 w-16 items-center justify-center rounded-[1.5rem] bg-primary text-primary-foreground shadow-2xl shadow-primary/20 rotate-3">
            <ChefHat className="h-8 w-8 -rotate-3" />
          </div>
          <div>
            <h1 className="text-3xl font-black md:text-5xl text-primary uppercase font-headline leading-none tracking-tighter">Cozinha</h1>
            <div className="flex items-center gap-3 mt-2">
              <Badge variant="outline" className="px-3 py-1 bg-primary/5 text-primary border-primary/20 font-black text-[10px] uppercase tracking-widest">Painel de Produção</Badge>
              <span className="text-[10px] font-black uppercase text-muted-foreground tracking-widest flex items-center gap-1">
                <Timer className="h-3 w-3" /> {currentDate}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="bg-card/50 backdrop-blur-md p-1.5 rounded-[2rem] flex gap-2 border shadow-lg">
            <Button 
              variant={view === 'active' ? 'default' : 'ghost'} 
              className={cn(
                "rounded-[1.5rem] font-black uppercase text-[10px] h-12 px-8 tracking-widest transition-all",
                view === 'active' ? "shadow-lg shadow-primary/20" : "text-muted-foreground"
              )}
              onClick={() => setView('active')}
            >
              Ativos ({productionOrders.length})
            </Button>
            <Button 
              variant={view === 'completed' ? 'default' : 'ghost'} 
              className={cn(
                "rounded-[1.5rem] font-black uppercase text-[10px] h-12 px-8 tracking-widest transition-all",
                view === 'completed' ? "shadow-lg shadow-primary/20" : "text-muted-foreground"
              )}
              onClick={() => setView('completed')}
            >
              <History className="h-4 w-4 mr-2" /> Histórico ({finishedOrders.length})
            </Button>
          </div>
          
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="icon" className="rounded-2xl h-12 w-12 border-primary/20 bg-card hover:bg-primary/5">
                {!soundEnabled || volume[0] === 0 ? (
                  <VolumeX className="text-destructive h-5 w-5" />
                ) : volume[0] < 50 ? (
                  <Volume1 className="h-5 w-5 text-primary" />
                ) : (
                  <Volume2 className="h-5 w-5 text-primary" />
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-64 p-6 rounded-[2rem] border-none shadow-2xl bg-background/95 backdrop-blur-xl" sideOffset={10}>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Volume do Alerta</p>
                  <span className="text-xs font-black text-primary">{volume[0]}%</span>
                </div>
                <div className="flex items-center gap-4">
                  <button onClick={() => setSoundEnabled(!soundEnabled)} className="shrink-0 transition-all active:scale-90">
                    {soundEnabled && volume[0] > 0 ? (
                      <Volume2 className="h-5 w-5 text-primary" />
                    ) : (
                      <VolumeX className="h-5 w-5 text-destructive" />
                    )}
                  </button>
                  <Slider 
                    value={volume} 
                    onValueChange={setVolume} 
                    max={100} 
                    step={1} 
                    className="flex-1"
                  />
                </div>
                <p className="text-[8px] font-bold text-muted-foreground uppercase text-center opacity-50">Ajuste para ouvir novos pedidos</p>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </header>

      {view === 'active' ? (
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {productionOrders.map(order => {
            const hasPending = order.items.some(i => i.status === 'pending');

            return (
              <Card key={order.id} className="rounded-[3rem] border-none shadow-2xl bg-card overflow-hidden transition-all duration-300 hover:shadow-primary/5 hover:translate-y-[-4px] flex flex-col h-fit group">
                <CardHeader className="flex flex-row items-center justify-between border-b border-dashed bg-muted/10 p-8">
                  <div>
                    <CardTitle className="text-6xl font-black font-headline tracking-tighter group-hover:scale-110 transition-transform origin-left">#{order.tableNumber}</CardTitle>
                    <div className="flex flex-col gap-1.5 mt-3">
                      <div className="flex items-center gap-2">
                        <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                        <span className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">{formatTime(order.createdAt)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <UserIcon className="h-3.5 w-3.5 text-primary" />
                        <span className="text-[10px] font-black uppercase text-primary tracking-widest truncate max-w-[120px]">{order.waiterName || 'Sem Atendente'}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      className="h-12 w-12 rounded-2xl bg-background shadow-inner hover:bg-primary/10 hover:text-primary transition-all active:scale-95" 
                      onClick={() => handlePrint(order)}
                      title="Imprimir Comanda"
                    >
                      <Printer className="h-6 w-6" />
                    </Button>
                    <Badge variant="outline" className="bg-primary/5 text-primary border-primary/20 text-[9px] font-bold py-1">
                      {order.items.length} ITENS
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="divide-y divide-dashed divide-muted px-8 py-6 space-y-4">
                    {order.items.filter(i => i.status === 'pending' || i.status === 'preparing').map(item => (
                      <div key={item.id} className="flex flex-col gap-2 pt-4 first:pt-0 border-none">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex items-start gap-4">
                            <span className="text-4xl font-black text-primary leading-none">{item.quantity}x</span>
                            <p className="font-black text-2xl leading-[1.1] uppercase tracking-tighter flex-1">
                              {item.productName}
                            </p>
                          </div>
                          <div className={cn(
                            "h-3 w-3 rounded-full mt-2 ring-4",
                            item.status === 'preparing' ? 'bg-amber-500 animate-pulse ring-amber-500/20' : 'bg-muted-foreground/30 ring-transparent'
                          )} />
                        </div>
                        {item.observation && (
                          <div className="mt-1 p-3 bg-amber-500/10 rounded-2xl border-l-4 border-amber-500 animate-in slide-in-from-left-2">
                             <p className="text-[11px] font-black text-amber-600 uppercase italic flex items-start gap-2">
                               <Zap className="h-3 w-3 fill-amber-500 shrink-0 mt-0.5" /> 
                               <span className="leading-tight">{item.observation}</span>
                             </p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="p-8 pt-0">
                    <Button 
                      className={cn(
                        "w-full h-20 rounded-[2rem] font-black uppercase text-sm tracking-[0.2em] shadow-2xl transition-all active:scale-95 gap-4",
                        hasPending ? "bg-primary text-primary-foreground shadow-primary/20" : "bg-emerald-500 text-white hover:bg-emerald-600 shadow-emerald-500/20"
                      )}
                      onClick={() => handleOrderAction(order)}
                    >
                      {hasPending ? (
                        <>
                          <Play className="h-6 w-6 fill-current" /> Iniciar Preparo
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-6 w-6" /> Marcar Pronto
                        </>
                      )}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )
          })}
          {productionOrders.length === 0 && !loadingOrders && (
            <div className="col-span-full h-[60vh] flex flex-col items-center justify-center gap-8 opacity-20 text-center px-10">
              <div className="h-40 w-40 rounded-[3rem] bg-muted flex items-center justify-center">
                <UtensilsCrossed className="h-20 w-20" />
              </div>
              <div className="space-y-4">
                <p className="text-5xl font-black uppercase font-headline tracking-tighter">Cozinha em Dia!</p>
                <p className="text-xs font-bold uppercase tracking-[0.4em]">Sintonizando com o salão...</p>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-8 animate-in fade-in duration-500">
           <div className="flex items-center justify-between bg-muted/20 p-8 rounded-[3rem] border-2 border-dashed">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shadow-inner">
                  <History className="h-7 v-7" />
                </div>
                <div>
                  <h2 className="text-2xl font-black uppercase tracking-widest font-headline">Histórico Recente</h2>
                  <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Pedidos finalizados nas últimas 24h</p>
                </div>
              </div>
              <Badge variant="outline" className="h-10 px-6 rounded-xl font-black uppercase text-xs border-primary/20 text-primary bg-primary/5">
                {finishedOrders.length} Concluídos
              </Badge>
           </div>
           
           <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
             {finishedOrders.map(order => (
               <Card key={order.id} className={cn(
                 "rounded-[3rem] border-none bg-card/60 hover:bg-card transition-all shadow-xl overflow-hidden group",
                 order.status === 'closed' && "ring-4 ring-emerald-500/20"
               )}>
                 <CardHeader className="p-8 border-b border-dashed flex flex-row items-center justify-between bg-muted/5">
                   <div className="flex items-center gap-5">
                      <div className="h-16 w-16 rounded-[1.5rem] bg-primary/10 text-primary flex items-center justify-center font-black text-3xl shadow-inner transition-transform group-hover:scale-110">
                        #{order.tableNumber}
                      </div>
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                           <Clock className="h-3 w-3 text-muted-foreground" />
                           <span className="text-[11px] font-black uppercase text-muted-foreground">{formatTime(order.updatedAt || order.createdAt)}</span>
                        </div>
                        <span className="text-[10px] font-black uppercase text-primary/60 tracking-widest truncate max-w-[100px]">{order.waiterName || 'Sem Atendente'}</span>
                      </div>
                   </div>
                   <div className="flex flex-col items-end gap-2">
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      className="h-10 w-10 rounded-xl hover:bg-primary/10 text-primary transition-all active:scale-90"
                      onClick={() => handlePrint(order)}
                      title="Reimprimir Comanda"
                    >
                      <RefreshCw className="h-4 w-4" />
                    </Button>
                    {order.status === 'closed' ? (
                      <Badge variant="default" className="text-[8px] font-black uppercase bg-emerald-500 text-white border-none px-3 py-1 shadow-lg shadow-emerald-500/20">
                        <PackageCheck className="h-3 w-3 mr-1" /> Pago
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[8px] font-black uppercase border-emerald-500/30 text-emerald-500 bg-emerald-500/5 px-3 py-1">
                        Pronto
                      </Badge>
                    )}
                   </div>
                 </CardHeader>
                 <CardContent className="p-8">
                    <div className="space-y-4">
                       <div className="flex items-center justify-between border-b border-dashed pb-2">
                          <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Conteúdo do Pedido</span>
                          <span className="text-[9px] font-bold text-emerald-500 uppercase flex items-center gap-1">
                             <Timer className="h-2 w-2" /> Preparo em {getElapsedTime(order.createdAt, order.updatedAt || order.createdAt)}
                          </span>
                       </div>
                       <ul className="space-y-4">
                        {order.items.map(item => (
                          <li key={item.id} className="flex justify-between items-start text-sm font-bold uppercase group/item">
                            <div className="flex flex-col">
                               <div className="flex items-center gap-2">
                                 <span className="text-primary font-black text-lg">{item.quantity}x</span> 
                                 <span className="text-foreground/80 leading-tight">{item.productName}</span>
                               </div>
                               {item.observation && (
                                 <span className="text-[9px] text-amber-600 italic ml-8 font-black">* {item.observation}</span>
                               )}
                            </div>
                            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 ml-2 mt-1 opacity-40 group-hover/item:opacity-100 transition-opacity" />
                          </li>
                        ))}
                      </ul>
                    </div>
                 </CardContent>
               </Card>
             ))}
             {finishedOrders.length === 0 && !loadingOrders && (
               <div className="col-span-full py-40 text-center opacity-30 border-4 border-dashed rounded-[4rem] bg-muted/5">
                  <UtensilsCrossed className="h-20 w-20 mx-auto mb-6 opacity-20" />
                  <p className="text-xl font-black uppercase tracking-[0.4em] italic">Nenhum registro no histórico</p>
               </div>
             )}
           </div>
        </div>
      )}

      {printingOrder && (
        <div id="kitchen-receipt-print" className="kitchen-print-container">
           <div className="print-thermal-wrapper">
              <div className="thermal-header">
                <p className="thermal-title">COMANDA COZINHA (REIMPRESSÃO)</p>
                <p className="thermal-table-big">#{printingOrder.tableNumber}</p>
                <div className="thermal-divider-heavy"></div>
              </div>
              
              <div className="thermal-info-grid">
                <div className="thermal-row-flex"><span>ESTABELECIMENTO:</span> <strong>{company?.name?.toUpperCase() || 'MESA DIRETA'}</strong></div>
                <div className="thermal-row-flex"><span>ATENDENTE:</span> <strong>{printingOrder.waiterName?.toUpperCase() || '-'}</strong></div>
                <div className="thermal-row-flex"><span>HORA PEDIDO:</span> <strong>{formatTime(printingOrder.createdAt)}</strong></div>
                <div className="thermal-row-flex"><span>REIMPRESSO:</span> <strong>{new Date().toLocaleTimeString('pt-BR')}</strong></div>
              </div>

              <div className="thermal-divider-dots"></div>

              <div className="thermal-items-list">
                {printingOrder.items.map((item) => (
                  <div key={item.id} className="thermal-item-block">
                    <div className="thermal-item-row-big">
                      <span className="thermal-item-qty">{item.quantity}x</span>
                      <span className="thermal-item-name">{item.productName.toUpperCase()}</span>
                    </div>
                    {item.observation && (
                      <div className="thermal-observation">
                        * OBS: {item.observation.toUpperCase()}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="thermal-footer">
                <div className="thermal-divider-heavy"></div>
                <p>MESA DIRETA SMART SYSTEMS</p>
                <p className="thermal-brand">HISTÓRICO GERENCIAL</p>
              </div>
           </div>
        </div>
      )}

      <style jsx global>{`
        @keyframes blob {
          0% { transform: translate(0px, 0px) scale(1); }
          33% { transform: translate(30px, -50px) scale(1.1); }
          66% { transform: translate(-20px, 20px) scale(0.9); }
          100% { transform: translate(0px, 0px) scale(1); }
        }
        .animation-delay-2000 { animation-delay: 2s; }
        .animate-blob { animation: blob 7s infinite; }

        .kitchen-print-container {
          display: none;
        }

        @media print {
          @page { margin: 0; size: 80mm auto; }
          body { background-color: white !important; margin: 0 !important; padding: 0 !important; color: black !important; }
          body * { visibility: hidden !important; }
          .kitchen-print-container, .kitchen-print-container * { visibility: visible !important; display: block !important; }
          .kitchen-print-container { position: absolute !important; top: 0 !important; left: 0 !important; width: 72mm !important; margin: 0 !important; padding: 4mm !important; background: white !important; color: black !important; font-family: 'Courier New', Courier, monospace !important; z-index: 9999 !important; }
          .print-thermal-wrapper { width: 100%; }
          .thermal-header { text-align: center; margin-bottom: 5mm; }
          .thermal-title { font-size: 8px; font-weight: 900; letter-spacing: 0.5mm; }
          .thermal-table-big { font-size: 48px; font-weight: 900; margin: 2mm 0; line-height: 1; border: 1mm solid black; display: inline-block; padding: 2mm 6mm; }
          .thermal-divider-heavy { height: 1.5mm; background: black; width: 100%; margin: 2mm 0; }
          .thermal-divider-dots { border-top: 0.5mm dotted black; margin: 3mm 0; }
          .thermal-row-flex { display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 1mm; }
          .thermal-info-grid { margin-bottom: 4mm; }
          .thermal-item-block { margin-bottom: 4mm; padding-bottom: 2mm; }
          .thermal-item-row-big { display: flex; align-items: flex-start; gap: 2mm; }
          .thermal-item-qty { font-size: 28px; font-weight: 900; min-width: 12mm; }
          .thermal-item-name { font-size: 20px; font-weight: 900; line-height: 1.1; }
          .thermal-observation { font-size: 16px; font-weight: 900; margin-top: 2mm; padding: 2mm; background: #eee; border: 0.5mm solid black; }
          .thermal-footer { text-align: center; font-size: 9px; font-weight: 900; margin-top: 8mm; }
          .thermal-brand { font-size: 8px; opacity: 0.5; margin-top: 1mm; }
        }
      `}</style>
    </div>
  );
}

export default function KitchenPage(props: { params: Promise<any>, searchParams: Promise<any> }) {
  use(props.params);
  use(props.searchParams);
  return <Suspense fallback={<div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>}><KitchenContent /></Suspense>;
}
