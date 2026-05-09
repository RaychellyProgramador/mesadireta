"use client"

import { useState, useEffect, Suspense, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  Building2, 
  Search, 
  Plus, 
  Power, 
  ShieldAlert, 
  Loader2, 
  Wallet2, 
  Save, 
  RefreshCw,
  Users,
  Utensils,
  TrendingUp
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { useCollection, useFirestore, useDoc, useMemoFirebase, useUser } from '@/firebase';
import { collection, doc, updateDoc, query, orderBy, addDoc, setDoc } from 'firebase/firestore';
import { Company, SystemConfig, User } from '@/lib/types';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import { firebaseConfig } from '@/firebase/config';

function CompanyAdminDashboard({ profile }: { profile: User }) {
  const router = useRouter();
  return (
    <div className="space-y-8">
      <header>
        <h1 className="font-headline text-4xl font-bold text-primary">Painel do Estabelecimento</h1>
        <p className="text-muted-foreground mt-2">Bem-vindo, {profile.name}.</p>
      </header>

      <div className="grid gap-6 md:grid-cols-3">
        <Card className="border-primary/20 bg-primary/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Vendas Hoje</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">R$ 0,00</div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-border/50 bg-card/40">
        <CardHeader>
          <CardTitle>Ações Rápidas</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Button variant="outline" className="h-24 flex-col gap-2" onClick={() => router.push('/admin/staff')}>
            <Users className="h-6 w-6" />
            <span>Equipe</span>
          </Button>
          <Button variant="outline" className="h-24 flex-col gap-2" onClick={() => router.push('/waiter')}>
            <Utensils className="h-6 w-6" />
            <span>Salão</span>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

function MasterAdminContent() {
  const db = useFirestore();
  const { user } = useUser();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { toast } = useToast();
  
  const userDocRef = useMemo(() => {
    if (!db || !user) return null;
    return doc(db, 'users', user.uid);
  }, [db, user?.uid]);
  
  const { data: profile, loading: loadingProfile } = useDoc<User>(userDocRef);
  const [activeTab, setActiveTab] = useState('companies');

  const companiesQuery = useMemoFirebase(() => {
    if (!db || profile?.role !== 'master') return null;
    return query(collection(db, 'companies'), orderBy('createdAt', 'desc'));
  }, [db, profile?.role]);

  const { data: companies, loading: loadingCompanies } = useCollection<Company>(companiesQuery);

  if (loadingProfile) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin" /></div>;

  if (profile?.role === 'admin') {
    return <main className="container mx-auto p-4 md:p-8"><CompanyAdminDashboard profile={profile} /></main>;
  }

  return (
    <main className="container mx-auto p-4 md:p-8">
      <header className="mb-8">
        <h1 className="text-4xl font-bold text-primary">Painel Master</h1>
      </header>
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList><TabsTrigger value="companies">Empresas</TabsTrigger></TabsList>
        <TabsContent value="companies">
          <Card>
            <CardHeader><CardTitle>Empresas Clientes</CardTitle></CardHeader>
            <CardContent>
              {companies?.map(c => (
                <div key={c.id} className="p-4 border-b flex justify-between items-center">
                  <span>{c.name}</span>
                  <Badge>{c.active ? 'Ativa' : 'Bloqueada'}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </main>
  );
}

export default function MasterAdminPage() {
  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin" /></div>}>
      <MasterAdminContent />
    </Suspense>
  );
}
