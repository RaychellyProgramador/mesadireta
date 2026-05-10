
"use client"

import { useState, useEffect, useRef, Suspense, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  ChefHat, 
  Volume2, 
  VolumeX,
  X,
  UtensilsCrossed,
  Loader2,
  Clock,
  User
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Order, User as AppUser } from "@/lib/types";
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { doc, updateDoc, query, collection, where } from 'firebase/firestore';
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { useToast } from '@/hooks/use-toast';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function KitchenContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: loadingAuth } = useUser();
  const auth = useAuth();
  const db = useFirestore();
  const { toast } = useToast();

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [loginEmail] = useState(searchParams.get('email') || '');
  const [loginName] = useState(searchParams.get('name') || '');
  const [loginCode, setLoginCode] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [currentTime, setCurrentTime] = useState<number | null>(null);
  
  const lastOrderCount = useRef(0);

  useEffect(() => {
    setCurrentTime(Date.now());
    const interval = setInterval(() => setCurrentTime(Date.now()), 60000);
    return () => clearInterval(interval);
  }, []);

  const userDocRef = useMemo(() => {
    if (!db || !user) return null;
    return doc(db, 'users', user.uid);
  }, [db, user?.uid]);
  
  const { data: profile, loading: loadingProfile } = useDoc<AppUser>(userDocRef);

  // Consulta pedidos abertos da empresa
  const kitchenOrdersQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(
      collection(db, 'orders'),
      where('companyId', '==', profile.companyId),
      where('status', 'in', ['open', 'billing'])
    );
  }, [db, profile?.companyId]);

  const { data: orders, loading: loadingOrders } = useCollection<Order>(kitchenOrdersQuery);

  // Filtra e ordena em memória (Pedidos antigos primeiro)
  const productionOrders = useMemo(() => {
    if (!orders) return [];
    return orders
      .filter(order => 
        order.items.some(item => item.status === 'pending' || item.status === 'preparing')
      )
      .map(order => ({
        ...order,
        items: order.items.filter(item => item.status === 'pending' || item.status === 'preparing')
      }))
      .sort((a, b) => a.createdAt - b.createdAt);
  }, [orders]);

  useEffect(() => {
    if (productionOrders.length > lastOrderCount.current) {
      if (soundEnabled && lastOrderCount.current !== 0) {
        playNotificationSound();
      }
      lastOrderCount.current = productionOrders.length;
    } else {
      lastOrderCount.current = productionOrders.length;
    }
  }, [productionOrders, soundEnabled]);

  const playNotificationSound = () => {
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const oscillator = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(880, audioCtx.currentTime); 
      oscillator.connect(gainNode);
      gainNode.connect(audioCtx.destination);
      gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
      oscillator.start();
      oscillator.stop(audioCtx.currentTime + 0.3);
    } catch (e) {}
  };

  const handleKitchenLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth || !loginEmail) {
      toast({ variant: "destructive", title: "E-mail de identificação ausente" });
      return;
    }
    setIsLoggingIn(true);
    try {
      await signInWithEmailAndPassword(auth, loginEmail, loginCode);
      toast({ title: "Produção Liberada" });
    } catch (error: any) {
      toast({ variant: "destructive", title: "Código de acesso incorreto" });
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    if (auth) {
      await signOut(auth);
      router.push('/login');
    }
  };

  const handleStatusChange = (orderId: string, itemId: string, nextStatus: any) => {
    if (!db || !orders) return;
    const order = orders.find(o => o.id === orderId);
    if (!order) return;
    const updatedItems = order.items.map(item => item.id === itemId ? { ...item, status: nextStatus } : item);
    const orderRef = doc(db, 'orders', orderId);
    updateDoc(orderRef, { items: updatedItems, updatedAt: Date.now() })
      .catch((error) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: orderRef.path,
          operation: 'update',
          requestResourceData: { items: updatedItems }
        }));
      });
  };

  if (loadingAuth || loadingProfile) {
    return (
      <div className="flex h-screen w-full flex-col items-center justify-center gap-4 bg-background">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
        <p className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">Sincronizando Cozinha...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Dialog open={true}>
          <DialogContent className="sm:max-w-[400px]" onPointerDownOutside={() => router.push('/login')}>
            <DialogHeader className="text-center relative">
              <Button variant="ghost" size="icon" className="absolute right-0 top-0" onClick={() => router.push('/login')}>
                <X className="h-4 w-4" />
              </Button>
              <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-3xl bg-primary shadow-xl shadow-primary/20">
                <ChefHat className="h-12 w-12 text-primary-foreground" />
              </div>
              <DialogTitle className="text-2xl font-black uppercase tracking-tight">Monitor da Cozinha</DialogTitle>
              <DialogDescription className="font-medium">
                Olá {loginName || 'integrante'}, digite seu código.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleKitchenLogin} className="space-y-6 py-4">
              <Input 
                type="password" 
                placeholder="000000"
                maxLength={6}
                className="text-center text-4xl h-20 font-mono tracking-[0.3em] bg-muted/50 border-2"
                value={loginCode}
                onChange={e => setLoginCode(e.target.value.replace(/\D/g, ''))}
                autoFocus
                required
              />
              <Button type="submit" className="w-full h-16 font-black text-lg uppercase tracking-widest shadow-lg" disabled={isLoggingIn}>
                {isLoggingIn ? <Loader2 className="animate-spin" /> : "ENTRAR NO MONITOR"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <header className="mb-8 flex justify-between items-center border-b pb-6">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-primary rounded-lg">
              <ChefHat className="h-6 w-6 text-primary-foreground" />
            </div>
            <h1 className="text-3xl font-black text-primary tracking-tighter uppercase">Monitor de Produção</h1>
          </div>
          <div className="hidden md:flex gap-2">
            <Badge variant="outline" className="h-8 px-4 font-black bg-primary/5">
              {productionOrders.length} PEDIDOS EM FILA
            </Badge>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Button 
            variant="outline" 
            size="lg" 
            className="h-12 w-12 rounded-xl"
            onClick={() => setSoundEnabled(!soundEnabled)}
          >
            {soundEnabled ? <Volume2 className="h-6 w-6" /> : <VolumeX className="h-6 w-6 text-destructive" />}
          </Button>
          <Button variant="ghost" onClick={handleLogout} className="text-destructive font-black text-xs h-12">SAIR</Button>
        </div>
      </header>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {productionOrders.map(order => (
          <Card key={order.id} className="border-2 border-primary/10 shadow-xl flex flex-col overflow-hidden bg-card/50 backdrop-blur-sm">
            <CardHeader className="flex flex-row justify-between items-start border-b bg-muted/30 p-4">
              <div className="flex flex-col">
                <CardTitle className="text-3xl font-black">
                  <span className="text-primary text-xl mr-1">#</span>{order.tableNumber}
                </CardTitle>
                <div className="flex items-center gap-1 mt-1">
                  <User className="h-3 w-3 text-muted-foreground" />
                  <span className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">
                    {order.waiterName}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <Clock className="h-4 w-4" />
                <span className="text-sm font-black">
                  {Math.floor((currentTime! - order.createdAt) / 60000)}m
                </span>
              </div>
            </CardHeader>
            <CardContent className="p-0 flex-1">
              <ul className="divide-y divide-white/5">
                {order.items.map(item => (
                  <li key={item.id} className={cn(
                    "p-5 space-y-4 transition-colors",
                    item.status === 'preparing' ? "bg-primary/10" : "bg-transparent"
                  )}>
                    <div className="flex justify-between items-start">
                      <div className="font-black text-xl leading-tight">
                        <span className="text-primary mr-3 text-2xl">{item.quantity}x</span>
                        {item.productName}
                      </div>
                    </div>
                    
                    {item.observation && (
                      <div className="p-2 bg-amber-500/10 border border-amber-500/20 rounded text-[10px] font-bold text-amber-500 uppercase">
                        OBS: {item.observation}
                      </div>
                    )}

                    <div className="flex gap-3">
                      {item.status === 'pending' ? (
                        <Button 
                          className="w-full h-12 font-black uppercase text-xs tracking-widest shadow-lg" 
                          onClick={() => handleStatusChange(order.id, item.id, 'preparing')}
                        >
                          Começar Preparo
                        </Button>
                      ) : (
                        <Button 
                          className="w-full h-12 bg-emerald-600 hover:bg-emerald-700 font-black uppercase text-xs tracking-widest shadow-lg" 
                          onClick={() => handleStatusChange(order.id, item.id, 'ready')}
                        >
                          Concluir Prato
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </CardContent>
            <div className="p-4 bg-muted/20 border-t border-white/5 flex justify-end items-center">
              <Badge variant="outline" className="text-[9px] font-black uppercase px-2 py-0 h-5">
                {order.items.length} ITENS
              </Badge>
            </div>
          </Card>
        ))}
        {productionOrders.length === 0 && !loadingOrders && (
          <div className="col-span-full h-[60vh] flex flex-col items-center justify-center gap-6 opacity-20">
            <div className="p-8 rounded-full bg-muted">
              <UtensilsCrossed className="h-24 w-24" />
            </div>
            <p className="text-2xl font-black uppercase tracking-[0.3em] text-center">
              Aguardando<br/>novos pedidos...
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function KitchenPage() {
  return (
    <Suspense fallback={
      <div className="flex h-screen w-full flex-col items-center justify-center gap-4 bg-background">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
        <p className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">Carregando Painel...</p>
      </div>
    }>
      <KitchenContent />
    </Suspense>
  );
}
