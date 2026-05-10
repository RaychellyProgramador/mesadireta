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
import { Separator } from '@/components/ui/separator';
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
    return orders
      .filter(order => order.items.some(item => item.status === 'awaiting_approval'))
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
    updateDoc(orderRef, { 
      items: updatedItems, 
      total: newTotal,
      updatedAt: Date.now() 
    })
    .then(() => {
      toast({ title: "Item Adicionado", description: `${itemName} somado à conta.` });
    })
    .catch(e => {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: orderRef.path,
        operation: 'update',
        requestResourceData: { items: updatedItems, total: newTotal }
      }));
    })
    .finally(() => setIsAddingItem(false));
  };

  const handleRemoveItemFromOrder = (itemId: string) => {
    if (!db || !currentOrder) return;
    
    const itemToRemove = currentOrder.items.find(i => i.id === itemId);
    if (!itemToRemove) return;

    const updatedItems = currentOrder.items.filter(i => i.id !== itemId);
    const newTotal = currentOrder.total - (itemToRemove.price * itemToRemove.quantity);
    
    const orderRef = doc(db, 'orders', currentOrder.id);
    updateDoc(orderRef, { 
      items: updatedItems, 
      total: Math.max(0, newTotal),
      updatedAt: Date.now() 
    })
    .then(() => {
      toast({ 
        title: "Item Removido", 
        description: `${itemToRemove.productName} retirado da conta.` 
      });
    })
    .catch(e => {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: orderRef.path,
        operation: 'update',
        requestResourceData: { items: updatedItems, total: newTotal }
      }));
    });
  };

  const handleCloseOrder = (method?: string) => {
    if (!db || !currentOrder) return;
    setIsClosing(true);
    
    const orderRef = doc(db, 'orders', currentOrder.id);
    updateDoc(orderRef, { status: 'closed', updatedAt: Date.now() })
      .then(() => {
        toast({ 
          title: "Conta Encerrada", 
          description: `Mesa #${currentOrder.tableNumber} paga via ${method || 'caixa'} e liberada.` 
        });
        setSelectedOrderId(null);
        setPaymentStep('details');
        setShowPixDialog(false);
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

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast({ title: "Chave Copiada" });
  };

  const openDialog = (id: string) => {
    setSelectedOrderId(id);
    setPaymentStep('details');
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
                  onClick={() => openDialog(order.id)}
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="font-black text-2xl text-foreground">Mesa #{order.tableNumber}</div>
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

      <Dialog open={!!currentOrder} onOpenChange={(open) => !open && setSelectedOrderId(null)}>
        <DialogContent className="max-w-none w-screen h-screen border-none flex flex-col p-0 m-0 rounded-none overflow-hidden z-[60]">
          <DialogHeader className="p-6 pb-4 text-center space-y-1 bg-accent/5 shrink-0">
            <div className="mx-auto bg-accent/10 w-12 h-12 rounded-full flex items-center justify-center mb-2">
              <Receipt className="h-6 w-6 text-accent" />
            </div>
            <DialogTitle className="text-3xl font-black uppercase tracking-tight">
              Mesa #{currentOrder?.tableNumber}
            </DialogTitle>
            <DialogDescription className="font-bold text-accent/60 uppercase text-xs tracking-widest">
              {paymentStep === 'details' ? 'Extrato Completo e Conferência' : 'Selecione o Método de Recebimento'}
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-hidden flex flex-col md:flex-row gap-6 p-6">
            {/* Seção Esquerda: Extrato Analítico */}
            <div className="flex-1 flex flex-col min-w-0 space-y-4 bg-muted/10 rounded-3xl p-6 border-2 border-white/5">
              <div className="flex justify-between items-center border-b border-white/5 pb-4">
                <div className="flex flex-col gap-1">
                  <h3 className="text-xs font-black uppercase text-accent tracking-[0.2em] flex items-center gap-2">
                    <ShoppingCart className="h-4 w-4" /> Consumo Analítico
                  </h3>
                  <div className="flex gap-4 text-[10px] font-black uppercase text-muted-foreground">
                    <span className="flex items-center gap-1.5"><UserIcon className="h-3 w-3" /> {currentOrder?.waiterName}</span>
                    <span className="flex items-center gap-1.5"><Clock className="h-3 w-3" /> {currentOrder ? new Date(currentOrder.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '--:--'}</span>
                  </div>
                </div>
                <Badge variant="outline" className="text-xs border-accent/30 text-accent px-4 h-8 font-black rounded-full">
                  {currentOrder?.items.reduce((acc, i) => acc + i.quantity, 0)} ITENS REGISTRADOS
                </Badge>
              </div>

              <ScrollArea className="flex-1 pr-4">
                <div className="space-y-2">
                  {currentOrder?.items.map((item, idx) => (
                    <div key={idx} className="flex justify-between items-center py-4 px-4 bg-white/[0.02] hover:bg-white/[0.05] rounded-2xl transition-all group border border-transparent hover:border-accent/10">
                      <div className="flex items-center gap-6">
                        <span className="bg-accent/20 text-accent text-xs px-3 py-1 rounded-full font-black min-w-[45px] text-center">
                          {item.quantity}x
                        </span>
                        <div className="flex flex-col">
                          <span className="font-black text-base text-foreground uppercase tracking-tight">{item.productName}</span>
                          <span className="text-[10px] text-muted-foreground uppercase font-black tracking-widest">
                            Valor unitário: R$ {item.price.toFixed(2)}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-6">
                        <span className="font-black text-lg text-accent">R$ {(item.quantity * item.price).toFixed(2)}</span>
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="h-10 w-10 text-destructive/40 hover:text-destructive hover:bg-destructive/10 transition-all rounded-full opacity-0 group-hover:opacity-100"
                          onClick={() => handleRemoveItemFromOrder(item.id)}
                          disabled={paymentStep === 'payment'}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </div>

            {/* Seção Direita: Lançamentos Rápidos ou Métodos de Pagamento */}
            <div className="w-full md:w-[450px] flex flex-col gap-6">
              <Card className="bg-primary/5 border-primary/10 rounded-3xl overflow-hidden flex flex-col h-full">
                <CardHeader className="py-4 border-b border-primary/10">
                  <CardTitle className="text-xs font-black uppercase text-primary tracking-[0.2em] flex items-center gap-2">
                    {paymentStep === 'details' ? (
                      <><Plus className="h-4 w-4" /> Lançamento Rápido</>
                    ) : (
                      <><Wallet className="h-4 w-4" /> Métodos de Pagamento</>
                    )}
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4 flex-1">
                  {paymentStep === 'details' ? (
                    <ScrollArea className="h-[250px]">
                      <div className="grid grid-cols-1 gap-2">
                        {QUICK_MENU.map((item, idx) => (
                          <Button 
                            key={idx} 
                            variant="outline" 
                            className="h-14 justify-between px-4 text-sm font-black uppercase tracking-widest border-primary/10 hover:bg-primary/10 rounded-2xl transition-all"
                            disabled={isAddingItem}
                            onClick={() => handleAddItemToOrder(item.name, item.price)}
                          >
                            <div className="flex items-center gap-3">
                              <Plus className="h-4 w-4 text-primary" />
                              {item.name}
                            </div>
                            <span className="text-primary">R$ {item.price.toFixed(2)}</span>
                          </Button>
                        ))}
                      </div>
                    </ScrollArea>
                  ) : (
                    <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
                      <Button 
                        variant="outline" 
                        className="w-full h-20 bg-emerald-500/10 border-emerald-500/30 text-emerald-500 flex justify-between px-8 rounded-3xl hover:bg-emerald-500/20 group transition-all"
                        onClick={() => setShowPixDialog(true)}
                        disabled={isClosing}
                      >
                        <div className="flex items-center gap-6">
                          <QrCode className="h-10 w-10" />
                          <div className="text-left">
                            <div className="font-black uppercase tracking-widest text-sm">PIX</div>
                            <div className="text-[10px] font-bold opacity-60">Recebimento Instantâneo</div>
                          </div>
                        </div>
                        <CheckCircle2 className="h-6 w-6 opacity-0 group-hover:opacity-100" />
                      </Button>

                      <Button 
                        variant="outline" 
                        className="w-full h-20 bg-blue-500/10 border-blue-500/30 text-blue-500 flex justify-between px-8 rounded-3xl hover:bg-blue-500/20 group transition-all"
                        onClick={() => handleCloseOrder('Cartão')}
                        disabled={isClosing}
                      >
                        <div className="flex items-center gap-6">
                          <CreditCard className="h-10 w-10" />
                          <div className="text-left">
                            <div className="font-black uppercase tracking-widest text-sm">Cartão (Débito/Crédito)</div>
                            <div className="text-[10px] font-bold opacity-60">Maquineta Stone/Cielo</div>
                          </div>
                        </div>
                        <CheckCircle2 className="h-6 w-6 opacity-0 group-hover:opacity-100" />
                      </Button>

                      <Button 
                        variant="outline" 
                        className="w-full h-20 bg-amber-500/10 border-amber-500/30 text-amber-500 flex justify-between px-8 rounded-3xl hover:bg-amber-500/20 group transition-all"
                        onClick={() => handleCloseOrder('Dinheiro')}
                        disabled={isClosing}
                      >
                        <div className="flex items-center gap-6">
                          <Banknote className="h-10 w-10" />
                          <div className="text-left">
                            <div className="font-black uppercase tracking-widest text-sm">Dinheiro à Vista</div>
                            <div className="text-[10px] font-bold opacity-60">Lançamento em espécie</div>
                          </div>
                        </div>
                        <CheckCircle2 className="h-6 w-6 opacity-0 group-hover:opacity-100" />
                      </Button>
                      
                      <Button 
                        variant="ghost" 
                        className="w-full h-12 text-muted-foreground hover:text-foreground font-black uppercase text-xs tracking-widest gap-2"
                        onClick={() => setPaymentStep('details')}
                        disabled={isClosing}
                      >
                        <ArrowLeft className="h-4 w-4" /> Voltar ao extrato
                      </Button>
                    </div>
                  )}
                </CardContent>
                
                <div className="mt-auto bg-accent/10 p-8 space-y-6 border-t border-accent/20">
                  <div className="flex justify-between items-end border-b border-accent/10 pb-4">
                    <span className="text-xs uppercase font-black text-muted-foreground tracking-widest">Subtotal</span>
                    <span className="font-bold text-xl">R$ {currentOrder?.total.toFixed(2)}</span>
                  </div>
                  
                  <div className="flex flex-col gap-1">
                    <span className="text-xs uppercase font-black text-accent tracking-widest">Total Geral a Receber</span>
                    <span className="font-black text-6xl text-accent drop-shadow-[0_0_25px_rgba(167,139,250,0.4)]">
                      R$ {currentOrder?.total.toFixed(2)}
                    </span>
                  </div>
                  
                  {paymentStep === 'details' && (
                    <div className="grid gap-3 pt-4">
                      <Button 
                        className="w-full h-20 bg-accent hover:bg-accent/90 text-accent-foreground font-black uppercase tracking-[0.2em] text-sm shadow-2xl shadow-accent/40 rounded-3xl active:scale-[0.98] transition-all"
                        onClick={() => setPaymentStep('payment')}
                        disabled={isClosing}
                      >
                        {isClosing ? <Loader2 className="animate-spin" /> : (
                          <>
                            <Wallet className="mr-4 h-8 w-8" /> Confirmar e Selecionar Pagamento
                          </>
                        )}
                      </Button>
                      <Button 
                        variant="ghost" 
                        className="w-full text-muted-foreground hover:text-foreground font-black uppercase text-xs h-12 tracking-widest"
                        onClick={() => setSelectedOrderId(null)}
                        disabled={isClosing}
                      >
                        <X className="mr-2 h-4 w-4" /> Fechar sem encerrar
                      </Button>
                    </div>
                  )}
                </div>
              </Card>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* PIX Payment Dialog */}
      <Dialog open={showPixDialog} onOpenChange={setShowPixDialog}>
        <DialogContent className="sm:max-w-[450px] p-0 overflow-hidden border-emerald-500/20 z-[70]">
          <DialogHeader className="p-8 pb-4 text-center bg-emerald-500/5">
            <div className="mx-auto bg-emerald-500/10 w-16 h-16 rounded-3xl flex items-center justify-center mb-4">
              <QrCode className="h-8 w-8 text-emerald-500" />
            </div>
            <DialogTitle className="text-2xl font-black uppercase tracking-tight text-emerald-600">
              Pagamento via PIX
            </DialogTitle>
            <DialogDescription className="font-bold text-emerald-600/60 uppercase text-[10px] tracking-widest">
              Apresente o QR Code ao cliente para concluir
            </DialogDescription>
          </DialogHeader>

          <div className="p-8 space-y-8">
            <div className="flex flex-col items-center gap-6">
              <div className="relative group">
                <div className="absolute -inset-1 rounded-3xl bg-emerald-500/20 blur opacity-75 group-hover:opacity-100 transition duration-500" />
                <div className="relative bg-white p-4 rounded-3xl border-2 border-emerald-500/10">
                  {company?.settings?.pixQrCode ? (
                    <div className="relative w-48 h-48">
                      <Image 
                        src={company.settings.pixQrCode} 
                        alt="PIX QR Code" 
                        fill
                        className="object-contain"
                      />
                    </div>
                  ) : (
                    <div className="w-48 h-48 bg-muted flex flex-col items-center justify-center gap-2 rounded-2xl">
                      <X className="h-8 w-8 text-muted-foreground" />
                      <p className="text-[8px] font-black uppercase text-center px-4">QR Code não configurado nas definições</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="w-full space-y-2">
                <p className="text-[10px] font-black uppercase text-muted-foreground tracking-widest text-center">Chave PIX</p>
                <div 
                  className="flex items-center justify-between p-4 bg-muted/30 rounded-2xl border border-white/5 cursor-pointer hover:bg-muted/50 transition-all group"
                  onClick={() => copyToClipboard(company?.settings?.pixKey || '')}
                >
                  <code className="text-xs font-mono font-bold truncate max-w-[280px]">
                    {company?.settings?.pixKey || 'Chave não cadastrada'}
                  </code>
                  {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4 text-muted-foreground group-hover:text-primary" />}
                </div>
              </div>

              <div className="w-full bg-emerald-500/10 p-4 rounded-2xl border border-emerald-500/20 text-center">
                <p className="text-[10px] font-black uppercase text-emerald-600/80 tracking-widest mb-1">Valor Total</p>
                <p className="text-3xl font-black text-emerald-600 tracking-tighter">
                  R$ {currentOrder?.total.toFixed(2)}
                </p>
              </div>
            </div>

            <div className="grid gap-3">
              <Button 
                className="w-full h-16 bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase tracking-widest text-xs shadow-xl shadow-emerald-500/20 rounded-2xl"
                onClick={() => handleCloseOrder('PIX')}
                disabled={isClosing}
              >
                {isClosing ? <Loader2 className="animate-spin" /> : (
                  <>
                    <CheckCircle2 className="mr-2 h-5 w-5" /> Confirmar Recebimento
                  </>
                )}
              </Button>
              <Button 
                variant="ghost" 
                className="w-full h-12 text-muted-foreground hover:text-foreground font-black uppercase text-[10px] tracking-widest"
                onClick={() => setShowPixDialog(false)}
                disabled={isClosing}
              >
                Cancelar e Voltar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
