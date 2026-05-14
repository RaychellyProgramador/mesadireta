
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
  Clock, Package, FileText, Tag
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

      // Proteção contra abertura simultânea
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
        // Atualiza pedido existente
        const updatedItems = [...currentOrder.items, ...newItems];
        const updatedTotal = updatedItems.reduce((acc, i) => acc + i.price * i.quantity, 0);
        
        batch.update(doc(db, 'orders', currentOrder.id), {
          items: updatedItems,
          total: updatedTotal,
          updatedAt: now,
        });

        // Força mesa como OCUPADA (importante se estivesse em outro estado)
        batch.update(doc(db, 'tables', table.id), {
          status: 'occupied',
          lastUpdated: now
        });

        // Notificação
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
        // Cria novo pedido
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

        // Marca mesa como OCUPADA
        batch.update(doc(db, 'tables', table.id), {
          status: 'occupied',
          currentOrderId: newOrderRef.id,
          waiterId: profile.id,
          waiterName: profile.name,
          clientName,
          guestsCount,
          lastUpdated: now,
        });

        // Notificação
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
    <div className="flex flex-col h-[calc(100vh-4rem)] overflow-hidden bg-background">
      {/* Header Premium */}
      <div className="flex items-center justify-between px-4 py-4 border-b bg-card/40 backdrop-blur-xl sticky top-0 z-30 shadow-sm">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" className="h-10 w-10 rounded-2xl bg-muted/50 hover:bg-muted" onClick={() => router.back()}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="space-y-0.5">
            <h1 className="text-xl font-black font-headline uppercase tracking-tight leading-none">Mesa Direta <span className="text-primary">#{table.number}</span></h1>
            <div className="flex items-center gap-2">
              <Badge 
                variant={table.status === 'available' ? 'outline' : 'default'} 
                className={cn(
                  "text-[8px] h-4 font-black uppercase px-2 transition-all",
                  table.status === 'available' ? "border-emerald-500/30 text-emerald-500 bg-emerald-500/5" : 
                  table.status === 'billing' ? "bg-amber-500 text-white animate-pulse" : "bg-primary text-primary-foreground"
                )}
              >
                {table.status === 'available' ? 'Livre' : table.status === 'billing' ? 'Em Fechamento' : 'Ocupada'}
              </Badge>
              {table.status !== 'available' && (
                <span className="text-[8px] font-black uppercase text-muted-foreground flex items-center gap-1">
                  <Clock className="h-2.5 w-2.5" /> {new Date(table.lastUpdated).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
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
              className="h-11 w-11 rounded-2xl text-destructive border-destructive/20 hover:bg-destructive hover:text-white transition-all"
              onClick={() => setShowCancelConfirm(true)}
            >
              <Trash2 className="h-5 w-5" />
            </Button>
          )}
          {table.status === 'occupied' && currentOrder && (
            <Button 
              variant="outline"
              className="h-11 rounded-2xl gap-2 font-black uppercase text-[10px] tracking-widest border-amber-500/30 text-amber-500 hover:bg-amber-500 hover:text-white transition-all px-4"
              onClick={() => setShowBillingConfirm(true)}
            >
              <Receipt className="h-4 w-4" />
              <span className="hidden sm:inline">Pedir Conta</span>
            </Button>
          )}
          <Button 
            className="relative h-11 rounded-2xl gap-2 font-black uppercase text-[10px] tracking-widest shadow-xl shadow-primary/20 transition-all hover:scale-105 active:scale-95 px-6" 
            onClick={() => setShowCart(true)} 
            disabled={cart.length === 0 || isBilling}
          >
            <ShoppingCart className="h-4 w-4" />
            <span className="hidden sm:inline">Ver Pedido</span>
            {cartCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-destructive text-[10px] font-black text-white shadow-xl ring-2 ring-background animate-in zoom-in">
                {cartCount}
              </span>
            )}
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-none pb-20 bg-background/50">
        {isBilling && (
          <div className="bg-amber-500/10 border-b border-amber-500/20 px-6 py-4 flex items-center gap-4 animate-in slide-in-from-top-2">
            <div className="h-10 w-10 rounded-full bg-amber-500 text-white flex items-center justify-center animate-pulse">
              <Receipt className="h-5 w-5" />
            </div>
            <div className="space-y-0.5">
              <p className="text-[11px] font-black uppercase text-amber-900 tracking-tight leading-none">Mesa em Fechamento</p>
              <p className="text-[9px] font-bold text-amber-700 uppercase tracking-widest">Novos itens estão bloqueados até o pagamento.</p>
            </div>
          </div>
        )}

        {/* Informações da Comanda */}
        <div className="p-6 grid grid-cols-1 md:grid-cols-12 gap-6 bg-muted/10 border-b border-dashed">
          <div className="md:col-span-8 space-y-2">
            <Label className="text-[10px] font-black uppercase text-muted-foreground flex items-center gap-2 ml-1 tracking-[0.2em]">
              <UserCircle className="h-3.5 w-3.5 text-primary" /> Nome na Comanda
            </Label>
            <div className="relative">
              <Input 
                placeholder="Ex: Mesa do João, Família Silva..." 
                value={clientName} 
                onChange={e => setClientName(e.target.value)}
                className="h-14 rounded-2xl bg-card border-none shadow-inner text-base font-bold pl-4 focus-visible:ring-primary/30"
                disabled={table.status !== 'available'}
              />
            </div>
          </div>
          <div className="md:col-span-4 space-y-2">
            <Label className="text-[10px] font-black uppercase text-muted-foreground flex items-center gap-2 ml-1 tracking-[0.2em]">
              <Users className="h-3.5 w-3.5 text-primary" /> Qtd. de Pessoas
            </Label>
            <div className="flex items-center gap-3 h-14 bg-card rounded-2xl px-4 shadow-inner border-none">
              <Button 
                variant="ghost" 
                size="icon" 
                className="h-10 w-10 rounded-xl hover:bg-muted text-muted-foreground" 
                onClick={() => setGuestsCount(Math.max(1, guestsCount - 1))}
                disabled={table.status !== 'available'}
              >
                <Minus className="h-4 w-4" />
              </Button>
              <div className="flex-1 text-center font-black text-xl text-primary">
                {guestsCount}
              </div>
              <Button 
                variant="ghost" 
                size="icon" 
                className="h-10 w-10 rounded-xl hover:bg-muted text-muted-foreground" 
                onClick={() => setGuestsCount(guestsCount + 1)}
                disabled={table.status !== 'available'}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {currentOrder && currentOrder.items.length > 0 && (
            <div className="md:col-span-12 space-y-3 pt-2">
              <div className="flex items-center justify-between px-1">
                <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-[0.2em] flex items-center gap-2">
                  <Utensils className="h-3.5 w-3.5" /> Consumo Realizado
                </Label>
                <span className="text-[10px] font-black text-primary">{fmt(currentOrder.total)}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {currentOrder.items.map(item => (
                  <Badge 
                    key={item.id} 
                    variant="secondary" 
                    className="group text-[10px] font-black gap-2.5 py-2.5 px-4 bg-card border-none shadow-sm hover:shadow-md transition-all rounded-2xl"
                  >
                    <div className={cn(
                      "h-2.5 w-2.5 rounded-full ring-2 ring-background",
                      item.status === 'ready' ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]' : 
                      item.status === 'preparing' ? 'bg-amber-500 animate-pulse' : 'bg-muted-foreground opacity-50'
                    )} />
                    <span className="max-w-[150px] truncate uppercase tracking-tight">
                      <span className="text-primary mr-1.5">{item.quantity}x</span> {item.productName}
                    </span>
                    {!isBilling && (
                      <button 
                        onClick={() => setItemToCancel(item)}
                        className="ml-1 text-muted-foreground hover:text-destructive transition-all opacity-0 group-hover:opacity-100"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Filtros de Categoria */}
        <div className="sticky top-0 bg-background/80 backdrop-blur-md z-20 px-6 py-5 space-y-4 border-b">
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none items-center">
            <button
              className={cn(
                "shrink-0 rounded-2xl px-6 py-3 text-[10px] font-black uppercase tracking-[0.15em] transition-all shadow-sm border-2",
                !selectedCategory ? 'bg-primary text-primary-foreground border-primary shadow-lg shadow-primary/20 scale-105' : 'bg-card text-muted-foreground border-transparent hover:bg-muted/50'
              )}
              onClick={() => setSelectedCategory(null)}
            >
              <div className="flex items-center gap-2">
                <BookOpen className="h-3.5 w-3.5" /> Todos
              </div>
            </button>
            {categories?.map(cat => (
              <button
                key={cat.id}
                className={cn(
                  "shrink-0 rounded-2xl px-6 py-3 text-[10px] font-black uppercase tracking-[0.15em] transition-all shadow-sm border-2",
                  selectedCategory === cat.id ? 'bg-primary text-primary-foreground border-primary shadow-lg shadow-primary/20 scale-105' : 'bg-card text-muted-foreground border-transparent hover:bg-muted/50'
                )}
                onClick={() => setSelectedCategory(cat.id)}
              >
                <div className="flex items-center gap-2">
                  <Tag className="h-3.5 w-3.5" /> {cat.name}
                </div>
              </button>
            ))}
          </div>
          
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
            <Input 
              placeholder="Pesquisar no cardápio..." 
              className="pl-12 h-14 rounded-2xl bg-muted/20 border-none shadow-inner text-base font-bold placeholder:font-medium placeholder:text-muted-foreground/50"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        {/* Lista de Produtos Cardápio */}
        <div className="px-6 py-8">
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
            {filteredProducts.map(product => {
              const qty = getQty(product.id);
              return (
                <Card 
                  key={product.id} 
                  className={cn(
                    "rounded-[2.5rem] cursor-pointer transition-all duration-300 active:scale-95 group relative overflow-hidden border-none shadow-sm h-full flex flex-col",
                    qty > 0 ? 'bg-primary/10 ring-4 ring-primary ring-offset-4 ring-offset-background' : 'bg-card/60 hover:bg-card hover:shadow-xl',
                    isBilling && "opacity-50 grayscale pointer-events-none"
                  )} 
                  onClick={() => addToCart(product)}
                >
                  <CardContent className="p-6 flex flex-col h-full justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex justify-between items-start">
                        <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest border-primary/20 text-primary px-2 py-0.5 mb-2">
                          {categories?.find(c => c.id === product.categoryId)?.name || 'Produto'}
                        </Badge>
                        {qty > 0 && <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-[11px] font-black text-primary-foreground shadow-lg animate-in zoom-in">{qty}</span>}
                      </div>
                      <p className="text-[13px] font-black uppercase leading-[1.3] line-clamp-2 tracking-tight">{product.name}</p>
                      <p className="text-xl font-black text-primary tracking-tighter">{fmt(product.price)}</p>
                    </div>
                    
                    {!isBilling && (
                      <div className="flex items-center justify-center pt-2">
                        {qty > 0 ? (
                          <div className="flex items-center justify-between w-full bg-background/80 backdrop-blur-sm rounded-2xl p-1.5 shadow-2xl border border-primary/20">
                            <button 
                              className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted hover:bg-destructive hover:text-white transition-colors" 
                              onClick={e => { e.stopPropagation(); removeFromCart(product.id); }}
                            >
                              <Minus className="h-4 w-4" />
                            </button>
                            <span className="text-lg font-black text-primary px-2">{qty}</span>
                            <button 
                              className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/20" 
                              onClick={e => { e.stopPropagation(); addToCart(product); }}
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="h-10 w-full rounded-2xl bg-primary/5 border border-dashed border-primary/30 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-primary-foreground group-hover:border-solid transition-all duration-300">
                            <Plus className="h-5 w-5 mr-2" />
                            <span className="text-[10px] font-black uppercase tracking-widest">Adicionar</span>
                          </div>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
            
            {filteredProducts.length === 0 && !productsLoading && (
              <div className="col-span-full py-24 flex flex-col items-center justify-center text-center opacity-30 gap-6 border-4 border-dashed rounded-[3rem]">
                 <Package className="h-20 w-20" />
                 <div className="space-y-2">
                   <p className="text-2xl font-black uppercase font-headline tracking-tighter">Produto não encontrado</p>
                   <p className="text-[10px] font-black uppercase tracking-[0.3em]">Tente buscar por outro termo ou categoria</p>
                 </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal de Revisão do Pedido */}
      <Dialog open={showCart} onOpenChange={setShowCart}>
        <DialogContent className="sm:max-w-xl rounded-[3rem] p-0 overflow-hidden border-none shadow-2xl bg-background flex flex-col h-[85vh]">
          <DialogHeader className="p-8 pb-4 bg-muted/20 border-b flex flex-row items-center justify-between">
            <div>
              <DialogTitle className="text-3xl font-black uppercase tracking-tighter font-headline">Revisar <span className="text-primary">Pedido</span></DialogTitle>
              <DialogDescription className="text-[10px] uppercase font-black text-muted-foreground tracking-[0.2em] mt-1">Mesa #{table.number} — {clientName || 'Consumidor'}</DialogDescription>
            </div>
            <Badge variant="outline" className="h-10 px-4 rounded-xl border-primary/20 text-primary font-black text-sm">{cartCount} itens</Badge>
          </DialogHeader>
          
          <div className="flex-1 overflow-y-auto px-8 py-6 space-y-5 scrollbar-none">
            {cart.map(item => (
              <Card key={item.product.id} className="rounded-3xl border-2 border-dashed bg-card/40 p-5 group hover:border-primary/40 transition-all">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="space-y-1">
                      <p className="font-black text-sm uppercase tracking-tight leading-none mb-1.5">{item.product.name}</p>
                      <p className="text-lg font-black text-primary tracking-tighter">{fmt(item.product.price * item.quantity)}</p>
                    </div>
                    <div className="flex items-center gap-3 bg-muted/50 p-1.5 rounded-2xl shadow-inner border border-border/50">
                      <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl hover:bg-destructive hover:text-white" onClick={() => removeFromCart(item.product.id)}>
                        <Minus className="h-4 w-4" />
                      </Button>
                      <span className="w-6 text-center text-base font-black text-primary">{item.quantity}</span>
                      <Button size="icon" className="h-9 w-9 rounded-xl bg-primary text-primary-foreground shadow-lg" onClick={() => addToCart(item.product)}>
                        <Plus className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  <div className="relative">
                    <Textarea
                      placeholder="Alguma observação especial? (ex: mal passado, sem cebola...)"
                      className="min-h-[70px] resize-none rounded-2xl text-[11px] font-bold py-3 px-4 bg-background/50 border-none shadow-inner placeholder:font-medium italic"
                      value={item.observation}
                      onChange={e => setCart(prev => prev.map(i => i.product.id === item.product.id ? { ...i, observation: e.target.value } : i))}
                    />
                    <FileText className="absolute bottom-3 right-3 h-4 w-4 text-muted-foreground opacity-30" />
                  </div>
                </div>
              </Card>
            ))}
          </div>

          <div className="p-8 border-t bg-muted/10 space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex flex-col">
                <span className="text-[10px] font-black uppercase text-muted-foreground tracking-[0.2em]">Total do Pedido</span>
                <span className="text-4xl font-black text-primary tracking-tighter leading-none">{fmt(cartTotal)}</span>
              </div>
              <Button 
                variant="ghost" 
                className="h-14 rounded-2xl text-destructive hover:bg-destructive/10 font-black uppercase text-[10px] tracking-widest gap-2"
                onClick={() => setCart([])}
              >
                Limpar Tudo
              </Button>
            </div>
            
            <Button 
              className="w-full h-18 rounded-[2rem] font-black text-sm uppercase tracking-[0.2em] gap-3 shadow-2xl shadow-primary/30 py-8 transition-all hover:scale-[1.02] active:scale-95" 
              onClick={handleSubmitOrder} 
              disabled={isSubmitting}
            >
              {isSubmitting ? <Loader2 className="animate-spin h-6 w-6" /> : <><Send className="h-5 w-5" /> {currentOrder ? 'Confirmar e Adicionar' : 'Abrir Mesa e Enviar'}</>}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Diálogos de Confirmação (Estilizados) */}
      <Dialog open={showBillingConfirm} onOpenChange={setShowBillingConfirm}>
        <DialogContent className="sm:max-w-[450px] rounded-[3rem] p-8 overflow-hidden border-none shadow-2xl bg-background">
          <div className="flex flex-col items-center text-center gap-6 py-4">
            <div className="h-24 w-24 rounded-[2rem] bg-amber-500/10 flex items-center justify-center text-amber-500 shadow-xl shadow-amber-500/5 rotate-3">
              <Receipt className="h-12 w-12 -rotate-3" />
            </div>
            <div className="space-y-2">
              <DialogTitle className="text-2xl font-black uppercase tracking-tighter font-headline">Solicitar a <span className="text-amber-500">Conta</span>?</DialogTitle>
              <DialogDescription className="text-xs font-bold uppercase tracking-widest text-muted-foreground leading-relaxed">
                Ao solicitar o fechamento, novos pedidos serão bloqueados nesta mesa até que o caixa finalize a venda.
              </DialogDescription>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-4">
            <Button variant="ghost" className="h-16 rounded-2xl uppercase font-black text-[10px] tracking-widest" onClick={() => setShowBillingConfirm(false)} disabled={isSubmitting}>Voltar</Button>
            <Button className="h-16 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white shadow-xl shadow-amber-500/20 uppercase font-black text-[10px] tracking-widest gap-2" onClick={handleRequestBilling} disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="animate-spin h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
              Pedir Conta
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showCancelConfirm} onOpenChange={setShowCancelConfirm}>
        <DialogContent className="sm:max-w-[450px] rounded-[3rem] p-8 overflow-hidden border-none shadow-2xl bg-background">
          <div className="flex flex-col items-center text-center gap-6 py-4">
            <div className="h-24 w-24 rounded-[2rem] bg-destructive/10 flex items-center justify-center text-destructive shadow-xl shadow-destructive/5 -rotate-3">
              <XCircle className="h-12 w-12 rotate-3" />
            </div>
            <div className="space-y-2">
              <DialogTitle className="text-2xl font-black uppercase tracking-tighter font-headline">Encerrar <span className="text-destructive">Atendimento</span>?</DialogTitle>
              <DialogDescription className="text-xs font-bold uppercase tracking-widest text-muted-foreground leading-relaxed px-4">
                A Mesa #{table.number} será liberada e todos os itens não pagos serão desconsiderados. Esta ação é irreversível.
              </DialogDescription>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-4">
            <Button variant="ghost" className="h-16 rounded-2xl uppercase font-black text-[10px] tracking-widest" onClick={() => setShowCancelConfirm(false)} disabled={isSubmitting}>Manter Mesa</Button>
            <Button className="h-16 rounded-2xl bg-destructive hover:bg-destructive/90 text-white shadow-xl shadow-destructive/20 uppercase font-black text-[10px] tracking-widest gap-2" onClick={handleCancelOrder} disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="animate-spin h-4 w-4" /> : <Trash2 className="h-4 w-4" />}
              Confirmar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!itemToCancel} onOpenChange={() => setItemToCancel(null)}>
        <DialogContent className="sm:max-w-[400px] rounded-[2.5rem] p-8 overflow-hidden border-none shadow-2xl bg-background">
          <div className="flex flex-col items-center text-center gap-5 py-4">
            <div className="h-20 w-20 rounded-2xl bg-destructive/10 flex items-center justify-center text-destructive">
              <X className="h-10 w-10" />
            </div>
            <div className="space-y-2">
              <DialogTitle className="text-xl font-black uppercase tracking-tight font-headline">Remover Item?</DialogTitle>
              <DialogDescription className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                Deseja cancelar <strong>{itemToCancel?.quantity}x {itemToCancel?.productName}</strong> deste pedido?
              </DialogDescription>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-4">
            <Button variant="ghost" className="h-14 rounded-2xl uppercase font-black text-[9px] tracking-widest" onClick={() => setItemToCancel(null)} disabled={isSubmitting}>Voltar</Button>
            <Button className="h-14 rounded-2xl bg-destructive hover:bg-destructive/90 text-white shadow-lg shadow-destructive/10 uppercase font-black text-[9px] tracking-widest gap-2" onClick={handleCancelItem} disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="animate-spin h-4 w-4" /> : <Trash2 className="h-4 w-4" />}
              Remover
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={concurrencyError} onOpenChange={setConcurrencyError}>
        <DialogContent className="sm:max-w-[400px] rounded-[2.5rem] p-8 overflow-hidden border-none shadow-2xl bg-background">
          <div className="flex flex-col items-center text-center gap-6 py-4">
            <div className="h-20 w-20 rounded-2xl bg-destructive/10 flex items-center justify-center text-destructive">
              <ShieldAlert className="h-10 w-10" />
            </div>
            <div className="space-y-2">
              <DialogTitle className="text-xl font-black uppercase tracking-tight font-headline">Mesa já Ocupada</DialogTitle>
              <DialogDescription className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                Parece que outro colega acaba de ocupar esta mesa. O sistema foi atualizado para evitar duplicidade.
              </DialogDescription>
            </div>
          </div>
          <Button className="w-full h-14 rounded-2xl uppercase font-black text-[10px] tracking-widest" onClick={() => router.push('/waiter')}>Voltar ao Mapa</Button>
        </DialogContent>
      </Dialog>

      <style jsx global>{`
        .scrollbar-none::-webkit-scrollbar { display: none; }
        .scrollbar-none { -ms-overflow-style: none; scrollbar-width: none; }
        
        @keyframes zoom-in {
          from { transform: scale(0.8); opacity: 0; }
          to { transform: scale(1); opacity: 1; }
        }
        .animate-zoom-in { animation: zoom-in 0.3s ease-out; }
      `}</style>
    </div>
  );
}
