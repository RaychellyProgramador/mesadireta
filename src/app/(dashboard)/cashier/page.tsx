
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
  Save,
  SendHorizontal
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

  // Filtra ordens que possuem itens aguardando aprovação
  const ordersAwaitingApproval = useMemo(() => {
    return orders?.filter(order => 
      order.items.some(item => item.status === 'awaiting_approval')
    ) || [];
  }, [orders]);

  const awaitingApprovalCount = ordersAwaitingApproval.length;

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
      <header className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-black text-primary tracking-tighter uppercase">Frente de Caixa</h1>
          <p className="text-muted-foreground">Monitore pedidos e aprove envios para a cozinha.</p>
        </div>
        <div className="flex gap-4 w-full md:w-auto">
          <Card className="bg-primary/5 border-primary/20 px-6 py-3 flex flex-col items-center justify-center flex-1 md:flex-none min-w-[140px]">
            <span className="text-[10px] uppercase font-black tracking-widest text-muted-foreground mb-1">Status Sistema</span>
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-sm font-bold">OPERANTE</span>
            </div>
          </Card>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Monitor de Aprovação (Principal) */}
        <Card className="lg:col-span-2 border-2 border-primary/10 shadow-xl overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between border-b bg-muted/30 py-4">
            <div className="space-y-1">
              <CardTitle className="text-xl font-black uppercase tracking-tight flex items-center gap-2">
                <SendHorizontal className="h-5 w-5 text-primary" />
                Aprovação de Pedidos
              </CardTitle>
              <CardDescription>Validar itens lançados pelos garçons.</CardDescription>
            </div>
            {awaitingApprovalCount > 0 && (
              <Badge variant="destructive" className="animate-pulse px-3 py-1 font-black">
                {awaitingApprovalCount} MESA(S) PENDENTE(S)
              </Badge>
            )}
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50 hover:bg-muted/50">
                  <TableHead className="w-[100px] font-black uppercase text-[10px] tracking-widest">Mesa</TableHead>
                  <TableHead className="font-black uppercase text-[10px] tracking-widest">Produtos p/ Validar</TableHead>
                  <TableHead className="font-black uppercase text-[10px] tracking-widest">Responsável</TableHead>
                  <TableHead className="text-right font-black uppercase text-[10px] tracking-widest">Ação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ordersAwaitingApproval.map(order => (
                  <TableRow key={order.id} className="border-b transition-colors hover:bg-primary/5 group">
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
                      <div className="flex flex-col">
                        <span className="text-xs font-black uppercase text-muted-foreground">{order.waiterName}</span>
                        <span className="text-[9px] text-muted-foreground/60">Garçom</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button 
                        size="sm" 
                        className="font-black uppercase text-[10px] tracking-widest gap-2 bg-emerald-600 hover:bg-emerald-700 shadow-lg shadow-emerald-900/20 h-10 px-4"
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
                    <TableCell colSpan={4} className="h-60 text-center">
                      <div className="flex flex-col items-center gap-4 opacity-40">
                        <div className="rounded-full bg-emerald-500/10 p-6">
                          <CheckCircle2 className="h-12 w-12 text-emerald-500" />
                        </div>
                        <div className="space-y-1">
                          <p className="text-sm font-black uppercase tracking-[0.2em]">Sem pendências</p>
                          <p className="text-xs text-muted-foreground">Todos os pedidos estão em produção ou concluídos.</p>
                        </div>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Sidebar de Fechamento */}
        <div className="space-y-6">
          <Card className="border-2 border-accent/20 shadow-lg">
            <CardHeader className="bg-accent/5 border-b py-4">
              <CardTitle className="text-lg font-black uppercase tracking-tight text-accent flex items-center gap-2">
                <Receipt className="h-5 w-5" />
                Contas Solicitadas
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-4">
              {orders?.filter(o => o.status === 'billing').map(order => (
                <div 
                  key={order.id} 
                  className="p-4 rounded-xl bg-card border-2 border-accent/30 flex justify-between items-center group hover:border-accent hover:bg-accent/5 transition-all cursor-pointer"
                >
                  <div>
                    <div className="font-black text-xl">Mesa #{order.tableNumber}</div>
                    <div className="text-accent font-bold text-lg">R$ {order.total.toFixed(2)}</div>
                  </div>
                  <Button size="icon" variant="ghost" className="text-accent group-hover:bg-accent group-hover:text-accent-foreground">
                    <Receipt className="h-6 w-6" />
                  </Button>
                </div>
              ))}
              {(!orders || orders.filter(o => o.status === 'billing').length === 0) && (
                <div className="text-center py-12 border-2 border-dashed border-muted rounded-xl">
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/50">Nenhuma mesa pedindo conta</p>
                </div>
              )}
            </CardContent>
          </Card>
          
          <Card className="bg-secondary/20 border-none">
            <CardContent className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 rounded-lg bg-primary/10">
                  <TrendingUp className="h-5 w-5 text-primary" />
                </div>
                <h3 className="font-black uppercase tracking-widest text-xs">Resumo de Hoje</h3>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Pedidos Aprovados</span>
                  <span className="font-bold">0</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Ticket Médio</span>
                  <span className="font-bold text-emerald-400">R$ 0,00</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
