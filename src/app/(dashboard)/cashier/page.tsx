
"use client"

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  Clock,
  Wifi,
  Bell,
  Utensils
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Order, User, Company, Notification } from '@/lib/types';
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase } from '@/firebase';
import { doc, updateDoc, query, collection, where } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';

// ─── Tipos locais ────────────────────────────────────────────────────────────
type PaymentMethod = 'pix' | 'card' | 'cash';
type ModalStep = 'methods' | 'pix' | 'card' | 'cash' | 'receipt';

// ─── Helpers ─────────────────────────────────────────────────────────────────
const fmt = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const formatDateTime = (ts: number) =>
  new Date(ts).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });

export default function CashierPage() {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  // Perfil do caixa
  const userDocRef = useMemo(() => db && user ? doc(db, 'users', user.uid) : null, [db, user?.uid]);
  const { data: profile } = useDoc<User>(userDocRef);

  // Dados da empresa para PIX
  const companyRef = useMemo(() => db && profile?.companyId ? doc(db, 'companies', profile.companyId) : null, [db, profile?.companyId]);
  const { data: company } = useDoc<Company>(companyRef);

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

  // Ordenação manual para evitar erro de índice no Firestore
  const pendingOrders = useMemo(() => {
    if (!pendingOrdersRaw) return [];
    return [...pendingOrdersRaw].sort((a, b) => b.updatedAt - a.updatedAt);
  }, [pendingOrdersRaw]);

  // Pedidos fechados hoje (para total de vendas)
  const closedQueryRaw = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    const startOfDay = new Date(); startOfDay.setHours(0,0,0,0);
    return query(
      collection(db, 'orders'),
      where('companyId', '==', profile.companyId),
      where('status', '==', 'closed'),
      where('closedAt', '>=', startOfDay.getTime())
    );
  }, [db, profile?.companyId]);

  const { data: closedOrdersRaw } = useCollection<Order>(closedQueryRaw);
  
  const closedOrders = useMemo(() => {
    if (!closedOrdersRaw) return [];
    return [...closedOrdersRaw].sort((a, b) => (b.closedAt || 0) - (a.closedAt || 0));
  }, [closedOrdersRaw]);

  const totalHoje = closedOrders.reduce((acc, o) => acc + (o.total || 0), 0);

  // Notificações não lidas para o caixa
  const cashierNotifsQueryRaw = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(
      collection(db, 'notifications'),
      where('companyId', '==', profile.companyId),
      where('targetRole', '==', 'cashier'),
      where('read', '==', false)
    );
  }, [db, profile?.companyId]);
  
  const { data: cashierNotifsRaw } = useCollection<Notification>(cashierNotifsQueryRaw);

  const cashierNotifs = useMemo(() => {
    if (!cashierNotifsRaw) return [];
    return [...cashierNotifsRaw].sort((a, b) => b.createdAt - a.createdAt);
  }, [cashierNotifsRaw]);

  // ─── Estado do modal de pagamento ─────────────────────────────────────────
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [modalStep, setModalStep] = useState<ModalStep>('methods');
  const [cashReceived, setCashReceived] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [receiptData, setReceiptData] = useState<{
    order: Order; method: PaymentMethod; cashReceived?: number; cashChange?: number; paidAt: number;
  } | null>(null);

  const cashReceivedNum = parseFloat(cashReceived.replace(',', '.')) || 0;
  const cashChange = Math.max(0, cashReceivedNum - (selectedOrder?.total ?? 0));
  const needsChange = cashReceivedNum >= (selectedOrder?.total ?? 0);

  const openPayment = (order: Order) => {
    setSelectedOrder(order);
    setModalStep('methods');
    setCashReceived('');
    setIsProcessing(false);
  };

  const closeModal = () => {
    setSelectedOrder(null);
    setReceiptData(null);
    setModalStep('methods');
  };

  const finalizePayment = async (method: PaymentMethod) => {
    if (!db || !selectedOrder) return;
    setIsProcessing(true);

    const paidAt = Date.now();
    const updateData: any = {
      status: 'closed',
      paymentMethod: method,
      paymentStatus: 'paid',
      closedAt: paidAt,
      updatedAt: paidAt,
    };

    if (method === 'cash') {
      updateData.cashReceived = cashReceivedNum;
      updateData.cashChange = cashChange;
    }

    try {
      await updateDoc(doc(db, 'orders', selectedOrder.id), updateData);
      
      await updateDoc(doc(db, 'tables', selectedOrder.tableId), {
        status: 'available',
        currentOrderId: null,
        waiterId: null,
        waiterName: null,
        clientName: null,
        guestsCount: 0,
        lastUpdated: paidAt,
      });

      setReceiptData({
        order: selectedOrder,
        method,
        cashReceived: method === 'cash' ? cashReceivedNum : undefined,
        cashChange: method === 'cash' ? cashChange : undefined,
        paidAt,
      });
      setModalStep('receipt');
    } catch (e) {
      toast({ variant: 'destructive', title: 'Erro ao finalizar pagamento' });
    } finally {
      setIsProcessing(false);
    }
  };

  const copyPix = (key: string) => {
    if (!key) return;
    navigator.clipboard.writeText(key);
    toast({ title: 'Chave PIX copiada!' });
  };

  const printReceipt = () => window.print();

  if (loading) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;

  return (
    <div className="p-4 md:p-6 lg:p-8 space-y-8">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold md:text-3xl text-primary font-headline uppercase tracking-tight leading-none">Frente de Caixa</h1>
          <p className="text-sm text-muted-foreground mt-1">Processamento de pagamentos e fechamento de turno.</p>
        </div>
        <div className="flex gap-4">
          <Card className="rounded-xl px-6 py-2 bg-primary/10 border-primary/20 flex flex-col items-center justify-center">
            <span className="text-[10px] font-black text-primary uppercase tracking-widest">Total Hoje</span>
            <span className="text-lg font-black">{fmt(totalHoje)}</span>
          </Card>
        </div>
      </header>

      {/* Notificações Urgentes */}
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
                Ciente
              </Button>
            </div>
          ))}
        </div>
      )}

      {/* Lista de Comandas Pendentes */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-black uppercase tracking-tighter font-headline">Contas Aguardando Checkout</h2>
          <Badge variant="outline" className="font-bold border-amber-500/30 text-amber-500 uppercase text-[10px]">
            {pendingOrders.length} Pendentes
          </Badge>
        </div>

        {pendingOrders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 border-2 border-dashed rounded-[2rem] bg-muted/5 opacity-50">
            <CheckCircle2 className="h-12 w-12 text-emerald-500 mb-4" />
            <p className="font-black text-sm uppercase tracking-widest">Nenhuma conta pendente</p>
            <p className="text-[10px] text-muted-foreground uppercase mt-1">O restaurante está em dia.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {pendingOrders.map(order => (
              <Card key={order.id} className="rounded-[2rem] border-amber-500/20 bg-card hover:border-amber-500/40 transition-all overflow-hidden shadow-sm group">
                <CardHeader className="p-6 pb-0 flex flex-row items-center justify-between">
                  <div>
                    <CardTitle className="text-2xl font-black font-headline">Mesa #{order.tableNumber}</CardTitle>
                    <p className="text-[10px] font-bold uppercase text-muted-foreground">{order.clientName || 'Consumidor'}</p>
                  </div>
                  <div className="h-12 w-12 rounded-2xl bg-amber-500/10 flex items-center justify-center text-amber-500 group-hover:bg-amber-500 group-hover:text-white transition-all">
                    <Clock className="h-6 w-6" />
                  </div>
                </CardHeader>
                <CardContent className="p-6 space-y-4">
                  <div className="space-y-1.5 border-t border-dashed pt-4">
                    {order.items.slice(0, 3).map(item => (
                      <div key={item.id} className="flex justify-between text-[11px] font-bold uppercase">
                        <span className="text-muted-foreground">{item.quantity}x {item.productName}</span>
                        <span>{fmt(item.price * item.quantity)}</span>
                      </div>
                    ))}
                    {order.items.length > 3 && (
                      <p className="text-[9px] text-muted-foreground text-center font-bold">... e mais {order.items.length - 3} itens</p>
                    )}
                  </div>
                  <div className="flex items-center justify-between bg-muted/20 p-4 rounded-2xl border">
                    <span className="text-xs font-black uppercase tracking-widest">Total Geral</span>
                    <span className="text-xl font-black text-primary">{fmt(order.total)}</span>
                  </div>
                  <Button className="w-full h-14 rounded-2xl font-black uppercase text-xs tracking-widest gap-2 shadow-lg shadow-primary/20" onClick={() => openPayment(order)}>
                    <Receipt className="h-4 w-4" /> Receber Pagamento
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* ─── MODAL DE CHECKOUT ─────────────────────────────────────────────── */}
      <Dialog open={!!selectedOrder} onOpenChange={closeModal}>
        <DialogContent className="sm:max-w-md rounded-[2.5rem] p-0 border-none shadow-2xl overflow-hidden bg-background">
          {/* STEP 1: Métodos de Pagamento */}
          {modalStep === 'methods' && selectedOrder && (
            <div className="animate-in fade-in zoom-in-95 duration-300">
              <DialogHeader className="p-8 pb-4">
                <DialogTitle className="text-3xl font-black uppercase tracking-tighter font-headline leading-none">Checkout <span className="text-primary">Mesa #{selectedOrder.tableNumber}</span></DialogTitle>
                <DialogDescription className="text-[10px] font-black uppercase text-muted-foreground tracking-widest mt-2">Escolha a forma de recebimento</DialogDescription>
              </DialogHeader>
              <div className="px-8 pb-8 space-y-4">
                <div className="bg-muted/30 rounded-2xl p-5 border shadow-inner mb-6 space-y-3">
                   <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground border-b pb-2 mb-2">Resumo do Consumo</p>
                   {selectedOrder.items.map(item => (
                     <div key={item.id} className="flex justify-between text-[11px] font-bold uppercase">
                        <span>{item.quantity}x {item.productName}</span>
                        <span>{fmt(item.price * item.quantity)}</span>
                     </div>
                   ))}
                   <div className="flex justify-between pt-2 border-t text-lg font-black text-primary">
                      <span className="text-xs uppercase self-center">Total a Pagar</span>
                      <span>{fmt(selectedOrder.total)}</span>
                   </div>
                </div>

                <div className="grid grid-cols-1 gap-3">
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

          {/* STEP: PIX */}
          {modalStep === 'pix' && selectedOrder && (
            <div className="animate-in slide-in-from-right-8 duration-300">
              <DialogHeader className="p-8 pb-4 flex flex-row items-center gap-4">
                <button onClick={() => setModalStep('methods')} className="h-10 w-10 rounded-full bg-muted flex items-center justify-center"><X className="h-5 w-5" /></button>
                <div>
                  <DialogTitle className="text-2xl font-black uppercase tracking-tighter font-headline">Receber PIX</DialogTitle>
                  <DialogDescription className="text-[10px] font-bold uppercase tracking-widest">QRCode e Chave de Transferência</DialogDescription>
                </div>
              </DialogHeader>
              <div className="px-8 pb-8 flex flex-col items-center gap-6">
                <div className="h-60 w-60 rounded-[2.5rem] bg-white p-4 shadow-xl border-4 border-emerald-500/20 flex items-center justify-center">
                  {company?.settings?.pixQrCode ? (
                    <img src={company.settings.pixQrCode} className="h-full w-full object-contain" alt="QR PIX" />
                  ) : (
                    <QrCode className="h-24 w-24 text-emerald-500/20" />
                  )}
                </div>
                <div className="w-full bg-muted/50 rounded-2xl p-4 border space-y-2">
                  <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Chave PIX</p>
                  <div className="flex justify-between items-center gap-4">
                    <span className="font-mono text-sm font-bold truncate text-primary">{company?.settings?.pixKey || 'Chave não configurada'}</span>
                    <Button size="icon" variant="ghost" className="h-8 w-8 rounded-lg" onClick={() => copyPix(company?.settings?.pixKey || '')}><Copy className="h-4 w-4" /></Button>
                  </div>
                </div>
                <div className="w-full bg-primary p-5 rounded-2xl shadow-lg flex justify-between items-center">
                  <span className="text-[10px] font-black uppercase text-primary-foreground tracking-widest">Total Mesa</span>
                  <span className="text-2xl font-black text-primary-foreground">{fmt(selectedOrder.total)}</span>
                </div>
                <Button className="w-full h-16 rounded-2xl bg-emerald-500 hover:bg-emerald-600 font-black uppercase tracking-widest text-xs gap-3 shadow-xl shadow-emerald-500/20" onClick={() => finalizePayment('pix')} disabled={isProcessing}>
                  {isProcessing ? <Loader2 className="animate-spin" /> : <><CheckCircle2 /> Confirmar Recebimento</>}
                </Button>
              </div>
            </div>
          )}

          {/* STEP: DINHEIRO */}
          {modalStep === 'cash' && selectedOrder && (
            <div className="animate-in slide-in-from-right-8 duration-300">
              <DialogHeader className="p-8 pb-4 flex flex-row items-center gap-4">
                <button onClick={() => setModalStep('methods')} className="h-10 w-10 rounded-full bg-muted flex items-center justify-center"><X className="h-5 w-5" /></button>
                <div>
                  <DialogTitle className="text-2xl font-black uppercase tracking-tighter font-headline">Receber Dinheiro</DialogTitle>
                  <DialogDescription className="text-[10px] font-bold uppercase tracking-widest">Cálculo de troco automático</DialogDescription>
                </div>
              </DialogHeader>
              <div className="px-8 pb-8 space-y-6">
                <div className="bg-muted/50 p-4 rounded-2xl border flex justify-between items-center">
                  <span className="text-[10px] font-black uppercase text-muted-foreground">Valor da Conta</span>
                  <span className="text-xl font-black">{fmt(selectedOrder.total)}</span>
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Valor Recebido</Label>
                  <div className="relative">
                    <span className="absolute left-5 top-1/2 -translate-y-1/2 font-black text-2xl text-muted-foreground">R$</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="0,00"
                      className="w-full h-20 rounded-2xl pl-16 text-4xl font-black border-2 border-primary/20 bg-card outline-none focus:border-primary transition-all px-4 shadow-inner"
                      value={cashReceived}
                      onChange={e => setCashReceived(e.target.value.replace(/[^0-9,]/g, ''))}
                      autoFocus
                    />
                  </div>
                </div>
                {cashReceivedNum > 0 && (
                  <div className={cn(
                    "p-6 rounded-2xl border-2 flex justify-between items-center transition-all animate-in zoom-in-95",
                    needsChange ? "bg-emerald-500/5 border-emerald-500/30" : "bg-destructive/5 border-destructive/30"
                  )}>
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{needsChange ? 'Troco a Devolver' : 'Faltando'}</p>
                      <p className={cn("text-3xl font-black tracking-tighter", needsChange ? "text-emerald-500" : "text-destructive")}>
                        {needsChange ? fmt(cashChange) : fmt(selectedOrder.total - cashReceivedNum)}
                      </p>
                    </div>
                    <div className={cn("h-14 w-14 rounded-full flex items-center justify-center", needsChange ? "bg-emerald-500 text-white" : "bg-destructive text-white")}>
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

          {/* STEP: CARTÃO */}
          {modalStep === 'card' && selectedOrder && (
            <div className="animate-in slide-in-from-right-8 duration-300">
              <DialogHeader className="p-8 pb-4 flex flex-row items-center gap-4">
                <button onClick={() => setModalStep('methods')} className="h-10 w-10 rounded-full bg-muted flex items-center justify-center"><X className="h-5 w-5" /></button>
                <div>
                  <DialogTitle className="text-2xl font-black uppercase tracking-tighter font-headline">Receber Cartão</DialogTitle>
                  <DialogDescription className="text-[10px] font-bold uppercase tracking-widest">Integração via terminal</DialogDescription>
                </div>
              </DialogHeader>
              <div className="px-8 pb-8 flex flex-col items-center gap-6">
                <div className="w-full py-12 rounded-[2.5rem] border-2 border-dashed border-blue-500/20 bg-blue-500/5 flex flex-col items-center gap-4">
                   <div className="h-20 w-20 rounded-3xl bg-blue-500 flex items-center justify-center text-white shadow-xl animate-pulse">
                      <CreditCard className="h-10 w-10" />
                   </div>
                   <div className="text-center">
                      <p className="font-black text-blue-600 uppercase tracking-widest text-sm">Aguardando Aprovação...</p>
                      <p className="text-[10px] text-muted-foreground uppercase font-bold mt-2">Insira ou aproxime o cartão na maquininha</p>
                   </div>
                </div>
                <div className="w-full bg-blue-500/10 p-5 rounded-2xl flex justify-between items-center border border-blue-500/20">
                   <span className="text-[10px] font-black uppercase text-blue-600 tracking-widest">Valor do Lançamento</span>
                   <span className="text-2xl font-black text-blue-700">{fmt(selectedOrder.total)}</span>
                </div>
                <Button className="w-full h-16 rounded-2xl bg-blue-600 hover:bg-blue-700 font-black uppercase tracking-widest text-xs gap-3 shadow-xl shadow-blue-500/20" onClick={() => finalizePayment('card')} disabled={isProcessing}>
                  {isProcessing ? <Loader2 className="animate-spin" /> : <><CheckCircle2 /> Confirmar Lançamento</>}
                </Button>
              </div>
            </div>
          )}

          {/* STEP: COMPROVANTE */}
          {modalStep === 'receipt' && receiptData && (
            <div className="animate-in zoom-in-95 duration-500">
              <DialogHeader className="p-8 pb-4 flex flex-col items-center text-center gap-4">
                <div className="h-20 w-20 rounded-[2rem] bg-emerald-500 flex items-center justify-center text-white shadow-xl shadow-emerald-500/20 animate-bounce">
                  <CheckCircle2 className="h-10 w-10" />
                </div>
                <div>
                  <DialogTitle className="text-2xl font-black uppercase tracking-tighter font-headline">Venda Finalizada!</DialogTitle>
                  <DialogDescription className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">O cupom foi gerado com sucesso</DialogDescription>
                </div>
              </DialogHeader>
              <div className="px-8 pb-8">
                <div id="receipt-print" className="rounded-3xl border-2 border-dashed border-border p-6 font-mono text-[11px] bg-muted/20 space-y-4">
                  <div className="text-center border-b border-dashed pb-4">
                    <p className="font-black text-sm uppercase tracking-widest">{company?.name || 'MesaDireta'}</p>
                    <p className="text-[9px] uppercase font-bold text-muted-foreground">{formatDateTime(receiptData.paidAt)}</p>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between uppercase"><span className="text-muted-foreground font-bold">Mesa</span><span className="font-black">#{receiptData.order.tableNumber}</span></div>
                    <div className="flex justify-between uppercase"><span className="text-muted-foreground font-bold">Responsável</span><span className="font-black truncate max-w-[120px]">{receiptData.order.clientName || 'Consumidor'}</span></div>
                    <div className="flex justify-between uppercase"><span className="text-muted-foreground font-bold">Pagamento</span><span className="font-black text-primary">{receiptData.method}</span></div>
                  </div>
                  <div className="border-t border-dashed pt-4 space-y-1.5">
                    {receiptData.order.items.map(item => (
                      <div key={item.id} className="flex justify-between text-[10px] uppercase font-bold">
                        <span className="text-muted-foreground">{item.quantity}x {item.productName}</span>
                        <span>{fmt(item.price * item.quantity)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="border-t-2 border-dashed pt-4 flex justify-between items-center text-xl font-black text-primary">
                    <span className="text-xs uppercase tracking-widest self-center text-foreground">Total Pago</span>
                    <span>{fmt(receiptData.order.total)}</span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 mt-6">
                  <Button variant="outline" className="h-14 rounded-2xl gap-2 font-black uppercase text-[10px] tracking-widest border-2" onClick={printReceipt}>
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
          body * { visibility: hidden !important; }
          #receipt-print, #receipt-print * { visibility: visible !important; }
          #receipt-print { position: fixed; top: 0; left: 0; width: 80mm; padding: 10px; font-size: 14px; border: none !important; background: white !important; }
        }
      `}</style>
    </div>
  );
}
