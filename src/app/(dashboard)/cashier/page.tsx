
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
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Order, User, Company, Notification } from '@/lib/types';
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase } from '@/firebase';
import { doc, updateDoc, query, collection, where, orderBy, addDoc } from 'firebase/firestore';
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

// ─── Componente principal ─────────────────────────────────────────────────────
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
  const billingQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(
      collection(db, 'orders'),
      where('companyId', '==', profile.companyId),
      where('status', '==', 'billing'),
      orderBy('createdAt', 'asc')
    );
  }, [db, profile?.companyId]);

  const { data: pendingOrders, loading } = useCollection<Order>(billingQuery);

  // Pedidos fechados hoje (para total de vendas)
  const closedQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    const startOfDay = new Date(); startOfDay.setHours(0,0,0,0);
    return query(
      collection(db, 'orders'),
      where('companyId', '==', profile.companyId),
      where('status', '==', 'closed'),
      where('closedAt', '>=', startOfDay.getTime())
    );
  }, [db, profile?.companyId]);

  const { data: closedOrders } = useCollection<Order>(closedQuery);
  const totalHoje = closedOrders?.reduce((acc, o) => acc + (o.total || 0), 0) ?? 0;

  // Notificações não lidas para o caixa
  const cashierNotifsQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(
      collection(db, 'notifications'),
      where('companyId', '==', profile.companyId),
      where('targetRole', '==', 'cashier'),
      where('read', '==', false),
      orderBy('createdAt', 'desc')
    );
  }, [db, profile?.companyId]);
  const { data: cashierNotifs } = useCollection<Notification>(cashierNotifsQuery);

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

  // ─── Abrir modal ──────────────────────────────────────────────────────────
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

  // ─── Finalizar pagamento ──────────────────────────────────────────────────
  const finalizePayment = async (method: PaymentMethod) => {
    if (!db || !selectedOrder) return;
    setIsProcessing(true);

    const paidAt = Date.now();
    const updateData: Partial<Order> = {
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
      await updateDoc(doc(db, 'orders', selectedOrder.id), updateData as any);
      
      // Liberar mesa
      await updateDoc(doc(db, 'tables', selectedOrder.tableId), {
        status: 'available',
        currentOrderId: null,
        waiterId: null,
        guestsCount: 0,
        lastUpdated: paidAt,
      });

      // Notificar cozinha ao confirmar pagamento (caso pedido ainda não tenha sido enviado)
      if (!selectedOrder.sentToKitchenAt) {
        await updateDoc(doc(db, 'orders', selectedOrder.id), { sentToKitchenAt: paidAt });
      }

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

  // ─── Copiar chave PIX ─────────────────────────────────────────────────────
  const copyPix = (key: string) => {
    if (!key) return;
    navigator.clipboard.writeText(key);
    toast({ title: 'Chave PIX copiada!' });
  };

  // ─── Imprimir comprovante ─────────────────────────────────────────────────
  const printReceipt = () => window.print();

  // ─── Render ───────────────────────────────────────────────────────────────
  if (loading) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;

  return (
    <div className="p-4 md:p-6 lg:p-8">
      {/* Header */}
      <header className="mb-6 md:mb-8">
        <h1 className="text-2xl font-bold md:text-3xl text-primary font-headline">Frente de Caixa</h1>
        <p className="text-sm text-muted-foreground mt-1">Gerencie os pagamentos das mesas.</p>
      </header>

      {/* Alertas de mesas recém-ativadas */}
      {cashierNotifs && cashierNotifs.length > 0 && (
        <div className="mb-6 flex flex-col gap-2">
          {cashierNotifs.map((notif) => (
            <div key={notif.id} className="flex items-center justify-between rounded-2xl border border-primary/30 bg-primary/10 px-4 py-3 animate-pulse">
              <div className="flex items-center gap-3">
                <Bell className="h-4 w-4 text-primary shrink-0" />
                <p className="text-sm font-semibold">{notif.message}</p>
              </div>
              <Button size="sm" className="h-8 rounded-xl shrink-0 ml-3" onClick={async () => {
                if (!db) return;
                await updateDoc(doc(db, 'notifications', notif.id), { read: true });
              }}>OK</Button>
            </div>
          ))}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-6 mb-6 md:mb-8">
        <Card className="rounded-2xl bg-primary/5 border-none shadow-sm">
          <CardHeader className="pb-2 p-4">
            <CardTitle className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground">Vendas Hoje</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-xl font-bold md:text-2xl">{fmt(totalHoje)}</div>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-none shadow-sm bg-accent/5">
          <CardHeader className="pb-2 p-4">
            <CardTitle className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground">Aguardando</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-xl font-bold md:text-2xl">{pendingOrders?.length ?? 0}</div>
          </CardContent>
        </Card>
      </div>

      {/* Lista de mesas aguardando pagamento */}
      <h2 className="text-base font-bold mb-4 md:text-lg uppercase tracking-tight">Mesas Aguardando Pagamento</h2>
      {(!pendingOrders || pendingOrders.length === 0) ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/50 bg-card/50 py-16 text-center">
          <CheckCircle2 className="h-10 w-10 text-emerald-500 mb-3" />
          <p className="font-bold text-sm uppercase">Tudo em dia!</p>
          <p className="text-xs text-muted-foreground mt-1">Nenhuma mesa aguardando pagamento.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {pendingOrders.map(order => (
            <Card key={order.id} className="rounded-2xl border-amber-500/20 bg-amber-500/5 transition-all duration-200 hover:shadow-md hover:border-amber-500/40">
              <CardHeader className="p-4 pb-3 flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-lg font-bold font-headline">Mesa #{order.tableNumber}</CardTitle>
                  <p className="text-[10px] uppercase font-bold text-muted-foreground mt-0.5">Atendente: {order.waiterName}</p>
                </div>
                <Badge variant="outline" className="border-amber-500/50 text-amber-500 font-bold text-[9px] uppercase">
                  <Clock className="h-3 w-3 mr-1" /> Aguardando
                </Badge>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                <ul className="space-y-1.5 mb-4">
                  {order.items.map(item => (
                    <li key={item.id} className="flex justify-between text-[11px] font-medium">
                      <span className="text-muted-foreground uppercase">{item.quantity}x {item.productName}</span>
                      <span className="font-bold">{fmt(item.price * item.quantity)}</span>
                    </li>
                  ))}
                </ul>
                <div className="flex items-center justify-between border-t border-border/50 pt-3 mb-4">
                  <span className="text-[10px] font-bold uppercase tracking-widest">Total Mesa</span>
                  <span className="text-xl font-bold text-primary">{fmt(order.total)}</span>
                </div>
                <Button className="w-full h-12 rounded-xl font-bold text-xs uppercase tracking-widest gap-2" onClick={() => openPayment(order)}>
                  <Receipt className="h-4 w-4" /> Receber Pagamento
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* ─── MODAL DE PAGAMENTO ─────────────────────────────────────────────── */}
      <Dialog open={!!selectedOrder} onOpenChange={closeModal}>
        <DialogContent className="sm:max-w-md rounded-2xl border-none shadow-2xl p-0 overflow-hidden bg-background">
          {/* STEP: Escolha do método */}
          {modalStep === 'methods' && selectedOrder && (
            <div className="animate-in fade-in zoom-in-95 duration-300">
              <DialogHeader className="p-8 pb-4">
                <DialogTitle className="text-2xl font-bold uppercase tracking-tighter font-headline">Checkout <span className="text-primary">Mesa #{selectedOrder.tableNumber}</span></DialogTitle>
                <DialogDescription className="font-medium text-muted-foreground uppercase text-[10px] tracking-widest">Total a receber: <strong className="text-foreground">{fmt(selectedOrder.total)}</strong></DialogDescription>
              </DialogHeader>
              <div className="px-8 pb-8 flex flex-col gap-3">
                <button
                  className="flex items-center justify-between h-20 rounded-2xl border-2 border-emerald-500/20 bg-emerald-500/5 px-6 transition-all hover:border-emerald-500 hover:bg-emerald-500/10 active:scale-95 group"
                  onClick={() => setModalStep('pix')}
                >
                  <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-500 group-hover:scale-110 transition-transform">
                      <QrCode className="h-6 w-6" />
                    </div>
                    <span className="font-bold text-sm uppercase tracking-widest">PIX</span>
                  </div>
                  <Badge variant="outline" className="border-emerald-500/30 text-emerald-500 text-[9px] font-bold uppercase">Instantâneo</Badge>
                </button>

                <button
                  className="flex items-center justify-between h-20 rounded-2xl border-2 border-blue-500/20 bg-blue-500/5 px-6 transition-all hover:border-blue-500 hover:bg-blue-500/10 active:scale-95 group"
                  onClick={() => setModalStep('card')}
                >
                  <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-500/20 text-blue-500 group-hover:scale-110 transition-transform">
                      <CreditCard className="h-6 w-6" />
                    </div>
                    <span className="font-bold text-sm uppercase tracking-widest">CARTÃO</span>
                  </div>
                  <Badge variant="outline" className="border-blue-500/30 text-blue-500 text-[9px] font-bold uppercase">Terminal Local</Badge>
                </button>

                <button
                  className="flex items-center justify-between h-20 rounded-2xl border-2 border-amber-500/20 bg-amber-500/5 px-6 transition-all hover:border-amber-500 hover:bg-amber-500/10 active:scale-95 group"
                  onClick={() => setModalStep('cash')}
                >
                  <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-500 group-hover:scale-110 transition-transform">
                      <Banknote className="h-6 w-6" />
                    </div>
                    <span className="font-bold text-sm uppercase tracking-widest">DINHEIRO</span>
                  </div>
                  <Badge variant="outline" className="border-amber-500/30 text-amber-500 text-[9px] font-bold uppercase">Espécie</Badge>
                </button>
              </div>
            </div>
          )}

          {/* STEP: PIX */}
          {modalStep === 'pix' && selectedOrder && (
            <div className="animate-in slide-in-from-right-8 duration-300">
              <DialogHeader className="p-8 pb-4">
                <div className="flex items-center gap-3">
                  <button onClick={() => setModalStep('methods')} className="text-muted-foreground hover:text-primary transition-colors h-10 w-10 flex items-center justify-center rounded-full bg-muted/50">
                    <X className="h-5 w-5" />
                  </button>
                  <div>
                    <DialogTitle className="text-xl font-bold uppercase tracking-tight font-headline">Checkout PIX</DialogTitle>
                    <DialogDescription className="text-[10px] font-bold uppercase text-muted-foreground tracking-widest">Apresente o código ao cliente</DialogDescription>
                  </div>
                </div>
              </DialogHeader>
              <div className="px-8 pb-8 flex flex-col items-center gap-6">
                <div className="flex h-56 w-56 items-center justify-center rounded-[2.5rem] border-4 border-emerald-500/10 bg-white p-4 shadow-xl">
                  {company?.settings?.pixQrCode ? (
                    <img src={company.settings.pixQrCode} className="h-full w-full object-contain" alt="QR Code PIX" />
                  ) : (
                    <QrCode className="h-24 w-24 text-emerald-500/20" />
                  )}
                </div>
                <div className="w-full rounded-2xl border border-border/50 bg-muted/30 p-5">
                  <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-muted-foreground mb-2">Chave de Pagamento</p>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-sm font-bold truncate text-primary">{company?.settings?.pixKey || 'Chave não configurada'}</span>
                    <button onClick={() => copyPix(company?.settings?.pixKey || '')} className="shrink-0 h-10 w-10 flex items-center justify-center bg-primary/10 text-primary rounded-xl hover:bg-primary hover:text-white transition-all">
                      <Copy className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="w-full flex items-center justify-between rounded-2xl bg-primary px-6 py-4 text-primary-foreground shadow-lg shadow-primary/20">
                  <span className="text-[10px] font-bold uppercase tracking-widest">Total a Receber</span>
                  <span className="text-2xl font-bold tracking-tight">{fmt(selectedOrder.total)}</span>
                </div>
                <Button
                  className="w-full h-16 rounded-2xl font-bold uppercase tracking-widest text-xs bg-emerald-500 hover:bg-emerald-600 gap-3 shadow-xl shadow-emerald-500/20"
                  onClick={() => finalizePayment('pix')}
                  disabled={isProcessing}
                >
                  {isProcessing ? <Loader2 className="animate-spin h-5 w-5" /> : <><CheckCircle2 className="h-5 w-5" /> Confirmar Recebimento</>}
                </Button>
              </div>
            </div>
          )}

          {/* STEP: CARTÃO */}
          {modalStep === 'card' && selectedOrder && (
            <div className="animate-in slide-in-from-right-8 duration-300">
              <DialogHeader className="p-8 pb-4">
                <div className="flex items-center gap-3">
                  <button onClick={() => setModalStep('methods')} className="text-muted-foreground hover:text-primary transition-colors h-10 w-10 flex items-center justify-center rounded-full bg-muted/50">
                    <X className="h-5 w-5" />
                  </button>
                  <div>
                    <DialogTitle className="text-xl font-bold uppercase tracking-tight font-headline">Checkout Cartão</DialogTitle>
                    <DialogDescription className="text-[10px] font-bold uppercase text-muted-foreground tracking-widest">Integração com terminal local</DialogDescription>
                  </div>
                </div>
              </DialogHeader>
              <div className="px-8 pb-8 flex flex-col items-center gap-6">
                <div className="flex flex-col items-center justify-center gap-4 w-full rounded-[2.5rem] border-2 border-dashed border-blue-500/20 bg-blue-500/5 py-12">
                  <div className="relative flex h-20 w-20 items-center justify-center rounded-3xl bg-blue-500/20 animate-pulse">
                    <CreditCard className="h-10 w-10 text-blue-500" />
                    <span className="absolute -top-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-blue-500 text-white shadow-lg">
                      <Wifi className="h-3 w-3 animate-ping" />
                    </span>
                  </div>
                  <div className="text-center">
                    <p className="font-bold text-blue-600 uppercase tracking-widest text-sm">Aguardando terminal...</p>
                    <p className="text-[10px] text-muted-foreground font-bold uppercase mt-2 px-8 leading-relaxed">Insira, aproxime ou passe o card na maquinha conectada</p>
                  </div>
                </div>
                <div className="w-full flex items-center justify-between rounded-2xl bg-blue-500/10 px-6 py-4">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-blue-600">Valor do Lançamento</span>
                  <span className="text-2xl font-bold tracking-tight text-blue-700">{fmt(selectedOrder.total)}</span>
                </div>
                <Button
                  className="w-full h-16 rounded-2xl font-bold uppercase tracking-widest text-xs bg-blue-600 hover:bg-blue-700 gap-3 shadow-xl shadow-blue-500/20"
                  onClick={() => finalizePayment('card')}
                  disabled={isProcessing}
                >
                  {isProcessing ? <Loader2 className="animate-spin h-5 w-5" /> : <><CheckCircle2 className="h-5 w-5" /> Confirmar Aprovação</>}
                </Button>
              </div>
            </div>
          )}

          {/* STEP: DINHEIRO */}
          {modalStep === 'cash' && selectedOrder && (
            <div className="animate-in slide-in-from-right-8 duration-300">
              <DialogHeader className="p-8 pb-4">
                <div className="flex items-center gap-3">
                  <button onClick={() => setModalStep('methods')} className="text-muted-foreground hover:text-primary transition-colors h-10 w-10 flex items-center justify-center rounded-full bg-muted/50">
                    <X className="h-5 w-5" />
                  </button>
                  <div>
                    <DialogTitle className="text-xl font-bold uppercase tracking-tight font-headline">Checkout Espécie</DialogTitle>
                    <DialogDescription className="text-[10px] font-bold uppercase text-muted-foreground tracking-widest">Controle de caixa e troco</DialogDescription>
                  </div>
                </div>
              </DialogHeader>
              <div className="px-8 pb-8 flex flex-col gap-6">
                <div className="flex items-center justify-between rounded-2xl bg-muted/50 px-6 py-4 border">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Valor da Conta</span>
                  <span className="text-xl font-bold">{fmt(selectedOrder.total)}</span>
                </div>
                <div className="flex flex-col gap-2">
                  <Label className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground px-2">Valor Recebido</Label>
                  <div className="relative">
                    <span className="absolute left-5 top-1/2 -translate-y-1/2 font-bold text-xl text-muted-foreground">R$</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="0,00"
                      className="flex h-20 w-full rounded-[1.5rem] pl-16 text-4xl font-bold border-2 border-primary/20 focus:border-primary transition-all bg-muted/20 outline-none px-3"
                      value={cashReceived}
                      onChange={e => setCashReceived(e.target.value.replace(/[^0-9,]/g, ''))}
                      autoFocus
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  {[50, 100, 200].map(v => (
                    <button
                      key={v}
                      className="h-12 rounded-xl border-2 border-border/50 bg-muted/10 text-xs font-bold uppercase tracking-widest transition-all hover:border-primary hover:bg-primary/5 active:scale-95"
                      onClick={() => setCashReceived(String(v))}
                    >
                      R$ {v}
                    </button>
                  ))}
                </div>
                {cashReceivedNum > 0 && (
                  <div className={cn(
                    "flex items-center justify-between rounded-2xl px-6 py-5 border-2 transition-all duration-300 scale-in-95 animate-in",
                    needsChange ? "bg-emerald-500/10 border-emerald-500/30" : "bg-destructive/10 border-destructive/30"
                  )}>
                    <div className="flex flex-col">
                      <span className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">{needsChange ? 'Troco a devolver' : 'Faltando'}</span>
                      <span className={cn("text-3xl font-bold tracking-tighter", needsChange ? "text-emerald-500" : "text-destructive")}>
                        {needsChange ? fmt(cashChange) : fmt(selectedOrder.total - cashReceivedNum)}
                      </span>
                    </div>
                    <div className={cn("h-12 w-12 rounded-full flex items-center justify-center bg-background shadow-sm", needsChange ? "text-emerald-500" : "text-destructive")}>
                      <DollarSign className="h-6 w-6" />
                    </div>
                  </div>
                )}
                <Button
                  className="w-full h-16 rounded-2xl font-bold uppercase tracking-widest text-xs bg-amber-500 hover:bg-amber-600 gap-3 shadow-xl shadow-amber-500/20"
                  onClick={() => finalizePayment('cash')}
                  disabled={isProcessing || !needsChange}
                >
                  {isProcessing ? <Loader2 className="animate-spin h-5 w-5" /> : <><CheckCircle2 className="h-5 w-5" /> Finalizar Venda</>}
                </Button>
              </div>
            </div>
          )}

          {/* STEP: COMPROVANTE */}
          {modalStep === 'receipt' && receiptData && (
            <div className="animate-in zoom-in-95 duration-500">
              <DialogHeader className="p-8 pb-4">
                <div className="flex flex-col items-center gap-4 text-center">
                  <div className="flex h-20 w-20 items-center justify-center rounded-[2rem] bg-emerald-500 shadow-xl shadow-emerald-500/30 animate-bounce">
                    <CheckCircle2 className="h-10 w-10 text-white" />
                  </div>
                  <div>
                    <DialogTitle className="text-2xl font-bold uppercase tracking-tighter font-headline">Venda Realizada!</DialogTitle>
                    <DialogDescription className="text-[10px] font-bold uppercase text-muted-foreground tracking-widest">O atendimento foi encerrado com sucesso</DialogDescription>
                  </div>
                </div>
              </DialogHeader>
              <div className="px-8 pb-8">
                <div id="receipt-print" className="rounded-[1.5rem] border-2 border-border/50 bg-muted/10 p-6 font-mono text-[11px] space-y-4 shadow-inner">
                  <div className="text-center space-y-1.5 pb-4 border-b border-dashed border-border/50">
                    <p className="font-bold text-sm uppercase tracking-[0.2em]">{company?.name || 'MesaDireta'}</p>
                    <p className="text-[9px] uppercase font-bold text-muted-foreground">Checkout Oficial PDV</p>
                    <p className="text-[9px] font-bold">{formatDateTime(receiptData.paidAt)}</p>
                  </div>
                  <div className="space-y-1.5 pt-2">
                    <div className="flex justify-between"><span className="uppercase text-muted-foreground font-bold">Mesa</span><span className="font-bold">#{receiptData.order.tableNumber}</span></div>
                    <div className="flex justify-between"><span className="uppercase text-muted-foreground font-bold">Atendente</span><span className="font-bold">{receiptData.order.waiterName}</span></div>
                    <div className="flex justify-between"><span className="uppercase text-muted-foreground font-bold">Pagamento</span>
                      <span className="font-bold uppercase text-primary">
                        {receiptData.method === 'pix' ? 'PIX' : receiptData.method === 'card' ? 'Cartão' : 'Dinheiro'}
                      </span>
                    </div>
                  </div>
                  <div className="border-t border-dashed border-border/50 pt-3 space-y-1.5">
                    <p className="text-[9px] text-muted-foreground uppercase font-bold tracking-widest mb-1">Extrato de Consumo</p>
                    {receiptData.order.items.map(item => (
                      <div key={item.id} className="flex justify-between leading-none">
                        <span className="text-muted-foreground font-bold truncate max-w-[150px]">{item.quantity}x {item.productName}</span>
                        <span className="font-bold">{fmt(item.price * item.quantity)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="border-t-2 border-dashed border-border pt-4 space-y-2">
                    <div className="flex justify-between text-lg font-bold tracking-tighter">
                      <span className="uppercase text-xs tracking-widest self-center">TOTAL</span><span>{fmt(receiptData.order.total)}</span>
                    </div>
                    {receiptData.method === 'cash' && receiptData.cashReceived != null && (
                      <div className="bg-background rounded-lg p-2 space-y-1 border">
                        <div className="flex justify-between text-[9px]"><span className="uppercase font-bold text-muted-foreground">Pago em Espécie</span><span className="font-bold">{fmt(receiptData.cashReceived)}</span></div>
                        <div className="flex justify-between text-[10px] font-bold text-emerald-600"><span>TROCO</span><span>{fmt(receiptData.cashChange ?? 0)}</span></div>
                      </div>
                    )}
                  </div>
                  <div className="pt-4 text-center border-t border-dashed border-border/50">
                    <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground leading-relaxed">Obrigado pela preferência!<br/>mesaDireta — gestão inteligente</p>
                  </div>
                </div>
                <div className="flex gap-3 mt-6">
                  <Button variant="outline" className="flex-1 h-14 rounded-xl gap-2 font-bold text-[10px] uppercase tracking-widest border-2" onClick={printReceipt}>
                    <Printer className="h-4 w-4" /> Imprimir
                  </Button>
                  <Button className="flex-1 h-14 rounded-xl font-bold text-[10px] uppercase tracking-widest gap-2 shadow-xl shadow-primary/20" onClick={closeModal}>
                    <CheckCircle2 className="h-4 w-4" /> Concluir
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
          #receipt-print { position: fixed; top: 0; left: 0; width: 80mm; padding: 10px; font-size: 14px; border: none !important; box-shadow: none !important; background: white !important; }
        }
      `}</style>
    </div>
  );
}
