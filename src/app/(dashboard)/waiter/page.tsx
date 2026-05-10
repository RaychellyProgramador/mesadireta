
"use client"

import { useState, useEffect, Suspense, useMemo, useRef } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  Loader2, 
  Utensils, 
  X, 
  Users, 
  BellRing, 
  HandPlatter, 
  CheckCircle2,
  Clock,
  ArrowRight
} from "lucide-react";
import { Table, User as AppUser, Order, OrderItem } from "@/lib/types";
import { useUser, useDoc, useFirestore, useAuth, useCollection, useMemoFirebase } from '@/firebase';
import { doc, collection, query, where, updateDoc } from 'firebase/firestore';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { useToast } from '@/hooks/use-toast';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { ScrollArea } from '@/components/ui/scroll-area';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

function WaiterContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: loadingAuth } = useUser();
  const auth = useAuth();
  const db = useFirestore();
  const { toast } = useToast();

  const [loginEmail, setLoginEmail] = useState(searchParams.get('email') || '');
  const [loginName, setLoginName] = useState(searchParams.get('name') || '');
  const [loginCode, setLoginCode] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [tables, setTables] = useState<Table[]>([]);
  const notifiedItems = useRef<Set<string>>(new Set());

  useEffect(() => {
    const now = Date.now();
    const mockData: Table[] = Array.from({ length: 12 }, (_, i) => ({
      id: `table-${i + 1}`,
      number: i + 1,
      capacity: 4,
      guestsCount: i % 3 === 0 ? 0 : 2 + (i % 3),
      status: i % 3 === 0 ? 'available' : i % 5 === 0 ? 'billing' : 'occupied',
      lastUpdated: now - (i * 1000 * 60),
      companyId: 'mock-company',
    }));
    setTables(mockData);
  }, []);

  const userDocRef = useMemo(() => {
    if (!db || !user) return null;
    return doc(db, 'users', user.uid);
  }, [db, user?.uid]);
  
  const { data: profile, loading: loadingProfile } = useDoc<AppUser>(userDocRef);

  // Consulta pedidos ativos para verificar notificações de pratos prontos
  const activeOrdersQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(
      collection(db, 'orders'),
      where('companyId', '==', profile.companyId),
      where('status', '==', 'open')
    );
  }, [db, profile?.companyId]);

  const { data: activeOrders } = useCollection<Order>(activeOrdersQuery);

  // Mapeia quais mesas possuem itens prontos para entrega
  const readyItems = useMemo(() => {
    if (!activeOrders) return [];
    const items: { orderId: string, tableNumber: number, item: OrderItem }[] = [];
    activeOrders.forEach(order => {
      order.items.forEach(item => {
        if (item.status === 'ready') {
          items.push({ orderId: order.id, tableNumber: order.tableNumber, item });
        }
      });
    });
    return items;
  }, [activeOrders]);

  // Efeito para notificar o garçom via Toast quando um novo item fica pronto
  useEffect(() => {
    if (readyItems.length > 0) {
      readyItems.forEach(ri => {
        const itemKey = `${ri.orderId}-${ri.item.id}`;
        if (!notifiedItems.current.has(itemKey)) {
          toast({
            title: "Pedido Pronto!",
            description: `Mesa #${ri.tableNumber} - ${ri.item.quantity}x ${ri.item.productName} pronto para entrega.`,
            className: "bg-emerald-600 text-white border-none",
          });
          notifiedItems.current.add(itemKey);
          
          // Tocar um som discreto se possível
          try {
            const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(523.25, audioCtx.currentTime); // C5
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            gain.gain.setValueAtTime(0.05, audioCtx.currentTime);
            osc.start();
            osc.stop(audioCtx.currentTime + 0.2);
          } catch (e) {}
        }
      });
    }
    
    // Limpar itens que não estão mais na lista de prontos (foram entregues)
    const currentReadyKeys = new Set(readyItems.map(ri => `${ri.orderId}-${ri.item.id}`));
    notifiedItems.current.forEach(key => {
      if (!currentReadyKeys.has(key)) {
        notifiedItems.current.delete(key);
      }
    });
  }, [readyItems, toast]);

  const tablesWithReadyFood = useMemo(() => {
    const readyTables = new Set<number>();
    readyItems.forEach(ri => readyTables.add(ri.tableNumber));
    return readyTables;
  }, [readyItems]);

  const handleMarkAsDelivered = (orderId: string, itemId: string) => {
    if (!db || !activeOrders) return;
    const order = activeOrders.find(o => o.id === orderId);
    if (!order) return;

    const orderRef = doc(db, 'orders', orderId);
    const updatedItems = order.items.map(item => 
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

  const handleWaiterLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth || !loginEmail) {
      toast({ variant: "destructive", title: "E-mail de identificação ausente" });
      return;
    }
    setIsLoggingIn(true);
    try {
      await signInWithEmailAndPassword(auth, loginEmail, loginCode);
      toast({ title: "Bem-vindo!" });
    } catch (error: any) {
      toast({ variant: "destructive", title: "Código Inválido" });
    } finally {
      setIsLoggingIn(false);
    }
  };

  if (loadingAuth || loadingProfile) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Dialog open={true}>
          <DialogContent className="sm:max-w-[400px]" onPointerDownOutside={() => router.push('/login')}>
            <DialogHeader className="text-center relative">
              <Button variant="ghost" size="icon" className="absolute right-0 top-0" onClick={() => router.push('/login')}>
                <X className="h-4 w-4" />
              </Button>
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary shadow-lg shadow-primary/20">
                <Utensils className="h-10 w-10 text-primary-foreground" />
              </div>
              <DialogTitle className="text-2xl font-black">Área do Garçom</DialogTitle>
              <DialogDescription>
                Olá {loginName || 'integrante'}, digite seu código para começar.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleWaiterLogin} className="space-y-6 py-4">
              <Input 
                type="password" 
                placeholder="Código de acesso"
                maxLength={6}
                className="text-center text-2xl h-16 font-mono tracking-widest"
                value={loginCode}
                onChange={e => setLoginCode(e.target.value.replace(/\D/g, ''))}
                required
              />
              <Button type="submit" className="w-full h-14 font-bold text-lg" disabled={isLoggingIn}>
                {isLoggingIn ? <Loader2 className="animate-spin" /> : "ACESSAR SALÃO"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8 container mx-auto">
      <header className="mb-8 flex justify-between items-end">
        <div>
          <h1 className="text-3xl font-black text-primary tracking-tighter uppercase">Salão Principal</h1>
          <p className="text-muted-foreground">Toque em uma mesa para abrir o atendimento.</p>
        </div>
        {readyItems.length > 0 && (
          <Badge variant="destructive" className="animate-bounce gap-2 h-10 px-4 font-black">
            <BellRing className="h-4 w-4" />
            {readyItems.length} ITEM(S) PRONTO(S)
          </Badge>
        )}
      </header>

      <div className="grid gap-8 lg:grid-cols-4">
        {/* Lista de Pedidos Prontos para Entrega (O garçom recebe aqui) */}
        {readyItems.length > 0 && (
          <Card className="lg:col-span-1 border-2 border-emerald-500 bg-emerald-500/5 shadow-xl shadow-emerald-500/10">
            <CardHeader className="bg-emerald-500/10 border-b py-4">
              <CardTitle className="text-lg font-black uppercase flex items-center gap-2 text-emerald-600">
                <HandPlatter className="h-5 w-5" /> Fila de Entrega
              </CardTitle>
              <CardDescription className="text-emerald-700/60 font-bold text-[10px] uppercase">
                Pratos que saíram da cozinha
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <ScrollArea className="h-[500px]">
                <div className="p-4 space-y-3">
                  {readyItems.map((ri, idx) => (
                    <div key={`${ri.orderId}-${idx}`} className="p-3 bg-background border-2 border-emerald-500/20 rounded-xl space-y-3 animate-in fade-in slide-in-from-right-4">
                      <div className="flex justify-between items-start">
                        <div>
                          <div className="text-xs font-black text-muted-foreground uppercase tracking-widest mb-1">Mesa #{ri.tableNumber}</div>
                          <div className="font-black text-sm">{ri.item.quantity}x {ri.item.productName}</div>
                        </div>
                        <Badge className="bg-emerald-500">PRONTO</Badge>
                      </div>
                      <Button 
                        size="sm" 
                        className="w-full bg-emerald-600 hover:bg-emerald-700 font-black uppercase text-[10px] tracking-widest gap-2"
                        onClick={() => handleMarkAsDelivered(ri.orderId, ri.item.id)}
                      >
                        <CheckCircle2 className="h-3 w-3" /> Entregar
                      </Button>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        )}

        {/* Grade de Mesas */}
        <div className={cn(
          "grid grid-cols-2 gap-4 md:grid-cols-3",
          readyItems.length > 0 ? "lg:col-span-3" : "lg:col-span-4 lg:grid-cols-6"
        )}>
          {tables.map(table => {
            const isReady = tablesWithReadyFood.has(table.number);
            
            return (
              <Card 
                key={table.id} 
                className={cn(
                  "cursor-pointer hover:border-primary transition-all active:scale-95 border-2 relative overflow-hidden h-32 flex flex-col justify-between",
                  table.status === 'occupied' && "border-primary/50 bg-primary/5",
                  table.status === 'billing' && "border-accent/50 bg-accent/5",
                  isReady && "border-emerald-500 bg-emerald-500/10 ring-2 ring-emerald-500 ring-offset-2 ring-offset-background"
                )} 
                onClick={() => router.push(`/waiter/table/${table.number}`)}
              >
                {isReady && (
                  <div className="absolute top-0 right-0 p-1 bg-emerald-500 text-white rounded-bl-lg animate-pulse">
                    <BellRing className="h-3 w-3" />
                  </div>
                )}
                <CardHeader className="p-4 pb-0 flex flex-row justify-between items-start">
                  <span className="text-3xl font-black tracking-tighter">#{table.number}</span>
                  <Badge 
                    variant={table.status === 'available' ? 'outline' : 'default'}
                    className={cn(
                      "text-[10px] font-black uppercase px-2",
                      table.status === 'billing' && "bg-accent text-accent-foreground",
                      isReady && "bg-emerald-600 hover:bg-emerald-600 animate-pulse"
                    )}
                  >
                    {isReady ? 'ENTREGAR' : table.status === 'available' ? 'Livre' : table.status === 'occupied' ? 'Ocupada' : 'Conta'}
                  </Badge>
                </CardHeader>
                <CardContent className="p-4 pt-0 flex items-center gap-1.5 text-muted-foreground">
                  <Users className="h-3 w-3" />
                  <span className="text-[10px] font-black uppercase">{table.guestsCount || 0} pessoas</span>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function WaiterPage() {
  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin" /></div>}>
      <WaiterContent />
    </Suspense>
  );
}
