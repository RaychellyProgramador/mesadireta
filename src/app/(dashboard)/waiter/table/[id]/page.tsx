'use client';

import { useState, useMemo, useEffect, use } from 'react';
import { useRouter } from 'next/navigation';
import { 
  Card, 
  CardContent, 
  CardHeader, 
  CardTitle, 
  CardFooter 
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  ChevronLeft, 
  Utensils,
  Loader2,
  Receipt,
  Plus,
  Clock,
  SendHorizontal,
  Trash2,
  CheckCircle2,
  HandPlatter
} from "lucide-react";
import { useUser, useDoc, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { 
  doc, 
  collection, 
  query, 
  where, 
  addDoc, 
  updateDoc,
} from 'firebase/firestore';
import { Order, OrderItem, User as AppUser } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { cn } from '@/lib/utils';
import { ScrollArea } from '@/components/ui/scroll-area';

interface LocalItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
}

export default function TableDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const tableId = resolvedParams.id;
  const router = useRouter();
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();
  const [mounted, setMounted] = useState(false);
  
  const [cart, setCart] = useState<LocalItem[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const userDocRef = useMemoFirebase(() => {
    if (!db || !user) return null;
    return doc(db, 'users', user.uid);
  }, [db, user?.uid]);
  
  const { data: profile } = useDoc<AppUser>(userDocRef);

  const tableQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(collection(db, 'orders'), 
      where('companyId', '==', profile.companyId),
      where('tableNumber', '==', parseInt(tableId)),
      where('status', 'in', ['open', 'billing'])
    );
  }, [db, profile?.companyId, tableId]);

  const { data: orders, loading: loadingOrders } = useCollection<Order>(tableQuery);
  const currentOrder = orders && orders.length > 0 ? orders[0] : null;

  const addToCart = (productName: string, price: number) => {
    setCart(prev => {
      const existing = prev.find(i => i.name === productName);
      if (existing) {
        return prev.map(i => i.name === productName ? { ...i, quantity: i.quantity + 1 } : i);
      }
      return [...prev, { id: Math.random().toString(36).substring(7), name: productName, price, quantity: 1 }];
    });
  };

  const removeFromCart = (id: string) => {
    setCart(prev => prev.filter(i => i.id !== id));
  };

  const handleSaveOrder = async () => {
    if (!db || !profile?.companyId || !user || cart.length === 0) return;

    setIsSaving(true);
    const now = Date.now();
    
    const newItems: OrderItem[] = cart.map(item => ({
      id: item.id,
      productId: 'manual',
      productName: item.name,
      quantity: item.quantity,
      price: item.price,
      status: 'awaiting_approval',
      createdAt: now
    }));

    const cartTotal = cart.reduce((acc, item) => acc + (item.price * item.quantity), 0);

    if (currentOrder) {
      const orderRef = doc(db, 'orders', currentOrder.id);
      const updatedItems = [...currentOrder.items, ...newItems];
      const newTotal = currentOrder.total + cartTotal;

      updateDoc(orderRef, { 
        items: updatedItems, 
        total: newTotal,
        updatedAt: now 
      })
      .then(() => {
        setCart([]);
        toast({ title: "Pedido Enviado", description: "O caixa foi notificado para validação." });
      })
      .catch(e => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: orderRef.path,
          operation: 'update',
          requestResourceData: { items: updatedItems }
        }));
      })
      .finally(() => setIsSaving(false));
    } else {
      const newOrder: Omit<Order, 'id'> = {
        tableId: `table-${tableId}`,
        tableNumber: parseInt(tableId),
        waiterId: user.uid,
        waiterName: profile.name || 'Garçom',
        companyId: profile.companyId,
        items: newItems,
        status: 'open',
        total: cartTotal,
        createdAt: now,
        updatedAt: now
      };

      addDoc(collection(db, 'orders'), newOrder)
      .then(() => {
        setCart([]);
        toast({ title: "Pedido Enviado", description: "O caixa foi notificado para validação." });
      })
      .catch(e => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: 'orders',
          operation: 'create',
          requestResourceData: newOrder
        }));
      })
      .finally(() => setIsSaving(false));
    }
  };

  const handleCloseBill = () => {
    if (!db || !currentOrder) return;
    const orderRef = doc(db, 'orders', currentOrder.id);
    updateDoc(orderRef, { status: 'billing', updatedAt: Date.now() })
      .then(() => {
        toast({ 
          title: "Conta Solicitada", 
          description: "O caixa foi notificado sobre o fechamento.",
          className: "bg-accent text-accent-foreground border-none"
        });
        router.push('/waiter');
      })
      .catch(e => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: orderRef.path,
          operation: 'update',
          requestResourceData: { status: 'billing' }
        }));
      });
  };

  const handleMarkAsDelivered = (itemId: string) => {
    if (!db || !currentOrder) return;
    const orderRef = doc(db, 'orders', currentOrder.id);
    const updatedItems = currentOrder.items.map(item => 
      item.id === itemId ? { ...item, status: 'delivered' as const } : item
    );

    updateDoc(orderRef, { items: updatedItems, updatedAt: Date.now() })
      .then(() => {
        toast({ title: "Pedido Entregue" });
      })
      .catch(e => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: orderRef.path,
          operation: 'update',
          requestResourceData: { items: updatedItems }
        }));
      });
  };

  if (!mounted) return null;

  return (
    <div className="container mx-auto p-4 max-w-6xl">
      <header className="flex items-center gap-4 mb-6">
        <Button variant="ghost" size="icon" onClick={() => router.push('/waiter')} className="rounded-full">
          <ChevronLeft className="h-6 w-6" />
        </Button>
        <div>
          <h1 className="text-3xl font-black tracking-tighter uppercase">Mesa <span className="text-primary">#{tableId}</span></h1>
          <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
            {currentOrder?.status === 'billing' ? 'Aguardando Pagamento' : 'Atendimento em curso'}
          </p>
        </div>
        {currentOrder && (
          <Badge className={cn(
            "ml-auto font-black px-4 py-1",
            currentOrder.status === 'billing' ? "bg-accent text-accent-foreground animate-pulse" : "bg-emerald-500"
          )}>
            {currentOrder.status === 'billing' ? 'PEDIDO DE CONTA' : 'ATIVA'}
          </Badge>
        )}
      </header>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Lançamento (Carrinho Local) */}
        <Card className="border-2 border-primary/20 shadow-xl overflow-hidden flex flex-col h-[650px]">
          <CardHeader className="bg-primary/5 border-b py-4">
            <CardTitle className="text-lg font-black uppercase flex items-center gap-2">
              <Plus className="h-5 w-5 text-primary" /> Novo Lançamento
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 p-0 overflow-hidden">
            <ScrollArea className="h-full p-4">
              {currentOrder?.status === 'billing' ? (
                <div className="h-80 flex flex-col items-center justify-center text-center opacity-50 gap-4">
                  <Receipt className="h-16 w-16 text-accent" />
                  <p className="text-xs font-black uppercase tracking-widest leading-relaxed">
                    Mesa em processo de fechamento.<br/>Novos lançamentos desativados.
                  </p>
                </div>
              ) : cart.length === 0 ? (
                <div className="h-80 flex flex-col items-center justify-center text-center opacity-30 gap-4">
                  <Utensils className="h-16 w-16" />
                  <p className="text-xs font-black uppercase tracking-widest leading-relaxed">Selecione itens do cardápio<br/>para começar</p>
                </div>
              ) : (
                <ul className="space-y-3">
                  {cart.map(item => (
                    <li key={item.id} className="flex justify-between items-center p-3 bg-white/5 border rounded-xl animate-in slide-in-from-right-4">
                      <div>
                        <div className="font-black text-sm">{item.quantity}x {item.name}</div>
                        <div className="text-xs font-bold text-primary">R$ {(item.price * item.quantity).toFixed(2)}</div>
                      </div>
                      <Button variant="ghost" size="icon" onClick={() => removeFromCart(item.id)} className="text-destructive hover:bg-destructive/10">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </ScrollArea>
          </CardContent>
          <CardFooter className="border-t bg-primary/5 p-4 flex-col gap-3">
            <div className="flex justify-between w-full font-black text-xl px-2">
              <span className="text-xs uppercase tracking-widest text-muted-foreground mt-2">Total Lançamento</span>
              <span className="text-primary">R$ {cart.reduce((acc, i) => acc + (i.price * i.quantity), 0).toFixed(2)}</span>
            </div>
            <Button 
              className="w-full h-14 font-black uppercase tracking-widest text-xs gap-3 shadow-xl shadow-primary/20"
              disabled={cart.length === 0 || isSaving || currentOrder?.status === 'billing'}
              onClick={handleSaveOrder}
            >
              {isSaving ? <Loader2 className="animate-spin" /> : (
                <>
                  <SendHorizontal className="h-5 w-5" />
                  Salvar Pedido
                </>
              )}
            </Button>
          </CardFooter>
        </Card>

        {/* Consumo Confirmado */}
        <Card className="lg:col-span-1 border-2 border-white/5 shadow-xl flex flex-col h-[650px]">
          <CardHeader className="bg-muted/30 border-b py-4">
            <CardTitle className="text-lg font-black uppercase flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-500" /> Consumo Registrado
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 p-0 overflow-hidden">
            <ScrollArea className="h-full p-4">
              {loadingOrders ? (
                <div className="flex justify-center py-10"><Loader2 className="animate-spin text-primary" /></div>
              ) : !currentOrder || currentOrder.items.length === 0 ? (
                <div className="h-80 flex flex-col items-center justify-center text-center opacity-20">
                  <Receipt className="h-12 w-12 mb-2" />
                  <p className="text-xs font-bold uppercase tracking-widest">Nenhum item confirmado</p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {currentOrder.items.map((item, idx) => {
                    const isReady = item.status === 'ready';
                    return (
                      <li key={idx} className={cn(
                        "flex flex-col p-3 border rounded-lg gap-3 transition-colors",
                        isReady ? "bg-emerald-500/10 border-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.1)]" : "bg-card"
                      )}>
                        <div className="flex justify-between items-center">
                          <div className="flex-1">
                            <div className="font-bold text-sm flex items-center gap-2">
                              {item.quantity}x {item.productName}
                              {item.status === 'awaiting_approval' && (
                                <Clock className="h-3 w-3 text-amber-500 animate-pulse" />
                              )}
                            </div>
                            <div className="text-[10px] font-bold text-muted-foreground">R$ {item.price.toFixed(2)} unid.</div>
                          </div>
                          <Badge 
                            variant={item.status === 'ready' ? 'default' : item.status === 'awaiting_approval' ? 'outline' : 'secondary'} 
                            className={cn(
                              "capitalize text-[9px] font-black tracking-tighter px-2 h-5",
                              item.status === 'awaiting_approval' && "border-amber-500 text-amber-500 bg-amber-500/5",
                              item.status === 'ready' && "bg-emerald-600",
                              item.status === 'pending' && "bg-primary/20 text-primary border-primary/20",
                              item.status === 'delivered' && "bg-muted text-muted-foreground border-none"
                            )}
                          >
                            {item.status === 'awaiting_approval' ? 'No Caixa' : 
                             item.status === 'pending' ? 'Cozinha' : 
                             item.status === 'preparing' ? 'No Fogo' : 
                             item.status === 'delivered' ? 'Entregue' : 'Pronto'}
                          </Badge>
                        </div>
                        
                        {isReady && currentOrder.status !== 'billing' && (
                          <Button 
                            size="sm" 
                            className="w-full bg-emerald-600 hover:bg-emerald-700 font-black uppercase text-[10px] tracking-widest h-8"
                            onClick={() => handleMarkAsDelivered(item.id)}
                          >
                            <HandPlatter className="h-3 w-3 mr-2" />
                            Confirmar Entrega
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </ScrollArea>
          </CardContent>
          <CardFooter className="border-t p-4 flex-col gap-3 bg-muted/10">
            <div className="flex justify-between w-full font-black text-2xl px-2">
              <span className="text-xs uppercase tracking-widest text-muted-foreground mt-3">Total Mesa</span>
              <span className="text-emerald-500">R$ {currentOrder?.total.toFixed(2) || '0,00'}</span>
            </div>
            <Button 
              variant="outline"
              className={cn(
                "w-full h-12 font-black uppercase tracking-widest text-xs",
                currentOrder?.status === 'billing' ? "bg-accent/10 border-accent text-accent animate-pulse" : "border-primary/50 text-primary hover:bg-primary/5"
              )}
              disabled={!currentOrder || currentOrder.status === 'billing'}
              onClick={handleCloseBill}
            >
              <Receipt className="mr-2 h-4 w-4" /> 
              {currentOrder?.status === 'billing' ? 'AGUARDANDO CAIXA' : 'FINALIZAR ATENDIMENTO'}
            </Button>
          </CardFooter>
        </Card>

        {/* Cardápio Rápido */}
        <Card className="border-2 border-white/5 shadow-xl h-[650px] flex flex-col">
          <CardHeader className="bg-muted/30 border-b py-4">
            <CardTitle className="text-lg font-black uppercase">Cardápio</CardTitle>
          </CardHeader>
          <CardContent className="flex-1 p-4">
            <ScrollArea className="h-full pr-2">
              <div className="grid grid-cols-1 gap-2">
                {[
                  { name: "Hambúrguer Clássico", price: 28.90 },
                  { name: "Batata Frita G", price: 18.00 },
                  { name: "Cerveja Heineken", price: 12.00 },
                  { name: "Suco de Laranja", price: 9.00 },
                  { name: "Refrigerante Lata", price: 6.50 },
                  { name: "Água Mineral", price: 4.50 },
                  { name: "Sobremesa do Dia", price: 15.00 },
                  { name: "Combo Família", price: 120.00 }
                ].map((prod, idx) => (
                  <Button 
                    key={idx} 
                    variant="ghost" 
                    className="justify-between h-14 bg-white/5 hover:bg-primary/10 hover:border-primary/50 border border-transparent transition-all group px-4 rounded-xl"
                    disabled={currentOrder?.status === 'billing'}
                    onClick={() => addToCart(prod.name, prod.price)}
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-1 rounded-lg bg-muted group-hover:bg-primary/20 transition-colors">
                        <Plus className="h-4 w-4" />
                      </div>
                      <span className="font-bold text-sm">{prod.name}</span>
                    </div>
                    <span className="font-black text-primary text-xs">R$ {prod.price.toFixed(2)}</span>
                  </Button>
                ))}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
