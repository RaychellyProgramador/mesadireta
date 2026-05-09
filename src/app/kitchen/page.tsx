
"use client"

import { useState, useEffect, useRef } from 'react';
import Navbar from "@/components/layout/Navbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { 
  CheckCircle2, 
  Clock, 
  Timer, 
  AlertCircle, 
  Loader2, 
  UtensilsCrossed, 
  ChefHat, 
  Volume2, 
  VolumeX,
  LogIn,
  LayoutGrid
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Order, OrderStatus, User } from "@/lib/types";
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { doc, updateDoc, query, collection, where, orderBy } from 'firebase/firestore';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { useToast } from '@/hooks/use-toast';

export default function KitchenPage() {
  const router = useRouter();
  const { user, loading: loadingAuth } = useUser();
  const auth = useAuth();
  const db = useFirestore();
  const { toast } = useToast();

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginCode, setLoginCode] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  
  const lastOrderCount = useRef(0);

  // Perfil do usuário atual
  const userDocRef = db && user ? doc(db, 'users', user.uid) : null;
  const { data: profile, loading: loadingProfile } = useDoc<User>(userDocRef);

  // Consulta pedidos abertos da empresa
  const kitchenOrdersQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(
      collection(db, 'orders'),
      where('companyId', '==', profile.companyId),
      where('status', 'in', ['open', 'billing']),
      orderBy('createdAt', 'asc')
    );
  }, [db, profile?.companyId]);

  const { data: orders, loading: loadingOrders } = useCollection<Order>(kitchenOrdersQuery);

  // Efeito para alerta sonoro
  useEffect(() => {
    if (orders && orders.length > lastOrderCount.current) {
      if (soundEnabled && lastOrderCount.current !== 0) {
        playNotificationSound();
      }
      lastOrderCount.current = orders.length;
    } else if (orders) {
      lastOrderCount.current = orders.length;
    }
  }, [orders, soundEnabled]);

  const playNotificationSound = () => {
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const oscillator = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();

      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(880, audioCtx.currentTime); // Nota Lá
      oscillator.connect(gainNode);
      gainNode.connect(audioCtx.destination);

      gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
      gainNode.gain.linearRampToValueAtTime(0.1, audioCtx.currentTime + 0.01);
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.5);

      oscillator.start();
      oscillator.stop(audioCtx.currentTime + 0.5);
    } catch (e) {
      console.error("Erro ao reproduzir som:", e);
    }
  };

  const handleKitchenLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth) return;

    setIsLoggingIn(true);
    try {
      await signInWithEmailAndPassword(auth, loginEmail, loginCode);
      toast({ title: "Bem-vindo!", description: "Painel da cozinha autenticado." });
    } catch (error: any) {
      toast({ 
        variant: "destructive", 
        title: "Erro de Acesso", 
        description: "E-mail ou código de acesso inválidos." 
      });
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleStatusChange = (orderId: string, itemId: string, nextStatus: OrderStatus) => {
    if (!db || !orders) return;

    const order = orders.find(o => o.id === orderId);
    if (!order) return;

    const updatedItems = order.items.map(item => 
      item.id === itemId ? { ...item, status: nextStatus } : item
    );

    const orderRef = doc(db, 'orders', orderId);
    updateDoc(orderRef, { items: updatedItems, updatedAt: Date.now() })
      .catch((error) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: orderRef.path,
          operation: 'update',
          requestResourceData: { items: updatedItems }
        }));
      });
  };

  if (loadingAuth || loadingProfile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Se não estiver logado, mostra tela de acesso simplificada
  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md border-primary/20 bg-card/50 backdrop-blur-xl">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary shadow-lg shadow-primary/20">
              <ChefHat className="h-10 w-10 text-primary-foreground" />
            </div>
            <CardTitle className="font-headline text-2xl font-bold">Acesso à Cozinha</CardTitle>
            <p className="text-sm text-muted-foreground">Informe as credenciais do setor para abrir o painel.</p>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleKitchenLogin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">E-mail do Colaborador</Label>
                <Input 
                  id="email"
                  type="email" 
                  placeholder="cozinha@empresa.com"
                  value={loginEmail}
                  onChange={e => setLoginEmail(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="code">Código de Acesso (6 dígitos)</Label>
                <Input 
                  id="code"
                  type="password" 
                  placeholder="000000"
                  maxLength={6}
                  value={loginCode}
                  onChange={e => setLoginCode(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" className="w-full gap-2" disabled={isLoggingIn}>
                {isLoggingIn ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
                Abrir Painel em Tempo Real
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Se logado mas não for cozinha ou admin
  if (profile && !['kitchen', 'admin', 'master'].includes(profile.role)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4 text-center">
        <AlertCircle className="mb-4 h-16 w-16 text-destructive" />
        <h1 className="text-2xl font-bold">Acesso Restrito</h1>
        <p className="mt-2 text-muted-foreground">Este painel é exclusivo para o setor de cozinha e administradores.</p>
        <Button className="mt-6" onClick={() => router.push('/login')}>Voltar ao Início</Button>
      </div>
    );
  }

  const getStatusColor = (status: OrderStatus) => {
    switch (status) {
      case 'pending': return 'bg-destructive/20 text-destructive border-destructive/50';
      case 'preparing': return 'bg-amber-500/20 text-amber-400 border-amber-500/50';
      case 'ready': return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50';
      case 'delivered': return 'bg-muted text-muted-foreground border-muted-foreground/30';
      default: return 'bg-muted text-muted-foreground';
    }
  };

  const getStatusLabel = (status: OrderStatus) => {
    switch (status) {
      case 'pending': return 'Novo';
      case 'preparing': return 'Preparo';
      case 'ready': return 'Pronto';
      case 'delivered': return 'Entregue';
      default: return status;
    }
  };

  return (
    <div className="min-h-screen bg-background pb-24 md:pt-20">
      <Navbar />
      <main className="container mx-auto p-4">
        <header className="mb-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 border border-primary/20">
              <ChefHat className="h-7 w-7 text-primary" />
            </div>
            <div>
              <h1 className="font-headline text-3xl font-bold">Monitor da Cozinha</h1>
              <p className="text-muted-foreground">Visualização em tempo real dos pedidos.</p>
            </div>
          </div>
          
          <div className="flex flex-wrap items-center gap-3">
            <Button 
              variant="outline" 
              size="sm" 
              className={cn("gap-2", soundEnabled ? "text-primary border-primary/50" : "text-muted-foreground")}
              onClick={() => setSoundEnabled(!soundEnabled)}
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              {soundEnabled ? "Som Ativo" : "Som Mudo"}
            </Button>
            <div className="flex items-center gap-2 rounded-lg bg-secondary/50 border border-border/50 px-4 py-2">
              <Timer className="h-5 w-5 text-primary" />
              <span className="text-sm font-bold">Pedidos: {orders?.length || 0}</span>
            </div>
          </div>
        </header>

        {loadingOrders ? (
          <div className="flex h-64 flex-col items-center justify-center gap-4">
            <Loader2 className="h-10 w-10 animate-spin text-primary/40" />
            <p className="text-muted-foreground animate-pulse">Conectando ao banco de dados...</p>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {orders?.map((order) => {
              const minutesSince = Math.floor((Date.now() - order.createdAt) / 60000);
              const isUrgent = minutesSince > 15;
              
              // Filtra apenas itens que ainda não foram entregues para a cozinha principal
              const activeItems = order.items.filter(i => i.status !== 'cancelled');
              
              if (activeItems.length === 0) return null;

              return (
                <Card key={order.id} className={cn(
                  "border-2 transition-all overflow-hidden flex flex-col h-full",
                  isUrgent ? "border-destructive shadow-[0_0_20px_rgba(239,68,68,0.15)]" : "border-border/50"
                )}>
                  <CardHeader className={cn(
                    "flex flex-row items-center justify-between space-y-0 border-b p-4",
                    isUrgent ? "bg-destructive/10" : "bg-muted/30"
                  )}>
                    <div className="flex flex-col">
                      <CardTitle className="font-headline text-2xl font-extrabold">Mesa #{order.tableNumber}</CardTitle>
                      <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Garçom: {order.waiterName}</span>
                    </div>
                    <div className="flex flex-col items-end">
                      <div className={cn(
                        "flex items-center gap-1.5 text-sm font-black px-2 py-1 rounded-md", 
                        isUrgent ? "bg-destructive text-white" : "bg-primary/20 text-primary"
                      )}>
                        <Clock className="h-4 w-4" />
                        {minutesSince} min
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="p-0 flex-1">
                    <ul className="divide-y">
                      {activeItems.map((item) => (
                        <li key={item.id} className={cn(
                          "p-4 transition-colors",
                          item.status === 'ready' ? "bg-emerald-500/5 opacity-80" : "bg-card/40"
                        )}>
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex flex-col gap-2 flex-1">
                              <span className="text-xl font-black leading-none">
                                {item.quantity}x {item.productName}
                              </span>
                              {item.observation && (
                                <div className="flex items-center gap-2 rounded-lg bg-destructive/10 px-3 py-1.5 text-xs text-destructive font-bold border border-destructive/20 animate-pulse">
                                  <AlertCircle className="h-4 w-4" />
                                  OBS: {item.observation}
                                </div>
                              )}
                            </div>
                            <Badge variant="outline" className={cn("shrink-0 h-7 text-[10px] font-bold uppercase", getStatusColor(item.status))}>
                              {getStatusLabel(item.status)}
                            </Badge>
                          </div>
                          
                          <div className="mt-5 flex flex-col gap-2">
                            {item.status === 'pending' && (
                              <Button 
                                className="w-full bg-amber-500 text-white hover:bg-amber-600 font-bold h-12 text-lg shadow-lg" 
                                onClick={() => handleStatusChange(order.id, item.id, 'preparing')}
                              >
                                Iniciar Preparo
                              </Button>
                            )}
                            {item.status === 'preparing' && (
                              <Button 
                                className="w-full bg-emerald-500 text-white hover:bg-emerald-600 font-bold h-12 text-lg shadow-lg" 
                                onClick={() => handleStatusChange(order.id, item.id, 'ready')}
                              >
                                Marcar Pronto
                              </Button>
                            )}
                            {item.status === 'ready' && (
                              <Button 
                                variant="outline"
                                className="w-full border-emerald-500 text-emerald-500 hover:bg-emerald-500 hover:text-white font-bold h-12" 
                                onClick={() => handleStatusChange(order.id, item.id, 'delivered')}
                              >
                                Confirmar Entrega
                              </Button>
                            )}
                            {item.status === 'delivered' && (
                              <div className="flex w-full items-center justify-center gap-2 text-muted-foreground py-2 border border-dashed rounded-md">
                                <CheckCircle2 className="h-4 w-4" />
                                <span className="text-xs font-bold uppercase tracking-widest">Item Entregue</span>
                              </div>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              );
            })}
            
            {(!orders || orders.length === 0) && (
              <div className="col-span-full flex flex-col items-center justify-center py-32 text-center bg-card/10 rounded-3xl border-4 border-dashed border-border/20">
                <div className="h-24 w-24 rounded-full bg-secondary flex items-center justify-center mb-6">
                  <UtensilsCrossed className="h-12 w-12 text-muted-foreground/30" />
                </div>
                <h3 className="text-3xl font-black text-primary">Cozinha Limpa!</h3>
                <p className="text-muted-foreground max-w-sm mx-auto mt-4 text-lg">Nenhum pedido pendente. Aguarde o som de notificação para novos pedidos.</p>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
