"use client"

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { signInWithEmailAndPassword, signInWithPopup, GoogleAuthProvider, User as FirebaseUser } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { useAuth, useFirestore } from '@/firebase';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Utensils, Mail, Lock, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { User } from '@/lib/types';

export default function LoginPage() {
  const router = useRouter();
  const auth = useAuth();
  const db = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const ensureUserProfile = async (firebaseUser: FirebaseUser) => {
    if (!db) return null;
    const userRef = doc(db, 'users', firebaseUser.uid);
    try {
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) {
        const newUser: User = {
          id: firebaseUser.uid,
          name: firebaseUser.displayName || 'Novo Usuário',
          email: firebaseUser.email || '',
          role: 'waiter',
          companyId: null,
          active: true,
          createdAt: Date.now(),
        };
        await setDoc(userRef, newUser);
        return newUser;
      }
      return { ...userSnap.data(), id: userSnap.id } as User;
    } catch (e) {
      return null;
    }
  };

  const redirectByRole = (profile: User | null) => {
    if (!profile) return;
    if (profile.role === 'master' || profile.role === 'admin') {
      router.push('/admin');
    } else if (profile.role === 'kitchen') {
      router.push('/kitchen');
    } else if (profile.role === 'cashier') {
      router.push('/cashier');
    } else {
      router.push('/waiter');
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth || !db) return;
    setLoading(true);
    try {
      const result = await signInWithEmailAndPassword(auth, email, password);
      const profile = await ensureUserProfile(result.user);
      redirectByRole(profile);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Erro ao entrar",
        description: "E-mail ou senha inválidos.",
      });
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (!auth || !db) return;
    const provider = new GoogleAuthProvider();
    setLoading(true);
    try {
      const result = await signInWithPopup(auth, provider);
      const profile = await ensureUserProfile(result.user);
      redirectByRole(profile);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Erro no Login Social",
        description: "Não foi possível autenticar com o Google.",
      });
      setLoading(false);
    }
  };

  if (!isMounted) return null;

  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-background px-4 py-12">
      <div className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-primary/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-accent/10 blur-3xl" />
      <div className="relative z-10 w-full max-w-sm">
        <div className="mb-10 flex flex-col items-center gap-3 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary shadow-lg shadow-primary/30">
            <Utensils className="h-8 w-8 text-primary-foreground" />
          </div>
          <h1 className="font-headline text-3xl font-bold tracking-tight">MesaDireta</h1>
          <p className="text-sm text-muted-foreground">Entre para acessar seu painel</p>
        </div>
        <div className="rounded-2xl border border-border/50 bg-card/60 p-6 shadow-2xl backdrop-blur-xl">
          <form onSubmit={handleEmailLogin} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="email" className="text-sm font-medium">E-mail</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input id="email" type="email" placeholder="nome@empresa.com" className="h-12 rounded-xl pl-10 text-sm" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password" className="text-sm font-medium">Senha</Label>
                <Button variant="link" className="h-auto p-0 text-xs text-primary" type="button">Esqueceu a senha?</Button>
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input id="password" type="password" className="h-12 rounded-xl pl-10 text-sm" value={password} onChange={(e) => setPassword(e.target.value)} required />
              </div>
            </div>
            <Button className="mt-2 h-12 w-full rounded-xl font-bold shadow-lg shadow-primary/20" type="submit" disabled={loading}>
              {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : 'Entrar'}
            </Button>
          </form>
          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-border" />
            <span className="text-xs uppercase text-muted-foreground">ou</span>
            <div className="h-px flex-1 bg-border" />
          </div>
          <Button variant="outline" className="h-12 w-full rounded-xl border-border/50 font-medium hover:bg-secondary/50" onClick={handleGoogleLogin} disabled={loading}>
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : (
              <><svg className="mr-2 h-4 w-4" viewBox="0 0 24 24"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>Continuar com Google</>
            )}
          </Button>
        </div>
        <p className="mt-6 text-center text-xs text-muted-foreground">Dúvidas? <Button variant="link" className="h-auto p-0 text-xs font-semibold text-primary">Contate o Suporte</Button></p>
      </div>
    </div>
  );
}
