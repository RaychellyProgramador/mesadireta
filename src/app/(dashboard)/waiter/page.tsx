
"use client"

import { useState, useEffect, Suspense, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  Loader2, 
  Utensils, 
  Table as TableIcon,
  AlertTriangle,
  RefreshCw,
  User as UserIcon,
  Coins,
  TrendingUp
} from "lucide-react";
import { Table, User as AppUser, Notification, Company, Order } from "@/lib/types";
import { useUser, useDoc, useFirestore, useAuth, useCollection, useMemoFirebase } from '@/firebase';
import { doc, collection, query, where, orderBy } from 'firebase/firestore';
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

const fmt = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function WaiterContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: loadingAuth } = useUser();
  const auth = useAuth();
  const db = useFirestore();
  const { toast } = useToast();

  const [loginEmail] = useState(searchParams.get('email') || '');
  const [loginName] = useState(searchParams.get('name') || '');
  const [loginCode, setLoginCode] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const userDocRef = useMemo(() => {
    if (!db || !user) return null;
    return doc(db, 'users', user.uid);
  }, [db, user?.uid]);
  
  const { data: profile, loading: loadingProfile } = useDoc<AppUser>(userDocRef);

  // Busca dados da empresa para saber a quantidade máxima de mesas permitida
  const companyRef = useMemo(() => db && profile?.companyId ? doc(db, 'companies', profile.companyId) : null, [db, profile?.companyId]);
  const { data: company, loading: loadingCompany } = useDoc<Company>(companyRef);

  const tablesQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(
      collection(db, 'tables'), 
      where('companyId', '==', profile.companyId)
    );
  }, [db, profile?.companyId]);

  const { data: allTables, loading: loadingTables } = useCollection<Table>(tablesQuery);

  // Consulta de gorjetas em tempo real para o garçom logado
  // Filtramos apenas por companyId e waiterId para garantir que o onSnapshot pegue tudo
  // A filtragem por data fazemos no cliente para evitar erros de índice composto
  const tipsQuery = useMemoFirebase(() => {
    if (!db || !user?.uid || !profile?.companyId) return null;
    return query(
      collection(db, 'orders'),
      where('companyId', '==', profile.companyId),
      where('waiterId', '==', user.uid),
      where('status', '==', 'closed')
    );
  }, [db, user?.uid, profile?.companyId]);

  const { data: myClosedOrders } = useCollection<Order>(tipsQuery);

  const totalTipsToday = useMemo(() => {
    if (!myClosedOrders) return 0;
    const startOfDay = new Date(); 
    startOfDay.setHours(0,0,0,0);
    const startTs = startOfDay.getTime();
    
    return myClosedOrders
      .filter(o => (o.closedAt || 0) >= startTs)
      .reduce((acc, o) => acc + (o.serviceChargePaid || 0), 0);
  }, [myClosedOrders]);

  // Filtra as mesas para exibir apenas a quantidade configurada no admin e remove duplicatas
  const tables = useMemo(() => {
    if (!allTables) return [];
    const maxTables = company?.settings?.maxTables || 999;
    
    // Mapa para garantir que cada número de mesa apareça apenas uma vez (desduplicação)
    const uniqueTablesMap = new Map<number, Table>();
    
    allTables.forEach(t => {
      if (t.number <= maxTables) {
        const existing = uniqueTablesMap.get(t.number);
        // Prioriza manter no mapa a mesa que não está disponível (ocupada ou conta) caso haja duplicatas no DB
        if (!existing || (existing.status === 'available' && t.status !== 'available')) {
          uniqueTablesMap.set(t.number, t);
        }
      }
    });

    return Array.from(uniqueTablesMap.values())
      .sort((a, b) => a.number - b.number);
  }, [allTables, company?.settings?.maxTables]);

  const waiterNotifsQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(
      collection(db, 'notifications'),
      where('companyId', '==', profile.companyId),
      where('targetRole', '==', 'waiter'),
      where('targetUserId', '==', user?.uid ?? ''),
      where('read', '==', false),
      orderBy('createdAt', 'desc')
    );
  }, [db, profile?.companyId, user?.uid]);
  const { data: waiterNotifs } = useCollection<Notification>(waiterNotifsQuery);

  const handleWaiterLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth || !loginEmail) return;
    setIsLoggingIn(true);
    try {
      await signInWithEmailAndPassword(auth, loginEmail, loginCode);
    } catch (error) {
      toast({ variant: "destructive", title: "Código Inválido" });
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleRefresh = () => {
    router.refresh();
    toast({ title: "Atualizando dados...", duration: 1000 });
  };

  if (loadingAuth || loadingProfile || (user && (loadingTables || loadingCompany))) {
    return (
      <div className="flex h-[70vh] flex-col items-center justify-center gap-4">
        <Loader2 className="animate-spin text-primary h-10 w-10" />
        <p className="text-sm font-bold text-muted-foreground animate-pulse">CARREGANDO MAPA DE MESAS...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Dialog open={true}>
          <DialogContent className="sm:max-w-[400px]">
            <DialogHeader className="text-center relative">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary shadow-lg shadow-primary/20"><Utensils className="h-10 w-10 text-primary-foreground" /></div>
              <DialogTitle className="text-2xl font-bold">Área do Garçom</DialogTitle>
              <DialogDescription>Olá {loginName || 'integrante'}, digite seu código.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleWaiterLogin} className="space-y-6 py-4">
              <Input type="password" placeholder="Código de acesso" maxLength={6} className="text-center text-2xl h-16 font-mono tracking-widest" value={loginCode} onChange={e => setLoginCode(e.target.value.replace(/\D/g, ''))} required />
              <Button type="submit" className="w-full h-14 font-bold text-lg rounded-xl" disabled={isLoggingIn}>{isLoggingIn ? <Loader2 className="animate-spin" /> : "ACESSAR"}</Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  if (!profile?.companyId) {
    return (
      <div className="flex h-[70vh] flex-col items-center justify-center text-center p-6 gap-4">
        <AlertTriangle className="h-16 w-16 text-amber-500 opacity-50" />
        <h2 className="text-xl font-black uppercase">Vínculo não encontrado</h2>
        <p className="text-sm text-muted-foreground max-w-xs">Seu usuário ainda não está vinculado a nenhuma empresa. Contate o suporte ou seu administrador.</p>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 lg:p-8 space-y-6">
      <header className="flex flex-col md:flex-row md:items-end md:justify-between border-b pb-6 gap-4">
        <div>
          <h1 className="text-2xl font-bold md:text-3xl text-primary uppercase font-headline">Salão Principal</h1>
          <p className="text-sm text-muted-foreground">Monitore a ocupação das mesas em tempo real.</p>
        </div>
        
        {/* Rendimentos Diários Atualizados Automaticamente */}
        <Card className="rounded-2xl bg-emerald-500/10 border-emerald-500/20 px-6 py-3 flex items-center gap-4 shadow-lg shadow-emerald-500/5 transition-all hover:scale-105">
           <div className="h-10 w-10 rounded-full bg-emerald-500 flex items-center justify-center text-white shadow-lg">
             <Coins className="h-5 w-5" />
           </div>
           <div>
             <p className="text-[10px] font-black uppercase text-emerald-600 tracking-widest">Gorjetas Hoje</p>
             <p className="text-xl font-black text-emerald-700 leading-none">{fmt(totalTipsToday)}</p>
           </div>
        </Card>
      </header>

      {tables?.length === 0 ? (
        <div className="flex h-[50vh] flex-col items-center justify-center text-center p-6 gap-4 border-2 border-dashed rounded-3xl bg-muted/5">
          <TableIcon className="h-16 w-16 text-muted-foreground opacity-20" />
          <h2 className="text-lg font-black uppercase">Nenhuma mesa encontrada</h2>
          <p className="text-sm text-muted-foreground max-w-xs">Peça ao administrador para gerar as mesas nas configurações da empresa.</p>
          <Button variant="outline" className="mt-2 rounded-xl" onClick={handleRefresh}>
            <RefreshCw className="h-4 w-4 mr-2" /> Atualizar
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-3">
          {tables?.map(table => (
            <Card
              key={table.id}
              className={cn(
                "relative cursor-pointer rounded-[2rem] transition-all duration-300 active:scale-95 border-2 min-h-[120px] flex flex-col items-center justify-center shadow-md", 
                table.status === 'available' ? "border-border/50 hover:border-primary/50 bg-card/60" : 
                table.status === 'billing' ? "border-amber-500/50 bg-amber-500/10" : "border-primary/40 bg-primary/5"
              )}
              onClick={() => router.push(`/waiter/table/${table.number}`)}
            >
              <CardContent className="flex flex-col items-center justify-center gap-2 p-4 text-center">
                <span className="text-3xl font-black font-headline tracking-tighter">#{table.number}</span>
                <div className="space-y-1">
                  <Badge 
                    variant={table.status === 'available' ? 'outline' : 'default'} 
                    className={cn(
                      "text-[9px] px-2 py-0.5 uppercase font-black tracking-widest",
                      table.status === 'available' ? "border-muted-foreground/30 text-muted-foreground" : 
                      table.status === 'billing' ? "bg-amber-500 text-white" : "bg-primary text-primary-foreground"
                    )}
                  >
                    {table.status === 'available' ? 'Livre' : table.status === 'billing' ? 'Conta' : 'Ocupada'}
                  </Badge>
                  {table.status !== 'available' && (
                    <div className="flex flex-col items-center gap-0.5 mt-1">
                      <p className="text-[9px] font-bold text-muted-foreground uppercase flex items-center gap-1">
                        <UserIcon className="h-2.5 w-2.5" /> {table.waiterName || 'Sem garçom'}
                      </p>
                      <p className="text-[9px] font-bold text-primary/80 uppercase">{table.guestsCount} Pessoas</p>
                    </div>
                  )}
                </div>
              </CardContent>
              {waiterNotifs?.some(n => n.tableNumber === table.number) && (
                <span className="absolute -top-1 -right-1 flex h-5 w-5 rounded-full bg-emerald-500 border-4 border-background animate-pulse shadow-lg" />
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export default function WaiterPage() {
  return <Suspense fallback={<div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>}><WaiterContent /></Suspense>;
}
