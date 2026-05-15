"use client"

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { signInWithEmailAndPassword, User as FirebaseUser } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { useAuth, useFirestore } from '@/firebase';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Utensils, Mail, Lock, Loader2, Sparkles } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { User } from '@/lib/types';
import Link from 'next/link';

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

  if (!isMounted) return null;

  return (
    <div className="relative w-full max-w-md">
      {/* Branding Section */}
      <div className="mb-10 flex flex-col items-center gap-4 text-center animate-in slide-in-from-top-8 duration-700 fill-mode-both">
        <div className="relative group">
          <div className="absolute -inset-4 bg-primary/20 rounded-[2.5rem] blur-xl opacity-50 group-hover:opacity-100 transition-opacity duration-500 animate-pulse" />
          <div className="relative flex h-20 w-20 items-center justify-center rounded-[2rem] bg-primary shadow-2xl shadow-primary/40 rotate-3 transition-transform group-hover:rotate-0 duration-500">
            <Utensils className="h-10 w-10 text-primary-foreground -rotate-3 group-hover:rotate-0 transition-transform" />
          </div>
          <div className="absolute -top-2 -right-2 h-8 w-8 bg-accent rounded-2xl flex items-center justify-center shadow-lg animate-bounce">
            <Sparkles className="h-4 w-4 text-accent-foreground" />
          </div>
        </div>
        
        <div className="space-y-1">
          <h1 className="font-headline text-5xl font-black tracking-tighter text-foreground uppercase italic">
            Mesa<span className="text-primary not-italic">Direta</span>
          </h1>
          <p className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground opacity-60">
            Smart Restaurant Intelligence
          </p>
        </div>
      </div>

      {/* Login Card */}
      <div className="relative overflow-hidden rounded-[2.5rem] border border-white/10 bg-card/40 p-8 shadow-2xl backdrop-blur-3xl animate-in fade-in slide-in-from-bottom-8 duration-1000 delay-200 fill-mode-both">
        <div className="absolute top-0 right-0 -mr-16 -mt-16 h-32 w-32 bg-primary/20 rounded-full blur-3xl opacity-50" />
        <div className="absolute bottom-0 left-0 -ml-16 -mb-16 h-32 w-32 bg-accent/20 rounded-full blur-3xl opacity-50" />

        <form onSubmit={handleEmailLogin} className="relative z-10 flex flex-col gap-6">
          <div className="flex flex-col gap-2 animate-in fade-in slide-in-from-left-4 duration-500 delay-500 fill-mode-both">
            <Label htmlFor="email" className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Usuário / E-mail</Label>
            <div className="relative group">
              <Mail className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" />
              <Input 
                id="email" 
                type="email" 
                placeholder="nome@empresa.com" 
                className="h-14 rounded-2xl border-white/5 bg-background/50 pl-12 text-base font-medium shadow-inner transition-all focus:border-primary/50 focus:ring-4 focus:ring-primary/10" 
                value={email} 
                onChange={(e) => setEmail(e.target.value)} 
                required 
              />
            </div>
          </div>

          <div className="flex flex-col gap-2 animate-in fade-in slide-in-from-left-4 duration-500 delay-600 fill-mode-both">
            <div className="flex items-center justify-between ml-1">
              <Label htmlFor="password" className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Senha de Acesso</Label>
              <Button variant="link" className="h-auto p-0 text-[10px] font-black uppercase tracking-widest text-primary/60 hover:text-primary transition-colors" type="button">Recuperar</Button>
            </div>
            <div className="relative group">
              <Lock className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" />
              <Input 
                id="password" 
                type="password" 
                placeholder="••••••••"
                className="h-14 rounded-2xl border-white/5 bg-background/50 pl-12 text-base font-medium shadow-inner transition-all focus:border-primary/50 focus:ring-4 focus:ring-primary/10" 
                value={password} 
                onChange={(e) => setPassword(e.target.value)} 
                required 
              />
            </div>
          </div>

          <Button 
            className="mt-2 h-16 w-full rounded-2xl bg-primary text-primary-foreground font-black uppercase tracking-[0.2em] text-xs shadow-xl shadow-primary/20 transition-all hover:scale-[1.02] active:scale-95 animate-in fade-in slide-in-from-bottom-4 duration-500 delay-700 fill-mode-both" 
            type="submit" 
            disabled={loading}
          >
            {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Entrar no Sistema'}
          </Button>
        </form>

        <div className="mt-10 text-center relative z-10 animate-in fade-in duration-1000 delay-800 fill-mode-both">
          <div className="p-6 rounded-[2rem] bg-primary/5 border-2 border-dashed border-primary/20 space-y-3 transition-all hover:bg-primary/10 hover:border-primary/40 group/cta">
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground/60">
              Ainda não possui uma licença?
            </p>
            <Link 
              href="/register" 
              className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-primary px-6 text-[10px] font-black uppercase tracking-[0.3em] text-primary-foreground shadow-xl shadow-primary/20 transition-all hover:scale-105 active:scale-95"
            >
              Cadastrar Minha Empresa
            </Link>
          </div>
        </div>
      </div>

      <p className="mt-8 text-center text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground/60 animate-in fade-in duration-1000 delay-1000 fill-mode-both">
        Precisa de ajuda? <Button variant="link" className="h-auto p-0 text-[10px] font-black uppercase text-primary/80 hover:text-primary">Suporte MesaDireta</Button>
      </p>

      <style jsx global>{`
        @keyframes blob {
          0% { transform: translate(0px, 0px) scale(1); }
          33% { transform: translate(30px, -50px) scale(1.1); }
          66% { transform: translate(-20px, 20px) scale(0.9); }
          100% { transform: translate(0px, 0px) scale(1); }
        }
        .animate-blob {
          animation: blob 7s infinite;
        }
        .animation-delay-2000 {
          animation-delay: 2s;
        }
        .animation-delay-4000 {
          animation-delay: 4s;
        }
      `}</style>
    </div>
  );
}
