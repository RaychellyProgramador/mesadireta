
"use client"

import { useState, useEffect, useRef, Suspense, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { 
  CheckCircle2, 
  Clock, 
  Timer, 
  AlertCircle, 
  Loader2, 
  UtensilsCrossed, 
  ChefHat, 
  Volume2, 
  VolumeX,
  LogIn,
  LogOut,
  Lock,
  X
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Order, OrderStatus, User } from "@/lib/types";
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { doc, updateDoc, query, collection, where, orderBy } from 'firebase/firestore';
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
  const [loginEmail, setLoginEmail] = useState(searchParams.get('email') || '');
  const [loginName, setLoginName] = useState(searchParams.get('name') || '');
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
  
  const { data: profile, loading: loadingProfile } = useDoc<User>(userDocRef);

  const kitchenOrdersQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(
      collection(db, 'orders'),
      where('companyId', '==', profile.companyId),
      where('status', 'in', ['open', 'billing']),
      orderBy('createdAt', 'asc')
    );
  }, [db, profile?.companyId]);

  const { data: orders, loading: loadingOrders } = useCollection<Order>(kitchenOrdersQuery);

  // Filtrar ordens para mostrar apenas aquelas que têm itens prontos para produção (já aprovados pelo caixa)
  const productionOrders = useMemo(() => {
    return orders?.filter(order => 
      order.items.some(item => item.status === 'pending' || item.status === 'preparing')
    );
  }, [orders]);

  useEffect(() => {
    if (productionOrders && productionOrders.length > lastOrderCount.current) {
      if (soundEnabled && lastOrderCount.current !== 0) {
        playNotificationSound();
      }
      lastOrderCount.current = productionOrders.length;
    } else if (productionOrders) {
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
      gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
      gainNode.gain.linearRampToValueAtTime(0.1, audioCtx.currentTime + 0.01);
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.5);
      oscillator.start();
      oscillator.stop(audioCtx.currentTime + 0.5);
    } catch (e) {
      console.error("Som desativado ou erro:", e);
    }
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
      toast({ title: "Acesso Liberado" });
      setLoginCode('');
    } catch (error: any) {
      toast({ variant: "destructive", title: "Código Inválido" });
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
    return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;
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
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary">
                <ChefHat className="h-10 w-10 text-primary-foreground" />
              </div>
              <DialogTitle className="text-2xl font-black">Acesso Cozinha</DialogTitle>
              <DialogDescription>
                Olá {loginName || 'integrante'}, digite seu código para entrar.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleKitchenLogin} className="space-y-6 py-4">
              <Input 
                type="password" 
                placeholder="Código de 6 dígitos"
                maxLength={6}
                className="text-center font-mono text-2xl h-16"
                value={loginCode}
                onChange={e => setLoginCode(e.target.value.replace(/\D/g, ''))}
                required
              />
              <Button type="submit" className="w-full h-14" disabled={isLoggingIn}>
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
      <header className="mb-8 flex justify-between items-center">
        <div className="flex items-center gap-4">
          <h1 className="text-3xl font-black text-primary tracking-tighter uppercase">Monitor Cozinha</h1>
          <Button variant="outline" size="icon" onClick={() => setSoundEnabled(!soundEnabled)} className="h-10 w-10">
            {soundEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5 text-destructive" />}
          </Button>
        </div>
        <Button variant="ghost" onClick={handleLogout} className="text-destructive font-black tracking-widest text-xs">SAIR</Button>
      </header>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {productionOrders?.map(order => (
          <Card key={order.id} className="border-2 shadow-lg overflow-hidden flex flex-col">
            <CardHeader className="flex flex-row justify-between items-center border-b bg-muted/30 p-4">
              <CardTitle className="text-2xl font-black tracking-tighter">Mesa #{order.tableNumber}</CardTitle>
              <Badge variant="secondary" className="font-bold text-[10px] uppercase">
                {Math.floor((currentTime! - order.createdAt) / 60000)}m
              </Badge>
            </CardHeader>
            <CardContent className="p-0 flex-1">
              <ul className="divide-y border-b">
                {order.items.filter(item => item.status === 'pending' || item.status === 'preparing').map(item => (
                  <li key={item.id} className={cn(
                    "p-4 space-y-3 transition-colors",
                    item.status === 'preparing' ? "bg-primary/5" : "bg-transparent"
                  )}>
                    <div className="flex justify-between items-start gap-2">
                      <div className="font-black text-lg leading-tight flex items-center gap-2">
                        <span className="bg-primary/20 px-1.5 py-0.5 rounded text-primary text-sm">{item.quantity}x</span>
                        {item.productName}
                      </div>
                      <Badge variant="outline" className={cn(
                        "text-[9px] uppercase font-black tracking-widest",
                        item.status === 'preparing' && "border-primary text-primary"
                      )}>
                        {item.status === 'pending' ? 'Fila' : 'Fogo'}
                      </Badge>
                    </div>
                    {item.observation && (
                      <div className="text-[10px] text-destructive font-bold uppercase p-2 bg-destructive/5 rounded border border-destructive/10">
                        OBS: {item.observation}
                      </div>
                    )}
                    <div className="flex gap-2 pt-1">
                      {item.status === 'pending' ? (
                        <Button 
                          className="w-full h-10 font-black uppercase text-xs tracking-widest" 
                          onClick={() => handleStatusChange(order.id, item.id, 'preparing')}
                        >
                          Preparar
                        </Button>
                      ) : (
                        <Button 
                          className="w-full h-10 bg-emerald-600 hover:bg-emerald-700 font-black uppercase text-xs tracking-widest" 
                          onClick={() => handleStatusChange(order.id, item.id, 'ready')}
                        >
                          Finalizar
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </CardContent>
            <div className="p-3 bg-muted/20 text-center">
              <span className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">
                Garçom: {order.waiterName}
              </span>
            </div>
          </Card>
        ))}
        {(!productionOrders || productionOrders.length === 0) && (
          <div className="col-span-full h-80 flex flex-col items-center justify-center gap-4 opacity-20 grayscale">
            <UtensilsCrossed className="h-20 w-20" />
            <p className="text-xl font-black uppercase tracking-[0.3em]">Cozinha Vazia</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function KitchenPage() {
  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>}>
      <KitchenContent />
    </Suspense>
  );
}
