
"use client"

import { useState, useMemo, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import {
  Plus, Minus, ShoppingCart, Send, Loader2, ArrowLeft,
  Users, Utensils, CheckCircle2, UserCircle, BookOpen, Search,
  Receipt, AlertCircle, ShieldAlert, Trash2, XCircle, X
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Order, OrderItem, Product, Category, User, Table, Notification } from '@/lib/types';
import { useUser, useDoc, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import {
  doc, updateDoc, addDoc, collection, query, where,
  orderBy, getDoc, writeBatch
} from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';

const fmt = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function TablePage() {
  const params = useParams();
  const router = useRouter();
  const tableNumber = Number(params.id);
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  const userDocRef = useMemo(() => db && user ? doc(db, 'users', user.uid) : null, [db, user?.uid]);
  const { data: profile } = useDoc<User>(userDocRef);

  const tableQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(collection(db, 'tables'), where('companyId', '==', profile.companyId), where('number', '==', tableNumber));
  }, [db, profile?.companyId, tableNumber]);
  const { data: tables, loading: tableLoading } = useCollection<Table>(tableQuery);
  const table = tables?.[0] ?? null;

  const orderRef = useMemo(() => {
    if (!db || !table?.currentOrderId) return null;
    return doc(db, 'orders', table.currentOrderId);
  }, [db, table?.currentOrderId]);
  const { data: currentOrder } = useDoc<Order>(orderRef as any);

  const productsQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(collection(db, 'products'), where('companyId', '==', profile.companyId), where('available', '==', true));
  }, [db, profile?.companyId]);
  const { data: products, loading: productsLoading } = useCollection<Product>(productsQuery);

  const categoriesQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(collection(db, 'categories'), where('companyId', '==', profile.companyId));
  }, [db, profile?.companyId]);
  const { data: categories } = useCollection<Category>(categoriesQuery);

  const [cart, setCart] = useState<{ product: Product; quantity: number; observation: string }[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [guestsCount, setGuestsCount] = useState(1);
  const [clientName, setClientName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showCart, setShowCart] = useState(false);
  const [showBillingConfirm, setShowBillingConfirm] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [itemToCancel, setItemToCancel] = useState<OrderItem | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [concurrencyError, setConcurrencyError] = useState(false);

  useEffect(() => {
    if (table?.status !== 'available') {
      setClientName(table?.clientName || '');
      setGuestsCount(table?.guestsCount || 1);
    }
  }, [table]);

  const filteredProducts = products?.filter(p =>
    (!selectedCategory || p.categoryId === selectedCategory) &&
    (!searchTerm || p.name.toLowerCase().includes(searchTerm.toLowerCase()))
  ) ?? [];

  const cartTotal = cart.reduce((acc, item) => acc + item.product.price * item.quantity, 0);
  const cartCount = cart.reduce((acc, item) => acc + item.quantity, 0);

  const addToCart = (product: Product) => {
    if (table?.status === 'billing') {
      toast({ variant: "destructive", title: "Mesa em fechamento", description: "Não é possível adicionar itens enquanto a conta é processada." });
      return;
    }
    setCart(prev => {
      const existing = prev.find(i => i.product.id === product.id);
      if (existing) return prev.map(i => i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i);
      return [...prev, { product, quantity: 1, observation: '' }];
    });
  };

  const removeFromCart = (productId: string) => {
    setCart(prev => {
      const existing = prev.find(i => i.product.id === productId);
      if (!existing) return prev;
      if (existing.quantity === 1) return prev.filter(i => i.product.id !== productId);
      return prev.map(i => i.product.id === productId ? { ...i, quantity: i.quantity - 1 } : i);
    });
  };

  const getQty = (productId: string) => cart.find(i => i.product.id === productId)?.quantity ?? 0;

  const handleSubmitOrder = async () => {
    if (!db || !profile || !table || cart.length === 0) return;
    setIsSubmitting(true);

    try {
      const currentTableSnap = await getDoc(doc(db, 'tables', table.id));
      const tableData = currentTableSnap.data() as Table;

      if (!currentOrder && tableData.status !== 'available') {
        setConcurrencyError(true);
        setIsSubmitting(false);
        return;
      }

      const now = Date.now();
      const newItems: OrderItem[] = cart.map(item => ({
        id: `${item.product.id}-${now}-${Math.random().toString(36).slice(2)}`,
        productId: item.product.id,
        productName: item.product.name,
        quantity: item.quantity,
        price: item.product.price,
        observation: item.observation,
        status: 'pending',
        createdAt: now,
      }));

      const total = newItems.reduce((acc, i) => acc + i.price * i.quantity, 0);

      if (currentOrder) {
        const updatedItems = [...currentOrder.items, ...newItems];
        const updatedTotal = updatedItems.reduce((acc, i) => acc + i.price * i.quantity, 0);
        await updateDoc(doc(db, 'orders', currentOrder.id), {
          items: updatedItems,
          total: updatedTotal,
          updatedAt: now,
        });
      } else {
        const orderRef = await addDoc(collection(db, 'orders'), {
          tableId: table.id,
          tableNumber: table.number,
          clientName,
          waiterId: profile.id,
          waiterName: profile.name,
          companyId: profile.companyId,
          items: newItems,
          status: 'open',
          paymentStatus: 'pending',
          total,
          createdAt: now,
          updatedAt: now,
        });

        await updateDoc(doc(db, 'tables', table.id), {
          status: 'occupied',
          currentOrderId: orderRef.id,
          waiterId: profile.id,
          waiterName: profile.name,
          clientName,
          guestsCount,
          lastUpdated: now,
        });

        await addDoc(collection(db, 'notifications'), {
          companyId: profile.companyId,
          type: 'table_activated',
          targetRole: 'cashier',
          tableNumber: table.number,
          tableId: table.id,
          orderId: orderRef.id,
          message: `Mesa ${table.number} (${clientName || 'Sem Nome'}) ativada por ${profile.name}.`,
          read: false,
          createdAt: now,
        });
      }

      setCart([]);
      setShowCart(false);
      toast({ title: 'Pedido enviado!', description: 'O caixa e a cozinha foram notificados.' });
    } catch (e) {
      toast({ variant: 'destructive', title: 'Erro ao enviar pedido' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRequestBilling = async () => {
    if (!db || !table || !currentOrder || !profile) return;
    setIsSubmitting(true);
    try {
      const now = Date.now();
      await updateDoc(doc(db, 'orders', currentOrder.id), {
        status: 'billing',
        updatedAt: now
      });
      await updateDoc(doc(db, 'tables', table.id), {
        status: 'billing',
        lastUpdated: now
      });
      await addDoc(collection(db, 'notifications'), {
        companyId: profile.companyId,
        type: 'payment_requested',
        targetRole: 'cashier',
        tableNumber: table.number,
        tableId: table.id,
        orderId: currentOrder.id,
        message: `Mesa ${table.number} solicitou a conta.`,
        read: false,
        createdAt: now,
      });
      toast({ title: 'Pedido de conta enviado!', description: 'O caixa foi notificado.' });
      router.push('/waiter');
    } catch (e) {
      toast({ variant: 'destructive', title: 'Erro ao solicitar conta' });
    } finally {
      setIsSubmitting(false);
      setShowBillingConfirm(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!db || !table || !profile) return;
    setIsSubmitting(true);
    try {
      const now = Date.now();
      const batch = writeBatch(db);

      if (table.currentOrderId) {
        batch.update(doc(db, 'orders', table.currentOrderId), {
          status: 'cancelled',
          updatedAt: now
        });
      }

      batch.update(doc(db, 'tables', table.id), {
        status: 'available',
        currentOrderId: null,
        waiterId: null,
        waiterName: null,
        clientName: null,
        guestsCount: 0,
        lastUpdated: now
      });

      await batch.commit();
      toast({ title: 'Atendimento cancelado', description: 'A mesa foi liberada com sucesso.' });
      router.push('/waiter');
    } catch (e) {
      toast({ variant: 'destructive', title: 'Erro ao cancelar atendimento' });
    } finally {
      setIsSubmitting(false);
      setShowCancelConfirm(false);
    }
  };

  const handleCancelItem = async () => {
    if (!db || !currentOrder || !itemToCancel || isBilling) return;
    setIsSubmitting(true);
    try {
      const updatedItems = currentOrder.items.filter(i => i.id !== itemToCancel.id);
      const updatedTotal = updatedItems.reduce((acc, i) => acc + i.price * i.quantity, 0);

      await updateDoc(doc(db, 'orders', currentOrder.id), {
        items: updatedItems,
        total: updatedTotal,
        updatedAt: Date.now()
      });

      toast({ title: 'Item cancelado', description: `${itemToCancel.productName} removido do pedido.` });
    } catch (e) {
      toast({ variant: 'destructive', title: 'Erro ao cancelar item' });
    } finally {
      setIsSubmitting(false);
      setItemToCancel(null);
    }
  };

  if (tableLoading || !table) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;

  const isBilling = table.status === 'billing';

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] overflow-hidden bg-background">
      <div className="flex items-center justify-between px-4 py-3 border-b bg-card/50 backdrop-blur-md sticky top-0 z-30">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl" onClick={() => router.back()}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-lg font-black font-headline uppercase tracking-tight leading-none">Mesa #{table.number}</h1>
            <Badge 
              variant={table.status === 'available' ? 'outline' : 'default'} 
              className={cn(
                "text-[9px] h-4 font-bold uppercase mt-1",
                table.status === 'available' ? "border-emerald-500/30 text-emerald-500" : 
                table.status === 'billing' ? "bg-amber-500 text-white" : "bg-primary text-white"
              )}
            >
              {table.status === 'available' ? 'Livre' : table.status === 'billing' ? 'Conta' : 'Ocupada'}
            </Badge>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {table.status !== 'available' && !isBilling && (
            <Button 
              variant="ghost"
              size="icon"
              className="h-9 w-9 rounded-xl text-destructive hover:bg-destructive/10"
              onClick={() => setShowCancelConfirm(true)}
              title="Cancelar Atendimento"
            >
              <Trash2 className="h-5 w-5" />
            </Button>
          )}
          {table.status === 'occupied' && currentOrder && (
            <Button 
              variant="outline"
              className="h-11 rounded-2xl gap-2 font-bold border-amber-500/50 text-amber-500 hover:bg-amber-500 hover:text-white transition-all px-4"
              onClick={() => setShowBillingConfirm(true)}
            >
              <Receipt className="h-4 w-4" />
              <span className="hidden sm:inline text-xs uppercase">Pedir Conta</span>
            </Button>
          )}
          <Button 
            className="relative h-11 rounded-2xl gap-2 font-bold shadow-lg shadow-primary/20 transition-all hover:scale-105 active:scale-95 px-5" 
            onClick={() => setShowCart(true)} 
            disabled={cart.length === 0 || isBilling}
          >
            <ShoppingCart className="h-4 w-4" />
            <span className="hidden sm:inline text-xs uppercase">Ver Pedido</span>
            {cartCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-[10px] font-black text-white shadow-lg animate-in zoom-in">
                {cartCount}
              </span>
            )}
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-none pb-20">
        {isBilling && (
          <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-3 flex items-center gap-3 animate-in fade-in slide-in-from-top-2">
            <AlertCircle className="h-5 w-5 text-amber-500 shrink-0" />
            <p className="text-[10px] font-bold uppercase text-amber-600 leading-tight">
              Esta mesa solicitou o fechamento. Novos itens estão bloqueados até que o caixa confirme o pagamento.
            </p>
          </div>
        )}

        <div className="p-4 bg-muted/10 border-b grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label className="text-[9px] font-black uppercase text-muted-foreground flex items-center gap-1 ml-1">
              <UserCircle className="h-3 w-3" /> Responsável
            </Label>
            <Input 
              placeholder="Nome do Cliente" 
              value={clientName} 
              onChange={e => setClientName(e.target.value)}
              className="h-10 rounded-xl bg-background/50 border-none shadow-inner"
              disabled={table.status !== 'available'}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-[9px] font-black uppercase text-muted-foreground flex items-center gap-1 ml-1">
              <Users className="h-3 w-3" /> Pessoas
            </Label>
            <div className="flex items-center gap-2">
              <Button 
                variant="outline" 
                size="icon" 
                className="h-10 w-10 rounded-xl bg-background border-none shadow-sm" 
                onClick={() => setGuestsCount(Math.max(1, guestsCount - 1))}
                disabled={table.status !== 'available'}
              >
                <Minus className="h-4 w-4" />
              </Button>
              <div className="h-10 w-12 flex items-center justify-center font-black text-lg bg-background/50 rounded-xl shadow-inner">
                {guestsCount}
              </div>
              <Button 
                variant="outline" 
                size="icon" 
                className="h-10 w-10 rounded-xl bg-background border-none shadow-sm" 
                onClick={() => setGuestsCount(guestsCount + 1)}
                disabled={table.status !== 'available'}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {currentOrder && currentOrder.items.length > 0 && (
            <div className="md:col-span-2 pt-2 space-y-2">
              <Label className="text-[9px] font-black uppercase text-muted-foreground ml-1">Consumo Atual</Label>
              <div className="flex flex-wrap gap-2">
                {currentOrder.items.map(item => (
                  <Badge key={item.id} variant="secondary" className="group text-[10px] font-bold gap-2 py-1.5 px-3 bg-card border-none shadow-sm hover:bg-muted transition-colors">
                    <div className={cn(
                      "h-2 w-2 rounded-full",
                      item.status === 'ready' ? 'bg-emerald-500' : 
                      item.status === 'preparing' ? 'bg-amber-500' : 'bg-muted-foreground'
                    )} />
                    <span className="max-w-[120px] truncate">{item.quantity}x {item.productName}</span>
                    {!isBilling && (
                      <button 
                        onClick={() => setItemToCancel(item)}
                        className="ml-1 text-muted-foreground hover:text-destructive transition-colors opacity-0 group-hover:opacity-100"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="sticky top-0 bg-background/95 backdrop-blur-md z-20 px-4 py-3 space-y-3 border-b shadow-sm">
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
            <button
              className={cn(
                "shrink-0 rounded-xl px-5 py-2 text-[10px] font-black uppercase transition-all shadow-sm border-2",
                !selectedCategory ? 'bg-primary text-primary-foreground border-primary' : 'bg-card text-muted-foreground border-transparent hover:bg-muted'
              )}
              onClick={() => setSelectedCategory(null)}
            >Todos</button>
            {categories?.map(cat => (
              <button
                key={cat.id}
                className={cn(
                  "shrink-0 rounded-xl px-5 py-2 text-[10px] font-black uppercase transition-all shadow-sm border-2",
                  selectedCategory === cat.id ? 'bg-primary text-primary-foreground border-primary' : 'bg-card text-muted-foreground border-transparent hover:bg-muted'
                )}
                onClick={() => setSelectedCategory(cat.id)}
              >{cat.name}</button>
            ))}
          </div>
        </div>

        <div className="px-4 py-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {filteredProducts.map(product => {
              const qty = getQty(product.id);
              return (
                <Card 
                  key={product.id} 
                  className={cn(
                    "rounded-2xl cursor-pointer transition-all duration-300 active:scale-95 group relative overflow-hidden border-none shadow-sm",
                    qty > 0 ? 'bg-primary/10 ring-2 ring-primary' : 'bg-card/60 hover:bg-card',
                    isBilling && "opacity-50 grayscale pointer-events-none"
                  )} 
                  onClick={() => addToCart(product)}
                >
                  <CardContent className="p-3 flex flex-col h-full">
                    <div className="flex-1 mb-3">
                      <p className="text-xs font-black uppercase leading-tight line-clamp-2 mb-1">{product.name}</p>
                      <p className="text-sm font-black text-primary">{fmt(product.price)}</p>
                    </div>
                    {!isBilling && (
                      <div className="flex items-center justify-center">
                        {qty > 0 ? (
                          <div className="flex items-center justify-between w-full bg-background/50 rounded-xl p-0.5 shadow-inner">
                            <button 
                              className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted/50 text-muted-foreground hover:bg-destructive hover:text-white" 
                              onClick={e => { e.stopPropagation(); removeFromCart(product.id); }}
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="text-sm font-black text-primary">{qty}</span>
                            <button 
                              className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground" 
                              onClick={e => { e.stopPropagation(); addToCart(product); }}
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <div className="h-8 w-8 flex items-center justify-center rounded-full bg-primary/10 text-primary opacity-40 group-hover:opacity-100 transition-opacity">
                            <Plus className="h-4 w-4" />
                          </div>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </div>

      <Dialog open={showCart} onOpenChange={setShowCart}>
        <DialogContent className="sm:max-w-md rounded-[2rem] p-0 overflow-hidden border-none shadow-2xl bg-background">
          <DialogHeader className="p-6 pb-4 bg-muted/20">
            <DialogTitle className="text-xl font-black uppercase tracking-tight font-headline">Revisar Pedido</DialogTitle>
            <DialogDescription className="text-[10px] uppercase font-bold text-muted-foreground">Mesa #{table.number} — {clientName || 'Consumidor'}</DialogDescription>
          </DialogHeader>
          <div className="px-6 pb-6 pt-2 flex flex-col gap-4 max-h-[70vh] overflow-y-auto">
            <div className="space-y-3">
              {cart.map(item => (
                <div key={item.product.id} className="flex flex-col gap-2 p-3 rounded-2xl bg-muted/10 border border-border/50">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-black text-[11px] uppercase leading-none mb-1">{item.product.name}</p>
                      <p className="text-xs font-black text-primary">{fmt(item.product.price * item.quantity)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="icon" className="h-7 w-7 rounded-lg" onClick={() => removeFromCart(item.product.id)}>
                        <Minus className="h-3 w-3" />
                      </Button>
                      <span className="w-4 text-center text-xs font-black">{item.quantity}</span>
                      <Button size="icon" className="h-7 w-7 rounded-lg bg-primary" onClick={() => addToCart(item.product)}>
                        <Plus className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                  <Textarea
                    placeholder="Observações..."
                    className="h-14 resize-none rounded-xl text-[10px] py-2 px-3 bg-background/50 border-none shadow-inner"
                    value={item.observation}
                    onChange={e => setCart(prev => prev.map(i => i.product.id === item.product.id ? { ...i, observation: e.target.value } : i))}
                  />
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between border-t border-dashed pt-4 mt-2">
              <span className="text-[9px] font-black uppercase text-muted-foreground">Valor do Pedido</span>
              <span className="text-2xl font-black text-primary tracking-tighter">{fmt(cartTotal)}</span>
            </div>
            <Button 
              className="w-full h-14 rounded-2xl font-black text-xs uppercase tracking-widest gap-2 shadow-xl shadow-primary/20 mt-2" 
              onClick={handleSubmitOrder} 
              disabled={isSubmitting}
            >
              {isSubmitting ? <Loader2 className="animate-spin h-5 w-5" /> : <><Send className="h-4 w-4" />{currentOrder ? 'Adicionar ao Consumo' : 'Abrir Mesa e Enviar'}</>}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showBillingConfirm} onOpenChange={setShowBillingConfirm}>
        <DialogContent className="sm:max-w-[400px] rounded-3xl p-6 overflow-hidden border-none shadow-2xl bg-background">
          <div className="flex flex-col items-center text-center gap-4 py-4">
            <div className="h-16 w-16 rounded-2xl bg-amber-500/10 flex items-center justify-center text-amber-500">
              <Receipt className="h-8 w-8" />
            </div>
            <div>
              <DialogTitle className="text-xl font-black uppercase tracking-tight">Solicitar Conta?</DialogTitle>
              <DialogDescription className="text-xs mt-2 px-4">
                Ao solicitar a conta, novos pedidos serão bloqueados para esta mesa até a finalização no caixa.
              </DialogDescription>
            </div>
          </div>
          <DialogFooter className="flex flex-col sm:flex-row gap-2">
            <Button variant="ghost" className="flex-1 rounded-xl uppercase font-bold text-[10px]" onClick={() => setShowBillingConfirm(false)} disabled={isSubmitting}>Cancelar</Button>
            <Button className="flex-1 rounded-xl bg-amber-500 hover:bg-amber-600 uppercase font-bold text-[10px] gap-2" onClick={handleRequestBilling} disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="animate-spin h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
              Confirmar Fechamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showCancelConfirm} onOpenChange={setShowCancelConfirm}>
        <DialogContent className="sm:max-w-[400px] rounded-3xl p-6 overflow-hidden border-none shadow-2xl bg-background">
          <div className="flex flex-col items-center text-center gap-4 py-4">
            <div className="h-16 w-16 rounded-2xl bg-destructive/10 flex items-center justify-center text-destructive">
              <XCircle className="h-8 w-8" />
            </div>
            <div>
              <DialogTitle className="text-xl font-black uppercase tracking-tight">Cancelar Atendimento?</DialogTitle>
              <DialogDescription className="text-xs mt-2 px-4">
                Esta ação liberará a mesa #{table.number} e cancelará o pedido atual. Isso não pode ser desfeito.
              </DialogDescription>
            </div>
          </div>
          <DialogFooter className="flex flex-col sm:flex-row gap-2">
            <Button variant="ghost" className="flex-1 rounded-xl uppercase font-bold text-[10px]" onClick={() => setShowCancelConfirm(false)} disabled={isSubmitting}>Voltar</Button>
            <Button className="flex-1 rounded-xl bg-destructive hover:bg-destructive/90 text-white uppercase font-bold text-[10px] gap-2" onClick={handleCancelOrder} disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="animate-spin h-3 w-3" /> : <Trash2 className="h-3 w-3" />}
              Confirmar Cancelamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!itemToCancel} onOpenChange={() => setItemToCancel(null)}>
        <DialogContent className="sm:max-w-[400px] rounded-3xl p-6 overflow-hidden border-none shadow-2xl bg-background">
          <div className="flex flex-col items-center text-center gap-4 py-4">
            <div className="h-16 w-16 rounded-2xl bg-destructive/10 flex items-center justify-center text-destructive">
              <X className="h-8 w-8" />
            </div>
            <div>
              <DialogTitle className="text-xl font-black uppercase tracking-tight">Cancelar Item?</DialogTitle>
              <DialogDescription className="text-xs mt-2 px-4">
                Deseja remover <strong>{itemToCancel?.quantity}x {itemToCancel?.productName}</strong> do pedido?
              </DialogDescription>
            </div>
          </div>
          <DialogFooter className="flex flex-col sm:flex-row gap-2">
            <Button variant="ghost" className="flex-1 rounded-xl uppercase font-bold text-[10px]" onClick={() => setItemToCancel(null)} disabled={isSubmitting}>Voltar</Button>
            <Button className="flex-1 rounded-xl bg-destructive hover:bg-destructive/90 text-white uppercase font-bold text-[10px] gap-2" onClick={handleCancelItem} disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="animate-spin h-3 w-3" /> : <Trash2 className="h-3 w-3" />}
              Remover Item
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={concurrencyError} onOpenChange={setConcurrencyError}>
        <DialogContent className="sm:max-w-[400px] rounded-3xl p-6 overflow-hidden border-none shadow-2xl bg-background">
          <div className="flex flex-col items-center text-center gap-4 py-4">
            <div className="h-16 w-16 rounded-2xl bg-destructive/10 flex items-center justify-center text-destructive">
              <ShieldAlert className="h-8 w-8" />
            </div>
            <div>
              <DialogTitle className="text-xl font-black uppercase tracking-tight">Mesa já ocupada</DialogTitle>
              <DialogDescription className="text-xs mt-2 px-4">
                Parece que outro colega acabou de ocupar esta mesa. O mapa de mesas foi atualizado.
              </DialogDescription>
            </div>
          </div>
          <DialogFooter>
            <Button className="w-full rounded-xl uppercase font-bold text-[10px]" onClick={() => router.push('/waiter')}>Voltar ao Mapa de Mesas</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
