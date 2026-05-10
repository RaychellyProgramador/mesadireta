"use client"

import { useState, useMemo, useEffect, useRef } from 'react';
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
  Bell,
  Wallet,
  X,
  Printer
} from "lucide-react";
import { User, Order } from '@/lib/types';
import { useUser, useDoc, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { doc, updateDoc, collection, query, where } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';

export default function CashierPage() {
  const { user, loading: loadingAuth } = useUser();
  const db = useFirestore();
  const { toast } = useToast();
  const notifiedBills = useRef<Set<string>>(new Set());
  
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [isClosing, setIsClosing] = useState(false);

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
      where('status', 'in', ['open', 'billing'])
    );
  }, [db, profile?.companyId]);

  const { data: orders, loading: loadingOrders } = useCollection<Order>(activeOrdersQuery);

  const ordersAwaitingApproval = useMemo(() => {
    if (!orders) return [];
    return orders
      .filter(order => order.items.some(item => item.status === 'awaiting_approval'))
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }, [orders]);

  const billingOrders = useMemo(() => {
    if (!orders) return [];
    return orders.filter(order => order.status === 'billing');
  }, [orders]);

  useEffect(() => {
    if (billingOrders.length > 0) {
      billingOrders.forEach(order => {
        if (!notifiedBills.current.has(order.id)) {
          toast({
            title: "Solicitação de Conta",
            description: `Mesa #${order.tableNumber} solicitou o fechamento.`,
            className: "bg-accent text-accent-foreground border-none",
          });
          notifiedBills.current.add(order.id);
          
          try {
            const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(660, audioCtx.currentTime);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
            osc.start();
            osc.stop(audioCtx.currentTime + 0.3);
          } catch (e) {}
        }
      });
    }
    
    const currentBillingIds = new Set(billingOrders.map(o => o.id));
    notifiedBills.current.forEach(id => {
      if (!currentBillingIds.has(id)) notifiedBills.current.delete(id);
    });
  }, [billingOrders, toast]);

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

  const handleCloseOrder = () => {
    if (!db || !selectedOrder) return;
    setIsClosing(true);
    
    const orderRef = doc(db, 'orders', selectedOrder.id);
    updateDoc(orderRef, { status: 'closed', updatedAt: Date.now() })
      .then(() => {
        toast({ title: "Conta Encerrada", description: `Mesa #${selectedOrder.tableNumber} liberada com sucesso.` });
        setSelectedOrder(null);
      })
      .catch(e => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: orderRef.path,
          operation: 'update',
          requestResourceData: { status: 'closed' }
        }));
      })
      .finally(() => setIsClosing(false));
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
        <Card className="lg:col-span-2 border-2 border-primary/10 shadow-xl overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between border-b bg-muted/30 py-4">
            <div className="space-y-1">
              <CardTitle className="text-xl font-black uppercase tracking-tight flex items-center gap-2">
                <Bell className="h-5 w-5 text-primary" />
                Novos Pedidos do Salão
              </CardTitle>
              <CardDescription>Estes pedidos só chegam na cozinha após você salvar.</CardDescription>
            </div>
            {ordersAwaitingApproval.length > 0 && (
              <Badge variant="destructive" className="animate-pulse px-3 py-1 font-black">
                {ordersAwaitingApproval.length} PENDENTE(S)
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

        <div className="space-y-6">
          <Card className="border-2 border-accent shadow-lg shadow-accent/5">
            <CardHeader className="bg-accent/10 border-b py-4">
              <CardTitle className="text-lg font-black uppercase tracking-tight text-accent flex items-center gap-2">
                <Receipt className="h-5 w-5" />
                Pedidos de Conta
              </CardTitle>
              <CardDescription className="text-accent/60 font-bold text-[10px] uppercase">
                Toque para detalhar e receber
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 space-y-4">
              {billingOrders.map(order => (
                <div 
                  key={order.id} 
                  className="p-5 rounded-2xl border-2 border-accent/20 flex flex-col gap-4 bg-accent/5 cursor-pointer hover:bg-accent/10 transition-all active:scale-[0.98] animate-in zoom-in-95"
                  onClick={() => setSelectedOrder(order)}
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="font-black text-2xl">Mesa #{order.tableNumber}</div>
                      <div className="text-accent font-black text-lg">R$ {order.total.toFixed(2)}</div>
                    </div>
                    <Badge className="bg-accent text-accent-foreground font-black uppercase text-[10px]">CONTA</Badge>
                  </div>
                  <div className="text-[10px] font-black uppercase text-accent/60 tracking-widest">
                    Clique para gerenciar pagamento
                  </div>
                </div>
              ))}
              {billingOrders.length === 0 && (
                <div className="text-center py-12 space-y-2 opacity-30">
                  <Receipt className="h-8 w-8 mx-auto" />
                  <p className="text-[10px] uppercase font-black tracking-widest">Nenhuma conta pendente</p>
                </div>
              )}
            </CardContent>
          </Card>
          
          <Card className="bg-primary/5 border-none">
            <CardContent className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <TrendingUp className="h-5 w-5 text-primary" />
                <h3 className="font-black uppercase tracking-widest text-xs">Resumo de Hoje</h3>
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Vendas Confirmadas</span>
                  <span className="font-bold text-emerald-500">R$ {orders?.reduce((acc, o) => o.status === 'closed' ? acc + o.total : acc, 0).toFixed(2) || '0,00'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Mesa Ativas</span>
                  <span className="font-bold">{orders?.filter(o => o.status !== 'closed').length || 0}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Modal de Detalhamento de Pagamento */}
      <Dialog open={!!selectedOrder} onOpenChange={(open) => !open && setSelectedOrder(null)}>
        <DialogContent className="sm:max-w-[500px] border-accent/20">
          <DialogHeader className="text-center space-y-2">
            <div className="mx-auto bg-accent/10 w-12 h-12 rounded-full flex items-center justify-center">
              <Receipt className="h-6 w-6 text-accent" />
            </div>
            <DialogTitle className="text-2xl font-black uppercase tracking-tight">
              Mesa #{selectedOrder?.tableNumber}
            </DialogTitle>
            <DialogDescription className="font-bold text-accent/60 uppercase text-[10px]">
              Resumo Geral de Consumo
            </DialogDescription>
          </DialogHeader>

          <Separator className="bg-accent/10" />

          <ScrollArea className="h-[300px] pr-4 my-4">
            <div className="space-y-4">
              {selectedOrder?.items.map((item, idx) => (
                <div key={idx} className="flex justify-between items-center text-sm">
                  <div className="flex flex-col">
                    <span className="font-black">{item.quantity}x {item.productName}</span>
                    <span className="text-[10px] text-muted-foreground uppercase font-bold">R$ {item.price.toFixed(2)} /unid.</span>
                  </div>
                  <span className="font-black">R$ {(item.quantity * item.price).toFixed(2)}</span>
                </div>
              ))}
            </div>
          </ScrollArea>

          <Separator className="bg-accent/10" />

          <div className="space-y-4 py-4">
            <div className="flex justify-between items-end">
              <span className="text-xs uppercase font-black text-muted-foreground">Subtotal</span>
              <span className="font-bold text-lg">R$ {selectedOrder?.total.toFixed(2)}</span>
            </div>
            <div className="flex justify-between items-end bg-accent/5 p-4 rounded-xl border border-accent/20">
              <span className="text-sm uppercase font-black text-accent">Total a Receber</span>
              <span className="font-black text-3xl text-accent">R$ {selectedOrder?.total.toFixed(2)}</span>
            </div>
          </div>

          <DialogFooter className="flex-col sm:flex-col gap-3">
            <Button 
              className="w-full h-14 bg-accent hover:bg-accent/90 text-accent-foreground font-black uppercase tracking-widest text-xs shadow-lg shadow-accent/20"
              onClick={handleCloseOrder}
              disabled={isClosing}
            >
              {isClosing ? <Loader2 className="animate-spin" /> : (
                <>
                  <Wallet className="mr-2 h-5 w-5" /> Confirmar Pagamento e Liberar Mesa
                </>
              )}
            </Button>
            <Button 
              variant="outline" 
              className="w-full border-accent/20 hover:bg-accent/5 text-accent font-black uppercase text-[10px] h-10"
              onClick={() => setSelectedOrder(null)}
              disabled={isClosing}
            >
              <X className="mr-2 h-3 w-3" /> Cancelar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
