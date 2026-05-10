
"use client"

import { useState, useMemo, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  DollarSign,
  CreditCard,
  QrCode,
  Banknote,
  Loader2,
  Receipt,
  CheckCircle2,
  Copy,
  Printer,
  X,
  Bell,
  Eye,
  ArrowRight,
  Plus,
  Minus,
  Search,
  ShoppingCart,
  History,
  Clock,
  Percent,
  Coins
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Order, User, Company, Notification, Product, Category, OrderItem } from '@/lib/types';
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase } from '@/firebase';
import { doc, updateDoc, query, collection, where, addDoc, writeBatch } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';

// ─── Tipos locais ────────────────────────────────────────────────────────────
type PaymentMethod = 'pix' | 'card' | 'cash';
type ModalStep = 'methods' | 'pix' | 'card' | 'cash' | 'receipt' | 'add-items';

// ─── Helpers ─────────────────────────────────────────────────────────────────
const fmt = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const formatDateTime = (ts: number) =>
  new Date(ts).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });

const formatTime = (ts: number) =>
  new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

export default function CashierPage() {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  // Perfil do caixa
  const userDocRef = useMemo(() => db && user ? doc(db, 'users', user.uid) : null, [db, user?.uid]);
  const { data: profile } = useDoc<User>(userDocRef);

  // Dados da empresa para PIX e Taxa de Serviço
  const companyRef = useMemo(() => db && profile?.companyId ? doc(db, 'companies', profile.companyId) : null, [db, profile?.companyId]);
  const { data: company } = useDoc<Company>(companyRef);

  // Produtos e Categorias para adição rápida
  const productsQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(collection(db, 'products'), where('companyId', '==', profile.companyId), where('available', '==', true));
  }, [db, profile?.companyId]);
  const { data: allProducts } = useCollection<Product>(productsQuery);

  const categoriesQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(collection(db, 'categories'), where('companyId', '==', profile.companyId));
  }, [db, profile?.companyId]);
  const { data: allCategories } = useCollection<Category>(categoriesQuery);

  // Pedidos em status "billing" (aguardando pagamento)
  const billingQueryRaw = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(
      collection(db, 'orders'),
      where('companyId', '==', profile.companyId),
      where('status', '==', 'billing')
    );
  }, [db, profile?.companyId]);

  const { data: pendingOrdersRaw, loading } = useCollection<Order>(billingQueryRaw);

  const pendingOrders = useMemo(() => {
    if (!pendingOrdersRaw) return [];
    return [...pendingOrdersRaw].sort((a, b) => b.updatedAt - a.updatedAt);
  }, [pendingOrdersRaw]);

  // Pedidos fechados
  const closedQueryRaw = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(
      collection(db, 'orders'),
      where('companyId', '==', profile.companyId),
      where('status', '==', 'closed')
    );
  }, [db, profile?.companyId]);

  const { data: closedOrdersRaw } = useCollection<Order>(closedQueryRaw);
  
  const closedOrders = useMemo(() => {
    if (!closedOrdersRaw) return [];
    const startOfDay = new Date(); startOfDay.setHours(0,0,0,0);
    return [...closedOrdersRaw]
      .filter(o => (o.closedAt || 0) >= startOfDay.getTime())
      .sort((a, b) => (b.closedAt || 0) - (a.closedAt || 0));
  }, [closedOrdersRaw]);

  const totalHoje = useMemo(() => {
    return closedOrders.reduce((acc, o) => acc + (o.total || 0), 0) ?? 0;
  }, [closedOrders]);

  // Notificações
  const cashierNotifsQueryRaw = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(
      collection(db, 'notifications'),
      where('companyId', '==', profile.companyId),
      where('targetRole', '==', 'cashier'),
      where('read', '==', false)
    );
  }, [db, profile?.companyId]);
  
  const { data: cashierNotifs } = useCollection<Notification>(cashierNotifsQueryRaw);

  // Estados do Modal
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [modalStep, setModalStep] = useState<ModalStep>('methods');
  const [cashReceived, setCashReceived] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [includeServiceCharge, setIncludeServiceCharge] = useState(true);
  const [receiptData, setReceiptData] = useState<{
    order: Order; method: PaymentMethod; cashReceived?: number; cashChange?: number; paidAt: number;
    totalItems: number; serviceCharge: number;
  } | null>(null);

  // Estados para Adição de Itens
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCat, setSelectedCat] = useState<string | null>(null);
  const [tempCart, setTempCart] = useState<{ product: Product; qty: number }[]>([]);

  // Cálculos de Gorjeta
  const serviceChargePercent = company?.settings?.serviceCharge ?? 0;
  const itemsTotal = selectedOrder?.total ?? 0;
  const serviceChargeValue = (itemsTotal * serviceChargePercent) / 100;
  const finalServiceCharge = includeServiceCharge ? serviceChargeValue : 0;
  const grandTotal = itemsTotal + finalServiceCharge;

  const filteredProducts = useMemo(() => {
    if (!allProducts) return [];
    return allProducts.filter(p => 
      (!selectedCat || p.categoryId === selectedCat) &&
      (!searchTerm || p.name.toLowerCase().includes(searchTerm.toLowerCase()))
    );
  }, [allProducts, selectedCat, searchTerm]);

  const cashReceivedNum = parseFloat(cashReceived.replace(',', '.')) || 0;
  const cashChange = Math.max(0, cashReceivedNum - grandTotal);
  const needsChange = cashReceivedNum >= grandTotal;

  const openPayment = (order: Order) => {
    setSelectedOrder(order);
    setModalStep('methods');
    setCashReceived('');
    setIsProcessing(false);
    setIncludeServiceCharge(true);
  };

  const closeModal = () => {
    setSelectedOrder(null);
    setReceiptData(null);
    setModalStep('methods');
    setTempCart([]);
  };

  const addToTempCart = (p: Product) => {
    setTempCart(prev => {
      const ex = prev.find(i => i.product.id === p.id);
      if (ex) return prev.map(i => i.product.id === p.id ? { ...i, qty: i.qty + 1 } : i);
      return [...prev, { product: p, qty: 1 }];
    });
  };

  const removeFromTempCart = (pId: string) => {
    setTempCart(prev => {
      const ex = prev.find(i => i.product.id === pId);
      if (!ex) return prev;
      if (ex.qty === 1) return prev.filter(i => i.product.id !== pId);
      return prev.map(i => i.product.id === pId ? { ...i, qty: i.qty - 1 } : i);
    });
  };

  const saveAddedItems = async () => {
    if (!db || !selectedOrder || tempCart.length === 0) return;
    setIsProcessing(true);

    const now = Date.now();
    const newOrderItems: OrderItem[] = tempCart.map(i => ({
      id: `${i.product.id}-${now}-${Math.random().toString(36).slice(2)}`,
      productId: i.product.id,
      productName: i.product.name,
      quantity: i.qty,
      price: i.product.price,
      status: 'ready',
      createdAt: now
    }));

    const updatedItems = [...selectedOrder.items, ...newOrderItems];
    const newTotal = updatedItems.reduce((acc, i) => acc + (i.price * i.quantity), 0);

    try {
      await updateDoc(doc(db, 'orders', selectedOrder.id), {
        items: updatedItems,
        total: newTotal,
        updatedAt: now
      });
      toast({ title: "Itens adicionados com sucesso!" });
      setSelectedOrder({ ...selectedOrder, items: updatedItems, total: newTotal });
      setModalStep('methods');
      setTempCart([]);
    } catch (e) {
      toast({ variant: 'destructive', title: 'Erro ao atualizar pedido' });
    } finally {
      setIsProcessing(false);
    }
  };

  const finalizePayment = async (method: PaymentMethod) => {
    if (!db || !selectedOrder || !profile?.companyId) return;
    setIsProcessing(true);

    const paidAt = Date.now();
    const batch = writeBatch(db);
    
    const orderRef = doc(db, 'orders', selectedOrder.id);
    const tableRef = doc(db, 'tables', selectedOrder.tableId);

    const orderUpdate: any = {
      status: 'closed',
      paymentMethod: method,
      paymentStatus: 'paid',
      closedAt: paidAt,
      updatedAt: paidAt,
      totalItems: itemsTotal,
      serviceChargePaid: finalServiceCharge,
      total: grandTotal,
    };

    if (method === 'cash') {
      orderUpdate.cashReceived = cashReceivedNum;
      orderUpdate.cashChange = cashChange;
    }

    const tableUpdate = {
      status: 'available',
      currentOrderId: null,
      waiterId: null,
      waiterName: null,
      clientName: null,
      guestsCount: 0,
      lastUpdated: paidAt,
    };

    try {
      batch.update(orderRef, orderUpdate);
      batch.update(tableRef, tableUpdate);
      
      // Se houve pagamento de gorjeta, notifica o garçom
      if (finalServiceCharge > 0) {
        const notifRef = doc(collection(db, 'notifications'));
        batch.set(notifRef, {
          companyId: profile.companyId,
          type: 'tip_received',
          targetRole: 'waiter',
          targetUserId: selectedOrder.waiterId,
          tableNumber: selectedOrder.tableNumber,
          tableId: selectedOrder.tableId,
          orderId: selectedOrder.id,
          message: `💰 Gorjeta Recebida! A Mesa #${selectedOrder.tableNumber} pagou ${fmt(finalServiceCharge)} de taxa de serviço.`,
          read: false,
          createdAt: paidAt
        });
      }

      await batch.commit();

      setReceiptData({
        order: { ...selectedOrder, ...orderUpdate },
        method,
        cashReceived: method === 'cash' ? cashReceivedNum : undefined,
        cashChange: method === 'cash' ? cashChange : undefined,
        paidAt,
        totalItems: itemsTotal,
        serviceCharge: finalServiceCharge
      });
      setModalStep('receipt');
    } catch (e) {
      console.error("Erro no checkout:", e);
      toast({ 
        variant: 'destructive', 
        title: 'Erro ao finalizar pagamento', 
        description: 'Verifique a conexão ou as permissões do sistema.' 
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const copyPix = (key: string) => {
    if (!key) return;
    navigator.clipboard.writeText(key);
    toast({ title: 'Chave PIX copiada!' });
  };

  if (loading) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;

  return (
    <div className="p-4 md:p-6 lg:p-8 space-y-8">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold md:text-3xl text-primary font-headline uppercase tracking-tight">Frente de Caixa</h1>
          <p className="text-sm text-muted-foreground mt-1">Conferência de itens e processamento de pagamentos.</p>
        </div>
        <Card className="rounded-2xl px-6 py-3 bg-primary/10 border-primary/20 flex flex-col items-center justify-center shadow-lg shadow-primary/5">
          <span className="text-[10px] font-black text-primary uppercase tracking-widest">Faturamento Hoje</span>
          <span className="text-xl font-black">{fmt(totalHoje)}</span>
        </Card>
      </header>

      {cashierNotifs && cashierNotifs.length > 0 && (
        <div className="space-y-2">
          {cashierNotifs.map((notif) => (
            <div key={notif.id} className="flex items-center justify-between rounded-2xl border border-primary/30 bg-primary/5 px-6 py-4 animate-in slide-in-from-top-2">
              <div className="flex items-center gap-4">
                <Bell className="h-5 w-5 text-primary animate-bounce" />
                <p className="text-sm font-bold uppercase tracking-tight">{notif.message}</p>
              </div>
              <Button 
                variant="ghost" 
                size="sm" 
                className="h-8 rounded-lg uppercase font-bold text-[10px]"
                onClick={async () => {
                  if (!db) return;
                  await updateDoc(doc(db, 'notifications', notif.id), { read: true });
                }}
              >
                Entendido
              </Button>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-black uppercase tracking-tighter font-headline">Contas Pendentes</h2>
          <Badge variant="outline" className="font-bold border-amber-500/30 text-amber-500 uppercase text-[10px]">
            {pendingOrders.length} aguardando
          </Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {pendingOrders.map(order => (
            <Card key={order.id} className="rounded-[2.5rem] border-amber-500/20 bg-card hover:border-amber-500/40 transition-all overflow-hidden shadow-xl group">
              <CardHeader className="p-8 pb-4 flex flex-row items-center justify-between border-b border-dashed">
                <div>
                  <CardTitle className="text-3xl font-black font-headline">Mesa #{order.tableNumber}</CardTitle>
                  <p className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">{order.clientName || 'Consumidor'}</p>
                </div>
                <div className="h-14 w-14 rounded-2xl bg-amber-500/10 flex items-center justify-center text-amber-500">
                  <Receipt className="h-7 w-7" />
                </div>
              </CardHeader>
              <CardContent className="p-8 space-y-6">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Produtos Consumidos</span>
                    <Badge variant="secondary" className="text-[9px] font-bold">{order.items.length} itens</Badge>
                  </div>
                  <ScrollArea className="h-32 pr-4 -mr-4">
                    <div className="space-y-2">
                      {order.items.map(item => (
                        <div key={item.id} className="flex justify-between items-center text-[11px] font-bold uppercase group/item">
                          <span className="text-muted-foreground"><span className="text-primary">{item.quantity}x</span> {item.productName}</span>
                          <span className="font-black">{fmt(item.price * item.quantity)}</span>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </div>
                
                <div className="flex flex-col gap-2 bg-primary/5 p-5 rounded-3xl border border-primary/10 shadow-inner">
                  <div className="flex justify-between items-center opacity-60">
                    <span className="text-[9px] font-black uppercase tracking-widest">Subtotal Itens</span>
                    <span className="text-xs font-black">{fmt(order.total)}</span>
                  </div>
                  <div className="flex justify-between items-center text-primary/80">
                    <span className="text-[9px] font-black uppercase tracking-widest flex items-center gap-1">
                      <Percent className="h-2 w-2" /> Gorjeta ({serviceChargePercent}%)
                    </span>
                    <span className="text-xs font-black">{fmt((order.total * serviceChargePercent) / 100)}</span>
                  </div>
                  <div className="border-t border-dashed border-primary/20 pt-2 flex justify-between items-center">
                    <span className="text-xs font-black uppercase tracking-widest text-primary/60">Total Estimado</span>
                    <span className="text-2xl font-black text-primary tracking-tighter">{fmt(order.total * (1 + serviceChargePercent / 100))}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                   <Button variant="outline" className="h-14 rounded-2xl font-black uppercase text-[10px] tracking-widest gap-2" onClick={() => openPayment(order)}>
                      <Eye className="h-4 w-4" /> Conferir
                   </Button>
                   <Button className="h-14 rounded-2xl font-black uppercase text-[10px] tracking-widest gap-2 shadow-lg shadow-primary/20" onClick={() => openPayment(order)}>
                      Receber <ArrowRight className="h-4 w-4" />
                   </Button>
                </div>
              </CardContent>
            </Card>
          ))}
          {pendingOrders.length === 0 && (
            <div className="col-span-full py-24 border-2 border-dashed rounded-[3rem] bg-muted/5 flex flex-col items-center justify-center opacity-40">
              <CheckCircle2 className="h-16 w-16 text-emerald-500 mb-4" />
              <p className="text-lg font-black uppercase">Tudo em dia!</p>
              <p className="text-xs font-bold uppercase tracking-widest">Nenhuma conta pendente no momento.</p>
            </div>
          )}
        </div>
      </div>

      <div className="space-y-4 pt-8 border-t border-border/50">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-black uppercase tracking-tighter font-headline flex items-center gap-2">
            <History className="h-5 w-5 text-muted-foreground" />
            Vendas Concluídas Recentes
          </h2>
          <Badge variant="secondary" className="font-bold text-[10px] uppercase">
            {closedOrders.length} hoje
          </Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {closedOrders.map(order => (
            <Card key={order.id} className="rounded-2xl border-none bg-muted/20 hover:bg-muted/30 transition-colors shadow-sm overflow-hidden border border-transparent hover:border-border/50">
              <CardContent className="p-5 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center font-black text-xs">
                      #{order.tableNumber}
                    </div>
                    <span className="text-[10px] font-black uppercase tracking-widest truncate max-w-[80px]">
                      {order.clientName || 'Consumidor'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-[9px] font-bold text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {order.closedAt ? formatTime(order.closedAt) : '--:--'}
                  </div>
                </div>
                
                <div className="flex items-center justify-between mt-1">
                  <div className="flex flex-col">
                    <span className="text-[9px] font-bold uppercase text-muted-foreground tracking-widest">Valor Pago</span>
                    <span className="text-lg font-black tracking-tighter">{fmt(order.total)}</span>
                  </div>
                  <Badge variant="outline" className={cn(
                    "text-[9px] font-black uppercase px-2 py-0.5",
                    order.paymentMethod === 'pix' ? "border-emerald-500/50 text-emerald-500 bg-emerald-500/5" :
                    order.paymentMethod === 'card' ? "border-blue-500/50 text-blue-500 bg-blue-500/5" :
                    "border-amber-500/50 text-amber-500 bg-amber-500/5"
                  )}>
                    {order.paymentMethod === 'pix' ? 'PIX' : order.paymentMethod === 'card' ? 'CARD' : 'CASH'}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          ))}
          {closedOrders.length === 0 && (
            <div className="col-span-full py-12 text-center opacity-30">
              <p className="text-xs font-bold uppercase tracking-widest italic">Nenhuma venda registrada ainda hoje.</p>
            </div>
          )}
        </div>
      </div>

      <Dialog open={!!selectedOrder} onOpenChange={closeModal}>
        <DialogContent className="sm:max-w-md rounded-[3rem] p-0 border-none shadow-2xl overflow-hidden bg-background">
          {modalStep === 'methods' && selectedOrder && (
            <div className="animate-in fade-in zoom-in-95 duration-300">
              <DialogHeader className="p-8 pb-4">
                <DialogTitle className="text-3xl font-black uppercase tracking-tighter font-headline leading-none">Cerrar <span className="text-primary">Mesa #{selectedOrder.tableNumber}</span></DialogTitle>
                <DialogDescription className="text-[10px] font-black uppercase text-muted-foreground tracking-widest mt-2">Confirme o consumo e escolha o pagamento</DialogDescription>
              </DialogHeader>
              <div className="px-8 pb-8 space-y-6">
                <ScrollArea className="max-h-48 rounded-2xl border p-4 bg-muted/20">
                   <div className="space-y-3">
                      {selectedOrder.items.map(item => (
                        <div key={item.id} className="flex justify-between text-[11px] font-bold uppercase border-b border-dashed pb-2 last:border-0 last:pb-0">
                           <span className="text-muted-foreground">{item.quantity}x {item.productName}</span>
                           <span className="font-black">{fmt(item.price * item.quantity)}</span>
                        </div>
                      ))}
                      
                      <div className="pt-4 space-y-1">
                        <div className="flex justify-between text-[10px] font-bold uppercase opacity-60">
                          <span>Subtotal Itens</span>
                          <span>{fmt(itemsTotal)}</span>
                        </div>
                        <div className={cn("flex justify-between text-[10px] font-bold uppercase transition-all", includeServiceCharge ? "text-primary/80" : "text-muted-foreground line-through")}>
                          <span>Taxa de Serviço ({serviceChargePercent}%)</span>
                          <span>{fmt(serviceChargeValue)}</span>
                        </div>
                      </div>
                   </div>
                </ScrollArea>

                <div className="flex items-center justify-between p-4 bg-muted/20 rounded-2xl border border-dashed">
                  <div className="space-y-0.5">
                    <Label className="text-[10px] font-black uppercase">Aceitar Taxa de Serviço</Label>
                    <p className="text-[8px] text-muted-foreground uppercase">Opcional conforme preferência do cliente</p>
                  </div>
                  <Switch checked={includeServiceCharge} onCheckedChange={setIncludeServiceCharge} />
                </div>
                
                <div className="flex flex-col gap-3">
                  <div className="flex justify-between items-center bg-primary p-6 rounded-3xl shadow-xl shadow-primary/20">
                    <span className="text-[10px] font-black uppercase text-primary-foreground tracking-widest">Total Geral</span>
                    <span className="text-3xl font-black text-primary-foreground tracking-tighter">{fmt(grandTotal)}</span>
                  </div>
                  <Button 
                    variant="outline" 
                    className="h-12 rounded-2xl border-primary/30 text-primary font-bold uppercase text-[10px] tracking-widest gap-2 bg-primary/5 hover:bg-primary/10"
                    onClick={() => setModalStep('add-items')}
                  >
                    <Plus className="h-4 w-4" /> Adicionar mais itens
                  </Button>
                </div>

                <div className="grid grid-cols-1 gap-3 pt-2">
                  <button onClick={() => setModalStep('pix')} className="flex items-center gap-4 h-20 rounded-2xl border-2 border-emerald-500/20 bg-emerald-500/5 px-6 transition-all hover:border-emerald-500 hover:bg-emerald-500/10 active:scale-95 group">
                    <div className="h-12 w-12 rounded-xl bg-emerald-500 text-white flex items-center justify-center shadow-lg"><QrCode className="h-6 w-6" /></div>
                    <div className="text-left"><p className="font-black text-sm uppercase">PIX</p><p className="text-[9px] font-bold text-muted-foreground uppercase">Instantâneo / Sem Taxa</p></div>
                  </button>
                  <button onClick={() => setModalStep('card')} className="flex items-center gap-4 h-20 rounded-2xl border-2 border-blue-500/20 bg-blue-500/5 px-6 transition-all hover:border-blue-500 hover:bg-blue-500/10 active:scale-95 group">
                    <div className="h-12 w-12 rounded-xl bg-blue-500 text-white flex items-center justify-center shadow-lg"><CreditCard className="h-6 w-6" /></div>
                    <div className="text-left"><p className="font-black text-sm uppercase">Cartão</p><p className="text-[9px] font-bold text-muted-foreground uppercase">Débito ou Crédito</p></div>
                  </button>
                  <button onClick={() => setModalStep('cash')} className="flex items-center gap-4 h-20 rounded-2xl border-2 border-amber-500/20 bg-amber-500/5 px-6 transition-all hover:border-amber-500 hover:bg-amber-500/10 active:scale-95 group">
                    <div className="h-12 w-12 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-lg"><Banknote className="h-6 w-6" /></div>
                    <div className="text-left"><p className="font-black text-sm uppercase">Dinheiro</p><p className="text-[9px] font-bold text-muted-foreground uppercase">Recebimento em Espécie</p></div>
                  </button>
                </div>
              </div>
            </div>
          )}

          {modalStep === 'add-items' && selectedOrder && (
            <div className="animate-in slide-in-from-right-8 duration-300 h-[90vh] flex flex-col">
              <DialogHeader className="p-8 pb-4 flex flex-row items-center gap-4 border-b">
                <button onClick={() => setModalStep('methods')} className="h-10 w-10 rounded-full bg-muted flex items-center justify-center shrink-0"><X className="h-5 w-5" /></button>
                <div className="min-w-0">
                  <DialogTitle className="text-xl font-black uppercase tracking-tighter font-headline truncate">Adicionar ao Pedido</DialogTitle>
                  <DialogDescription className="text-[9px] font-bold uppercase tracking-widest truncate">Mesa #{selectedOrder.tableNumber}</DialogDescription>
                </div>
              </DialogHeader>
              
              <div className="p-4 bg-muted/20 border-b space-y-3">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input 
                    placeholder="Buscar produto..." 
                    className="pl-10 h-10 rounded-xl bg-background border-none shadow-inner"
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                  />
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
                  <button 
                    className={cn("px-4 py-2 rounded-xl text-[9px] font-black uppercase whitespace-nowrap border-2 transition-all", !selectedCat ? "bg-primary text-white border-primary" : "bg-card border-transparent")}
                    onClick={() => setSelectedCat(null)}
                  >
                    Todos
                  </button>
                  {allCategories?.map(c => (
                    <button 
                      key={c.id}
                      className={cn("px-4 py-2 rounded-xl text-[9px] font-black uppercase whitespace-nowrap border-2 transition-all", selectedCat === c.id ? "bg-primary text-white border-primary" : "bg-card border-transparent")}
                      onClick={() => setSelectedCat(c.id)}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>

              <ScrollArea className="flex-1 p-4">
                <div className="grid grid-cols-2 gap-3 pb-4">
                  {filteredProducts.map(p => {
                    const qty = tempCart.find(i => i.product.id === p.id)?.qty || 0;
                    return (
                      <Card 
                        key={p.id} 
                        className={cn("rounded-2xl border-none shadow-sm transition-all active:scale-95", qty > 0 ? "bg-primary/10 ring-2 ring-primary" : "bg-card")}
                        onClick={() => addToTempCart(p)}
                      >
                        <CardContent className="p-3 space-y-2">
                          <div>
                            <p className="text-[10px] font-black uppercase leading-tight line-clamp-2">{p.name}</p>
                            <p className="text-xs font-black text-primary mt-1">{fmt(p.price)}</p>
                          </div>
                          {qty > 0 && (
                            <div className="flex items-center justify-between bg-background/50 rounded-lg p-1">
                              <button onClick={(e) => { e.stopPropagation(); removeFromTempCart(p.id); }} className="h-6 w-6 rounded-md bg-muted flex items-center justify-center"><Minus className="h-3 w-3" /></button>
                              <span className="text-xs font-black">{qty}</span>
                              <button onClick={(e) => { e.stopPropagation(); addToTempCart(p); }} className="h-6 w-6 rounded-md bg-primary text-white flex items-center justify-center"><Plus className="h-3 w-3" /></button>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    )
                  })}
                </div>
              </ScrollArea>

              <div className="p-8 border-t bg-card">
                <div className="flex justify-between items-center mb-6">
                  <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Itens para Adicionar</span>
                  <span className="text-xl font-black text-primary">{fmt(tempCart.reduce((acc, i) => acc + (i.product.price * i.qty), 0))}</span>
                </div>
                <Button 
                  className="w-full h-16 rounded-2xl font-black uppercase tracking-widest text-xs gap-3 shadow-xl shadow-primary/20"
                  onClick={saveAddedItems}
                  disabled={isProcessing || tempCart.length === 0}
                >
                  {isProcessing ? <Loader2 className="animate-spin" /> : <><CheckCircle2 /> Confirmar e Voltar</>}
                </Button>
              </div>
            </div>
          )}

          {modalStep === 'pix' && selectedOrder && (
            <div className="animate-in slide-in-from-right-8 duration-300">
              <DialogHeader className="p-8 pb-4 flex flex-row items-center gap-4">
                <button onClick={() => setModalStep('methods')} className="h-10 w-10 rounded-full bg-muted flex items-center justify-center"><X className="h-5 w-5" /></button>
                <div>
                  <DialogTitle className="text-2xl font-black uppercase tracking-tighter font-headline">Receber via PIX</DialogTitle>
                  <DialogDescription className="text-[10px] font-bold uppercase tracking-widest">Aguarde o comprovante no banco</DialogDescription>
                </div>
              </DialogHeader>
              <div className="px-8 pb-8 flex flex-col items-center gap-6">
                <div className="h-64 w-64 rounded-[3rem] bg-white p-6 shadow-2xl border-4 border-emerald-500/20 flex items-center justify-center">
                  {company?.settings?.pixQrCode ? (
                    <img src={company.settings.pixQrCode} className="h-full w-full object-contain" alt="QR PIX" />
                  ) : (
                    <QrCode className="h-32 w-32 text-emerald-500/10" />
                  )}
                </div>
                <div className="w-full bg-muted/50 rounded-2xl p-5 border space-y-2">
                  <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Chave para Cópia</p>
                  <div className="flex justify-between items-center gap-4">
                    <span className="font-mono text-sm font-bold truncate text-primary">{company?.settings?.pixKey || 'Não configurada'}</span>
                    <Button size="icon" variant="ghost" className="h-9 w-9 rounded-xl" onClick={() => copyPix(company?.settings?.pixKey || '')}><Copy className="h-4 w-4" /></Button>
                  </div>
                </div>
                <Button className="w-full h-16 rounded-2xl bg-emerald-500 hover:bg-emerald-600 font-black uppercase tracking-widest text-xs gap-3 shadow-xl shadow-emerald-500/20" onClick={() => finalizePayment('pix')} disabled={isProcessing}>
                  {isProcessing ? <Loader2 className="animate-spin" /> : <><CheckCircle2 /> Confirmar Recebimento</>}
                </Button>
              </div>
            </div>
          )}

          {modalStep === 'cash' && selectedOrder && (
            <div className="animate-in slide-in-from-right-8 duration-300">
              <DialogHeader className="p-8 pb-4 flex flex-row items-center gap-4">
                <button onClick={() => setModalStep('methods')} className="h-10 w-10 rounded-full bg-muted flex items-center justify-center"><X className="h-5 w-5" /></button>
                <div>
                  <DialogTitle className="text-2xl font-black uppercase tracking-tighter font-headline">Receber Dinheiro</DialogTitle>
                  <DialogDescription className="text-[10px] font-bold uppercase tracking-widest">Informe o valor entregue pelo cliente</DialogDescription>
                </div>
              </DialogHeader>
              <div className="px-8 pb-8 space-y-6">
                <div className="space-y-2">
                  <div className="relative">
                    <span className="absolute left-5 top-1/2 -translate-y-1/2 font-black text-2xl text-muted-foreground">R$</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="0,00"
                      className="w-full h-24 rounded-3xl pl-16 text-5xl font-black border-2 border-primary/20 bg-card outline-none focus:border-primary transition-all px-4 shadow-inner"
                      value={cashReceived}
                      onChange={e => setCashReceived(e.target.value.replace(/[^0-9,]/g, ''))}
                      autoFocus
                    />
                  </div>
                </div>
                {cashReceivedNum > 0 && (
                  <div className={cn(
                    "p-6 rounded-[2rem] border-2 flex justify-between items-center transition-all animate-in zoom-in-95",
                    needsChange ? "bg-emerald-500/5 border-emerald-500/30" : "bg-destructive/5 border-destructive/30"
                  )}>
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{needsChange ? 'Troco' : 'Faltam'}</p>
                      <p className={cn("text-4xl font-black tracking-tighter", needsChange ? "text-emerald-500" : "text-destructive")}>
                        {needsChange ? fmt(cashChange) : fmt(grandTotal - cashReceivedNum)}
                      </p>
                    </div>
                    <div className={cn("h-16 w-16 rounded-full flex items-center justify-center", needsChange ? "bg-emerald-500 text-white" : "bg-destructive text-white")}>
                      <DollarSign className="h-8 w-8" />
                    </div>
                  </div>
                )}
                <Button 
                  className="w-full h-16 rounded-2xl bg-amber-500 hover:bg-amber-600 font-black uppercase tracking-widest text-xs gap-3 shadow-xl shadow-amber-500/20" 
                  onClick={() => finalizePayment('cash')} 
                  disabled={isProcessing || !needsChange}
                >
                  {isProcessing ? <Loader2 className="animate-spin" /> : <><CheckCircle2 /> Finalizar Venda</>}
                </Button>
              </div>
            </div>
          )}

          {modalStep === 'receipt' && receiptData && (
            <div className="animate-in zoom-in-95 duration-500">
              <DialogHeader className="p-8 pb-4 flex flex-col items-center text-center gap-4">
                <div className="h-20 w-20 rounded-[2.5rem] bg-emerald-500 flex items-center justify-center text-white shadow-xl shadow-emerald-500/20 animate-bounce">
                  <CheckCircle2 className="h-10 w-10" />
                </div>
                <div>
                  <DialogTitle className="text-2xl font-black uppercase tracking-tighter font-headline">Pago!</DialogTitle>
                  <DialogDescription className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Venda processada com sucesso</DialogDescription>
                </div>
              </DialogHeader>
              <div className="px-8 pb-8">
                <div id="receipt-print" className="rounded-3xl border-2 border-dashed border-black p-6 font-mono text-[11px] bg-white text-black space-y-4 shadow-sm">
                  <div className="text-center border-b border-dashed border-black pb-4">
                    <p className="font-black text-sm uppercase tracking-widest">{company?.name || 'MesaDireta'}</p>
                    <p className="text-[9px] uppercase font-bold opacity-70">{formatDateTime(receiptData.paidAt)}</p>
                  </div>
                  <div className="space-y-1.5 py-2">
                    <div className="flex justify-between uppercase"><span className="opacity-70 font-bold">Mesa</span><span className="font-black">#{receiptData.order.tableNumber}</span></div>
                    <div className="flex justify-between uppercase"><span className="opacity-70 font-bold">Cliente</span><span className="font-black">{receiptData.order.clientName || 'CONSUMIDOR'}</span></div>
                    <div className="flex justify-between uppercase"><span className="opacity-70 font-bold">Atendente</span><span className="font-black">{receiptData.order.waiterName || '-'}</span></div>
                    <div className="flex justify-between uppercase"><span className="opacity-70 font-bold">Método</span><span className="font-black uppercase">{receiptData.method}</span></div>
                  </div>
                  <div className="border-t border-dashed border-black pt-4 space-y-2">
                    <p className="text-[9px] font-black uppercase opacity-70 mb-2">Detalhes do Pedido:</p>
                    {receiptData.order.items.map(item => (
                      <div key={item.id} className="flex justify-between text-[10px] uppercase font-bold">
                        <span>{item.quantity}x {item.productName}</span>
                        <span>{fmt(item.price * item.quantity)}</span>
                      </div>
                    ))}
                    
                    <div className="pt-2 mt-2 border-t border-dashed border-black/20 space-y-1">
                      <div className="flex justify-between text-[9px] uppercase font-bold opacity-60">
                        <span>Total Itens</span>
                        <span>{fmt(receiptData.totalItems)}</span>
                      </div>
                      <div className="flex justify-between text-[9px] uppercase font-bold">
                        <span>Taxa de Serviço</span>
                        <span>{fmt(receiptData.serviceCharge)}</span>
                      </div>
                    </div>
                  </div>
                  <div className="border-t-2 border-dashed border-black pt-4 flex justify-between items-center text-xl font-black">
                    <span className="text-[10px] uppercase tracking-widest opacity-70">Total Pago</span>
                    <span>{fmt(receiptData.order.total)}</span>
                  </div>
                  <div className="text-center pt-4 opacity-40">
                    <p className="text-[8px] uppercase font-bold">Obrigado pela preferência!</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 mt-6">
                  <Button variant="outline" className="h-14 rounded-2xl gap-2 font-black uppercase text-[10px] tracking-widest border-2" onClick={() => window.print()}>
                    <Printer className="h-4 w-4" /> Imprimir
                  </Button>
                  <Button className="h-14 rounded-2xl font-black uppercase text-[10px] tracking-widest shadow-xl shadow-primary/20" onClick={closeModal}>
                    Concluir
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <style jsx global>{`
        @media print {
          @page {
            margin: 0;
            size: auto;
          }
          body {
            background-color: white !important;
            margin: 0 !important;
            padding: 0 !important;
            color: black !important;
          }
          body * { 
            visibility: hidden !important; 
          }
          #receipt-print, #receipt-print * { 
            visibility: visible !important; 
          }
          #receipt-print { 
            position: absolute !important; 
            top: 0 !important; 
            left: 0 !important; 
            width: 72mm !important; 
            margin: 0 !important; 
            padding: 5mm !important; 
            border: none !important; 
            background: white !important; 
            color: black !important; 
            font-family: 'Courier New', Courier, monospace !important;
            font-size: 12px !important;
            line-height: 1.2 !important;
            box-shadow: none !important;
          }
          .text-primary, .text-foreground, .text-muted-foreground {
            color: black !important;
          }
          .border-border {
            border-color: black !important;
          }
          .bg-muted\/20 {
            background-color: transparent !important;
          }
        }
      `}</style>
    </div>
  );
}
