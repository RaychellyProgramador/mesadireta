
"use client"

import { useState, useMemo, useEffect, use } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  Plus, Minus, ShoppingCart, Send, Loader2, ArrowLeft,
  Users, Utensils, CheckCircle2, UserCircle, BookOpen, Search,
  Receipt, ShieldAlert, Trash2, XCircle, X,
  Clock, Package, FileText, Tag, Sparkles, ChevronRight, Eraser
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Order, OrderItem, Product, Category, User, Table } from '@/lib/types';
import { useUser, useDoc, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import {
  doc, updateDoc, addDoc, collection, query, where,
  getDoc, writeBatch
} from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';

const fmt = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function TablePage({ 
  params, 
  searchParams 
}: { 
  params: Promise<{ id: string }>, 
  searchParams: Promise<any> 
}) {
  const resolvedParams = use(params);
  const resolvedSearchParams = use(searchParams);
  const router = useRouter();
  const tableNumber = Number(resolvedParams.id);
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  const userDocRef = useMemo(() => db && user ? doc(db, 'users', user.uid) : null, [db, user?.uid]);
  const { data: profile } = useDoc<User>(userDocRef);

  const tableQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId || !tableNumber) return null;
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
      const batch = writeBatch(db);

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

      const addedTotal = newItems.reduce((acc, i) => acc + i.price * i.quantity, 0);

      if (currentOrder) {
        const updatedItems = [...currentOrder.items, ...newItems];
        const updatedTotal = updatedItems.reduce((acc, i) => acc + i.price * i.quantity, 0);
        
        batch.update(doc(db, 'orders', currentOrder.id), {
          items: updatedItems,
          total: updatedTotal,
          updatedAt: now,
        });

        batch.update(doc(db, 'tables', table.id), {
          status: 'occupied',
          lastUpdated: now
        });

        const notifRef = doc(collection(db, 'notifications'));
        batch.set(notifRef, {
          companyId: profile.companyId,
          type: 'new_order',
          targetRole: 'admin',
          tableNumber: table.number,
          tableId: table.id,
          orderId: currentOrder.id,
          message: `📦 Mesa ${table.number}: +${newItems.length} itens adicionados ao pedido.`,
          read: false,
          createdAt: now,
        });
      } else {
        const newOrderRef = doc(collection(db, 'orders'));
        const orderData = {
          tableId: table.id,
          tableNumber: table.number,
          clientName,
          waiterId: profile.id,
          waiterName: profile.name,
          companyId: profile.companyId,
          items: newItems,
          status: 'open',
          paymentStatus: 'pending',
          total: addedTotal,
          createdAt: now,
          updatedAt: now,
        };

        batch.set(newOrderRef, orderData);

        batch.update(doc(db, 'tables', table.id), {
          status: 'occupied',
          currentOrderId: newOrderRef.id,
          waiterId: profile.id,
          waiterName: profile.name,
          clientName,
          guestsCount,
          lastUpdated: now,
        });

        const notifRef = doc(collection(db, 'notifications'));
        batch.set(notifRef, {
          companyId: profile.companyId,
          type: 'table_activated',
          targetRole: 'cashier',
          tableNumber: table.number,
          tableId: table.id,
          orderId: newOrderRef.id,
          message: `✨ Mesa ${table.number} ativada por ${profile.name.split(' ')[0]}.`,
          read: false,
          createdAt: now,
        });
      }

      await batch.commit();

      setCart([]);
      setShowCart(false);
      toast({ title: 'Pedido enviado!', description: 'A mesa agora consta como OCUPADA no mapa.' });
    } catch (e) {
      console.error("Erro ao salvar pedido:", e);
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
        message: `💰 Mesa ${table.number} solicitou a conta no salão.`,
        read: false,
        createdAt: now,
      });
      toast({ title: 'Pedido de conta enviado!', description: 'O caixa foi notificado.' });
      router.push('/waiter');
    } catch (e) {
      toast({ variant: "destructive", title: "Erro ao solicitar conta" });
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
      toast({ variant: "destructive", title: "Erro ao cancelar atendimento" });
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
      toast({ variant: "destructive", title: "Erro ao cancelar item" });
    } finally {
      setIsSubmitting(false);
      setItemToCancel(null);
    }
  };

  if (tableLoading || !table) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;

  const isBilling = table.status === 'billing';

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] overflow-hidden bg-background pb-20 md:pb-0">
      <div className="flex items-center justify-between px-4 py-4 border-b bg-card/40 backdrop-blur-xl sticky top-0 z-30 shadow-md">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" className="h-12 w-12 rounded-2xl bg-muted/30 hover:bg-muted" onClick={() => router.back()}>
            <ArrowLeft className="h-6 w-6" />
          </Button>
          <div className="space-y-0.5">
            <h1 className="text-2xl font-black font-headline uppercase tracking-tighter leading-none">Mesa <span className="text-primary">#{table.number}</span></h1>
            <div className="flex items-center gap-2">
              <Badge 
                variant={table.status === 'available' ? 'outline' : 'default'} 
                className={cn(
                  "text-[9px] h-4 font-black uppercase px-2 transition-all border-none",
                  table.status === 'available' ? "bg-emerald-500/20 text-emerald-600" : 
                  table.status === 'billing' ? "bg-amber-500 text-white animate-pulse" : "bg-primary text-white"
                )}
              >
                {table.status === 'available' ? 'LIVRE' : table.status === 'billing' ? 'CONTA' : 'OCUPADA'}
              </Badge>
              {table.status !== 'available' && (
                <span className="text-[9px] font-black uppercase text-muted-foreground flex items-center gap-1">
                  <Clock className="h-3 w-3" /> {new Date(table.lastUpdated).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
            </div>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          {table.status !== 'available' && !isBilling && (
            <Button 
              variant="outline"
              size="icon"
              className="h-12 w-12 rounded-2xl text-destructive border-destructive/20 bg-destructive/5 hover:bg-destructive hover:text-white transition-all"
              onClick={() => setShowCancelConfirm(true)}
              title="Cancelar Atendimento"
            >
              <Trash2 className="h-5 w-5" />
            </Button>
          )}
          {table.status === 'occupied' && currentOrder && (
            <Button 
              variant="outline"
              className="h-12 rounded-2xl gap-2 font-black uppercase text-[10px] tracking-widest border-amber-500/40 text-amber-600 bg-amber-500/5 hover:bg-amber-500 hover:text-white transition-all px-4"
              onClick={() => setShowBillingConfirm(true)}
            >
              <Receipt className="h-4 w-4" />
              <span className="hidden sm:inline">Pedir Conta</span>
            </Button>
          )}
          <Button 
            className={cn(
              "relative h-12 rounded-2xl gap-2 font-black uppercase text-[10px] tracking-widest shadow-xl transition-all hover:scale-105 active:scale-95 px-6",
              cartCount > 0 ? "bg-emerald-500 text-white shadow-emerald-500/20 animate-pulse" : "bg-primary text-white shadow-primary/20"
            )}
            onClick={() => setShowCart(true)} 
            disabled={cart.length === 0 || isBilling}
          >
            <ShoppingCart className="h-4 w-4" />
            <span className="hidden sm:inline">{cartCount > 0 ? 'Conferir Itens' : 'Ver Pedido'}</span>
            {cartCount > 0 && (
              <span className="absolute -top-2 -right-2 flex h-7 w-7 items-center justify-center rounded-full bg-destructive text-[11px] font-black text-white shadow-2xl ring-4 ring-background animate-in zoom-in">
                {cartCount}
              </span>
            )}
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-none pb-24 bg-background">
        {isBilling && (
          <div className="bg-amber-500/10 border-b-4 border-amber-500 px-6 py-6 flex items-center gap-4 animate-in slide-in-from-top-2">
            <div className="h-12 w-12 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-lg animate-pulse">
              <Receipt className="h-6 w-6" />
            </div>
            <div className="space-y-0.5">
              <p className="text-sm font-black uppercase text-amber-900 tracking-tight leading-none">Mesa aguardando pagamento</p>
              <p className="text-[10px] font-bold text-amber-700 uppercase tracking-widest">O lançamento de novos itens está bloqueado.</p>
            </div>
          </div>
        )}

        <div className="p-6 grid grid-cols-1 md:grid-cols-12 gap-6 bg-muted/20 border-b-2 border-dashed">
          <div className="md:col-span-8 space-y-2">
            <Label className="text-[10px] font-black uppercase text-muted-foreground flex items-center gap-2 ml-1 tracking-[0.3em]">
              <UserCircle className="h-4 w-4 text-primary" /> Identificação do Cliente
            </Label>
            <div className="relative">
              <Input 
                placeholder="NOME OU APELIDO DA MESA..." 
                value={clientName} 
                onChange={e => setClientName(e.target.value)}
                className="h-16 rounded-2xl bg-card border-none shadow-inner text-lg font-black pl-6 uppercase placeholder:text-muted-foreground/30 focus-visible:ring-primary/40"
                disabled={table.status !== 'available'}
              />
            </div>
          </div>
          <div className="md:col-span-4 space-y-2">
            <Label className="text-[10px] font-black uppercase text-muted-foreground flex items-center gap-2 ml-1 tracking-[0.3em]">
              <Users className="h-4 w-4 text-primary" /> Pessoas
            </Label>
            <div className="flex items-center gap-4 h-16 bg-card rounded-2xl px-5 shadow-inner">
              <Button 
                variant="ghost" 
                size="icon" 
                className="h-11 w-11 rounded-xl bg-muted/50 hover:bg-destructive hover:text-white transition-colors" 
                onClick={() => setGuestsCount(Math.max(1, guestsCount - 1))}
                disabled={table.status !== 'available'}
              >
                <Minus className="h-5 w-5" />
              </Button>
              <div className="flex-1 text-center font-black text-2xl text-primary font-headline">
                {guestsCount}
              </div>
              <Button 
                variant="ghost" 
                size="icon" 
                className="h-11 w-11 rounded-xl bg-muted/50 hover:bg-emerald-500 hover:text-white transition-colors" 
                onClick={() => setGuestsCount(guestsCount + 1)}
                disabled={table.status !== 'available'}
              >
                <Plus className="h-5 w-5" />
              </Button>
            </div>
          </div>

          {currentOrder && currentOrder.items.length > 0 && (
            <div className="md:col-span-12 space-y-3 pt-4 border-t border-dashed border-muted-foreground/20">
              <div className="flex items-center justify-between px-1">
                <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-[0.3em] flex items-center gap-2">
                  <Utensils className="h-4 w-4" /> Itens Já Lançados
                </Label>
                <Badge className="bg-primary/10 text-primary border-none font-black text-xs px-3 py-1">{fmt(currentOrder.total)}</Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                {currentOrder.items.map(item => (
                  <Badge 
                    key={item.id} 
                    variant="secondary" 
                    className="group text-[10px] font-black gap-3 py-3 px-5 bg-card border-2 border-transparent hover:border-primary/20 transition-all rounded-2xl shadow-sm"
                  >
                    <div className={cn(
                      "h-3 w-3 rounded-full shadow-inner",
                      item.status === 'ready' ? 'bg-emerald-500' : 
                      item.status === 'preparing' ? 'bg-amber-500 animate-pulse' : 'bg-muted-foreground opacity-40'
                    )} />
                    <span className="max-w-[200px] truncate uppercase tracking-tight text-foreground/80">
                      <span className="text-primary font-black text-xs mr-2">{item.quantity}x</span> {item.productName}
                    </span>
                    {!isBilling && (
                      <button 
                        onClick={() => setItemToCancel(item)}
                        className="ml-2 text-muted-foreground hover:text-destructive transition-all"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="sticky top-0 bg-background/95 backdrop-blur-xl z-20 px-6 py-6 space-y-5 border-b shadow-sm">
          <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none items-center">
            <button
              className={cn(
                "shrink-0 rounded-2xl px-8 py-4 text-[11px] font-black uppercase tracking-[0.2em] transition-all shadow-md border-4",
                !selectedCategory ? 'bg-primary text-white border-primary shadow-primary/20 scale-105' : 'bg-card text-muted-foreground border-transparent hover:bg-muted'
              )}
              onClick={() => setSelectedCategory(null)}
            >
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4" /> Todos
              </div>
            </button>
            {categories?.map(cat => (
              <button
                key={cat.id}
                className={cn(
                  "shrink-0 rounded-2xl px-8 py-4 text-[11px] font-black uppercase tracking-[0.2em] transition-all shadow-md border-4",
                  selectedCategory === cat.id ? 'bg-primary text-white border-primary shadow-primary/20 scale-105' : 'bg-card text-muted-foreground border-transparent hover:bg-muted'
                )}
                onClick={() => setSelectedCategory(cat.id)}
              >
                <div className="flex items-center gap-2">
                  <Tag className="h-4 w-4" /> {cat.name}
                </div>
              </button>
            ))}
          </div>
          
          <div className="relative">
            <Search className="absolute left-5 top-1/2 -translate-y-1/2 h-6 w-6 text-muted-foreground/50" />
            <Input 
              placeholder="PESQUISAR PRODUTO..." 
              className="pl-14 h-16 rounded-[1.5rem] bg-muted/30 border-none shadow-inner text-lg font-black uppercase placeholder:font-bold placeholder:text-muted-foreground/20 focus-visible:ring-primary/40"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        <div className="px-6 py-8">
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {filteredProducts.map(product => {
              const qty = getQty(product.id);
              return (
                <Card 
                  key={product.id} 
                  className={cn(
                    "rounded-[2.5rem] cursor-pointer transition-all duration-300 active:scale-95 group relative overflow-hidden border-none shadow-xl h-full flex flex-col",
                    qty > 0 ? 'bg-primary/10 ring-4 ring-primary ring-offset-4 ring-offset-background' : 'bg-card hover:bg-muted/10',
                    isBilling && "opacity-50 grayscale pointer-events-none"
                  )} 
                  onClick={() => addToCart(product)}
                >
                  <CardContent className="p-6 flex flex-col h-full justify-between gap-6">
                    <div className="space-y-3">
                      <div className="flex justify-between items-start">
                        <Badge variant="outline" className="text-[9px] font-black uppercase tracking-widest border-primary/30 text-primary px-3 py-1 mb-2 bg-primary/5">
                          {categories?.find(c => c.id === product.categoryId)?.name || 'MENU'}
                        </Badge>
                        {qty > 0 && <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-black text-white shadow-2xl animate-in zoom-in ring-4 ring-background">{qty}</span>}
                      </div>
                      <p className="text-sm font-black uppercase leading-tight line-clamp-2 tracking-tight text-foreground/90">{product.name}</p>
                      <p className="text-2xl font-black text-primary tracking-tighter font-headline">{fmt(product.price)}</p>
                    </div>
                    
                    {!isBilling && (
                      <div className="flex items-center justify-center pt-2">
                        {qty > 0 ? (
                          <div className="flex items-center justify-between w-full bg-background rounded-[1.25rem] p-2 shadow-2xl border-2 border-primary/20">
                            <button 
                              className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted hover:bg-destructive hover:text-white transition-colors" 
                              onClick={e => { e.stopPropagation(); removeFromCart(product.id); }}
                            >
                              <Minus className="h-6 w-6" />
                            </button>
                            <span className="text-xl font-black text-primary px-4 font-headline">{qty}</span>
                            <button 
                              className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-white shadow-lg shadow-primary/30" 
                              onClick={e => { e.stopPropagation(); addToCart(product); }}
                            >
                              <Plus className="h-6 w-6" />
                            </button>
                          </div>
                        ) : (
                          <div className="h-12 w-full rounded-2xl bg-primary/5 border-2 border-dashed border-primary/20 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white group-hover:border-solid transition-all duration-300">
                            <Plus className="h-6 w-6 mr-2" />
                            <span className="text-xs font-black uppercase tracking-widest">Adicionar</span>
                          </div>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
            
            {filteredProducts.length === 0 && !productsLoading && (
              <div className="col-span-full py-32 flex flex-col items-center justify-center text-center opacity-30 gap-8 border-4 border-dashed rounded-[4rem] bg-muted/5">
                 <Package className="h-24 w-24 text-muted-foreground" />
                 <div className="space-y-2">
                   <p className="text-3xl font-black uppercase font-headline tracking-tighter">Ops! Nada por aqui</p>
                   <p className="text-xs font-black uppercase tracking-[0.4em]">Tente outro nome ou mude a categoria</p>
                 </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <Dialog open={showCart} onOpenChange={setShowCart}>
        <DialogContent className="sm:max-w-2xl rounded-[3rem] p-0 overflow-hidden border-none shadow-2xl bg-background flex flex-col h-[90vh]">
          <DialogHeader className="p-10 pb-6 bg-primary/5 border-b-2 border-dashed flex flex-row items-center justify-between">
            <div>
              <DialogTitle className="text-4xl font-black uppercase tracking-tighter font-headline leading-none">Novo <span className="text-primary">Pedido</span></DialogTitle>
              <DialogDescription className="text-[11px] uppercase font-black text-muted-foreground tracking-[0.3em] mt-3 flex items-center gap-2">
                <Sparkles className="h-3 w-3 text-primary" /> MESA #{table.number} — {clientName || 'CONSUMIDOR'}
              </DialogDescription>
            </div>
            <div className="h-16 w-16 rounded-[1.5rem] bg-primary text-white flex items-center justify-center shadow-2xl shadow-primary/30">
               <ShoppingCart className="h-8 w-8" />
            </div>
          </DialogHeader>
          
          <div className="flex-1 overflow-y-auto px-10 py-8 space-y-6 scrollbar-none">
            {cart.map(item => (
              <Card key={item.product.id} className="rounded-[2.5rem] border-4 border-dashed bg-card/40 p-6 group hover:border-primary/40 transition-all shadow-sm">
                <div className="space-y-6">
                  <div className="flex items-center justify-between gap-6">
                    <div className="space-y-1 min-w-0">
                      <p className="font-black text-lg uppercase tracking-tight leading-none mb-2 truncate">{item.product.name}</p>
                      <p className="text-2xl font-black text-primary tracking-tighter font-headline">{fmt(item.product.price * item.quantity)}</p>
                    </div>
                    <div className="flex items-center gap-4 bg-background rounded-2xl p-2 shadow-2xl border-2">
                      <Button variant="ghost" size="icon" className="h-12 w-12 rounded-xl bg-muted/30 hover:bg-destructive hover:text-white" onClick={() => removeFromCart(item.product.id)}>
                        <Minus className="h-6 w-6" />
                      </Button>
                      <span className="w-8 text-center text-2xl font-black text-primary font-headline">{item.quantity}</span>
                      <Button size="icon" className="h-12 w-12 rounded-xl bg-primary text-white shadow-xl shadow-primary/20" onClick={() => addToCart(item.product)}>
                        <Plus className="h-6 w-6" />
                      </Button>
                    </div>
                  </div>
                  <div className="relative group">
                    <Textarea
                      placeholder="Alguma observação? (ex: mal passado, sem gelo...)"
                      className="min-h-[90px] resize-none rounded-2xl text-xs font-bold py-4 px-6 bg-muted/20 border-none shadow-inner placeholder:font-medium italic focus-visible:ring-primary/30"
                      value={item.observation}
                      onChange={e => setCart(prev => prev.map(i => i.product.id === item.product.id ? { ...i, observation: e.target.value } : i))}
                    />
                    <FileText className="absolute bottom-4 right-4 h-5 w-5 text-muted-foreground opacity-20 group-focus-within:opacity-100 transition-opacity" />
                  </div>
                </div>
              </Card>
            ))}
          </div>

          <div className="p-10 border-t-2 border-dashed bg-muted/10 space-y-8">
            <div className="flex items-end justify-between">
              <div className="flex flex-col">
                <span className="text-[11px] font-black uppercase text-muted-foreground tracking-[0.4em] mb-2">Total Lançamento</span>
                <span className="text-5xl font-black text-primary tracking-tighter leading-none font-headline">{fmt(cartTotal)}</span>
              </div>
              <Button 
                variant="ghost" 
                className="h-14 rounded-2xl text-destructive hover:bg-destructive/10 font-black uppercase text-[10px] tracking-widest gap-2 px-6"
                onClick={() => {
                   if(confirm('Limpar todos os itens do carrinho?')) setCart([]);
                }}
              >
                <Eraser className="h-5 w-5" /> Limpar Tudo
              </Button>
            </div>
            
            <Button 
              className="w-full h-24 rounded-[2.5rem] font-black text-xl uppercase tracking-[0.3em] gap-5 shadow-2xl shadow-primary/40 transition-all hover:scale-[1.02] active:scale-95 bg-primary hover:bg-primary/90" 
              onClick={handleSubmitOrder} 
              disabled={isSubmitting}
            >
              {isSubmitting ? <Loader2 className="animate-spin h-8 w-8" /> : (
                <>
                  <Send className="h-7 w-7" /> 
                  <span>{currentOrder ? 'ADICIONAR AO PEDIDO' : 'CONFIRMAR E ENVIAR'}</span>
                  <ChevronRight className="h-7 w-7 opacity-30" />
                </>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showBillingConfirm} onOpenChange={setShowBillingConfirm}>
        <DialogContent className="sm:max-w-[500px] rounded-[3rem] p-10 overflow-hidden border-none shadow-2xl bg-background">
          <div className="flex flex-col items-center text-center gap-8 py-6">
            <div className="h-28 w-28 rounded-[2rem] bg-amber-500/10 flex items-center justify-center text-amber-500 shadow-2xl shadow-amber-500/5 rotate-3 border-2 border-amber-500/20">
              <Receipt className="h-14 w-12 -rotate-3" />
            </div>
            <div className="space-y-3">
              <DialogTitle className="text-3xl font-black uppercase tracking-tighter font-headline">Pedir a <span className="text-amber-500">Conta</span>?</DialogTitle>
              <DialogDescription className="text-sm font-bold uppercase tracking-widest text-muted-foreground leading-relaxed px-4">
                A mesa será bloqueada para novos lançamentos e o caixa será notificado para o recebimento.
              </DialogDescription>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 pt-6">
            <Button variant="ghost" className="h-20 rounded-3xl uppercase font-black text-xs tracking-widest" onClick={() => setShowBillingConfirm(false)} disabled={isSubmitting}>VOLTAR</Button>
            <Button className="h-20 rounded-3xl bg-amber-500 hover:bg-amber-600 text-white shadow-2xl shadow-amber-500/30 uppercase font-black text-xs tracking-widest gap-3" onClick={handleRequestBilling} disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="animate-spin h-5 w-5" /> : <CheckCircle2 className="h-5 w-5" />}
              CONFIRMAR
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showCancelConfirm} onOpenChange={setShowCancelConfirm}>
        <DialogContent className="sm:max-w-[500px] rounded-[3rem] p-10 overflow-hidden border-none shadow-2xl bg-background">
          <div className="flex flex-col items-center text-center gap-8 py-6">
            <div className="h-28 w-28 rounded-[2rem] bg-destructive/10 flex items-center justify-center text-destructive shadow-2xl shadow-destructive/5 -rotate-3 border-2 border-destructive/20">
              <XCircle className="h-14 w-12 rotate-3" />
            </div>
            <div className="space-y-3">
              <DialogTitle className="text-3xl font-black uppercase tracking-tighter font-headline">Encerrar <span className="text-destructive">Atendimento</span>?</DialogTitle>
              <DialogDescription className="text-sm font-bold uppercase tracking-widest text-muted-foreground leading-relaxed px-4">
                ATENÇÃO: A mesa # {table.number} será limpa e todos os itens não pagos serão excluídos.
              </DialogDescription>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 pt-6">
            <Button variant="ghost" className="h-20 rounded-3xl uppercase font-black text-xs tracking-widest" onClick={() => setShowCancelConfirm(false)} disabled={isSubmitting}>MANTER MESA</Button>
            <Button className="h-20 rounded-3xl bg-destructive hover:bg-destructive/90 text-white shadow-2xl shadow-destructive/30 uppercase font-black text-xs tracking-widest gap-3" onClick={handleCancelOrder} disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="animate-spin h-5 w-5" /> : <Trash2 className="h-5 w-5" />}
              ENCERRAR
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!itemToCancel} onOpenChange={() => setItemToCancel(null)}>
        <DialogContent className="sm:max-w-[450px] rounded-[3rem] p-10 overflow-hidden border-none shadow-2xl bg-background">
          <div className="flex flex-col items-center text-center gap-6 py-4">
            <div className="h-24 w-24 rounded-[1.5rem] bg-destructive/10 flex items-center justify-center text-destructive">
              <X className="h-12 w-12" />
            </div>
            <div className="space-y-3">
              <DialogTitle className="text-2xl font-black uppercase tracking-tight font-headline">Remover Item?</DialogTitle>
              <DialogDescription className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                Confirmar a exclusão de <strong>{itemToCancel?.quantity}x {itemToCancel?.productName}</strong>?
              </DialogDescription>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 pt-6">
            <Button variant="ghost" className="h-16 rounded-2xl uppercase font-black text-[10px] tracking-widest" onClick={() => setItemToCancel(null)} disabled={isSubmitting}>VOLTAR</Button>
            <Button className="h-16 rounded-2xl bg-destructive hover:bg-destructive/90 text-white shadow-xl shadow-destructive/20 uppercase font-black text-[10px] tracking-widest gap-2" onClick={handleCancelItem} disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="animate-spin h-5 w-5" /> : <Trash2 className="h-4 w-4" />}
              CONFIRMAR
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={concurrencyError} onOpenChange={setConcurrencyError}>
        <DialogContent className="sm:max-w-[450px] rounded-[3rem] p-10 overflow-hidden border-none shadow-2xl bg-background">
          <div className="flex flex-col items-center text-center gap-8 py-6">
            <div className="h-24 w-24 rounded-2xl bg-destructive/10 flex items-center justify-center text-destructive">
              <ShieldAlert className="h-12 w-12" />
            </div>
            <div className="space-y-3">
              <DialogTitle className="text-2xl font-black uppercase tracking-tight font-headline">Mesa já Ocupada</DialogTitle>
              <DialogDescription className="text-sm font-bold uppercase tracking-widest text-muted-foreground">
                Outro garçom acaba de iniciar o atendimento nesta mesa.
              </DialogDescription>
            </div>
          </div>
          <Button className="w-full h-20 rounded-3xl uppercase font-black text-xs tracking-widest bg-primary text-white" onClick={() => router.push('/waiter')}>VOLTAR AO MAPA</Button>
        </DialogContent>
      </Dialog>

      <style jsx global>{`
        .scrollbar-none::-webkit-scrollbar { display: none; }
        .scrollbar-none { -ms-overflow-style: none; scrollbar-width: none; }
        
        @keyframes pulse-soft {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.8; transform: scale(0.98); }
        }
        .animate-pulse-soft { animation: pulse-soft 2s infinite ease-in-out; }
      `}</style>
    </div>
  );
}
