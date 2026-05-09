
"use client"

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Navbar from "@/components/layout/Navbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Plus, Users, Clock, ArrowRight, Loader2, Lock, LogIn, LogOut, Utensils } from "lucide-react";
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
import { Label } from "@/components/ui/label";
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
  const [loginName, setLoginName] = useState(searchParams.get('name') || '');
  const [loginCode, setLoginCode] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [tables] = useState<Table[]>(MOCK_TABLES);

  const userDocRef = db && user ? doc(db, 'users', user.uid) : null;
  const { data: profile, loading: loadingProfile } = useDoc<User>(userDocRef);

  useEffect(() => {
    if (!loadingProfile && profile && profile.role === 'master') {
      router.push('/admin');
    }
  }, [profile, loadingProfile, router]);

  const handleWaiterLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth) return;

    setIsLoggingIn(true);
    try {
      await signInWithEmailAndPassword(auth, loginEmail, loginCode);
      toast({ title: "Acesso Liberado", description: "Painel de atendimento iniciado com sucesso." });
      setLoginCode('');
    } catch (error: any) {
      toast({ 
        variant: "destructive", 
        title: "Código Inválido", 
        description: "O código de acesso informado está incorreto." 
      });
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    if (auth) {
      await signOut(auth);
      toast({ title: "Sessão Encerrada", description: "Até logo!" });
    }
  };

  if (loadingAuth || loadingProfile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Se não estiver logado, exibe a janela de entrada por código
  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Dialog open={true}>
          <DialogContent className="sm:max-w-[400px] border-primary/20 bg-card/95 backdrop-blur-xl" onPointerDownOutside={(e) => e.preventDefault()}>
            <DialogHeader className="text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary shadow-lg shadow-primary/20">
                <Utensils className="h-10 w-10 text-primary-foreground" />
              </div>
              <DialogTitle className="text-2xl font-black">Área do Garçom</DialogTitle>
              <DialogDescription>
                Olá, {loginName || 'Colaborador'}. Digite seu código para iniciar o atendimento.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleWaiterLogin} className="space-y-6 py-4">
              <div className="space-y-2">
                <Label htmlFor="code" className="text-xs uppercase tracking-[0.2em] opacity-70 font-bold text-center block">
                  Código de Acesso
                </Label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-primary/50" />
                  <Input 
                    id="code"
                    type="password" 
                    placeholder="••••••"
                    maxLength={6}
                    autoFocus
                    className="pl-12 h-16 text-center font-mono text-3xl tracking-[0.5em] bg-background/50 border-2 border-primary/20 focus:border-primary transition-all"
                    value={loginCode}
                    onChange={e => setLoginCode(e.target.value.replace(/\D/g, ''))}
                    required
                  />
                </div>
              </div>
              <Button type="submit" className="w-full h-14 text-xl font-black gap-3 shadow-xl shadow-primary/20 active:scale-95 transition-transform" disabled={isLoggingIn}>
                {isLoggingIn ? <Loader2 className="h-6 w-6 animate-spin" /> : <LogIn className="h-6 w-6" />}
                ENTRAR NO SALÃO
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  const getStatusColor = (status: Table['status']) => {
    switch (status) {
      case 'available': return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50';
      case 'occupied': return 'bg-primary/20 text-primary border-primary/50';
      case 'billing': return 'bg-amber-500/20 text-amber-400 border-amber-500/50';
      case 'cleaning': return 'bg-blue-500/20 text-blue-400 border-blue-500/50';
    }
  };

  const getStatusText = (status: Table['status']) => {
    switch (status) {
      case 'available': return 'Livre';
      case 'occupied': return 'Ocupada';
      case 'billing': return 'Conta';
      case 'cleaning': return 'Limpeza';
    }
  };

  return (
    <div className="min-h-screen bg-background pb-24 md:pt-20">
      <Navbar />
      <main className="container mx-auto p-4">
        <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-headline text-3xl font-bold">Salão Principal</h1>
            <p className="text-muted-foreground">Selecione uma mesa para iniciar o atendimento.</p>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" className="text-destructive hover:bg-destructive/10" onClick={handleLogout}>
              <LogOut className="mr-2 h-4 w-4" /> Sair
            </Button>
            <Button variant="outline" className="border-primary/50 text-primary hover:bg-primary/10">
              <Plus className="mr-2 h-4 w-4" /> Abrir Reserva
            </Button>
          </div>
        </header>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {tables.map((table) => (
            <Card 
              key={table.id}
              className={cn(
                "group relative overflow-hidden transition-all hover:scale-[1.02] cursor-pointer",
                table.status === 'available' ? "border-dashed opacity-80" : "border-solid shadow-md"
              )}
              onClick={() => router.push(`/waiter/table/${table.number}`)}
            >
              <CardHeader className="p-4 pb-2">
                <div className="flex items-center justify-between">
                  <span className="font-headline text-2xl font-bold">#{table.number}</span>
                  <Badge variant="outline" className={cn("px-2 py-0", getStatusColor(table.status))}>
                    {getStatusText(table.status)}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                <div className="mt-4 flex flex-col gap-2">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Users className="h-3 w-3" />
                    <span>{table.guestsCount}/{table.capacity} pessoas</span>
                  </div>
                  {table.status !== 'available' && (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Clock className="h-3 w-3" />
                      <span>Ativa há 45min</span>
                    </div>
                  )}
                </div>
                
                {table.status === 'available' ? (
                  <Button size="sm" className="mt-4 w-full bg-secondary text-secondary-foreground group-hover:bg-primary group-hover:text-primary-foreground">
                    Abrir Mesa
                  </Button>
                ) : (
                  <Button size="sm" variant="ghost" className="mt-4 w-full group-hover:bg-primary/10 group-hover:text-primary">
                    Ver Pedidos <ArrowRight className="ml-2 h-3 w-3" />
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      </main>
    </div>
  );
}

export default function WaiterPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-background"><Loader2 className="animate-spin text-primary h-12 w-12" /></div>}>
      <WaiterContent />
    </Suspense>
  );
}
