
"use client"

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  DollarSign, 
  CreditCard, 
  Receipt, 
  TrendingUp, 
  Users, 
  Loader2, 
  CheckCircle2, 
  AlertCircle,
  Clock,
  Save
} from "lucide-react";
import { cn } from "@/lib/utils";
import { User, Order, OrderItem } from '@/lib/types';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase } from '@/firebase';
import { doc, updateDoc, collection, query, where, orderBy } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

export default function CashierPage() {
  const router = useRouter();
  const { user, loading: loadingAuth } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  const userDocRef = useMemo(() => {
    if (!db || !user) return null;
    return doc(db, 'users', user.uid);
  }, [db, user?.uid]);
  
  const { data: profile, loading: loadingProfile } = useDoc<User>(userDocRef);

  const activeOrdersQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(
      collection(db, 'orders'),
      where('companyId', '==', profile.companyId),
      where('status', 'in', ['open', 'billing']),
      orderBy('updatedAt', 'desc')
    );
  }, [db, profile?.companyId]);

  const { data: orders, loading: loadingOrders } = useCollection<Order>(activeOrdersQuery);

  const awaitingApprovalCount = useMemo(() => {
    return orders?.reduce((count, order) => {
      const hasAwaiting = order.items.some(i => i.status === 'awaiting_approval');
      return hasAwaiting ? count + 1 : count;
    }, 0) || 0;
  }, [orders]);

  const handleApproveAllInOrder = (order: Order) => {
    if (!db) return;
    
    const updatedItems = order.items.map(item => 
      item.status === 'awaiting_approval' ? { ...item, status: 'pending' as const } : item
    );

    const orderRef = doc(db, 'orders', order.id);
    updateDoc(orderRef, { 
      items: updatedItems, 
      updatedAt: Date.now() 
    })
    .then(() => {
      toast({ 
        title: "Pedido Aprovado", 
        description: `Itens da Mesa #${order.tableNumber} enviados para a cozinha.` 
      });
    })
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

  return (
    <div className="container mx-auto p-4 md:p-8">
      <header className="mb-8 flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-black text-primary tracking-tighter">Frente de Caixa</h1>
          <p className="text-muted-foreground">Aprovação de pedidos e fechamento de contas.</p>
        </div>
        <div className="flex gap-4">
          <Card className="bg-primary/5 border-primary/20 px-6 py-2 flex flex-col items-center justify-center">
            <span className="text-[10px] uppercase font-black tracking-widest text-muted-foreground">Vendas Hoje</span>
            <span className="text-xl font-bold">R$ 0,00</span>
          </Card>
        </div>
      </header>

      <div className="grid gap-6 md:grid-cols-3">
        {/* Coluna de Alerta / Aprovação */}
        <Card className="md:col-span-2 border-2">
          <CardHeader className="flex flex-row items-center justify-between border-b bg-muted/30">
            <div>
              <CardTitle className="text-xl font-black uppercase tracking-tight">Monitor de Aprovação</CardTitle>
              <CardDescription>Pedidos aguardando validação do caixa.</CardDescription>
            </div>
            {awaitingApprovalCount > 0 && (
              <Badge variant="destructive" className="animate-pulse">
                {awaitingApprovalCount} PENDENTES
              </Badge>
            )}
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50 hover:bg-muted/50">
                  <TableHead className="w-[100px] font-black uppercase text-[10px]">Mesa</TableHead>
                  <TableHead className="font-black uppercase text-[10px]">Itens Novos</TableHead>
                  <TableHead className="font-black uppercase text-[10px]">Garçom</TableHead>
                  <TableHead className="text-right font-black uppercase text-[10px]">Ação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders?.filter(o => o.items.some(i => i.status === 'awaiting_approval')).map(order => (
                  <TableRow key={order.id} className="border-b transition-colors hover:bg-primary/5">
                    <TableCell className="font-black text-lg">#{order.tableNumber}</TableCell>
                    <TableCell>
                      <ul className="space-y-1">
                        {order.items.filter(i => i.status === 'awaiting_approval').map(item => (
                          <li key={item.id} className="text-xs font-medium flex items-center gap-2">
                            <Badge variant="outline" className="h-4 px-1 text-[9px]">{item.quantity}x</Badge>
                            {item.productName}
                          </li>
                        ))}
                      </ul>
                    </TableCell>
                    <TableCell className="text-xs font-bold text-muted-foreground uppercase">{order.waiterName}</TableCell>
                    <TableCell className="text-right">
                      <Button 
                        size="sm" 
                        className="font-black uppercase text-[10px] tracking-widest gap-2 bg-emerald-600 hover:bg-emerald-700 h-9"
                        onClick={() => handleApproveAllInOrder(order)}
                      >
                        <Save className="h-3.5 w-3.5" />
                        Salvar e Enviar
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {(!orders || orders.filter(o => o.items.some(i => i.status === 'awaiting_approval')).length === 0) && (
                  <TableRow>
                    <TableCell colSpan={4} className="h-40 text-center">
                      <div className="flex flex-col items-center gap-2 text-muted-foreground">
                        <CheckCircle2 className="h-8 w-8 text-emerald-500 opacity-20" />
                        <span className="text-xs font-bold uppercase tracking-widest">Tudo em dia</span>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Coluna de Fechamento */}
        <Card className="border-2 border-accent/20">
          <CardHeader className="bg-accent/5 border-b">
            <CardTitle className="text-xl font-black uppercase tracking-tight text-accent">Contas em Aberto</CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-4">
            {orders?.filter(o => o.status === 'billing').map(order => (
              <div key={order.id} className="p-4 rounded-xl bg-card border-2 border-dashed border-accent/30 flex justify-between items-center group hover:border-accent transition-all cursor-pointer">
                <div>
                  <div className="font-black text-lg">Mesa #{order.tableNumber}</div>
                  <div className="text-accent font-bold">R$ {order.total.toFixed(2)}</div>
                </div>
                <Button size="icon" variant="ghost" className="text-accent hover:bg-accent/10">
                  <Receipt className="h-6 w-6" />
                </Button>
              </div>
            ))}
            {(!orders || orders.filter(o => o.status === 'billing').length === 0) && (
              <div className="text-center py-10 opacity-30">
                <p className="text-xs font-bold uppercase tracking-widest">Nenhuma conta solicitada</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
