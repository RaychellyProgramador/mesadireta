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
  CheckCircle2
} from "lucide-react";
import { Table, User as AppUser, Order, OrderItem, Notification } from "@/lib/types";
import { useUser, useDoc, useFirestore, useAuth, useCollection, useMemoFirebase } from '@/firebase';
import { doc, collection, query, where, updateDoc, orderBy } from 'firebase/firestore';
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

  const [loginEmail] = useState(searchParams.get('email') || '');
  const [loginName] = useState(searchParams.get('name') || '');
  const [loginCode, setLoginCode] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const userDocRef = useMemo(() => {
    if (!db || !user) return null;
    return doc(db, 'users', user.uid);
  }, [db, user?.uid]);
  
  const { data: profile, loading: loadingProfile } = useDoc<AppUser>(userDocRef);

  const tablesQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(collection(db, 'tables'), where('companyId', '==', profile.companyId), orderBy('number', 'asc'));
  }, [db, profile?.companyId]);

  const { data: tables, loading: loadingTables } = useCollection<Table>(tablesQuery);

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

  if (loadingAuth || loadingProfile) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;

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

  return (
    <div className="p-4 md:p-6 lg:p-8">
      <header className="mb-6 md:mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold md:text-3xl text-primary uppercase">Salão Principal</h1>
          <p className="text-sm text-muted-foreground">Selecione uma mesa para atender.</p>
        </div>
      </header>

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8">
        {tables?.map(table => (
          <Card
            key={table.id}
            className={cn("relative cursor-pointer rounded-2xl transition-all duration-200 active:scale-95 border-2", table.status === 'available' ? "border-border/50 hover:border-primary/50" : "border-primary/30 bg-primary/5")}
            onClick={() => router.push(`/waiter/table/${table.number}`)}
          >
            <CardContent className="flex flex-col items-center justify-center gap-1 p-3 md:p-4">
              <span className="text-lg font-black md:text-xl">#{table.number}</span>
              <Badge variant={table.status === 'available' ? 'outline' : 'default'} className="text-[10px] px-1.5 py-0">
                {table.status === 'available' ? 'Livre' : table.status === 'billing' ? 'Conta' : 'Ocupada'}
              </Badge>
              <span className="text-[10px] text-muted-foreground">{table.guestsCount}p</span>
            </CardContent>
            {waiterNotifs?.some(n => n.tableNumber === table.number) && (
              <span className="absolute -top-1 -right-1 flex h-3 w-3 rounded-full bg-emerald-500 animate-pulse" />
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}

export default function WaiterPage() {
  return <Suspense fallback={<div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin" /></div>}><WaiterContent /></Suspense>;
}
