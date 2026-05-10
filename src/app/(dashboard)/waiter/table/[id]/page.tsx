
"use client"

import { useState, useMemo, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Plus, Minus, ShoppingCart, Send, Loader2, ArrowLeft,
  Users, Utensils, CheckCircle2, Bell
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Order, OrderItem, Product, Category, User, Table, Notification } from '@/lib/types';
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase } from '@/firebase';
import {
  doc, updateDoc, addDoc, collection, query, where,
  orderBy, serverTimestamp, getDocs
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
    return doc(db, 'orders', table.currentOrderId) as any;
  }, [db, table?.currentOrderId]);
  const { data: currentOrder } = useDoc<Order>(orderRef);

  // Produtos e categorias
  const productsQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(collection(db, 'products'), where('companyId', '==', profile.companyId), where('available', '==', true));
  }, [db, profile?.companyId]);
  const { data: products } = useCollection<Product>(productsQuery);

  const categoriesQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(collection(db, 'categories'), where('companyId', '==', profile.companyId));
  }, [db, profile?.companyId]);
  const { data: categories } = useCollection<Category>(categoriesQuery);

  // Estado local
  const [cart, setCart] = useState<{ product: Product; quantity: number; observation: string }[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [guestsCount, setGuestsCount] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showCart, setShowCart] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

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

  // Ativar mesa e enviar pedido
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
        // Adicionar itens ao pedido existente
        const updatedItems = [...currentOrder.items, ...newItems];
        const updatedTotal = updatedItems.reduce((acc, i) => acc + i.price * i.quantity, 0);
        await updateDoc(doc(db, 'orders', currentOrder.id), {
          items: updatedItems,
          total: updatedTotal,
          updatedAt: now,
        });
      } else {
        // Criar novo pedido e ativar mesa
        const orderRef = await addDoc(collection(db, 'orders'), {
          tableId: table.id,
          tableNumber: table.number,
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

        // Ativar mesa
        await updateDoc(doc(db, 'tables', table.id), {
          status: 'occupied',
          currentOrderId: orderRef.id,
          waiterId: profile.id,
          waiterName: profile.name,
          guestsCount,
          lastUpdated: now,
        });

        // Notificar o caixa
        await addDoc(collection(db, 'notifications'), {
          companyId: profile.companyId,
          type: 'table_activated',
          targetRole: 'cashier',
          tableNumber: table.number,
          tableId: table.id,
          orderId: orderRef.id,
          message: `Mesa ${table.number} ativada por ${profile.name} com ${newItems.length} item(ns).`,
          read: false,
          createdAt: now,
        } as Omit<Notification, 'id'>);
      }

      setCart([]);
      setShowCart(false);
      toast({ title: 'Pedido enviado!', description: 'O caixa foi notificado.' });
    } catch (e) {
      toast({ variant: 'destructive', title: 'Erro ao enviar pedido' });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!table) return (
    <div className="flex h-screen items-center justify-center">
      <Loader2 className="animate-spin" />
    </div>
  );

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] overflow-hidden">
      {/* Header da mesa */}
      <div className="flex items-center justify-between px-4 py-3 border-b bg-card/50 backdrop-blur shrink-0">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => router.back()}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-lg font-black">Mesa #{table.number}</h1>
            <div className="flex items-center gap-2">
              <Badge variant={table.status === 'available' ? 'outline' : 'default'} className="text-xs">
                {table.status === 'available' ? 'Livre' : table.status === 'occupied' ? 'Ocupada' : 'Conta'}
              </Badge>
              {currentOrder && (
                <span className="text-xs text-muted-foreground">Total: <strong className="text-primary">{fmt(currentOrder.total)}</strong></span>
              )}
            </div>
          </div>
        </div>
        {/* Botão carrinho */}
        <Button className="relative h-11 gap-2 rounded-xl" onClick={() => setShowCart(true)} disabled={cart.length === 0}>
          <ShoppingCart className="h-4 w-4" />
          <span className="hidden sm:inline">Enviar</span>
          {cartCount > 0 && (
            <span className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-[10px] font-bold text-white">{cartCount}</span>
          )}
        </Button>
      </div>

      {/* Guests selector (apenas se mesa livre) */}
      {table.status === 'available' && (
        <div className="flex items-center gap-3 px-4 py-3 border-b bg-muted/20 shrink-0">
          <Users className="h-4 w-4 text-muted-foreground shrink-0" />
          <span className="text-sm font-medium">Quantas pessoas?</span>
          <div className="flex items-center gap-2 ml-auto">
            <Button variant="outline" size="icon" className="h-8 w-8 rounded-xl" onClick={() => setGuestsCount(Math.max(1, guestsCount - 1))}><Minus className="h-3 w-3" /></Button>
            <span className="w-6 text-center font-bold">{guestsCount}</span>
            <Button variant="outline" size="icon" className="h-8 w-8 rounded-xl" onClick={() => setGuestsCount(guestsCount + 1)}><Plus className="h-3 w-3" /></Button>
          </div>
        </div>
      )}

      {/* Pedido atual da mesa */}
      {currentOrder && currentOrder.items.length > 0 && (
        <div className="px-4 py-3 border-b bg-primary/5 shrink-0">
          <p className="text-xs font-bold text-muted-foreground mb-2 uppercase">Consumo atual</p>
          <div className="flex flex-wrap gap-2">
            {currentOrder.items.map(item => (
              <Badge key={item.id} variant="secondary" className="text-xs gap-1">
                {item.quantity}x {item.productName}
                <span className={cn("h-1.5 w-1.5 rounded-full", item.status === 'ready' ? 'bg-emerald-500' : item.status === 'preparing' ? 'bg-amber-500' : 'bg-muted-foreground')} />
              </Badge>
            ))}
          </div>
        </div>
      )}

      {/* Busca */}
      <div className="px-4 py-3 shrink-0">
        <Input className="h-10 rounded-xl" placeholder="Buscar no cardápio..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
      </div>

      {/* Categorias */}
      <div className="flex gap-2 px-4 pb-2 overflow-x-auto shrink-0 scrollbar-none">
        <button
          className={cn("shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition-all", !selectedCategory ? 'bg-primary text-primary-foreground' : 'bg-muted/50 text-muted-foreground hover:bg-muted')}
          onClick={() => setSelectedCategory(null)}
        >Todos</button>
        {categories?.map(cat => (
          <button
            key={cat.id}
            className={cn("shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition-all", selectedCategory === cat.id ? 'bg-primary text-primary-foreground' : 'bg-muted/50 text-muted-foreground hover:bg-muted')}
            onClick={() => setSelectedCategory(cat.id)}
          >{cat.name}</button>
        ))}
      </div>

      {/* Grid de produtos */}
      <div className="flex-1 overflow-y-auto px-4 pb-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {filteredProducts.map(product => {
            const qty = getQty(product.id);
            return (
              <Card key={product.id} className={cn("rounded-2xl cursor-pointer transition-all duration-200 active:scale-95", qty > 0 ? 'border-primary/50 bg-primary/5' : 'hover:border-border')} onClick={() => addToCart(product)}>
                <CardContent className="p-3 flex flex-col gap-2">
                  <p className="text-sm font-semibold leading-tight line-clamp-2">{product.name}</p>
                  <p className="text-xs text-primary font-bold">{fmt(product.price)}</p>
                  {qty > 0 && (
                    <div className="flex items-center justify-between mt-1">
                      <button className="flex h-6 w-6 items-center justify-center rounded-lg bg-muted text-xs font-bold" onClick={e => { e.stopPropagation(); removeFromCart(product.id); }}><Minus className="h-3 w-3" /></button>
                      <span className="text-sm font-black text-primary">{qty}</span>
                      <button className="flex h-6 w-6 items-center justify-center rounded-lg bg-primary text-primary-foreground text-xs font-bold" onClick={e => { e.stopPropagation(); addToCart(product); }}><Plus className="h-3 w-3" /></button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
          {filteredProducts.length === 0 && (
            <div className="col-span-full flex flex-col items-center py-10 text-muted-foreground">
              <Utensils className="h-8 w-8 mb-2 opacity-30" />
              <p className="text-sm">Nenhum produto encontrado</p>
            </div>
          )}
        </div>
      </div>

      {/* Modal carrinho */}
      <Dialog open={showCart} onOpenChange={setShowCart}>
        <DialogContent className="sm:max-w-md rounded-2xl p-0 overflow-hidden">
          <DialogHeader className="p-6 pb-4">
            <DialogTitle className="text-xl font-black">Confirmar Pedido — Mesa #{table.number}</DialogTitle>
          </DialogHeader>
          <div className="px-6 pb-6 flex flex-col gap-4 max-h-[60vh] overflow-y-auto">
            {cart.map(item => (
              <div key={item.product.id} className="flex items-start justify-between gap-3">
                <div className="flex-1">
                  <p className="font-semibold text-sm">{item.quantity}x {item.product.name}</p>
                  <p className="text-xs text-primary">{fmt(item.product.price * item.quantity)}</p>
                  <Textarea
                    placeholder="Observação (opcional)"
                    className="mt-1.5 h-8 min-h-0 resize-none rounded-xl text-xs py-1.5"
                    value={item.observation}
                    onChange={e => setCart(prev => prev.map(i => i.product.id === item.product.id ? { ...i, observation: e.target.value } : i))}
                  />
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button variant="outline" size="icon" className="h-7 w-7 rounded-lg" onClick={() => removeFromCart(item.product.id)}><Minus className="h-3 w-3" /></Button>
                  <span className="w-5 text-center text-sm font-bold">{item.quantity}</span>
                  <Button size="icon" className="h-7 w-7 rounded-lg" onClick={() => addToCart(item.product)}><Plus className="h-3 w-3" /></Button>
                </div>
              </div>
            ))}
            <div className="flex items-center justify-between border-t pt-3">
              <span className="font-semibold">Total do pedido</span>
              <span className="text-xl font-black text-primary">{fmt(cartTotal)}</span>
            </div>
            <Button className="w-full h-12 rounded-xl font-bold gap-2" onClick={handleSubmitOrder} disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="animate-spin h-4 w-4" /> : <><Send className="h-4 w-4" />{currentOrder ? 'Adicionar ao Pedido' : 'Ativar Mesa e Enviar'}</>}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
