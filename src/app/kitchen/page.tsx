
"use client"

import { useState, useEffect, useMemo } from 'react';
import Navbar from "@/components/layout/Navbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CheckCircle2, Clock, Timer, AlertCircle, Loader2, UtensilsCrossed } from "lucide-react";
import { cn } from "@/lib/utils";
import { Order, OrderStatus, User } from "@/lib/types";
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase } from '@/firebase';
import { doc, updateDoc, query, collection, where, orderBy } from 'firebase/firestore';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

export default function KitchenPage() {
  const router = useRouter();
  const { user, loading: loadingAuth } = useUser();
  const db = useFirestore();

  // Perfil do usuário atual para obter o companyId
  const userDocRef = db && user ? doc(db, 'users', user.uid) : null;
  const { data: profile, loading: loadingProfile } = useDoc<User>(userDocRef);

  // Consulta pedidos abertos da empresa do usuário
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

  useEffect(() => {
    if (!loadingProfile && profile && profile.role === 'master') {
      router.push('/admin');
    }
  }, [profile, loadingProfile, router]);

  if (loadingAuth || loadingProfile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const getStatusColor = (status: OrderStatus) => {
    switch (status) {
      case 'pending': return 'bg-destructive/20 text-destructive border-destructive/50';
      case 'preparing': return 'bg-amber-500/20 text-amber-400 border-amber-500/50';
      case 'ready': return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50';
      default: return 'bg-muted text-muted-foreground';
    }
  };

  const getStatusLabel = (status: OrderStatus) => {
    switch (status) {
      case 'pending': return 'Novo';
      case 'preparing': return 'Preparo';
      case 'ready': return 'Pronto';
      default: return status;
    }
  };

  const handleStatusChange = (orderId: string, itemId: string, nextStatus: OrderStatus) => {
    if (!db || !orders) return;

    const order = orders.find(o => o.id === orderId);
    if (!order) return;

    const updatedItems = order.items.map(item => 
      item.id === itemId ? { ...item, status: nextStatus } : item
    );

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

  return (
    <div className="min-h-screen bg-background pb-24 md:pt-20">
      <Navbar />
      <main className="container mx-auto p-4">
        <header className="mb-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="font-headline text-3xl font-bold">Monitor da Cozinha</h1>
            <p className="text-muted-foreground">Gerenciamento de pedidos em tempo real.</p>
          </div>
          <div className="flex items-center gap-2 rounded-lg bg-secondary/50 border border-border/50 px-4 py-2">
            <Timer className="h-5 w-5 text-primary" />
            <span className="text-sm font-medium">Pedidos Ativos: {orders?.length || 0}</span>
          </div>
        </header>

        {loadingOrders ? (
          <div className="flex h-64 flex-col items-center justify-center gap-4">
            <Loader2 className="h-10 w-10 animate-spin text-primary/40" />
            <p className="text-muted-foreground animate-pulse">Buscando novos pedidos...</p>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {orders?.map((order) => {
              const minutesSince = Math.floor((Date.now() - order.createdAt) / 60000);
              const isUrgent = minutesSince > 15;
              
              // Filtra apenas itens que ainda não foram entregues ou cancelados para a cozinha
              const kitchenItems = order.items.filter(i => i.status !== 'delivered' && i.status !== 'cancelled');
              
              if (kitchenItems.length === 0) return null;

              return (
                <Card key={order.id} className={cn(
                  "border-2 transition-all overflow-hidden",
                  isUrgent ? "border-destructive/30 shadow-[0_0_15px_rgba(239,68,68,0.05)]" : "border-border"
                )}>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b bg-muted/20 p-4">
                    <div className="flex flex-col">
                      <CardTitle className="font-headline text-xl">Mesa #{order.tableNumber}</CardTitle>
                      <span className="text-[10px] text-muted-foreground uppercase tracking-widest">{order.waiterName}</span>
                    </div>
                    <div className="flex flex-col items-end">
                      <div className={cn("flex items-center gap-1 text-xs font-bold", isUrgent ? "text-destructive" : "text-muted-foreground")}>
                        <Clock className="h-3.5 w-3.5" />
                        {minutesSince} min
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="p-0">
                    <ul className="divide-y border-t-0">
                      {kitchenItems.map((item) => (
                        <li key={item.id} className="p-4 bg-card/40">
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex flex-col gap-1.5 flex-1">
                              <span className="text-lg font-bold leading-tight">
                                {item.quantity}x {item.productName}
                              </span>
                              {item.observation && (
                                <div className="flex items-center gap-1.5 rounded-md bg-destructive/10 px-2 py-1 text-[11px] text-destructive font-medium border border-destructive/10">
                                  <AlertCircle className="h-3 w-3" />
                                  OBS: {item.observation}
                                </div>
                              )}
                            </div>
                            <Badge variant="outline" className={cn("shrink-0 h-6", getStatusColor(item.status))}>
                              {getStatusLabel(item.status)}
                            </Badge>
                          </div>
                          
                          <div className="mt-4 flex gap-2">
                            {item.status === 'pending' && (
                              <Button 
                                size="sm" 
                                className="w-full bg-amber-500 text-white hover:bg-amber-600 shadow-sm" 
                                onClick={() => handleStatusChange(order.id, item.id, 'preparing')}
                              >
                                Iniciar Preparo
                              </Button>
                            )}
                            {item.status === 'preparing' && (
                              <Button 
                                size="sm" 
                                className="w-full bg-emerald-500 text-white hover:bg-emerald-600 shadow-sm" 
                                onClick={() => handleStatusChange(order.id, item.id, 'ready')}
                              >
                                Marcar Pronto
                              </Button>
                            )}
                            {item.status === 'ready' && (
                              <div className="flex w-full items-center justify-center gap-2 text-emerald-500 py-1.5 rounded-md bg-emerald-500/5 border border-emerald-500/10">
                                <CheckCircle2 className="h-4 w-4" />
                                <span className="text-[10px] font-black uppercase tracking-widest">Pronto para entrega</span>
                              </div>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              );
            })}
            
            {orders?.length === 0 && (
              <div className="col-span-full flex flex-col items-center justify-center py-20 text-center bg-card/10 rounded-xl border border-dashed border-border/50">
                <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center mb-4">
                  <UtensilsCrossed className="h-8 w-8 text-muted-foreground/40" />
                </div>
                <h3 className="text-xl font-bold">Cozinha Tranquila</h3>
                <p className="text-muted-foreground max-w-xs mx-auto mt-2">Nenhum pedido pendente no momento. Os novos pedidos aparecerão aqui automaticamente.</p>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
