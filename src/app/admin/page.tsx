
"use client"

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Navbar from "@/components/layout/Navbar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
  LayoutDashboard,
  Users,
  Utensils,
  TrendingUp,
  ChevronRight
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
        <p className="text-muted-foreground mt-2">Bem-vindo, {profile.name}. Gerencie seu restaurante em tempo real.</p>
      </header>

      <div className="grid gap-6 md:grid-cols-3">
        <Card className="border-primary/20 bg-primary/5">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Vendas Hoje</CardTitle>
            <TrendingUp className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">R$ 0,00</div>
            <p className="text-xs text-muted-foreground mt-1">Nenhuma venda registrada hoje</p>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Equipe Ativa</CardTitle>
            <Users className="h-4 w-4 text-accent" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">Gerenciar</div>
            <p className="text-xs text-muted-foreground mt-1">Clique para ver colaboradores</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Status do Salão</CardTitle>
            <Utensils className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">Operação</div>
            <p className="text-xs text-muted-foreground mt-1">Mesas e comandos digitais</p>
          </CardContent>
        </Card>
      </div>

      <Card className="border-border/50 bg-card/40">
        <CardHeader>
          <CardTitle>Ações Rápidas</CardTitle>
          <CardDescription>Acesso direto às principais ferramentas do sistema.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Button 
            variant="outline" 
            className="h-24 flex-col gap-2 border-primary/20 hover:bg-primary/5"
            onClick={() => router.push('/admin/staff')}
          >
            <Users className="h-6 w-6 text-primary" />
            <span>Gerenciar Equipe</span>
          </Button>
          <Button 
            variant="outline" 
            className="h-24 flex-col gap-2 border-accent/20 hover:bg-accent/5"
            onClick={() => router.push('/waiter')}
          >
            <Utensils className="h-6 w-6 text-accent" />
            <span>Abrir Salão</span>
          </Button>
          <Button 
            variant="outline" 
            className="h-24 flex-col gap-2 border-emerald-500/20 hover:bg-emerald-500/5"
            onClick={() => router.push('/admin/company-settings')}
          >
            <Building2 className="h-6 w-6 text-emerald-500" />
            <span>Configurações</span>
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
  
  const userDocRef = db && user ? doc(db, 'users', user.uid) : null;
  const { data: profile, loading: loadingProfile } = useDoc<User>(userDocRef);

  const [searchTerm, setSearchTerm] = useState('');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState('companies');

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab === 'plans' || tab === 'companies') {
      setActiveTab(tab);
    }
  }, [searchParams]);

  const configRef = db ? doc(db, 'system', 'config') : null;
  const { data: systemConfig, loading: loadingConfig } = useDoc<SystemConfig>(configRef);

  const [planPrices, setPlanPrices] = useState<SystemConfig['plans'] | null>(null);

  useEffect(() => {
    if (systemConfig?.plans) {
      setPlanPrices(systemConfig.plans);
    }
  }, [systemConfig]);

  const [newCompany, setNewCompany] = useState({
    name: '',
    slug: '',
    plan: 'basic' as const,
    billingCycle: 'monthly' as const,
    ownerEmail: '',
    ownerName: '',
    password: ''
  });

  const generateRandomPassword = () => {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*";
    let password = "";
    for (let i = 0; i < 12; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setNewCompany(prev => ({ ...prev, password }));
  };

  // Importante: Só listamos empresas se o usuário for master
  const companiesQuery = useMemoFirebase(() => {
    if (!db || profile?.role !== 'master') return null;
    return query(collection(db, 'companies'), orderBy('createdAt', 'desc'));
  }, [db, profile?.role]);

  const { data: companies, loading: loadingCompanies } = useCollection<Company>(companiesQuery);

  const handleUpdatePlans = async () => {
    if (!db || !planPrices) return;
    setIsSubmitting(true);
    const ref = doc(db, 'system', 'config');
    
    setDoc(ref, { plans: planPrices }, { merge: true })
      .then(() => {
        toast({ title: "Planos Atualizados", description: "Os valores foram salvos com sucesso." });
      })
      .catch((e) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({ path: ref.path, operation: 'update' }));
      })
      .finally(() => setIsSubmitting(false));
  };

  const handleToggleCompanyStatus = (company: Company) => {
    if (!db) return;
    const ref = doc(db, 'companies', company.id);
    const newStatus = !company.active;
    
    updateDoc(ref, { active: newStatus })
      .catch(async (error) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: ref.path,
          operation: 'update',
          requestResourceData: { active: newStatus },
        }));
      });
  };

  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db) return;

    if (newCompany.password.length < 6) {
      toast({ variant: "destructive", title: "Senha Fraca", description: "A senha deve ter no mínimo 6 caracteres." });
      return;
    }

    setIsSubmitting(true);
    
    const secondaryAppName = `SecondaryApp-${Date.now()}`;
    const secondaryApp = initializeApp(firebaseConfig, secondaryAppName);
    const secondaryAuth = getAuth(secondaryApp);

    try {
      const userCredential = await createUserWithEmailAndPassword(
        secondaryAuth, 
        newCompany.ownerEmail, 
        newCompany.password
      );
      const uid = userCredential.user.uid;

      await signOut(secondaryAuth);
      await deleteApp(secondaryApp);

      const companyRef = await addDoc(collection(db, 'companies'), {
        name: newCompany.name,
        slug: newCompany.slug.toLowerCase().replace(/\s+/g, '-'),
        plan: newCompany.plan,
        billingCycle: newCompany.billingCycle,
        active: true,
        createdAt: Date.now(),
        ownerId: uid,
        settings: {
          currency: 'BRL',
          maxTables: 100 
        }
      });

      await setDoc(doc(db, 'users', uid), {
        name: newCompany.ownerName,
        email: newCompany.ownerEmail,
        role: 'admin',
        companyId: companyRef.id,
        active: true,
        createdAt: Date.now()
      });

      toast({ 
        title: "Empresa Cadastrada!", 
        description: `O acesso para ${newCompany.ownerEmail} foi criado com sucesso.` 
      });
      
      setIsDialogOpen(false);
      setNewCompany({ name: '', slug: '', plan: 'basic', billingCycle: 'monthly', ownerEmail: '', ownerName: '', password: '' });
    } catch (e: any) {
      console.error(e);
      toast({ 
        variant: "destructive", 
        title: "Erro ao cadastrar", 
        description: e.message || "Ocorreu um erro ao criar a conta no Authentication." 
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredCompanies = companies?.filter(c => 
    c.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    c.slug.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loadingProfile) {
    return <div className="flex min-h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;
  }

  // Dashboard do Administrador de Empresa
  if (profile?.role === 'admin') {
    return (
      <div className="min-h-screen bg-background pb-24 md:pt-20">
        <Navbar />
        <main className="container mx-auto p-4 md:p-8">
          <CompanyAdminDashboard profile={profile} />
        </main>
      </div>
    );
  }

  // Dashboard do Master Admin
  if (profile?.role === 'master') {
    return (
      <div className="min-h-screen bg-background pb-24 md:pt-20">
        <Navbar />
        <main className="container mx-auto p-4 md:p-8">
          <header className="mb-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h1 className="font-headline text-4xl font-bold text-primary">Painel Master</h1>
              <p className="text-muted-foreground mt-2">Gestão global de empresas e precificação do sistema.</p>
            </div>

            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button className="gap-2 shadow-lg shadow-primary/20 h-11 px-6">
                  <Plus className="h-5 w-5" /> Nova Empresa
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[550px] border-primary/20 bg-card">
                <form onSubmit={handleCreateCompany}>
                  <DialogHeader>
                    <DialogTitle className="text-2xl">Cadastrar Nova Empresa</DialogTitle>
                    <DialogDescription>Crie uma nova conta cliente e configure o acesso administrativo.</DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-6 py-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Nome da Empresa</Label>
                        <Input placeholder="Restaurante Exemplo" value={newCompany.name} onChange={e => setNewCompany({...newCompany, name: e.target.value})} required />
                      </div>
                      <div className="space-y-2">
                        <Label>Slug / URL</Label>
                        <Input placeholder="exemplo-rest" value={newCompany.slug} onChange={e => setNewCompany({...newCompany, slug: e.target.value})} required />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Plano</Label>
                        <Select value={newCompany.plan} onValueChange={v => setNewCompany({...newCompany, plan: v as any})}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="basic">Básico</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Ciclo de Cobrança</Label>
                        <Select value={newCompany.billingCycle} onValueChange={v => setNewCompany({...newCompany, billingCycle: v as any})}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="monthly">Mensal</SelectItem>
                            <SelectItem value="daily">Diário</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="space-y-4 rounded-xl bg-primary/5 p-5 border border-primary/10">
                      <Label className="text-primary font-bold flex items-center gap-2">
                        <ShieldAlert className="h-4 w-4" /> Credenciais de Acesso
                      </Label>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label className="text-xs">Nome do Responsável</Label>
                          <Input placeholder="Admin Nome" value={newCompany.ownerName} onChange={e => setNewCompany({...newCompany, ownerName: e.target.value})} required />
                        </div>
                        <div className="space-y-2">
                          <Label className="text-xs">E-mail de Login</Label>
                          <Input placeholder="email@empresa.com" type="email" value={newCompany.ownerEmail} onChange={e => setNewCompany({...newCompany, ownerEmail: e.target.value})} required />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label className="text-xs">Senha de Acesso</Label>
                        <div className="flex gap-2">
                          <Input 
                            placeholder="Mínimo 6 caracteres" 
                            type="text"
                            value={newCompany.password} 
                            onChange={e => setNewCompany({...newCompany, password: e.target.value})} 
                            required 
                          />
                          <Button type="button" variant="outline" size="icon" onClick={generateRandomPassword} title="Gerar Senha">
                            <RefreshCw className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button type="submit" disabled={isSubmitting} className="w-full h-11">
                      {isSubmitting ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : "Criar Empresa e Acesso"}
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </header>

          <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
            <TabsList className="bg-card/50 border border-border/50 p-1 h-12">
              <TabsTrigger value="companies" className="gap-2 px-6 h-full">
                <Building2 className="h-4 w-4" /> Empresas Clientes
              </TabsTrigger>
              <TabsTrigger value="plans" className="gap-2 px-6 h-full">
                <Wallet2 className="h-4 w-4" /> Gestão de Planos
              </TabsTrigger>
            </TabsList>

            <TabsContent value="companies" className="space-y-6 outline-none">
              <Card className="bg-card/30 backdrop-blur-md border-border/50 overflow-hidden">
                <CardHeader className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between border-b bg-muted/30">
                  <CardTitle className="text-xl">Empresas Cadastradas</CardTitle>
                  <div className="relative w-full md:w-80">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input 
                      className="pl-9 h-10 bg-background" 
                      placeholder="Buscar por nome ou slug..." 
                      value={searchTerm}
                      onChange={e => setSearchTerm(e.target.value)}
                    />
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader className="bg-muted/20">
                      <TableRow>
                        <TableHead className="px-6 py-4">Empresa</TableHead>
                        <TableHead>Plano / Ciclo</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right px-6">Ação</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredCompanies?.map((company) => (
                        <TableRow key={company.id} className="hover:bg-muted/30 transition-colors">
                          <TableCell className="px-6 py-4">
                            <div className="flex flex-col">
                              <span className="font-bold text-base">{company.name}</span>
                              <span className="text-xs text-muted-foreground">/{company.slug}</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex gap-2">
                              <Badge variant="outline" className="capitalize border-primary/30 text-primary">{company.plan}</Badge>
                              <Badge variant="secondary" className="capitalize">{company.billingCycle === 'monthly' ? 'Mensal' : 'Diário'}</Badge>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge className={company.active ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30" : "bg-destructive/10 text-destructive border-destructive/30"}>
                              {company.active ? 'Ativa' : 'Bloqueada'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right px-6">
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              onClick={() => handleToggleCompanyStatus(company)} 
                              className={cn("h-9 gap-2", company.active ? "text-destructive hover:bg-destructive/10" : "text-emerald-400 hover:bg-emerald-400/10")}
                            >
                              <Power className="h-4 w-4" /> 
                              {company.active ? 'Bloquear' : 'Ativar'}
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                      {(!filteredCompanies || filteredCompanies.length === 0) && (
                        <TableRow>
                          <TableCell colSpan={4} className="h-32 text-center text-muted-foreground">
                            Nenhuma empresa encontrada.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="plans" className="space-y-6 outline-none">
              <Card className="border-border/40 bg-card/40">
                <CardHeader>
                  <CardTitle className="text-primary text-xl">Valores do Sistema</CardTitle>
                  <CardDescription>Configure os preços padrão aplicados para novas empresas.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6 py-6">
                  <div className="grid gap-6 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label className="text-sm font-semibold">Preço Mensal (R$)</Label>
                      <Input 
                        type="number" 
                        className="h-11 text-lg font-mono"
                        value={planPrices?.basic?.monthly || 0}
                        onChange={e => setPlanPrices(prev => prev ? ({
                          ...prev,
                          basic: { ...prev.basic, monthly: Number(e.target.value) }
                        }) : null)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-sm font-semibold">Preço Diário (R$)</Label>
                      <Input 
                        type="number" 
                        className="h-11 text-lg font-mono"
                        value={planPrices?.basic?.daily || 0}
                        onChange={e => setPlanPrices(prev => prev ? ({
                          ...prev,
                          basic: { ...prev.basic, daily: Number(e.target.value) }
                        }) : null)}
                      />
                    </div>
                  </div>
                  <div className="flex justify-end border-t pt-6">
                    <Button onClick={handleUpdatePlans} disabled={isSubmitting} className="gap-2 h-11 px-8">
                      <Save className="h-5 w-5" /> Salvar Planos
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </main>
      </div>
    );
  }

  // Fallback para outros cargos ou acesso não autorizado
  return (
    <div className="min-h-screen bg-background pb-24 md:pt-20">
      <Navbar />
      <main className="container mx-auto p-4 flex flex-col items-center justify-center h-[60vh] gap-4">
        <div className="rounded-full bg-destructive/10 p-6">
          <ShieldAlert className="h-16 w-16 text-destructive" />
        </div>
        <h1 className="text-3xl font-bold">Acesso Restrito</h1>
        <p className="text-muted-foreground text-center max-w-md">
          Esta área é reservada para administradores. Por favor, utilize as funções disponíveis no menu lateral.
        </p>
        <Button onClick={() => router.push('/login')} variant="outline">Voltar ao Login</Button>
      </main>
    </div>
  );
}

export default function MasterAdminPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-background"><Loader2 className="animate-spin text-primary h-12 w-12" /></div>}>
      <MasterAdminContent />
    </Suspense>
  );
}
