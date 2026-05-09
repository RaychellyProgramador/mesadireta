"use client"

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { signInWithEmailAndPassword, signInWithPopup, GoogleAuthProvider, User as FirebaseUser } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { useAuth, useFirestore } from '@/firebase';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Utensils, Mail, Lock, Loader2, ArrowRight, CheckCircle2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { User } from '@/lib/types';
import { cn } from '@/lib/utils';

export default function LoginPage() {
  const router = useRouter();
  const auth = useAuth();
  const db = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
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
    
    setIsSuccess(true);
    
    // Pequeno delay para a animação de sucesso rodar
    setTimeout(() => {
      if (profile.role === 'master' || profile.role === 'admin') {
        router.push('/admin');
      } else if (profile.role === 'kitchen') {
        router.push('/kitchen');
      } else if (profile.role === 'cashier') {
        router.push('/cashier');
      } else {
        router.push('/waiter');
      }
    }, 1200);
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
    <div className={cn(
      "w-full max-w-[420px] transition-all duration-700 ease-in-out",
      isSuccess ? "scale-95 opacity-0 blur-sm" : "animate-in fade-in zoom-in slide-in-from-bottom-8"
    )}>
      {/* Overlay de Sucesso */}
      {isSuccess && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-md animate-in fade-in duration-500">
          <div className="flex flex-col items-center gap-4 animate-bounce">
            <div className="rounded-full bg-primary/20 p-4">
              <CheckCircle2 className="h-12 w-12 text-primary" />
            </div>
            <p className="font-headline text-xl font-bold tracking-tight">Acesso Autorizado</p>
          </div>
        </div>
      )}

      <Card className="glass overflow-hidden border-white/5 shadow-[0_0_50px_-12px_rgba(0,0,0,0.5)]">
        <CardHeader className="space-y-2 pb-8 text-center pt-8">
          <div className="flex justify-center mb-6">
            <div className="group relative">
              <div className="absolute -inset-1 rounded-2xl bg-gradient-to-r from-primary to-accent opacity-75 blur transition duration-1000 group-hover:opacity-100 group-hover:duration-200" />
              <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-card shadow-inner">
                <Utensils className="h-8 w-8 text-primary" />
              </div>
            </div>
          </div>
          <CardTitle className="font-headline text-4xl font-black tracking-tighter bg-gradient-to-r from-primary via-white to-accent bg-clip-text text-transparent drop-shadow-[0_0_15px_rgba(167,139,250,0.6)] animate-pulse">
            MesaDireta
          </CardTitle>
          <CardDescription className="text-muted-foreground/80 font-medium">
            Sistema inteligente para gestão de comandas
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6">
          <form onSubmit={handleEmailLogin} className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="email" className="text-xs uppercase tracking-widest font-bold text-muted-foreground ml-1">
                Identificação
              </Label>
              <div className="relative group">
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-primary" />
                <Input 
                  id="email" 
                  type="email" 
                  placeholder="seu@email.com" 
                  className="pl-10 h-12 bg-white/5 border-white/10 focus:bg-white/10 focus:border-primary/50 transition-all rounded-xl" 
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={loading || isSuccess}
                  required 
                />
              </div>
            </div>
            <div className="grid gap-2">
              <div className="flex items-center justify-between ml-1">
                <Label htmlFor="password" className="text-xs uppercase tracking-widest font-bold text-muted-foreground">
                  Senha
                </Label>
                <button type="button" className="text-[10px] uppercase tracking-tighter text-primary font-black hover:underline">
                  Recuperar
                </button>
              </div>
              <div className="relative group">
                <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-primary" />
                <Input 
                  id="password" 
                  type="password" 
                  className="pl-10 h-12 bg-white/5 border-white/10 focus:bg-white/10 focus:border-primary/50 transition-all rounded-xl" 
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading || isSuccess}
                  required 
                />
              </div>
            </div>
            <Button 
              className="w-full h-12 font-black text-sm uppercase tracking-widest shadow-xl shadow-primary/20 hover:shadow-primary/40 transition-all active:scale-[0.98] rounded-xl mt-2 group" 
              type="submit" 
              disabled={loading || isSuccess}
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : (
                <>
                  Entrar no Sistema
                  <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1" />
                </>
              )}
            </Button>
          </form>
          
          <div className="relative my-2">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-white/10" />
            </div>
            <div className="relative flex justify-center text-[10px] uppercase tracking-[0.2em] font-black text-muted-foreground">
              <span className="bg-[#121214] px-3">Conexão Rápida</span>
            </div>
          </div>
          
          <Button 
            variant="outline" 
            className="w-full h-12 border-white/10 bg-white/5 hover:bg-white/10 rounded-xl transition-all font-bold" 
            onClick={handleGoogleLogin}
            disabled={loading || isSuccess}
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : (
              <>
                <svg className="mr-3 h-5 w-5" viewBox="0 0 24 24">
                  <path
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    fill="#4285F4"
                  />
                  <path
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    fill="#34A853"
                  />
                  <path
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                    fill="#FBBC05"
                  />
                  <path
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    fill="#EA4335"
                  />
                </svg>
                Acessar com Google
              </>
            )}
          </Button>
        </CardContent>
        <CardFooter className="flex flex-col gap-4 pb-8 border-t border-white/5 pt-6 bg-white/[0.02]">
          <p className="text-[10px] text-center text-muted-foreground/60 leading-relaxed max-w-[280px]">
            Ao acessar, você concorda com nossos <span className="text-primary hover:underline cursor-pointer">Termos de Serviço</span> e <span className="text-primary hover:underline cursor-pointer">Política de Privacidade</span>.
          </p>
        </CardFooter>
      </Card>
      
      <div className="mt-8 text-center animate-in fade-in slide-in-from-top-4 duration-1000 delay-500">
        <p className="text-xs text-muted-foreground/40 font-medium tracking-widest uppercase">
          Powered by MesaDireta Intelligent Systems
        </p>
      </div>
    </div>
  );
}
