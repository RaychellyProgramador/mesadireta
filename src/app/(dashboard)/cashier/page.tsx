
"use client"

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  DollarSign, 
  Receipt, 
  TrendingUp, 
  Loader2, 
  CheckCircle2, 
  Save,
  SendHorizontal,
  Bell
} from "lucide-react";
import { User, Order } from '@/lib/types';
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase } from '@/firebase';
import { doc, updateDoc, collection, query, where, orderBy } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

export default function CashierPage() {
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

  // Filtra ordens que possuem itens aguardando aprovação
  const ordersAwaitingApproval = useMemo(() => {
    return orders?.filter(order => 
      order.items.some(item => item.status === 'awaiting_approval')
    ) || [];
  }, [orders]);

  const awaitingApprovalCount = ordersAwaitingApproval.length;

  const handleApproveAllInOrder = (order: Order) => {
    if (!db) return;
    
    // Altera o status de itens 'awaiting_approval' para 'pending' (visível para cozinha)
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
        title: "Pedido Registrado", 
        description: `Mesa #${order.tableNumber} enviada para a cozinha.` 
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
      <header className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-black text-primary tracking-tighter uppercase">Frente de Caixa</h1>
          <p className="text-muted-foreground">Valide os pedidos lançados para liberar a produção.</p>
        </div>
        <div className="flex gap-4">
          <Badge variant="outline" className="px-4 py-2 bg-emerald-500/10 text-emerald-500 border-emerald-500/20 font-bold">
            CAIXA ABERTO
          </Badge>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Monitor de Aprovação (Onde o Caixa salva os pedidos) */}
        <Card className="lg:col-span-2 border-2 border-primary/10 shadow-xl overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between border-b bg-muted/30 py-4">
            <div className="space-y-1">
              <CardTitle className="text-xl font-black uppercase tracking-tight flex items-center gap-2">
                <Bell className="h-5 w-5 text-primary" />
                Novos Pedidos do Salão
              </CardTitle>
              <CardDescription>Estes pedidos só chegam na cozinha após você salvar.</CardDescription>
            </div>
            {awaitingApprovalCount > 0 && (
              <Badge variant="destructive" className="animate-pulse px-3 py-1 font-black">
                {awaitingApprovalCount} PENDENTE(S)
              </Badge>
            )}
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="w-[100px] font-black uppercase text-[10px] tracking-widest">Mesa</TableHead>
                  <TableHead className="font-black uppercase text-[10px] tracking-widest">Itens Lançados</TableHead>
                  <TableHead className="font-black uppercase text-[10px] tracking-widest">Garçom</TableHead>
                  <TableHead className="text-right font-black uppercase text-[10px] tracking-widest">Ação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ordersAwaitingApproval.map(order => (
                  <TableRow key={order.id} className="border-b hover:bg-primary/5 transition-colors">
                    <TableCell className="font-black text-2xl py-6">
                      <span className="text-primary">#</span>{order.tableNumber}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-2">
                        {order.items.filter(i => i.status === 'awaiting_approval').map(item => (
                          <Badge key={item.id} variant="outline" className="bg-background/50 border-primary/20 text-xs py-1">
                            <span className="font-black mr-1 text-primary">{item.quantity}x</span>
                            {item.productName}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="text-xs font-black uppercase text-muted-foreground">{order.waiterName}</span>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button 
                        size="sm" 
                        className="font-black uppercase text-[10px] tracking-widest gap-2 bg-emerald-600 hover:bg-emerald-700 shadow-lg"
                        onClick={() => handleApproveAllInOrder(order)}
                      >
                        <Save className="h-4 w-4" />
                        Salvar e Enviar
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {ordersAwaitingApproval.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="h-64 text-center">
                      <div className="flex flex-col items-center gap-4 opacity-40">
                        <CheckCircle2 className="h-12 w-12 text-emerald-500" />
                        <p className="text-sm font-black uppercase tracking-[0.2em]">Sem novos pedidos no momento</p>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Sidebar de Resumo e Contas */}
        <div className="space-y-6">
          <Card className="border-2 border-accent/20">
            <CardHeader className="bg-accent/5 border-b py-4">
              <CardTitle className="text-lg font-black uppercase tracking-tight text-accent flex items-center gap-2">
                <Receipt className="h-5 w-5" />
                Pedido de Conta
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-4">
              {orders?.filter(o => o.status === 'billing').map(order => (
                <div 
                  key={order.id} 
                  className="p-4 rounded-xl border-2 border-accent/30 flex justify-between items-center bg-accent/5"
                >
                  <div>
                    <div className="font-black text-xl">Mesa #{order.tableNumber}</div>
                    <div className="text-accent font-bold">R$ {order.total.toFixed(2)}</div>
                  </div>
                  <Button size="icon" variant="ghost" className="text-accent">
                    <Receipt className="h-6 w-6" />
                  </Button>
                </div>
              ))}
              {(!orders || orders.filter(o => o.status === 'billing').length === 0) && (
                <p className="text-center py-8 text-[10px] uppercase font-bold text-muted-foreground/50">Nenhuma mesa pedindo conta</p>
              )}
            </CardContent>
          </Card>
          
          <Card className="bg-primary/5 border-none">
            <CardContent className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <TrendingUp className="h-5 w-5 text-primary" />
                <h3 className="font-black uppercase tracking-widest text-xs">Desempenho Hoje</h3>
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Pedidos Aprovados</span>
                  <span className="font-bold">{orders?.filter(o => o.items.some(i => i.status !== 'awaiting_approval')).length || 0}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total em Vendas</span>
                  <span className="font-bold text-emerald-500">R$ {orders?.reduce((acc, o) => acc + o.total, 0).toFixed(2) || '0,00'}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
