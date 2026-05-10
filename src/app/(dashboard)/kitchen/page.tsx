
"use client"

import { useState, useEffect, Suspense, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  ChefHat, 
  Loader2, 
  Volume2, 
  VolumeX, 
  UtensilsCrossed, 
  Printer, 
  History, 
  CheckCircle2,
  Clock,
  ChevronLeft,
  X,
  Play,
  User as UserIcon,
  PackageCheck
} from "lucide-react";
import { Order, User as AppUser, OrderStatus, OrderItem } from "@/lib/types";
import { useUser, useDoc, useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { doc, updateDoc, query, collection, where, addDoc, orderBy, limit, writeBatch } from 'firebase/firestore';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { ScrollArea } from '@/components/ui/scroll-area';

// Helper de formatação de hora
const formatTime = (ts: number) => 
  new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

function KitchenContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: loadingAuth } = useUser();
  const auth = useAuth();
  const db = useFirestore();
  const { toast } = useToast();
  
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [view, setView] = useState<'active' | 'completed'>('active');
  const [loginEmail] = useState(searchParams.get('email') || '');
  const [loginCode, setLoginCode] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [printingOrder, setPrintingOrder] = useState<Order | null>(null);

  const userDocRef = useMemo(() => {
    if (!db || !user) return null;
    return doc(db, 'users', user.uid);
  }, [db, user?.uid]);
  
  const { data: profile, loading: loadingProfile } = useDoc<AppUser>(userDocRef);

  // Consulta Geral de Pedidos
  const ordersQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(
      collection(db, 'orders'), 
      where('companyId', '==', profile.companyId)
    );
  }, [db, profile?.companyId]);

  const { data: allOrders, loading: loadingOrders } = useCollection<Order>(ordersQuery);

  // Filtra e ordena ordens de produção (Ativos)
  const productionOrders = useMemo(() => {
    if (!allOrders) return [];
    return allOrders
      .filter(order => 
        (order.status === 'open' || order.status === 'billing') &&
        order.items.some(item => item.status === 'pending' || item.status === 'preparing')
      )
      .sort((a, b) => a.createdAt - b.createdAt);
  }, [allOrders]);

  // Filtra e ordena ordens concluídas do dia (Histórico)
  const finishedOrders = useMemo(() => {
    if (!allOrders) return [];
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const startTs = startOfDay.getTime();

    return allOrders
      .filter(order => {
        // Pedidos de hoje ou que foram atualizados hoje
        const isToday = (order.updatedAt || 0) >= startTs || (order.createdAt || 0) >= startTs;
        if (!isToday) return false;

        // É concluído para a cozinha se:
        // 1. Todos os itens estão prontos ou entregues (ou cancelados)
        // 2. Ou o pedido já foi fechado pelo caixa
        const allItemsReady = order.items.length > 0 && order.items.every(item => 
          item.status === 'ready' || item.status === 'delivered' || item.status === 'cancelled'
        );
        const isClosed = order.status === 'closed';

        return allItemsReady || isClosed;
      })
      .sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));
  }, [allOrders]);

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

  if (loadingAuth || loadingProfile) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Dialog open={true}>
          <DialogContent className="sm:max-w-[400px] rounded-3xl">
            <DialogHeader className="text-center relative">
              <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-3xl bg-primary shadow-xl"><ChefHat className="h-12 w-12 text-primary-foreground" /></div>
              <DialogTitle className="text-2xl font-black uppercase font-headline">Monitor da Cozinha</DialogTitle>
              <DialogDescription className="text-xs uppercase font-bold text-muted-foreground">Digite seu código para entrar no turno.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleKitchenLogin} className="space-y-6 py-4">
              <Input type="password" placeholder="000000" maxLength={6} className="text-center text-4xl h-20 font-mono tracking-widest bg-muted/50 border-none rounded-2xl" value={loginCode} onChange={e => setLoginCode(e.target.value.replace(/\D/g, ''))} required autoFocus />
              <Button type="submit" className="w-full h-16 rounded-2xl font-black text-xl shadow-lg shadow-primary/20" disabled={isLoggingIn}>ENTRAR</Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 lg:p-8 space-y-8 min-h-screen bg-background">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-6 border-dashed">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/20">
            <ChefHat className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-black md:text-3xl text-primary uppercase font-headline leading-none">Cozinha</h1>
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Gestão por Comanda</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="bg-muted/30 p-1 rounded-2xl flex gap-1 border">
            <Button 
              variant={view === 'active' ? 'default' : 'ghost'} 
              className="rounded-xl font-bold uppercase text-[10px] h-10 px-6"
              onClick={() => setView('active')}
            >
              Ativos ({productionOrders.length})
            </Button>
            <Button 
              variant={view === 'completed' ? 'default' : 'ghost'} 
              className="rounded-xl font-bold uppercase text-[10px] h-10 px-6"
              onClick={() => setView('completed')}
            >
              <History className="h-4 w-4 mr-2" /> Concluídos ({finishedOrders.length})
            </Button>
          </div>
          <Button variant="outline" size="icon" className="rounded-xl h-11 w-11 border-primary/20" onClick={() => setSoundEnabled(!soundEnabled)}>
            {soundEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="text-destructive h-5 w-5" />}
          </Button>
        </div>
      </header>

      {view === 'active' ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {productionOrders.map(order => {
            const hasPending = order.items.some(i => i.status === 'pending');

            return (
              <Card key={order.id} className="rounded-[2rem] border-2 border-primary/10 shadow-xl bg-card overflow-hidden transition-all duration-300 hover:border-primary/30 flex flex-col h-fit">
                <CardHeader className="flex flex-row items-center justify-between border-b border-dashed bg-muted/20 p-6">
                  <div>
                    <CardTitle className="text-3xl font-black font-headline tracking-tighter">#{order.tableNumber}</CardTitle>
                    <div className="flex flex-col gap-1 mt-1">
                      <div className="flex items-center gap-1.5">
                        <Clock className="h-3 w-3 text-muted-foreground" />
                        <span className="text-[10px] font-black uppercase text-muted-foreground">{formatTime(order.createdAt)}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <UserIcon className="h-3 w-3 text-primary" />
                        <span className="text-[10px] font-black uppercase text-primary">{order.waiterName || 'Sem Atendente'}</span>
                      </div>
                    </div>
                  </div>
                  <Button variant="ghost" size="icon" className="h-10 w-10 rounded-xl hover:bg-primary/10 hover:text-primary" onClick={() => handlePrint(order)}>
                    <Printer className="h-5 w-5" />
                  </Button>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="divide-y divide-dashed px-6 py-4 space-y-3">
                    {order.items.filter(i => i.status === 'pending' || i.status === 'preparing').map(item => (
                      <div key={item.id} className="flex flex-col gap-1">
                        <div className="flex items-start justify-between gap-4">
                          <p className="font-black text-lg leading-tight uppercase">
                            <span className="text-primary mr-2">{item.quantity}x</span>
                            {item.productName}
                          </p>
                          <div className={cn(
                            "h-2 w-2 rounded-full mt-2",
                            item.status === 'preparing' ? 'bg-amber-500 animate-pulse' : 'bg-muted-foreground'
                          )} />
                        </div>
                        {item.observation && (
                          <p className="text-[10px] font-bold text-amber-600 uppercase italic">
                            {item.observation}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="p-6 pt-0">
                    <Button 
                      className={cn(
                        "w-full h-16 rounded-2xl font-black uppercase text-sm tracking-widest shadow-xl transition-all active:scale-95 gap-3",
                        hasPending ? "bg-primary text-primary-foreground shadow-primary/20" : "bg-emerald-500 text-white hover:bg-emerald-600 shadow-emerald-500/20"
                      )}
                      onClick={() => handleOrderAction(order)}
                    >
                      {hasPending ? (
                        <>
                          <Play className="h-5 w-5" /> Iniciar Preparo
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-5 w-5" /> Marcar Tudo Pronto
                        </>
                      )}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )
          })}
          {productionOrders.length === 0 && !loadingOrders && (
            <div className="col-span-full h-[60vh] flex flex-col items-center justify-center gap-6 opacity-20">
              <UtensilsCrossed className="h-32 w-32" />
              <div className="text-center">
                <p className="text-3xl font-black uppercase font-headline tracking-tighter">Cozinha Limpa!</p>
                <p className="text-xs font-bold uppercase tracking-[0.3em] mt-2">Aguardando novos pedidos...</p>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6 animate-in fade-in duration-500">
           <div className="flex items-center gap-2 mb-4">
              <History className="h-5 w-5 text-primary" />
              <h2 className="text-lg font-black uppercase tracking-tight font-headline">Histórico de Hoje</h2>
           </div>
           
           <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
             {finishedOrders.map(order => (
               <Card key={order.id} className={cn(
                 "rounded-2xl border-none bg-muted/20 opacity-90 hover:opacity-100 transition-opacity",
                 order.status === 'closed' && "bg-emerald-500/5"
               )}>
                 <CardHeader className="p-4 border-b flex flex-row items-center justify-between">
                   <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-black text-sm">#{order.tableNumber}</div>
                      <div className="flex flex-col">
                        <span className="text-[10px] font-black uppercase text-muted-foreground">{formatTime(order.updatedAt || order.createdAt)}</span>
                        <span className="text-[10px] font-black uppercase text-primary/70">{order.waiterName || 'Sem Atendente'}</span>
                      </div>
                   </div>
                   <div className="flex items-center gap-2">
                    {order.status === 'closed' && (
                      <Badge variant="default" className="text-[8px] font-black uppercase bg-emerald-500 text-white border-none">
                        <PackageCheck className="h-2.5 w-2.5 mr-1" /> Entregue
                      </Badge>
                    )}
                    <Badge variant="outline" className="text-[8px] font-black uppercase border-primary/30 text-primary bg-primary/5">
                      Pronto
                    </Badge>
                   </div>
                 </CardHeader>
                 <CardContent className="p-4">
                    <ul className="space-y-2">
                      {order.items.map(item => (
                        <li key={item.id} className="flex justify-between items-center text-[11px] font-bold uppercase">
                          <span className="text-muted-foreground leading-tight">
                            <span className="text-primary font-black mr-1">{item.quantity}x</span> {item.productName}
                          </span>
                          <CheckCircle2 className="h-3 w-3 text-emerald-500 shrink-0 ml-2" />
                        </li>
                      ))}
                    </ul>
                 </CardContent>
               </Card>
             ))}
             {finishedOrders.length === 0 && !loadingOrders && (
               <div className="col-span-full py-20 text-center opacity-30 border-2 border-dashed rounded-[3rem]">
                  <p className="text-xs font-black uppercase tracking-widest italic">Nenhum pedido concluído hoje.</p>
               </div>
             )}
           </div>
        </div>
      )}

      {/* Recibo de Impressão de Cozinha */}
      {printingOrder && (
        <div id="kitchen-receipt-print" className="kitchen-print-container">
           <div className="p-2 font-mono text-black bg-white">
              <div className="text-center border-b-2 border-black pb-2 mb-2">
                <p className="text-[10px] font-bold uppercase tracking-widest opacity-70">Comanda Cozinha</p>
                <p className="text-6xl font-black leading-none my-1">#{printingOrder.tableNumber}</p>
                <div className="h-1 bg-black w-full my-1"></div>
              </div>
              
              <div className="grid grid-cols-2 gap-2 text-[9px] font-bold uppercase mb-3 border-b border-black pb-2">
                <div className="flex flex-col">
                  <span className="opacity-60 text-[7px]">Garçom</span>
                  <span className="truncate">{printingOrder.waiterName || '-'}</span>
                </div>
                <div className="flex flex-col items-end">
                  <span className="opacity-60 text-[7px]">Hora Pedido</span>
                  <span>{formatTime(printingOrder.createdAt)}</span>
                </div>
              </div>

              <div className="space-y-4">
                {printingOrder.items.map((item, idx) => (
                  <div key={item.id} className={cn("pb-3", idx !== printingOrder.items.length - 1 && "border-b border-dashed border-black/30")}>
                    <div className="flex items-start gap-3">
                      <span className="text-4xl font-black leading-none">{item.quantity}x</span>
                      <span className="text-2xl font-black uppercase leading-tight flex-1">{item.productName}</span>
                    </div>
                    {item.observation && (
                      <div className="mt-1 ml-1 pl-2 border-l-4 border-black italic">
                        <span className="text-xs font-black uppercase">Obs: </span>
                        <span className="text-sm font-bold uppercase">{item.observation}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="text-center border-t-2 border-black pt-2 mt-4">
                <p className="text-[8px] font-black uppercase tracking-[0.2em] opacity-50">--- Mesa Direta ---</p>
              </div>
           </div>
        </div>
      )}

      <style jsx global>{`
        .kitchen-print-container {
          display: none;
        }

        @media print {
          @page { margin: 0; size: auto; }
          body { background-color: white !important; margin: 0 !important; padding: 0 !important; color: black !important; }
          body * { visibility: hidden !important; }
          .kitchen-print-container, .kitchen-print-container * { 
            visibility: visible !important; 
            display: block !important;
          }
          .kitchen-print-container { 
            position: fixed !important; 
            top: 0 !important; 
            left: 0 !important; 
            width: 72mm !important; 
            margin: 0 !important; 
            padding: 2mm !important; 
            border: none !important; 
            background: white !important; 
            color: black !important; 
            font-family: 'Courier New', Courier, monospace !important;
            z-index: 9999 !important;
          }
          .text-6xl { font-size: 48px !important; }
          .text-4xl { font-size: 32px !important; }
          .text-2xl { font-size: 20px !important; }
          .text-sm { font-size: 14px !important; }
          .text-xs { font-size: 12px !important; }
        }
      `}</style>
    </div>
  );
}

export default function KitchenPage() {
  return <Suspense fallback={<div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>}><KitchenContent /></Suspense>;
}
