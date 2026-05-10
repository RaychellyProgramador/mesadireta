"use client"

import { useState, useMemo, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  Plus, Minus, ShoppingCart, Send, Loader2, ArrowLeft,
  Users, Utensils, CheckCircle2, UserCircle, BookOpen, Search
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Order, OrderItem, Product, Category, User, Table, Notification } from '@/lib/types';
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase } from '@/firebase';
import {
  doc, updateDoc, addDoc, collection, query, where,
  orderBy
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

  // Perfil do garçom
  const userDocRef = useMemo(() => db && user ? doc(db, 'users', user.uid) : null, [db, user?.uid]);
  const { data: profile } = useDoc<User>(userDocRef);

  // Buscar a mesa pelo número
  const tableQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(collection(db, 'tables'), where('companyId', '==', profile.companyId), where('number', '==', tableNumber));
  }, [db, profile?.companyId, tableNumber]);
  const { data: tables } = useCollection<Table>(tableQuery);
  const table = tables?.[0] ?? null;

  // Pedido aberto da mesa
  const orderRef = useMemo(() => {
    if (!db || !table?.currentOrderId) return null;
    return doc(db, 'orders', table.currentOrderId);
  }, [db, table?.currentOrderId]);
  const { data: currentOrder } = useDoc<Order>(orderRef as any);

  // Produtos e categorias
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

  // Estado local
  const [cart, setCart] = useState<{ product: Product; quantity: number; observation: string }[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [guestsCount, setGuestsCount] = useState(1);
  const [clientName, setClientName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showCart, setShowCart] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Sincronizar dados da mesa se já estiver ocupada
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

  if (!table) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin" /></div>;

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] overflow-hidden bg-background">
      {/* Header da mesa */}
      <div className="flex items-center justify-between px-4 py-4 border-b bg-card/50 backdrop-blur-md sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" className="h-10 w-10 rounded-xl" onClick={() => router.back()}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-xl font-black font-headline uppercase tracking-tight">Mesa #{table.number}</h1>
            <div className="flex items-center gap-2">
              <Badge 
                variant={table.status === 'available' ? 'outline' : 'default'} 
                className={cn(
                  "text-[10px] font-bold uppercase",
                  table.status === 'available' ? "border-emerald-500/30 text-emerald-500" : 
                  table.status === 'billing' ? "bg-amber-500" : "bg-primary"
                )}
              >
                {table.status === 'available' ? 'Livre' : table.status === 'billing' ? 'Conta' : 'Ocupada'}
              </Badge>
              {currentOrder && (
                <span className="text-xs font-bold text-primary">{fmt(currentOrder.total)}</span>
              )}
            </div>
          </div>
        </div>
        <Button 
          className="relative h-12 rounded-2xl gap-2 font-bold shadow-lg shadow-primary/20 transition-all hover:scale-105 active:scale-95 px-6" 
          onClick={() => setShowCart(true)} 
          disabled={cart.length === 0}
        >
          <ShoppingCart className="h-5 w-5" />
          <span className="hidden sm:inline">Ver Pedido</span>
          {cartCount > 0 && (
            <span className="absolute -top-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-destructive text-xs font-black text-white shadow-lg animate-in zoom-in">
              {cartCount}
            </span>
          )}
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* Identificação da Mesa */}
        <div className="p-4 bg-muted/20 border-b space-y-4">
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex-1 space-y-2">
              <Label className="text-[10px] font-bold uppercase text-muted-foreground flex items-center gap-1">
                <UserCircle className="h-3 w-3" /> Responsável pela Mesa
              </Label>
              <Input 
                placeholder="Nome do Cliente" 
                value={clientName} 
                onChange={e => setClientName(e.target.value)}
                className="h-11 rounded-xl"
                disabled={table.status !== 'available'}
              />
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] font-bold uppercase text-muted-foreground flex items-center gap-1">
                <Users className="h-3 w-3" /> Quantidade de Pessoas
              </Label>
              <div className="flex items-center gap-2">
                <Button 
                  variant="outline" 
                  size="icon" 
                  className="h-11 w-11 rounded-xl" 
                  onClick={() => setGuestsCount(Math.max(1, guestsCount - 1))}
                  disabled={table.status !== 'available'}
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <div className="h-11 w-11 flex items-center justify-center font-black text-xl bg-background rounded-xl border">
                  {guestsCount}
                </div>
                <Button 
                  variant="outline" 
                  size="icon" 
                  className="h-11 w-11 rounded-xl" 
                  onClick={() => setGuestsCount(guestsCount + 1)}
                  disabled={table.status !== 'available'}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>

          {currentOrder && currentOrder.items.length > 0 && (
            <div className="pt-2 animate-in slide-in-from-top-2">
              <Label className="text-[10px] font-bold uppercase text-muted-foreground mb-2 block">Consumo da Mesa</Label>
              <div className="flex flex-wrap gap-2">
                {currentOrder.items.map(item => (
                  <Badge key={item.id} variant="secondary" className="text-[10px] font-bold gap-1.5 py-1 px-3 bg-card border">
                    {item.quantity}x {item.productName}
                    <div className={cn(
                      "h-2 w-2 rounded-full animate-pulse",
                      item.status === 'ready' ? 'bg-emerald-500' : 
                      item.status === 'preparing' ? 'bg-amber-500' : 'bg-muted-foreground'
                    )} />
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Busca e Categorias */}
        <div className="sticky top-0 bg-background/80 backdrop-blur-sm z-10 px-4 py-4 space-y-4 border-b shadow-sm">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input 
              className="h-12 rounded-2xl pl-10 bg-muted/30 border-none shadow-inner" 
              placeholder="Pesquisar produto no cardápio..." 
              value={searchTerm} 
              onChange={e => setSearchTerm(e.target.value)} 
            />
          </div>
          
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
            <button
              className={cn(
                "shrink-0 rounded-2xl px-5 py-2.5 text-xs font-bold uppercase transition-all shadow-sm border",
                !selectedCategory ? 'bg-primary text-primary-foreground border-primary' : 'bg-card text-muted-foreground border-border/50 hover:bg-muted'
              )}
              onClick={() => setSelectedCategory(null)}
            >Todos</button>
            {categories?.map(cat => (
              <button
                key={cat.id}
                className={cn(
                  "shrink-0 rounded-2xl px-5 py-2.5 text-xs font-bold uppercase transition-all shadow-sm border",
                  selectedCategory === cat.id ? 'bg-primary text-primary-foreground border-primary' : 'bg-card text-muted-foreground border-border/50 hover:bg-muted'
                )}
                onClick={() => setSelectedCategory(cat.id)}
              >{cat.name}</button>
            ))}
          </div>
        </div>

        {/* Grid de produtos */}
        <div className="px-4 py-6">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {filteredProducts.map(product => {
              const qty = getQty(product.id);
              return (
                <Card 
                  key={product.id} 
                  className={cn(
                    "rounded-3xl cursor-pointer transition-all duration-300 active:scale-95 group relative overflow-hidden",
                    qty > 0 ? 'border-primary shadow-lg shadow-primary/10 bg-primary/5' : 'border-border/50 hover:border-primary/50'
                  )} 
                  onClick={() => addToCart(product)}
                >
                  <CardContent className="p-4 flex flex-col h-full">
                    <div className="flex-1 space-y-1 mb-4">
                      <p className="text-sm font-black font-headline uppercase leading-tight line-clamp-2 group-hover:text-primary transition-colors">{product.name}</p>
                      <p className="text-lg font-black text-primary">{fmt(product.price)}</p>
                    </div>
                    <div className="flex items-center justify-between">
                      {qty > 0 ? (
                        <div className="flex items-center justify-between w-full bg-background rounded-2xl p-1 shadow-inner border border-primary/20 animate-in slide-in-from-bottom-1">
                          <button 
                            className="flex h-9 w-9 items-center justify-center rounded-xl bg-muted text-muted-foreground transition-colors hover:bg-destructive hover:text-white" 
                            onClick={e => { e.stopPropagation(); removeFromCart(product.id); }}
                          >
                            <Minus className="h-4 w-4" />
                          </button>
                          <span className="text-lg font-black text-primary px-2">{qty}</span>
                          <button 
                            className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm transition-all hover:scale-105 active:scale-90" 
                            onClick={e => { e.stopPropagation(); addToCart(product); }}
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <div className="w-full flex justify-center py-2 opacity-0 group-hover:opacity-100 transition-all">
                          <Plus className="h-6 w-6 text-primary" />
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
            
            {filteredProducts.length === 0 && !productsLoading && (
              <div className="col-span-full flex flex-col items-center justify-center py-20 text-center space-y-6">
                <div className="h-24 w-24 rounded-full bg-muted/20 flex items-center justify-center">
                  <Utensils className="h-12 w-12 text-muted-foreground/30" />
                </div>
                <div className="space-y-2">
                  <p className="text-lg font-black uppercase text-muted-foreground">Nenhum produto encontrado</p>
                  <p className="text-xs text-muted-foreground max-w-[250px] mx-auto leading-relaxed">Verifique se o cardápio foi cadastrado nas configurações do administrador.</p>
                </div>
                {profile?.role === 'admin' && (
                  <Button variant="outline" className="rounded-2xl h-12 px-6 gap-2" onClick={() => router.push('/admin/menu')}>
                    <BookOpen className="h-4 w-4" /> Gerenciar Cardápio
                  </Button>
                )}
              </div>
            )}

            {productsLoading && (
              <div className="col-span-full py-20 flex flex-col items-center gap-4">
                <Loader2 className="h-10 w-10 animate-spin text-primary" />
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground animate-pulse">Carregando Cardápio...</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal carrinho */}
      <Dialog open={showCart} onOpenChange={setShowCart}>
        <DialogContent className="sm:max-w-md rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl">
          <DialogHeader className="p-8 pb-4 bg-muted/30">
            <DialogTitle className="text-2xl font-black font-headline uppercase tracking-tight">Finalizar Pedido</DialogTitle>
            <DialogDescription className="text-xs uppercase font-bold tracking-widest text-muted-foreground">Mesa #{table.number} — {clientName || 'Consumidor'}</DialogDescription>
          </DialogHeader>
          <div className="px-8 pb-8 pt-4 flex flex-col gap-6 max-h-[70vh] overflow-y-auto">
            <div className="space-y-4">
              {cart.map(item => (
                <div key={item.product.id} className="flex items-start justify-between gap-4 p-4 rounded-3xl bg-muted/20 border border-border/50 group">
                  <div className="flex-1 space-y-3">
                    <div className="flex flex-col">
                      <p className="font-black text-sm uppercase leading-none mb-1">{item.product.name}</p>
                      <p className="text-sm font-black text-primary">{fmt(item.product.price * item.quantity)}</p>
                    </div>
                    <Textarea
                      placeholder="Alguma observação? (ex: Sem cebola, gelo e limão...)"
                      className="mt-2 h-20 resize-none rounded-2xl text-xs py-3 px-4 bg-background border-none shadow-inner"
                      value={item.observation}
                      onChange={e => setCart(prev => prev.map(i => i.product.id === item.product.id ? { ...i, observation: e.target.value } : i))}
                    />
                  </div>
                  <div className="flex items-center gap-3 shrink-0 self-center">
                    <Button variant="outline" size="icon" className="h-9 w-9 rounded-xl border-border/50" onClick={() => removeFromCart(item.product.id)}>
                      <Minus className="h-4 w-4" />
                    </Button>
                    <span className="w-6 text-center text-lg font-black">{item.quantity}</span>
                    <Button size="icon" className="h-9 w-9 rounded-xl bg-primary shadow-sm" onClick={() => addToCart(item.product)}>
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between border-t border-dashed pt-6">
              <div className="flex flex-col">
                <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Valor Total do Pedido</span>
                <span className="text-3xl font-black text-primary tracking-tighter">{fmt(cartTotal)}</span>
              </div>
              <CheckCircle2 className="h-10 w-10 text-primary/20" />
            </div>

            <Button 
              className="w-full h-16 rounded-[1.5rem] font-bold text-lg uppercase tracking-widest gap-3 shadow-xl shadow-primary/20 transition-all hover:scale-[1.02] active:scale-95" 
              onClick={handleSubmitOrder} 
              disabled={isSubmitting}
            >
              {isSubmitting ? <Loader2 className="animate-spin h-6 w-6" /> : <><Send className="h-5 w-5" />{currentOrder ? 'Confirmar Adição' : 'Ativar Mesa e Enviar'}</>}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
