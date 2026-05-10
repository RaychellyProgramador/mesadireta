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
  Plus,
  ShoppingCart,
  Trash2,
  User as UserIcon,
  Clock,
  CreditCard,
  Banknote,
  ArrowLeft,
  QrCode,
  Copy,
  Check
} from "lucide-react";
import { User, Order, OrderItem, Company } from '@/lib/types';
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
import Image from 'next/image';

const QUICK_MENU = [
  { name: "Café Expresso", price: 6.00 },
  { name: "Água Mineral", price: 4.50 },
  { name: "Pudim de Leite", price: 12.00 },
  { name: "Cerveja Heineken", price: 12.00 },
  { name: "Suco de Laranja", price: 9.00 },
];

export default function CashierPage() {
  const { user, loading: loadingAuth } = useUser();
  const db = useFirestore();
  const { toast } = useToast();
  const notifiedBills = useRef<Set<string>>(new Set());
  
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [isClosing, setIsClosing] = useState(false);
  const [isAddingItem, setIsAddingItem] = useState(false);
  const [paymentStep, setPaymentStep] = useState<'details' | 'payment'>('details');
  const [showPixDialog, setShowPixDialog] = useState(false);
  const [copied, setCopied] = useState(false);

  const userDocRef = useMemo(() => {
    if (!db || !user) return null;
    return doc(db, 'users', user.uid);
  }, [db, user?.uid]);
  
  const { data: profile, loading: loadingProfile } = useDoc<User>(userDocRef);

  const companyRef = useMemo(() => {
    if (!db || !profile?.companyId) return null;
    return doc(db, 'companies', profile.companyId);
  }, [db, profile?.companyId]);

  const { data: company } = useDoc<Company>(companyRef);

  const activeOrdersQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(
      collection(db, 'orders'),
      where('companyId', '==', profile.companyId),
      where('status', 'in', ['open', 'billing'])
    );
  }, [db, profile?.companyId]);

  const { data: orders, loading: loadingOrders } = useCollection<Order>(activeOrdersQuery);

  const currentOrder = useMemo(() => {
    if (!selectedOrderId || !orders) return null;
    return orders.find(o => o.id === selectedOrderId) || null;
  }, [selectedOrderId, orders]);

  const ordersAwaitingApproval = useMemo(() => {
    if (!orders) return [];
    return orders.filter(order => order.items.some(item => item.status === 'awaiting_approval'));
  }, [orders]);

  const billingOrders = useMemo(() => {
    if (!orders) return [];
    return orders.filter(order => order.status === 'billing');
  }, [orders]);

  useEffect(() => {
    if (billingOrders.length > 0) {
      billingOrders.forEach(order => {
        if (!notifiedBills.current.has(order.id)) {
          toast({ title: "Conta Solicitada", description: `Mesa #${order.tableNumber} pediu a conta.` });
          notifiedBills.current.add(order.id);
        }
      });
    }
  }, [billingOrders, toast]);

  const handleApproveAllInOrder = (order: Order) => {
    if (!db) return;
    const updatedItems = order.items.map(item => item.status === 'awaiting_approval' ? { ...item, status: 'pending' as const } : item);
    const orderRef = doc(db, 'orders', order.id);
    updateDoc(orderRef, { items: updatedItems, updatedAt: Date.now() })
      .catch(e => errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: orderRef.path, operation: 'update', requestResourceData: { items: updatedItems }
      })));
  };

  const handleAddItemToOrder = async (itemName: string, itemPrice: number) => {
    if (!db || !currentOrder) return;
    setIsAddingItem(true);
    const newItem: OrderItem = {
      id: Math.random().toString(36).substring(7),
      productId: 'cashier-add',
      productName: itemName,
      quantity: 1,
      price: itemPrice,
      status: 'delivered',
      createdAt: Date.now()
    };
    const updatedItems = [...currentOrder.items, newItem];
    const newTotal = currentOrder.total + itemPrice;
    const orderRef = doc(db, 'orders', currentOrder.id);
    updateDoc(orderRef, { items: updatedItems, total: newTotal, updatedAt: Date.now() })
      .catch(e => errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: orderRef.path, operation: 'update', requestResourceData: { items: updatedItems, total: newTotal }
      })))
      .finally(() => setIsAddingItem(false));
  };

  const handleRemoveItemFromOrder = (itemId: string) => {
    if (!db || !currentOrder) return;
    const itemToRemove = currentOrder.items.find(i => i.id === itemId);
    if (!itemToRemove) return;
    const updatedItems = currentOrder.items.filter(i => i.id !== itemId);
    const newTotal = currentOrder.total - (itemToRemove.price * itemToRemove.quantity);
    const orderRef = doc(db, 'orders', currentOrder.id);
    updateDoc(orderRef, { items: updatedItems, total: Math.max(0, newTotal), updatedAt: Date.now() })
      .catch(e => errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: orderRef.path, operation: 'update', requestResourceData: { items: updatedItems, total: newTotal }
      })));
  };

  const handleCloseOrder = (method?: string) => {
    if (!db || !currentOrder) return;
    setIsClosing(true);
    const orderRef = doc(db, 'orders', currentOrder.id);
    updateDoc(orderRef, { status: 'closed', updatedAt: Date.now() })
      .then(() => {
        toast({ title: "Conta Encerrada" });
        setSelectedOrderId(null);
        setPaymentStep('details');
        setShowPixDialog(false);
      })
      .finally(() => setIsClosing(false));
  };

  const handleCopyPixKey = () => {
    if (company?.settings?.pixKey) {
      navigator.clipboard.writeText(company.settings.pixKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast({ title: "Chave PIX Copiada" });
    }
  };

  if (loadingAuth || loadingProfile) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;

  return (
    <div className="p-4 md:p-6 lg:p-8">
      <header className="mb-6 md:mb-8 flex flex-col gap-2">
        <h1 className="text-2xl font-bold md:text-3xl text-primary uppercase">Frente de Caixa</h1>
        <p className="text-sm text-muted-foreground">Gerencie pagamentos e valide pedidos.</p>
      </header>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-6 mb-8">
        <Card className="rounded-2xl bg-primary/5 border-none p-4">
          <p className="text-xs text-muted-foreground uppercase font-bold">Vendas Hoje</p>
          <p className="text-xl font-black mt-1">R$ {orders?.reduce((acc, o) => o.status === 'closed' ? acc + o.total : acc, 0).toFixed(2) || '0,00'}</p>
        </Card>
        <Card className="rounded-2xl border-none p-4 bg-accent/5">
          <p className="text-xs text-muted-foreground uppercase font-bold">Mesas Ativas</p>
          <p className="text-xl font-black mt-1">{orders?.filter(o => o.status !== 'closed').length || 0}</p>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2 rounded-2xl border-border/50 shadow-xl overflow-hidden">
          <CardHeader className="border-b bg-muted/30 py-4"><CardTitle className="text-lg">Novos Pedidos</CardTitle></CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader><TableRow className="bg-muted/50"><TableHead>Mesa</TableHead><TableHead>Itens</TableHead><TableHead className="text-right">Ação</TableHead></TableRow></TableHeader>
              <TableBody>
                {ordersAwaitingApproval.map(order => (
                  <TableRow key={order.id}>
                    <TableCell className="font-black text-xl">#{order.tableNumber}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {order.items.filter(i => i.status === 'awaiting_approval').map(item => (
                          <Badge key={item.id} variant="outline" className="text-[10px]">{item.quantity}x {item.productName}</Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" className="rounded-xl h-10 font-bold" onClick={() => handleApproveAllInOrder(order)}>Salvar</Button>
                    </TableCell>
                  </TableRow>
                ))}
                {ordersAwaitingApproval.length === 0 && <TableRow><TableCell colSpan={3} className="h-40 text-center text-muted-foreground">Nenhum pedido pendente</TableCell></TableRow>}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-accent/20 bg-accent/5">
          <CardHeader className="py-4 border-b border-accent/10"><CardTitle className="text-lg text-accent">Pedidos de Conta</CardTitle></CardHeader>
          <CardContent className="p-4 space-y-3">
            {billingOrders.map(order => (
              <div key={order.id} className="p-4 rounded-xl border-2 border-accent/20 bg-card cursor-pointer hover:bg-accent/10 transition-all active:scale-95" onClick={() => setSelectedOrderId(order.id)}>
                <div className="flex justify-between items-center">
                  <span className="font-black text-xl">Mesa #{order.tableNumber}</span>
                  <span className="text-accent font-black">R$ {order.total.toFixed(2)}</span>
                </div>
              </div>
            ))}
            {billingOrders.length === 0 && <div className="text-center py-10 text-muted-foreground text-xs uppercase font-bold">Nenhuma conta solicitada</div>}
          </CardContent>
        </Card>
      </div>

      <Dialog open={!!selectedOrderId} onOpenChange={(open) => !open && setSelectedOrderId(null)}>
        <DialogContent className="max-w-none w-screen h-screen border-none flex flex-col p-0 m-0 rounded-none overflow-hidden z-[60]">
          <DialogHeader className="p-6 bg-muted/50 border-b">
            <DialogTitle className="text-3xl font-black uppercase tracking-tight text-center">Mesa #{currentOrder?.tableNumber}</DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-hidden flex flex-col md:flex-row gap-6 p-6">
            <div className="flex-1 flex flex-col min-w-0 bg-muted/10 rounded-2xl p-4 md:p-6">
              <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-4">Consumo</h3>
              <ScrollArea className="flex-1">
                <div className="space-y-2">
                  {currentOrder?.items.map((item, idx) => (
                    <div key={idx} className="flex justify-between items-center p-3 bg-card rounded-xl border border-border/50 group">
                      <div className="flex flex-col">
                        <span className="font-bold text-sm uppercase">{item.quantity}x {item.productName}</span>
                        <span className="text-[10px] text-muted-foreground">R$ {item.price.toFixed(2)} un.</span>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="font-black text-base">R$ {(item.quantity * item.price).toFixed(2)}</span>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive opacity-0 group-hover:opacity-100" onClick={() => handleRemoveItemFromOrder(item.id)}><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </div>
            <div className="w-full md:w-[400px] flex flex-col gap-6">
              <Card className="rounded-2xl border-primary/20 bg-primary/5 flex-1 flex flex-col">
                <CardHeader className="py-4 border-b border-primary/10">
                  <CardTitle className="text-xs uppercase font-bold">{paymentStep === 'details' ? 'Lançamento Rápido' : 'Pagamento'}</CardTitle>
                </CardHeader>
                <CardContent className="p-4 flex-1">
                  {paymentStep === 'details' ? (
                    <div className="grid gap-2">
                      {QUICK_MENU.map((item, idx) => (
                        <Button key={idx} variant="outline" className="h-12 justify-between rounded-xl px-4" onClick={() => handleAddItemToOrder(item.name, item.price)}>
                          <span className="text-xs font-bold">{item.name}</span>
                          <span className="text-primary text-xs">R$ {item.price.toFixed(2)}</span>
                        </Button>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <Button className="w-full h-16 rounded-2xl bg-emerald-500/10 border-emerald-500/20 text-emerald-600 flex justify-between px-6" onClick={() => setShowPixDialog(true)}>
                        <div className="flex items-center gap-4"><QrCode /> <span className="font-bold">PIX</span></div>
                        <ArrowLeft className="rotate-180" />
                      </Button>
                      <Button className="w-full h-16 rounded-2xl bg-blue-500/10 border-blue-500/20 text-blue-600 flex justify-between px-6" onClick={() => handleCloseOrder('Cartão')}>
                        <div className="flex items-center gap-4"><CreditCard /> <span className="font-bold">Cartão</span></div>
                        <ArrowLeft className="rotate-180" />
                      </Button>
                      <Button className="w-full h-16 rounded-2xl bg-amber-500/10 border-amber-500/20 text-amber-600 flex justify-between px-6" onClick={() => handleCloseOrder('Dinheiro')}>
                        <div className="flex items-center gap-4"><Banknote /> <span className="font-bold">Dinheiro</span></div>
                        <ArrowLeft className="rotate-180" />
                      </Button>
                      <Button variant="ghost" className="w-full h-10 rounded-xl" onClick={() => setPaymentStep('details')}>Voltar</Button>
                    </div>
                  )}
                </CardContent>
                <div className="mt-auto p-6 border-t border-primary/10 bg-primary/5 space-y-4">
                  <div className="flex justify-between items-end">
                    <span className="text-xs uppercase font-bold text-muted-foreground">Total Geral</span>
                    <span className="text-3xl font-black text-primary">R$ {currentOrder?.total.toFixed(2)}</span>
                  </div>
                  {paymentStep === 'details' && (
                    <Button className="w-full h-14 rounded-2xl font-bold text-lg shadow-xl shadow-primary/20" onClick={() => setPaymentStep('payment')}>FECHAR CONTA</Button>
                  )}
                </div>
              </Card>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showPixDialog} onOpenChange={setShowPixDialog}>
        <DialogContent className="sm:max-w-md rounded-3xl">
          <DialogHeader className="items-center text-center">
            <div className="h-16 w-16 bg-primary/10 rounded-2xl flex items-center justify-center mb-4"><QrCode className="h-8 w-8 text-primary" /></div>
            <DialogTitle className="text-2xl font-black">PAGAMENTO VIA PIX</DialogTitle>
            <DialogDescription>Apresente o QR Code ao cliente</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center justify-center py-6 gap-6">
            <div className="relative h-64 w-64 bg-white p-4 rounded-3xl shadow-xl overflow-hidden border-8 border-primary/5">
              {company?.settings?.pixQrCode ? (
                <Image src={company.settings.pixQrCode} alt="PIX QR Code" fill className="object-contain p-2" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-muted-foreground text-[10px] text-center uppercase font-bold px-4">QR Code não configurado no painel ADM</div>
              )}
            </div>
            <div className="w-full space-y-2">
              <p className="text-[10px] font-bold text-muted-foreground uppercase text-center tracking-widest">Chave PIX</p>
              <Button variant="secondary" className="w-full h-14 rounded-xl border border-dashed flex justify-between px-4 group" onClick={handleCopyPixKey}>
                <span className="font-mono text-sm truncate max-w-[200px]">{company?.settings?.pixKey || 'Não cadastrada'}</span>
                {copied ? <Check className="text-emerald-500" /> : <Copy className="group-hover:text-primary transition-colors" />}
              </Button>
            </div>
          </div>
          <DialogFooter className="sm:justify-center">
            <Button className="h-14 w-full rounded-2xl font-bold text-lg" onClick={() => handleCloseOrder('PIX')}>PAGAMENTO RECEBIDO</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}