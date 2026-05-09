
"use client"

import { useState, useEffect, useRef, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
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
  LogOut,
  LayoutGrid,
  Lock
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Order, OrderStatus, User } from "@/lib/types";
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { doc, updateDoc, query, collection, where, orderBy } from 'firebase/firestore';
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { useToast } from '@/hooks/use-toast';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function KitchenContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: loadingAuth } = useUser();
  const auth = useAuth();
  const db = useFirestore();
  const { toast } = useToast();

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [loginEmail, setLoginEmail] = useState(searchParams.get('email') || '');
  const [loginName, setLoginName] = useState(searchParams.get('name') || '');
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
      oscillator.frequency.setValueAtTime(880, audioCtx.currentTime); 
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
      setLoginCode('');
    } catch (error: any) {
      toast({ 
        variant: "destructive", 
        title: "Erro de Acesso", 
        description: "Código de acesso inválido para este colaborador." 
      });
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    if (auth) {
      try {
        await signOut(auth);
        toast({ title: "Painel Fechado", description: "Sessão da cozinha encerrada." });
      } catch (error) {
        console.error("Erro ao sair:", error);
      }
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

  // Se não estiver logado, exibe a janela Pop-up para entrar com a senha
  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Dialog open={true}>
          <DialogContent className="sm:max-w-[400px] border-primary/20 bg-card/95 backdrop-blur-xl" onPointerDownOutside={(e) => e.preventDefault()}>
            <DialogHeader className="text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary shadow-lg shadow-primary/20">
                <ChefHat className="h-10 w-10 text-primary-foreground" />
              </div>
              <DialogTitle className="text-2xl font-black">Acesso Cozinha</DialogTitle>
              <DialogDescription>
                Informe o código de acesso para abrir o monitor de pedidos.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleKitchenLogin} className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="email" className="text-xs uppercase tracking-widest opacity-70">Nome do Colaborador</Label>
                <Input 
                  id="email"
                  type="text" 
                  placeholder="Nome ou E-mail"
                  value={loginName || loginEmail}
                  onChange={e => {
                    if (loginName) setLoginName('');
                    setLoginEmail(e.target.value);
                  }}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="code" className="text-xs uppercase tracking-widest opacity-70">Código (6 dígitos)</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input 
                    id="code"
                    type="password" 
                    placeholder="000000"
                    maxLength={6}
                    className="pl-10 text-center font-mono text-xl tracking-[0.5em]"
                    value={loginCode}
                    onChange={e => setLoginCode(e.target.value.replace(/\D/g, ''))}
                    required
                  />
                </div>
              </div>
              <Button type="submit" className="w-full h-12 text-lg font-bold gap-2" disabled={isLoggingIn}>
                {isLoggingIn ? <Loader2 className="h-5 w-5 animate-spin" /> : <LogIn className="h-5 w-5" />}
                Entrar no Monitor
              </Button>
            </form>
          </DialogContent>
        </Dialog>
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
        <div className="mt-6 flex gap-4">
          <Button variant="outline" onClick={handleLogout}>Sair e Trocar Conta</Button>
          <Button onClick={() => router.push('/login')}>Voltar ao Início</Button>
        </div>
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
    <div className="min-h-screen bg-background pb-24">
      <main className="container mx-auto p-4 md:p-8">
        <header className="mb-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 border border-primary/20 shadow-inner">
              <ChefHat className="h-8 w-8 text-primary" />
            </div>
            <div>
              <h1 className="font-headline text-4xl font-black text-foreground">Monitor Cozinha</h1>
              <p className="text-muted-foreground font-medium uppercase tracking-widest text-[10px]">Operação em Tempo Real</p>
            </div>
          </div>
          
          <div className="flex flex-wrap items-center gap-3">
            <Button 
              variant="outline" 
              size="lg" 
              className={cn("gap-2 font-bold h-12", soundEnabled ? "text-primary border-primary/50" : "text-muted-foreground")}
              onClick={() => setSoundEnabled(!soundEnabled)}
            >
              {soundEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
              {soundEnabled ? "SOM ATIVO" : "MUDO"}
            </Button>
            <div className="flex items-center gap-2 rounded-xl bg-secondary/30 border border-border/50 px-6 py-3">
              <Timer className="h-5 w-5 text-primary" />
              <span className="text-xl font-black">{orders?.length || 0}</span>
            </div>
            <Button 
              variant="ghost" 
              size="lg" 
              className="gap-2 text-destructive hover:bg-destructive/10 h-12 font-bold"
              onClick={handleLogout}
            >
              <LogOut className="h-5 w-5" />
              SAIR
            </Button>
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
              
              const activeItems = order.items.filter(i => i.status !== 'cancelled');
              if (activeItems.length === 0) return null;

              return (
                <Card key={order.id} className={cn(
                  "border-2 transition-all overflow-hidden flex flex-col h-full bg-card/30 backdrop-blur-sm",
                  isUrgent ? "border-destructive shadow-[0_0_25px_rgba(239,68,68,0.2)] scale-[1.02]" : "border-border/50"
                )}>
                  <CardHeader className={cn(
                    "flex flex-row items-center justify-between space-y-0 border-b p-5",
                    isUrgent ? "bg-destructive/10" : "bg-muted/30"
                  )}>
                    <div className="flex flex-col">
                      <CardTitle className="font-headline text-3xl font-black">#{order.tableNumber}</CardTitle>
                      <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{order.waiterName}</span>
                    </div>
                    <div className="flex flex-col items-end">
                      <div className={cn(
                        "flex items-center gap-2 text-lg font-black px-3 py-1.5 rounded-xl", 
                        isUrgent ? "bg-destructive text-white animate-pulse" : "bg-primary text-primary-foreground"
                      )}>
                        <Clock className="h-5 w-5" />
                        {minutesSince}'
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="p-0 flex-1">
                    <ul className="divide-y border-t-0">
                      {activeItems.map((item) => (
                        <li key={item.id} className={cn(
                          "p-5 transition-colors",
                          item.status === 'ready' ? "bg-emerald-500/10 opacity-60" : "bg-transparent"
                        )}>
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex flex-col gap-2 flex-1">
                              <span className="text-2xl font-black leading-tight">
                                {item.quantity}x {item.productName}
                              </span>
                              {item.observation && (
                                <div className="flex items-center gap-2 rounded-xl bg-destructive/10 px-4 py-2 text-sm text-destructive font-black border border-destructive/20">
                                  <AlertCircle className="h-5 w-5 shrink-0" />
                                  OBS: {item.observation}
                                </div>
                              )}
                            </div>
                            <Badge variant="outline" className={cn("shrink-0 h-8 px-3 text-[10px] font-black uppercase tracking-widest", getStatusColor(item.status))}>
                              {getStatusLabel(item.status)}
                            </Badge>
                          </div>
                          
                          <div className="mt-6 flex flex-col gap-3">
                            {item.status === 'pending' && (
                              <Button 
                                className="w-full bg-amber-500 text-white hover:bg-amber-600 font-black h-14 text-xl shadow-xl active:scale-95 transition-transform" 
                                onClick={() => handleStatusChange(order.id, item.id, 'preparing')}
                              >
                                INICIAR PREPARO
                              </Button>
                            )}
                            {item.status === 'preparing' && (
                              <Button 
                                className="w-full bg-emerald-500 text-white hover:bg-emerald-600 font-black h-14 text-xl shadow-xl active:scale-95 transition-transform" 
                                onClick={() => handleStatusChange(order.id, item.id, 'ready')}
                              >
                                MARCAR PRONTO
                              </Button>
                            )}
                            {item.status === 'ready' && (
                              <Button 
                                variant="outline"
                                className="w-full border-emerald-500 text-emerald-500 hover:bg-emerald-500 hover:text-white font-black h-14 text-xl active:scale-95 transition-transform" 
                                onClick={() => handleStatusChange(order.id, item.id, 'delivered')}
                              >
                                ENTREGUE
                              </Button>
                            )}
                            {item.status === 'delivered' && (
                              <div className="flex w-full items-center justify-center gap-2 text-emerald-500/50 py-3 border border-dashed border-emerald-500/20 rounded-xl">
                                <CheckCircle2 className="h-6 w-6" />
                                <span className="text-xs font-black uppercase tracking-[0.2em]">ITEM ENTREGUE</span>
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
              <div className="col-span-full flex flex-col items-center justify-center py-40 text-center bg-card/10 rounded-[3rem] border-4 border-dashed border-border/10">
                <div className="h-32 w-32 rounded-full bg-secondary/50 flex items-center justify-center mb-8">
                  <UtensilsCrossed className="h-16 w-16 text-muted-foreground/20" />
                </div>
                <h3 className="text-4xl font-black text-primary/80">Cozinha em Ordem!</h3>
                <p className="text-muted-foreground max-w-sm mx-auto mt-4 text-xl">Aguardando novos pedidos dos garçons.</p>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default function KitchenPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-background"><Loader2 className="animate-spin text-primary h-12 w-12" /></div>}>
      <KitchenContent />
    </Suspense>
  );
}
