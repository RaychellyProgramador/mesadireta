"use client"

import { useState, useEffect, Suspense, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Plus, Users, Clock, ArrowRight, Loader2, Lock, LogIn, LogOut, Utensils, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Table, User } from "@/lib/types";
import { useUser, useFirestore, useDoc, useAuth } from '@/firebase';
import { doc } from 'firebase/firestore';
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { useToast } from '@/hooks/use-toast';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

const MOCK_TABLES: Table[] = Array.from({ length: 12 }, (_, i) => ({
  id: `table-${i + 1}`,
  number: i + 1,
  capacity: 4,
  guestsCount: i % 3 === 0 ? 0 : 2 + (i % 3),
  status: i % 3 === 0 ? 'available' : i % 5 === 0 ? 'billing' : 'occupied',
  lastUpdated: Date.now() - (i * 1000 * 60),
  companyId: 'mock-company',
}));

function WaiterContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: loadingAuth } = useUser();
  const auth = useAuth();
  const db = useFirestore();
  const { toast } = useToast();

  const [loginEmail, setLoginEmail] = useState(searchParams.get('email') || '');
  const [loginCode, setLoginCode] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const userDocRef = useMemo(() => {
    if (!db || !user) return null;
    return doc(db, 'users', user.uid);
  }, [db, user?.uid]);
  
  const { data: profile, loading: loadingProfile } = useDoc<User>(userDocRef);

  const handleWaiterLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth) return;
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
    return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin" /></div>;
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
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary">
                <Utensils className="h-10 w-10 text-primary-foreground" />
              </div>
              <DialogTitle className="text-2xl font-black">Área do Garçom</DialogTitle>
              <DialogDescription>Digite seu código para começar.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleWaiterLogin} className="space-y-6 py-4">
              <Input 
                type="password" 
                placeholder="Código de acesso"
                maxLength={6}
                className="text-center text-2xl h-16"
                value={loginCode}
                onChange={e => setLoginCode(e.target.value.replace(/\D/g, ''))}
                required
              />
              <Button type="submit" className="w-full h-14" disabled={isLoggingIn}>
                {isLoggingIn ? <Loader2 className="animate-spin" /> : "ACESSAR SALÃO"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8">
      <header className="mb-8">
        <h1 className="text-3xl font-bold">Salão Principal</h1>
        <p className="text-muted-foreground">Selecione uma mesa.</p>
      </header>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-6">
        {MOCK_TABLES.map(table => (
          <Card key={table.id} className="cursor-pointer hover:border-primary transition-colors" onClick={() => router.push(`/waiter/table/${table.number}`)}>
            <CardHeader className="p-4">
              <div className="flex justify-between items-center">
                <span className="text-xl font-bold">#{table.number}</span>
                <Badge variant={table.status === 'available' ? 'outline' : 'default'}>{table.status}</Badge>
              </div>
            </CardHeader>
            <CardContent className="p-4 pt-0">
              <span className="text-xs text-muted-foreground">{table.guestsCount} pessoas</span>
            </CardContent>
          </Card>
        ))}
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
