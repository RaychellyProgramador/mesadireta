
"use client"

import { useState, useEffect, Suspense, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, Utensils, X, Users } from "lucide-react";
import { Table, User as AppUser } from "@/lib/types";
import { useUser, useFirestore, useDoc, useAuth } from '@/firebase';
import { doc } from 'firebase/firestore';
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

  const [loginEmail, setLoginEmail] = useState(searchParams.get('email') || '');
  const [loginName, setLoginName] = useState(searchParams.get('name') || '');
  const [loginCode, setLoginCode] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [tables, setTables] = useState<Table[]>([]);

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
    return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;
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
      <header className="mb-8">
        <h1 className="text-3xl font-black text-primary">Salão Principal</h1>
        <p className="text-muted-foreground">Toque em uma mesa para abrir o atendimento.</p>
      </header>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-6">
        {tables.map(table => (
          <Card 
            key={table.id} 
            className={cn(
              "cursor-pointer hover:border-primary transition-all active:scale-95 border-2",
              table.status === 'occupied' && "border-primary/50 bg-primary/5",
              table.status === 'billing' && "border-accent/50 bg-accent/5"
            )} 
            onClick={() => router.push(`/waiter/table/${table.number}`)}
          >
            <CardHeader className="p-4 pb-2 flex flex-row justify-between items-start">
              <span className="text-2xl font-black tracking-tighter">#{table.number}</span>
              <Badge 
                variant={table.status === 'available' ? 'outline' : 'default'}
                className={cn(
                  table.status === 'billing' && "bg-accent text-accent-foreground"
                )}
              >
                {table.status === 'available' ? 'Livre' : table.status === 'occupied' ? 'Ocupada' : 'Conta'}
              </Badge>
            </CardHeader>
            <CardContent className="p-4 pt-0 flex items-center gap-1.5 text-muted-foreground">
              <Users className="h-3 w-3" />
              <span className="text-xs font-bold">{table.guestsCount || 0} pessoas</span>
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
