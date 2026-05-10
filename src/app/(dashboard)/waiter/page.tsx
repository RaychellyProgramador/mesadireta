
"use client"

import { useState, useEffect, Suspense, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  Loader2, 
  Utensils, 
  Table as TableIcon,
  AlertTriangle,
  RefreshCw
} from "lucide-react";
import { Table, User as AppUser, Notification } from "@/lib/types";
import { useUser, useDoc, useFirestore, useAuth, useCollection, useMemoFirebase } from '@/firebase';
import { doc, collection, query, where } from 'firebase/firestore';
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

  // Consulta simplificada para evitar erros de índice ausente e garantir exibição
  const tablesQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(
      collection(db, 'tables'), 
      where('companyId', '==', profile.companyId)
    );
  }, [db, profile?.companyId]);

  const { data: allTables, loading: loadingTables } = useCollection<Table>(tablesQuery);

  // Ordenação manual no cliente para garantir funcionamento imediato
  const tables = useMemo(() => {
    if (!allTables) return [];
    return [...allTables].sort((a, b) => a.number - b.number);
  }, [allTables]);

  // Notificações de itens prontos para o garçom
  const waiterNotifsQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(
      collection(db, 'notifications'),
      where('companyId', '==', profile.companyId),
      where('targetRole', '==', 'waiter'),
      where('targetUserId', '==', user?.uid ?? ''),
      where('read', '==', false)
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

  if (loadingAuth || loadingProfile || (user && loadingTables)) {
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
    <div className="p-4 md:p-6 lg:p-8">
      <header className="mb-6 md:mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b pb-6">
        <div>
          <h1 className="text-2xl font-bold md:text-3xl text-primary uppercase font-headline">Salão Principal</h1>
          <p className="text-sm text-muted-foreground">Selecione uma mesa para atender ou abrir comanda.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="h-10 px-4 font-bold bg-muted/20" onClick={handleRefresh}>
            <RefreshCw className="h-4 w-4 mr-2" /> {tables?.length || 0} Mesas
          </Button>
        </div>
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
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8">
          {tables?.map(table => (
            <Card
              key={table.id}
              className={cn(
                "relative cursor-pointer rounded-2xl transition-all duration-200 active:scale-95 border-2 h-24 md:h-28 flex flex-col items-center justify-center shadow-sm", 
                table.status === 'available' ? "border-border/50 hover:border-primary/50 bg-card" : "border-primary/30 bg-primary/5"
              )}
              onClick={() => router.push(`/waiter/table/${table.number}`)}
            >
              <CardContent className="flex flex-col items-center justify-center gap-1 p-0">
                <span className="text-xl font-black md:text-2xl">#{table.number}</span>
                <Badge 
                  variant={table.status === 'available' ? 'outline' : 'default'} 
                  className={cn(
                    "text-[9px] px-1.5 py-0 uppercase font-black",
                    table.status === 'available' ? "border-muted-foreground/30 text-muted-foreground" : "bg-primary text-primary-foreground"
                  )}
                >
                  {table.status === 'available' ? 'Livre' : table.status === 'billing' ? 'Conta' : 'Ocupada'}
                </Badge>
                {table.guestsCount > 0 && <span className="text-[10px] font-bold text-muted-foreground">{table.guestsCount}p</span>}
              </CardContent>
              {waiterNotifs?.some(n => n.tableNumber === table.number) && (
                <span className="absolute -top-1 -right-1 flex h-4 w-4 rounded-full bg-emerald-500 border-4 border-background animate-pulse" />
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export default function WaiterPage() {
  return <Suspense fallback={<div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin" /></div>}><WaiterContent /></Suspense>;
}
