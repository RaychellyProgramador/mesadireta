"use client"

import { useState, useMemo, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  DollarSign, 
  Receipt, 
  Loader2, 
  CheckCircle2, 
  X, 
  Plus, 
  Trash2, 
  User as UserIcon, 
  Clock, 
  CreditCard, 
  Banknote, 
  QrCode, 
  Copy, 
  Check, 
  SmartphoneNfc, 
  Calculator 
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
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import Image from 'next/image';

const QUICK_MENU = [
  { name: "Café Expresso", price: 6.00 },
  { name: "Água Mineral", price: 4.50 },
  { name: "Pudim de Leite", price: 12.00 },
  { name: "Cerveja Heineken", price: 12.00 },
  { name: "Suco de Laranja", price: 9.00 },
];

type MachineStatus = 'idle' | 'connecting' | 'waiting_card' | 'processing' | 'approved' | 'failed';

export default function CashierPage() {
  const { user, loading: loadingAuth } = useUser();
  const db = useFirestore();
  const { toast } = useToast();
  const notifiedBills = useRef<Set<string>>(new Set());
  
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [isClosing, setIsClosing] = useState(false);
  const [isAddingItem, setIsAddingItem] = useState(false);
  const [paymentStep, setPaymentStep] = useState<'details' | 'payment'>('details');
  
  // Modals States
  const [showPixDialog, setShowPixDialog] = useState(false);
  const [showMachineDialog, setShowMachineDialog] = useState(false);
  const [showCashDialog, setShowCashDialog] = useState(false);
  
  // Payment Logic States
  const [machineStatus, setMachineStatus] = useState<MachineStatus>('idle');
  const [copied, setCopied] = useState(false);
  const [receivedAmount, setReceivedAmount] = useState<string>('');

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

  const handleCloseOrder = (method: string) => {
    if (!db || !currentOrder) return;
    setIsClosing(true);
    const orderRef = doc(db, 'orders', currentOrder.id);
    updateDoc(orderRef, { status: 'closed', updatedAt: Date.now() })
      .then(() => {
        toast({ title: "Conta Encerrada", description: `Pagamento via ${method} confirmado.` });
        setSelectedOrderId(null);
        setPaymentStep('details');
        setShowPixDialog(false);
        setShowMachineDialog(false);
        setShowCashDialog(false);
        setMachineStatus('idle');
        setReceivedAmount('');
      })
      .finally(() => setIsClosing(false));
  };

  const startMachinePayment = () => {
    setShowMachineDialog(true);
    setMachineStatus('connecting');
    setTimeout(() => setMachineStatus('waiting_card'), 1500);
    setTimeout(() => setMachineStatus('processing'), 4000);
    setTimeout(() => {
      setMachineStatus('approved');
      setTimeout(() => handleCloseOrder('Cartão'), 1500);
    }, 6000);
  };

  const handleCopyPixKey = () => {
    if (company?.settings?.pixKey) {
      navigator.clipboard.writeText(company.settings.pixKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast({ title: "Chave PIX Copiada" });
    }
  };

  const changeValue = useMemo(() => {
    const received = parseFloat(receivedAmount.replace(',', '.')) || 0;
    const total = currentOrder?.total || 0;
    return Math.max(0, received - total);
  }, [receivedAmount, currentOrder?.total]);

  if (loadingAuth || loadingProfile) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;

  return (
    <div className="p-4 md:p-6 lg:p-8">
      <header className="mb-6 md:mb-8 flex flex-col gap-2">
        <h1 className="text-2xl font-bold md:text-3xl text-primary uppercase">Frente de Caixa</h1>
        <p className="text-sm text-muted-foreground">Gerencie pagamentos e valide pedidos.</p>
      </header>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-6 mb-8">
        <Card className="rounded-2xl bg-primary/5 border-none p-4 shadow-sm">
          <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest">Vendas Hoje</p>
          <p className="text-2xl font-black mt-1">R$ {orders?.reduce((acc, o) => o.status === 'closed' ? acc + o.total : acc, 0).toFixed(2) || '0,00'}</p>
        </Card>
        <Card className="rounded-2xl border-none p-4 bg-accent/5 shadow-sm">
          <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest">Mesas Ativas</p>
          <p className="text-2xl font-black mt-1">{orders?.filter(o => o.status !== 'closed').length || 0}</p>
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
                  <TableRow key={order.id} className="hover:bg-muted/10 transition-colors">
                    <TableCell className="font-black text-xl">#{order.tableNumber}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {order.items.filter(i => i.status === 'awaiting_approval').map(item => (
                          <Badge key={item.id} variant="outline" className="text-[10px] font-bold">{item.quantity}x {item.productName}</Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" className="rounded-xl h-10 font-bold px-6" onClick={() => handleApproveAllInOrder(order)}>Salvar</Button>
                    </TableCell>
                  </TableRow>
                ))}
                {ordersAwaitingApproval.length === 0 && <TableRow><TableCell colSpan={3} className="h-40 text-center text-muted-foreground font-medium uppercase text-xs tracking-widest">Nenhum pedido pendente</TableCell></TableRow>}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-accent/20 bg-accent/5 shadow-lg">
          <CardHeader className="py-4 border-b border-accent/10"><CardTitle className="text-lg text-accent">Contas Pendentes</CardTitle></CardHeader>
          <CardContent className="p-4 space-y-3">
            {billingOrders.map(order => (
              <div key={order.id} className="p-5 rounded-2xl border-2 border-accent/20 bg-card cursor-pointer hover:bg-accent/10 transition-all active:scale-95 shadow-md flex justify-between items-center group" onClick={() => setSelectedOrderId(order.id)}>
                <div className="flex flex-col">
                  <span className="font-black text-2xl tracking-tight">Mesa #{order.tableNumber}</span>
                  <span className="text-[10px] uppercase font-bold text-muted-foreground">Aguardando Pagamento</span>
                </div>
                <div className="text-right">
                  <span className="text-accent font-black text-xl block">R$ {order.total.toFixed(2)}</span>
                  <span className="text-[10px] text-accent uppercase font-black opacity-0 group-hover:opacity-100 transition-opacity">Abrir Checkout</span>
                </div>
              </div>
            ))}
            {billingOrders.length === 0 && <div className="text-center py-12 text-muted-foreground text-[10px] uppercase font-bold tracking-widest">Nenhuma conta solicitada</div>}
          </CardContent>
        </Card>
      </div>

      {/* MODAL DE FECHAMENTO (FULL SCREEN) */}
      <Dialog open={!!selectedOrderId} onOpenChange={(open) => !open && setSelectedOrderId(null)}>
        <DialogContent className="max-w-none w-screen h-screen border-none flex flex-col p-0 m-0 rounded-none overflow-hidden z-[60] bg-background">
          <DialogHeader className="p-6 bg-card border-b flex-row items-center justify-between">
            <div className="flex flex-col">
              <DialogTitle className="text-4xl font-black uppercase tracking-tighter">Mesa <span className="text-primary">#{currentOrder?.tableNumber}</span></DialogTitle>
              <div className="flex gap-4 mt-1">
                 <span className="text-[10px] font-black uppercase text-muted-foreground flex items-center gap-1"><UserIcon className="h-3 w-3" /> {currentOrder?.waiterName}</span>
                 <span className="text-[10px] font-black uppercase text-muted-foreground flex items-center gap-1"><Clock className="h-3 w-3" /> {currentOrder?.createdAt ? new Date(currentOrder.createdAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : '--:--'}</span>
              </div>
            </div>
            <Button variant="ghost" size="icon" className="h-12 w-12 rounded-full" onClick={() => setSelectedOrderId(null)}><X className="h-6 w-6" /></Button>
          </DialogHeader>

          <div className="flex-1 flex flex-col md:flex-row gap-0 overflow-hidden">
            <div className="flex-1 flex flex-col bg-muted/5 p-6 border-r border-border/50">
               <div className="flex justify-between items-end mb-6">
                  <h3 className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">Consumo Analítico</h3>
                  <Badge variant="outline" className="font-black text-[10px]">{currentOrder?.items.length} ITENS</Badge>
               </div>
               
               <ScrollArea className="flex-1 pr-4">
                  <div className="space-y-3">
                    {currentOrder?.items.map((item, idx) => (
                      <div key={idx} className="flex justify-between items-start p-4 bg-card rounded-2xl border border-border/50 group hover:border-primary/30 transition-all">
                        <div className="flex-1">
                          <span className="font-black text-sm uppercase block">{item.quantity}x {item.productName}</span>
                          <span className="text-[10px] font-bold text-muted-foreground tracking-wide">R$ {item.price.toFixed(2)} un.</span>
                        </div>
                        <div className="flex items-center gap-6">
                          <span className="font-black text-lg tracking-tight">R$ {(item.quantity * item.price).toFixed(2)}</span>
                          <Button variant="ghost" size="icon" className="h-10 w-10 text-destructive opacity-0 group-hover:opacity-100 rounded-xl bg-destructive/5" onClick={() => handleRemoveItemFromOrder(item.id)}><Trash2 className="h-4 w-4" /></Button>
                        </div>
                      </div>
                    ))}
                  </div>
               </ScrollArea>
            </div>

            <div className="w-full md:w-[450px] flex flex-col bg-card border-l border-border/50 shadow-2xl">
              <div className="p-6 border-b border-border/30 bg-muted/10">
                 <h3 className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground mb-4">Lançamento Extra (Rápido)</h3>
                 <div className="grid grid-cols-1 gap-2">
                    {QUICK_MENU.map((item, idx) => (
                      <Button key={idx} variant="outline" className="h-12 justify-between rounded-xl px-4 border-dashed hover:bg-primary/5 hover:border-primary/50 transition-all group" onClick={() => handleAddItemToOrder(item.name, item.price)}>
                        <span className="text-[11px] font-black uppercase">{item.name}</span>
                        <div className="flex items-center gap-2">
                           <span className="text-primary font-black text-xs">+ R$ {item.price.toFixed(2)}</span>
                           <Plus className="h-3 w-3 text-muted-foreground group-hover:text-primary" />
                        </div>
                      </Button>
                    ))}
                 </div>
              </div>

              <div className="flex-1 p-6 flex flex-col justify-end gap-8 bg-muted/5">
                {paymentStep === 'details' ? (
                  <div className="space-y-6">
                    <div className="flex flex-col gap-1 text-right">
                       <span className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Subtotal Mesa</span>
                       <span className="text-5xl font-black tracking-tighter">R$ {currentOrder?.total.toFixed(2)}</span>
                    </div>
                    <Button className="w-full h-20 bg-primary hover:bg-primary/90 text-primary-foreground font-black uppercase tracking-[0.2em] text-sm shadow-2xl shadow-primary/40 rounded-3xl active:scale-[0.98] transition-all" onClick={() => setPaymentStep('payment')}>
                       Confirmar e Liberar Mesa
                    </Button>
                    <Button variant="ghost" className="w-full h-12 rounded-xl text-muted-foreground font-bold hover:bg-muted" onClick={() => setSelectedOrderId(null)}>
                       Fechar sem encerrar
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4 animate-in slide-in-from-bottom-6 duration-500">
                    <div className="mb-6 flex items-center justify-between">
                       <h3 className="text-[11px] font-black uppercase tracking-widest">Método de Recebimento</h3>
                       <Button variant="ghost" size="sm" className="h-8 text-[10px] font-black uppercase" onClick={() => setPaymentStep('details')}>Voltar</Button>
                    </div>
                    <Button className="w-full h-16 rounded-2xl bg-emerald-500/10 border-2 border-emerald-500/20 text-emerald-600 flex justify-between px-6 hover:bg-emerald-500/20 transition-all active:scale-95" onClick={() => setShowPixDialog(true)}>
                      <div className="flex items-center gap-4"><QrCode className="h-6 w-6" /> <span className="font-black tracking-widest text-sm">PIX</span></div>
                      <div className="h-8 w-8 rounded-full bg-emerald-500 text-white flex items-center justify-center font-black text-[10px]">R$</div>
                    </Button>
                    <Button className="w-full h-16 rounded-2xl bg-blue-500/10 border-2 border-blue-500/20 text-blue-600 flex justify-between px-6 hover:bg-blue-500/20 transition-all active:scale-95" onClick={startMachinePayment}>
                      <div className="flex items-center gap-4"><CreditCard className="h-6 w-6" /> <span className="font-black tracking-widest text-sm">CARTÃO</span></div>
                      <SmartphoneNfc className="h-5 w-5 opacity-40" />
                    </Button>
                    <Button className="w-full h-16 rounded-2xl bg-amber-500/10 border-2 border-amber-500/20 text-amber-600 flex justify-between px-6 hover:bg-amber-500/20 transition-all active:scale-95" onClick={() => setShowCashDialog(true)}>
                      <div className="flex items-center gap-4"><Banknote className="h-6 w-6" /> <span className="font-black tracking-widest text-sm">DINHEIRO</span></div>
                      <Calculator className="h-5 w-5 opacity-40" />
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* MODAL PIX DETALHADO */}
      <Dialog open={showPixDialog} onOpenChange={setShowPixDialog}>
        <DialogContent className="sm:max-w-md rounded-[2.5rem] border-none shadow-2xl p-8">
          <DialogHeader className="items-center text-center">
            <div className="h-20 w-20 bg-primary/10 rounded-3xl flex items-center justify-center mb-6 shadow-inner"><QrCode className="h-10 w-10 text-primary" /></div>
            <DialogTitle className="text-3xl font-black tracking-tight uppercase">Checkout PIX</DialogTitle>
            <DialogDescription className="font-medium text-muted-foreground">Apresente o QR Code ao cliente para concluir</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center justify-center py-8 gap-8">
            <div className="relative h-64 w-64 bg-white p-6 rounded-[2.5rem] shadow-2xl overflow-hidden border-8 border-primary/5">
              {company?.settings?.pixQrCode ? (
                <Image src={company.settings.pixQrCode} alt="PIX QR Code" fill className="object-contain p-4" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-muted-foreground text-[11px] text-center uppercase font-black px-8 leading-relaxed">QR Code não configurado no painel administrativo</div>
              )}
            </div>
            <div className="w-full space-y-3">
              <p className="text-[10px] font-black text-muted-foreground uppercase text-center tracking-[0.3em]">Copia e Cola / Chave</p>
              <Button variant="secondary" className="w-full h-16 rounded-2xl border-2 border-dashed border-primary/20 bg-muted/30 flex justify-between px-6 group hover:border-primary hover:bg-primary/5 transition-all" onClick={handleCopyPixKey}>
                <span className="font-mono text-sm font-bold truncate max-w-[220px]">{company?.settings?.pixKey || 'Chave não cadastrada'}</span>
                {copied ? <Check className="text-emerald-500 h-5 w-5" /> : <Copy className="group-hover:text-primary transition-colors h-5 w-5" />}
              </Button>
            </div>
          </div>
          <DialogFooter className="sm:justify-center">
            <Button className="h-16 w-full rounded-2xl font-black text-lg uppercase tracking-widest shadow-xl shadow-primary/20" onClick={() => handleCloseOrder('PIX')}>RECEBIMENTO CONFIRMADO</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL INTEGRAÇÃO MAQUININHA */}
      <Dialog open={showMachineDialog} onOpenChange={(open) => !open && machineStatus !== 'processing' && setShowMachineDialog(false)}>
        <DialogContent className="sm:max-w-md rounded-[2.5rem] border-none shadow-2xl p-8 text-center overflow-hidden">
          <DialogHeader className="sr-only">
            <DialogTitle>Integração com Maquininha</DialogTitle>
            <DialogDescription>Processamento de pagamento via cartão</DialogDescription>
          </DialogHeader>
          <div className="relative py-8 flex flex-col items-center gap-8">
            <div className="relative">
              <div className={cn(
                "h-32 w-32 rounded-full border-4 flex items-center justify-center transition-all duration-500",
                machineStatus === 'approved' ? "bg-emerald-500 border-emerald-500 scale-110 shadow-xl shadow-emerald-500/30" : "bg-blue-500/10 border-blue-500/20 border-t-blue-500 animate-spin"
              )}>
                {machineStatus === 'approved' ? <CheckCircle2 className="h-16 w-16 text-white" /> : <SmartphoneNfc className="h-12 w-12 text-blue-500" />}
              </div>
            </div>
            
            <div className="space-y-3">
              <h2 className={cn(
                "text-2xl font-black uppercase tracking-tight",
                machineStatus === 'approved' ? "text-emerald-500" : "text-blue-600"
              )}>
                {machineStatus === 'connecting' && 'Conectando ao terminal...'}
                {machineStatus === 'waiting_card' && 'Aguardando Aproximação...'}
                {machineStatus === 'processing' && 'Processando Pagamento...'}
                {machineStatus === 'approved' && 'Transação Aprovada!'}
              </h2>
              <p className="text-sm font-medium text-muted-foreground px-8 leading-relaxed">
                {machineStatus === 'waiting_card' ? 'Peça ao cliente para aproximar ou inserir o cartão no terminal de pagamento.' : 'O sistema está sincronizando com a máquina de cartão local.'}
              </p>
            </div>

            <div className="w-full pt-4 flex flex-col gap-2">
               <div className="flex justify-between items-center px-4 py-3 bg-muted/50 rounded-xl">
                  <span className="text-[10px] font-black uppercase text-muted-foreground">Valor da Venda</span>
                  <span className="font-black text-xl">R$ {currentOrder?.total.toFixed(2)}</span>
               </div>
               <div className="flex justify-between items-center px-4 py-3 bg-muted/50 rounded-xl">
                  <span className="text-[10px] font-black uppercase text-muted-foreground">Terminal</span>
                  <span className="font-black text-[10px] uppercase">MAQ-04-BALCÃO</span>
               </div>
            </div>
            
            {machineStatus !== 'processing' && machineStatus !== 'approved' && (
              <Button variant="ghost" className="mt-4 text-xs font-bold text-muted-foreground" onClick={() => setShowMachineDialog(false)}>
                Cancelar Operação
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* MODAL DINHEIRO E CALCULADORA DE TROCO */}
      <Dialog open={showCashDialog} onOpenChange={(open) => !open && setShowCashDialog(false)}>
        <DialogContent className="sm:max-w-md rounded-[2.5rem] border-none shadow-2xl p-8">
          <DialogHeader className="items-center text-center">
            <div className="h-20 w-20 bg-amber-500/10 rounded-3xl flex items-center justify-center mb-6 shadow-inner"><Banknote className="h-10 w-10 text-amber-600" /></div>
            <DialogTitle className="text-3xl font-black tracking-tight uppercase">Pagamento em Espécie</DialogTitle>
            <DialogDescription className="font-medium text-muted-foreground">Calcule o troco para o cliente</DialogDescription>
          </DialogHeader>
          
          <div className="py-8 space-y-6">
            <div className="flex justify-between items-center px-6 py-4 bg-muted/30 rounded-2xl">
              <span className="text-xs font-black uppercase tracking-widest text-muted-foreground">Valor da Conta</span>
              <span className="text-2xl font-black">R$ {currentOrder?.total.toFixed(2)}</span>
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground px-2">Valor Recebido</label>
              <div className="relative">
                <span className="absolute left-6 top-1/2 -translate-y-1/2 font-black text-xl text-muted-foreground">R$</span>
                <Input 
                  type="text" 
                  placeholder="0,00" 
                  className="h-20 rounded-3xl pl-16 text-3xl font-black border-2 border-primary/20 focus:border-primary transition-all bg-card shadow-inner"
                  value={receivedAmount}
                  onChange={(e) => setReceivedAmount(e.target.value.replace(/[^0-9,]/g, ''))}
                  autoFocus
                />
              </div>
            </div>

            <div className={cn(
              "p-6 rounded-2xl flex justify-between items-center transition-all",
              changeValue > 0 ? "bg-emerald-500/10 border-2 border-emerald-500/20" : "bg-muted/50 border-2 border-transparent"
            )}>
              <div className="flex flex-col">
                <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Troco a devolver</span>
                <span className={cn(
                  "text-3xl font-black tracking-tighter",
                  changeValue > 0 ? "text-emerald-600" : "text-muted-foreground"
                )}>
                  R$ {changeValue.toFixed(2)}
                </span>
              </div>
              <div className="h-12 w-12 rounded-full bg-background flex items-center justify-center shadow-sm">
                <Calculator className={cn("h-6 w-6", changeValue > 0 ? "text-emerald-500" : "text-muted-foreground")} />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {[10, 20, 50, 100].map(val => (
                <Button 
                  key={val} 
                  variant="outline" 
                  className="h-12 rounded-xl font-bold border-dashed hover:border-primary hover:bg-primary/5"
                  onClick={() => setReceivedAmount(val.toString())}
                >
                  R$ {val}
                </Button>
              ))}
            </div>
          </div>

          <DialogFooter className="sm:justify-center">
            <Button 
              className="h-20 w-full rounded-3xl font-black text-xl uppercase tracking-widest shadow-2xl shadow-primary/20 bg-primary hover:bg-primary/90 text-primary-foreground"
              disabled={parseFloat(receivedAmount.replace(',', '.')) < (currentOrder?.total || 0)}
              onClick={() => handleCloseOrder('Dinheiro')}
            >
              Finalizar Venda
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
