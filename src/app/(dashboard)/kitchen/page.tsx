
"use client"

import { useState, useEffect, useRef, Suspense, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChefHat, Loader2, Volume2, VolumeX, UtensilsCrossed } from "lucide-react";
import { Order, User as AppUser, OrderStatus } from "@/lib/types";
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { doc, updateDoc, query, collection, where, addDoc } from 'firebase/firestore';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

function KitchenContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: loadingAuth } = useUser();
  const auth = useAuth();
  const db = useFirestore();
  const { toast } = useToast();
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [loginEmail] = useState(searchParams.get('email') || '');
  const [loginCode, setLoginCode] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const userDocRef = useMemo(() => {
    if (!db || !user) return null;
    return doc(db, 'users', user.uid);
  }, [db, user?.uid]);
  
  const { data: profile, loading: loadingProfile } = useDoc<AppUser>(userDocRef);

  const kitchenOrdersQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(collection(db, 'orders'), where('companyId', '==', profile.companyId), where('status', 'in', ['open', 'billing']));
  }, [db, profile?.companyId]);

  const { data: orders, loading: loadingOrders } = useCollection<Order>(kitchenOrdersQuery);

  const productionOrders = useMemo(() => {
    if (!orders) return [];
    return orders.filter(order => order.items.some(item => item.status === 'pending' || item.status === 'preparing'))
      .sort((a, b) => a.createdAt - b.createdAt);
  }, [orders]);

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

  const handleStatusChange = async (orderId: string, itemId: string, nextStatus: OrderStatus) => {
    if (!db || !orders) return;
    const order = orders.find(o => o.id === orderId);
    if (!order) return;
    const updatedItems = order.items.map(item => item.id === itemId ? { ...item, status: nextStatus } : item);
    const orderRef = doc(db, 'orders', orderId);
    
    try {
      await updateDoc(orderRef, { items: updatedItems, updatedAt: Date.now() });
      
      // Se o item ficou pronto, notificar o garçom
      if (nextStatus === 'ready') {
        const readyItem = order.items.find(i => i.id === itemId);
        await addDoc(collection(db, 'notifications'), {
          companyId: order.companyId,
          type: 'order_ready',
          targetRole: 'waiter',
          targetUserId: order.waiterId,
          tableNumber: order.tableNumber,
          tableId: order.tableId,
          orderId: orderId,
          message: `✅ ${readyItem?.productName} da Mesa ${order.tableNumber} está pronto para buscar!`,
          read: false,
          createdAt: Date.now(),
        });
      }
    } catch (error) {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: orderRef.path,
        operation: 'update',
        requestResourceData: { items: updatedItems }
      }));
    }
  };

  if (loadingAuth || loadingProfile) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Dialog open={true}>
          <DialogContent className="sm:max-w-[400px]">
            <DialogHeader className="text-center relative">
              <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-3xl bg-primary shadow-xl"><ChefHat className="h-12 w-12 text-primary-foreground" /></div>
              <DialogTitle className="text-2xl font-bold">Monitor da Cozinha</DialogTitle>
              <DialogDescription>Digite seu código para entrar.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleKitchenLogin} className="space-y-6 py-4">
              <Input type="password" placeholder="000000" maxLength={6} className="text-center text-4xl h-20 font-mono" value={loginCode} onChange={e => setLoginCode(e.target.value.replace(/\D/g, ''))} required />
              <Button type="submit" className="w-full h-16 rounded-xl font-bold text-lg" disabled={isLoggingIn}>ENTRAR</Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 lg:p-8">
      <header className="mb-6 flex justify-between items-center border-b pb-6">
        <h1 className="text-2xl font-bold md:text-3xl text-primary uppercase">Cozinha</h1>
        <Button variant="outline" size="icon" className="rounded-xl h-12 w-12" onClick={() => setSoundEnabled(!soundEnabled)}>
          {soundEnabled ? <Volume2 /> : <VolumeX className="text-destructive" />}
        </Button>
      </header>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {productionOrders.map(order => (
          <Card key={order.id} className="rounded-2xl border-2 transition-all duration-200">
            <CardHeader className="flex flex-row items-center justify-between border-b bg-muted/30 p-4">
              <CardTitle className="text-xl font-black md:text-2xl">Mesa #{order.tableNumber}</CardTitle>
              <Badge variant="outline" className="font-bold">Aguardando</Badge>
            </CardHeader>
            <CardContent className="p-0">
              <ul className="divide-y">
                {order.items.filter(i => i.status === 'pending' || i.status === 'preparing').map(item => (
                  <li key={item.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-bold text-sm md:text-base">{item.quantity}x {item.productName}</span>
                    </div>
                    {item.status === 'pending' && <Button className="h-11 w-full rounded-xl" size="sm" onClick={() => handleStatusChange(order.id, item.id, 'preparing')}>Iniciar Preparo</Button>}
                    {item.status === 'preparing' && <Button className="h-11 w-full rounded-xl bg-emerald-500 hover:bg-emerald-600" size="sm" onClick={() => handleStatusChange(order.id, item.id, 'ready')}>✓ Marcar Pronto</Button>}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))}
        {productionOrders.length === 0 && (
          <div className="col-span-full h-[60vh] flex flex-col items-center justify-center gap-6 opacity-20">
            <UtensilsCrossed className="h-24 w-24" />
            <p className="text-2xl font-black uppercase text-center">Aguardando pedidos...</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function KitchenPage() {
  return <Suspense fallback={<div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin" /></div>}><KitchenContent /></Suspense>;
}
