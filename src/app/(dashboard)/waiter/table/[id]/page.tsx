
'use client';

import { useState, useMemo, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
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
  Clock
} from "lucide-react";
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase } from '@/firebase';
import { 
  doc, 
  collection, 
  query, 
  where, 
  addDoc, 
  updateDoc 
} from 'firebase/firestore';
import { Order, OrderItem, User as AppUser } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { cn } from '@/lib/utils';

export default function TableDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();
  const tableId = params.id as string;
  const [mounted, setMounted] = useState(false);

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
      where('status', '==', 'open')
    );
  }, [db, profile?.companyId, tableId]);

  const { data: orders, loading: loadingOrders } = useCollection<Order>(tableQuery);
  const currentOrder = orders && orders.length > 0 ? orders[0] : null;

  const handleAddItem = (productName: string, price: number) => {
    if (!db || !profile?.companyId || !user) return;

    const now = Date.now();
    const newItem: OrderItem = {
      id: Math.random().toString(36).substring(7),
      productId: 'manual',
      productName,
      quantity: 1,
      price,
      status: 'awaiting_approval', // Envia para o caixa primeiro
      createdAt: now
    };

    if (currentOrder) {
      const orderRef = doc(db, 'orders', currentOrder.id);
      const updatedItems = [...currentOrder.items, newItem];
      const newTotal = currentOrder.total + price;

      updateDoc(orderRef, { 
        items: updatedItems, 
        total: newTotal,
        updatedAt: now 
      }).catch(e => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: orderRef.path,
          operation: 'update',
          requestResourceData: { items: updatedItems }
        }));
      });
    } else {
      const newOrder: Omit<Order, 'id'> = {
        tableId: `table-${tableId}`,
        tableNumber: parseInt(tableId),
        waiterId: user.uid,
        waiterName: profile.name || 'Garçom',
        companyId: profile.companyId,
        items: [newItem],
        status: 'open',
        total: price,
        createdAt: now,
        updatedAt: now
      };

      addDoc(collection(db, 'orders'), newOrder).catch(e => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: 'orders',
          operation: 'create',
          requestResourceData: newOrder
        }));
      });
    }
    
    toast({ 
      title: "Pedido Enviado", 
      description: `${productName} aguardando validação do caixa.` 
    });
  };

  const handleCloseBill = () => {
    if (!db || !currentOrder) return;
    const orderRef = doc(db, 'orders', currentOrder.id);
    updateDoc(orderRef, { status: 'billing', updatedAt: Date.now() })
      .then(() => {
        toast({ title: "Conta Solicitada", description: "O caixa foi notificado." });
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

  if (!mounted) return null;

  return (
    <div className="container mx-auto p-4 max-w-4xl">
      <header className="flex items-center gap-4 mb-6">
        <Button variant="ghost" size="icon" onClick={() => router.push('/waiter')}>
          <ChevronLeft className="h-6 w-6" />
        </Button>
        <h1 className="text-2xl font-black">Mesa #{tableId}</h1>
        {currentOrder && <Badge className="ml-auto bg-emerald-500">Mesa Ativa</Badge>}
      </header>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="flex flex-col h-[600px] border-2">
          <CardHeader className="bg-muted/30 border-b">
            <CardTitle className="flex items-center gap-2">
              <Utensils className="h-5 w-5" /> Consumo Atual
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 overflow-y-auto p-4">
            {loadingOrders ? (
              <div className="flex justify-center py-10"><Loader2 className="animate-spin text-primary" /></div>
            ) : !currentOrder || currentOrder.items.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-muted-foreground opacity-50 text-center">
                <Utensils className="h-12 w-12 mb-2" />
                <p>Nenhum item lançado ainda.</p>
              </div>
            ) : (
              <ul className="space-y-3">
                {currentOrder.items.map((item, idx) => (
                  <li key={idx} className="flex justify-between items-center p-3 bg-card border rounded-lg shadow-sm">
                    <div className="flex-1">
                      <div className="font-bold flex items-center gap-2">
                        {item.productName}
                        {item.status === 'awaiting_approval' && (
                          <Clock className="h-3 w-3 text-amber-500 animate-pulse" />
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground">R$ {item.price.toFixed(2)}</div>
                    </div>
                    <Badge 
                      variant={item.status === 'ready' ? 'default' : item.status === 'awaiting_approval' ? 'outline' : 'secondary'} 
                      className={cn(
                        "capitalize text-[10px] font-black tracking-widest",
                        item.status === 'awaiting_approval' && "border-amber-500 text-amber-500"
                      )}
                    >
                      {item.status === 'awaiting_approval' ? 'No Caixa' : 
                       item.status === 'pending' ? 'Cozinha' : 
                       item.status === 'preparing' ? 'Preparando' : 'Pronto'}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
          <CardFooter className="border-t p-6 flex-col gap-4 bg-muted/10">
            <div className="flex justify-between w-full text-2xl font-black">
              <span>Total</span>
              <span className="text-primary">R$ {currentOrder?.total.toFixed(2) || '0,00'}</span>
            </div>
            <Button 
              className="w-full h-14 text-lg font-bold shadow-lg shadow-primary/20" 
              disabled={!currentOrder || currentOrder.status !== 'open'}
              onClick={handleCloseBill}
            >
              <Receipt className="mr-2 h-5 w-5" /> FECHAR CONTA
            </Button>
          </CardFooter>
        </Card>

        <Card className="flex flex-col border-2">
          <CardHeader className="bg-muted/30 border-b">
            <CardTitle>Cardápio</CardTitle>
          </CardHeader>
          <CardContent className="p-4 grid grid-cols-1 gap-3">
            {[
              { name: "Hambúrguer Clássico", price: 28.90 },
              { name: "Batata Frita G", price: 18.00 },
              { name: "Cerveja Heineken", price: 12.00 },
              { name: "Suco de Laranja", price: 9.00 },
              { name: "Refrigerante Lata", price: 6.50 },
              { name: "Água Mineral", price: 4.50 }
            ].map((prod, idx) => (
              <Button 
                key={idx} 
                variant="outline" 
                className="justify-between h-14 hover:border-primary hover:bg-primary/5 transition-all group"
                onClick={() => handleAddItem(prod.name, prod.price)}
              >
                <div className="flex items-center gap-3">
                  <div className="p-1 rounded bg-muted group-hover:bg-primary/20">
                    <Plus className="h-4 w-4" />
                  </div>
                  <span className="font-medium">{prod.name}</span>
                </div>
                <span className="font-black text-primary">R$ {prod.price.toFixed(2)}</span>
              </Button>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
