
"use client"

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { doc, setDoc, addDoc, collection } from 'firebase/firestore';
import { useAuth, useFirestore } from '@/firebase';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Utensils, Mail, Lock, Loader2, Sparkles, Building2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { User, Company } from '@/lib/types';
import Link from 'next/link';

export default function RegisterPage() {
  const router = useRouter();
  const auth = useAuth();
  const db = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth || !db) return;

    if (password.length !== 6) {
      toast({
        variant: "destructive",
        title: "Senha inválida",
        description: "A senha de acesso deve ter exatamente 6 dígitos numéricos.",
      });
      return;
    }

    setLoading(true);
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const newUserUid = userCredential.user.uid;

      const slug = companyName
        .toLowerCase()
        .trim()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^\w\s-]/g, '')
        .replace(/[\s_-]+/g, '-')
        .replace(/^-+|-+$/g, '');

      const trialDays = 7;
      const expiresAt = Date.now() + (trialDays * 24 * 60 * 60 * 1000);

      const companyData: Omit<Company, 'id'> = {
        name: companyName,
        email: email,
        slug: slug,
        ownerId: newUserUid,
        accessCode: password,
        plan: 'basic',
        billingCycle: 'monthly',
        active: true,
        createdAt: Date.now(),
        expiresAt: expiresAt,
        settings: {
          currency: 'BRL',
          maxTables: 20,
          serviceCharge: 10,
          paymentMethods: { pix: true, card: true, cash: true }
        }
      };

      const companyRef = await addDoc(collection(db, 'companies'), companyData);

      const userData: User = {
        id: newUserUid,
        name: companyName + " Admin",
        email: email,
        role: 'admin',
        companyId: companyRef.id,
        accessCode: password,
        active: true,
        createdAt: Date.now(),
      };

      await setDoc(doc(db, 'users', newUserUid), userData);

      toast({
        title: "Cadastro Realizado!",
        description: "Bem-vindo ao MesaDireta. Você tem 7 dias de teste grátis.",
      });

      router.push('/admin');
    } catch (error: any) {
      console.error(error);
      let description = "Não foi possível realizar o cadastro.";
      if (error.code === 'auth/email-already-in-use') {
        description = "Este e-mail já está em uso.";
      }
      toast({
        variant: "destructive",
        title: "Erro no cadastro",
        description,
      });
    } finally {
      setLoading(false);
    }
  };

  if (!isMounted) return null;

  return (
    <div className="relative w-full max-w-md">
      <div className="mb-10 flex flex-col items-center gap-4 text-center animate-in slide-in-from-top-8 duration-700">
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

      <div className="relative overflow-hidden rounded-[2.5rem] border border-white/10 bg-card/40 p-8 shadow-2xl backdrop-blur-3xl animate-in fade-in slide-in-from-bottom-8 duration-1000 fill-mode-both">
        <div className="absolute top-0 right-0 -mr-16 -mt-16 h-32 w-32 bg-primary/20 rounded-full blur-3xl opacity-50" />
        <div className="absolute bottom-0 left-0 -ml-16 -mb-16 h-32 w-32 bg-accent/20 rounded-full blur-3xl opacity-50" />

        <form onSubmit={handleRegister} className="relative z-10 flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Nome da Empresa</Label>
            <div className="relative group">
              <Building2 className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" />
              <Input 
                placeholder="Ex: Pizzaria do Chef" 
                className="h-14 rounded-2xl border-white/5 bg-background/50 pl-12 text-base font-medium shadow-inner transition-all focus:border-primary/50" 
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                required 
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">E-mail do Proprietário</Label>
            <div className="relative group">
              <Mail className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" />
              <Input 
                type="email" 
                placeholder="adm@empresa.com" 
                className="h-14 rounded-2xl border-white/5 bg-background/50 pl-12 text-base font-medium shadow-inner transition-all focus:border-primary/50" 
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required 
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Senha de Acesso (6 dígitos)</Label>
            <div className="relative group">
              <Lock className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" />
              <Input 
                type="password" 
                maxLength={6}
                placeholder="••••••" 
                className="h-14 rounded-2xl border-white/5 bg-background/50 pl-12 text-2xl font-black tracking-[0.4em] shadow-inner text-center focus:border-primary/50" 
                value={password}
                onChange={(e) => setPassword(e.target.value.replace(/\D/g, ''))}
                required 
              />
            </div>
            <p className="text-[9px] font-bold text-muted-foreground uppercase px-1">Use apenas números para sua senha de 6 dígitos.</p>
          </div>

          <Button 
            className="mt-4 h-16 w-full rounded-2xl bg-primary text-primary-foreground font-black uppercase tracking-[0.2em] text-xs shadow-xl shadow-primary/20 transition-all hover:scale-[1.02] active:scale-95" 
            type="submit" 
            disabled={loading}
          >
            {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Criar Minha Empresa'}
          </Button>
        </form>

        <div className="mt-8 text-center relative z-10">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground/60">
            Já possui uma licença? <Link href="/login" className="text-primary hover:underline font-black">Fazer Login</Link>
          </p>
        </div>
      </div>
      
      <p className="mt-8 text-center text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground/60 animate-in fade-in duration-1000 delay-1000 fill-mode-both">
        Precisa de ajuda? <Button variant="link" className="h-auto p-0 text-[10px] font-black uppercase text-primary/80 hover:text-primary">Suporte MesaDireta</Button>
      </p>
    </div>
  );
}
