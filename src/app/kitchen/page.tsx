
"use client"

import { useState, useEffect } from 'react';
import Navbar from "@/components/layout/Navbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CheckCircle2, Clock, Timer, AlertCircle, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { OrderStatus, User } from "@/lib/types";
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useDoc } from '@/firebase';
import { doc } from 'firebase/firestore';

interface KitchenOrder {
  id: string;
  tableNumber: number;
  waiterName: string;
  items: {
    id: string;
    name: string;
    quantity: number;
    observation?: string;
    status: OrderStatus;
  }[];
  createdAt: number;
}

const MOCK_KITCHEN_ORDERS: KitchenOrder[] = [
  {
    id: 'k1',
    tableNumber: 5,
    waiterName: 'Ricardo',
    createdAt: Date.now() - 1000 * 60 * 15,
    items: [
      { id: 'i1', name: 'Burger Especial', quantity: 2, observation: 'Sem cebola', status: 'preparing' },
      { id: 'i2', name: 'Batata Frita G', quantity: 1, status: 'ready' },
    ]
  },
  {
    id: 'k2',
    tableNumber: 12,
    waiterName: 'Amanda',
    createdAt: Date.now() - 1000 * 60 * 2,
    items: [
      { id: 'i3', name: 'Pizza Calabresa', quantity: 1, observation: 'Massa fina', status: 'pending' },
    ]
  },
  {
    id: 'k3',
    tableNumber: 3,
    waiterName: 'Ricardo',
    createdAt: Date.now() - 1000 * 60 * 25,
    items: [
      { id: 'i4', name: 'Soda Italiana', quantity: 3, status: 'preparing' },
    ]
  }
];

export default function KitchenPage() {
  const router = useRouter();
  const { user, loading: loadingAuth } = useUser();
  const db = useFirestore();
  const [orders, setOrders] = useState<KitchenOrder[]>(MOCK_KITCHEN_ORDERS);

  const userDocRef = db && user ? doc(db, 'users', user.uid) : null;
  const { data: profile, loading: loadingProfile } = useDoc<User>(userDocRef);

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
      case 'preparing': return 'Em preparo';
      case 'ready': return 'Pronto';
      default: return 'Desconhecido';
    }
  };

  const handleStatusChange = (orderId: string, itemId: string, nextStatus: OrderStatus) => {
    setOrders(prev => prev.map(order => {
      if (order.id !== orderId) return order;
      return {
        ...order,
        items: order.items.map(item => item.id === itemId ? { ...item, status: nextStatus } : item)
      };
    }));
  };

  return (
    <div className="min-h-screen bg-background pb-24 md:pt-20">
      <Navbar />
      <main className="container mx-auto p-4">
        <header className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="font-headline text-3xl font-bold">Monitor da Cozinha</h1>
            <p className="text-muted-foreground">Pedidos em tempo real para produção.</p>
          </div>
          <div className="flex gap-4">
            <div className="flex items-center gap-2 rounded-lg bg-secondary px-4 py-2">
              <Timer className="h-5 w-5 text-primary" />
              <span className="text-sm font-medium">Tempo Médio: 18min</span>
            </div>
          </div>
        </header>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {orders.map((order) => {
            const minutesSince = Math.floor((Date.now() - order.createdAt) / 60000);
            const isUrgent = minutesSince > 20;

            return (
              <Card key={order.id} className={cn(
                "border-2 transition-all",
                isUrgent ? "border-destructive/30 animate-pulse shadow-[0_0_15px_rgba(239,68,68,0.1)]" : "border-border"
              )}>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b bg-muted/30 p-4">
                  <div className="flex flex-col">
                    <CardTitle className="font-headline text-xl">Mesa #{order.tableNumber}</CardTitle>
                    <span className="text-xs text-muted-foreground">Garçom: {order.waiterName}</span>
                  </div>
                  <div className="flex flex-col items-end">
                    <div className={cn("flex items-center gap-1 text-xs font-bold", isUrgent ? "text-destructive" : "text-muted-foreground")}>
                      <Clock className="h-3 w-3" />
                      {minutesSince} min
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <ul className="divide-y">
                    {order.items.map((item) => (
                      <li key={item.id} className="p-4">
                        <div className="flex items-start justify-between">
                          <div className="flex flex-col gap-1">
                            <span className="text-lg font-bold leading-none">
                              {item.quantity}x {item.name}
                            </span>
                            {item.observation && (
                              <div className="mt-2 flex items-center gap-1.5 rounded-md bg-destructive/10 px-2 py-1 text-xs text-destructive">
                                <AlertCircle className="h-3 w-3" />
                                {item.observation}
                              </div>
                            )}
                          </div>
                          <Badge variant="outline" className={cn("shrink-0", getStatusColor(item.status))}>
                            {getStatusLabel(item.status)}
                          </Badge>
                        </div>
                        
                        <div className="mt-4 flex gap-2">
                          {item.status === 'pending' && (
                            <Button size="sm" className="w-full bg-amber-500 text-white hover:bg-amber-600" onClick={() => handleStatusChange(order.id, item.id, 'preparing')}>
                              Iniciar
                            </Button>
                          )}
                          {item.status === 'preparing' && (
                            <Button size="sm" className="w-full bg-emerald-500 text-white hover:bg-emerald-600" onClick={() => handleStatusChange(order.id, item.id, 'ready')}>
                              Finalizar
                            </Button>
                          )}
                          {item.status === 'ready' && (
                            <div className="flex w-full items-center justify-center gap-2 text-emerald-500">
                              <CheckCircle2 className="h-5 w-5" />
                              <span className="text-sm font-bold uppercase tracking-wider">Pronto</span>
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
        </div>
      </main>
    </div>
  );
}
