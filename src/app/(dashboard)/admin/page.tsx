"use client"

import { useState, useMemo, use, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { 
  BarChart3, 
  Users, 
  Settings, 
  Building2, 
  TrendingUp, 
  ShoppingCart, 
  Users2,
  Table as TableIcon,
  Clock,
  ArrowRight,
  CheckCircle2,
  BookOpen,
  Receipt,
  Plus,
  Loader2,
  Trash2,
  Power,
  Calendar,
  Search,
  Edit2,
  Mail,
  Lock,
  FileText,
  Printer,
  X,
  ClipboardCheck,
  Zap,
  Wallet2,
  Save,
  ShieldAlert,
  Timer,
  Eraser
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy, doc, updateDoc, addDoc, deleteDoc, setDoc } from 'firebase/firestore';
import { User, Order, Table as TableType, Company, SystemConfig } from '@/lib/types';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  Cell
} from 'recharts';
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword } from 'firebase/auth';
import { firebaseConfig } from '@/firebase/config';

const fmt = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function PlanManagementView() {
  const db = useFirestore();
  const { toast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  
  const configRef = db ? doc(db, 'system', 'config') : null;
  const { data: config, loading } = useDoc<SystemConfig>(configRef);
  
  const [monthlyPrice, setMonthlyPrice] = useState('199.90');
  const [dailyPrice, setDailyPrice] = useState('9.90');

  useEffect(() => {
    if (config?.plans?.basic) {
      setMonthlyPrice(config.plans.basic.monthly.toString());
      setDailyPrice(config.plans.basic.daily.toString());
    }
  }, [config]);

  const handleSave = async () => {
    if (!db || !configRef) return;
    setIsSaving(true);
    try {
      await setDoc(configRef, {
        plans: {
          basic: {
            monthly: parseFloat(monthlyPrice.replace(',', '.')),
            daily: parseFloat(dailyPrice.replace(',', '.'))
          }
        }
      }, { merge: true });
      toast({ title: "Planos Atualizados!", description: "Os novos valores serão aplicados em futuras faturas." });
    } catch (e) {
      toast({ variant: "destructive", title: "Erro ao salvar", description: "Não foi possível atualizar os valores dos planos." });
    } finally {
      setIsSaving(false);
    }
  };

  if (loading) return <div className="py-20 flex justify-center"><Loader2 className="animate-spin text-primary h-10 w-10" /></div>;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-4 mb-2">
        <div className="h-12 w-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-inner">
          <Wallet2 className="h-6 w-6" />
        </div>
        <div>
          <h2 className="text-2xl font-black uppercase font-headline tracking-tight">Gestão de Precificação</h2>
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Configuração global de custos de licença</p>
        </div>
      </div>

      <Card className="rounded-[2.5rem] border-none shadow-xl bg-card/60 backdrop-blur-sm overflow-hidden">
         <CardHeader className="p-10 pb-4">
           <CardTitle className="textxl font-black uppercase font-headline">Plano Basic</CardTitle>
           <CardDescription className="text-[10px] font-bold uppercase tracking-widest">O plano padrão para todas as empresas parceiras</CardDescription>
         </CardHeader>
         <CardContent className="p-10 pt-4 space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
               <div className="space-y-3">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Mensalidade Fixa (R$)</Label>
                  <div className="relative">
                    <span className="absolute left-5 top-1/2 -translate-y-1/2 font-black text-lg text-muted-foreground opacity-40">R$</span>
                    <Input 
                      placeholder="0,00" 
                      className="h-16 rounded-2xl bg-background border-none shadow-inner font-black text-2xl pl-14 focus-visible:ring-primary/20" 
                      value={monthlyPrice} 
                      onChange={e => setMonthlyPrice(e.target.value)}
                    />
                  </div>
                  <p className="text-[9px] font-bold text-muted-foreground uppercase px-1 leading-tight">Valor recorrente cobrado a cada 30 dias para usuários do ciclo mensal.</p>
               </div>
               <div className="space-y-3">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Taxa Diária (R$)</Label>
                  <div className="relative">
                    <span className="absolute left-5 top-1/2 -translate-y-1/2 font-black text-lg text-muted-foreground opacity-40">R$</span>
                    <Input 
                      placeholder="0,00" 
                      className="h-16 rounded-2xl bg-background border-none shadow-inner font-black text-2xl pl-14 focus-visible:ring-primary/20" 
                      value={dailyPrice} 
                      onChange={e => setDailyPrice(e.target.value)}
                    />
                  </div>
                  <p className="text-[9px] font-bold text-muted-foreground uppercase px-1 leading-tight">Custo por dia de acesso. O sistema bloqueia funções operacionais após o período contratado.</p>
               </div>
            </div>

            <div className="pt-4 border-t border-dashed">
               <Button 
                className="w-full h-16 rounded-2xl font-black uppercase text-sm tracking-widest shadow-xl shadow-primary/20 gap-3 transition-all hover:scale-[1.01] active:scale-95" 
                onClick={handleSave} 
                disabled={isSaving}
               >
                {isSaving ? <Loader2 className="animate-spin h-5 w-5" /> : <Save className="h-5 w-5" />}
                Salvar Alterações de Preço
               </Button>
            </div>
         </CardContent>
      </Card>
      
      <div className="p-6 bg-primary/5 rounded-3xl border border-dashed border-primary/20 flex items-start gap-4">
         <Zap className="h-5 w-5 text-primary shrink-0 mt-0.5" />
         <div className="space-y-1">
            <p className="text-[11px] font-black uppercase tracking-tight">Regra de Bloqueio por Expiração</p>
            <p className="text-[10px] font-bold text-muted-foreground uppercase leading-relaxed">
              O sistema calcula a data de expiração com base nos dias contratados. Quando expirado, os cargos "Garçom" e "Cozinha" perdem acesso imediato às telas de pedido e produção até que a licença seja renovada pelo Master Admin.
            </p>
         </div>
      </div>
    </div>
  );
}

function MasterAdminDashboard({ profile, searchParams }: { profile: User, searchParams: any }) {
  const db = useFirestore();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  
  const activeTab = searchParams?.tab || 'companies';

  const [certCompany, setCertCompany] = useState<Company | null>(null);
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);

  const [newCompanyName, setNewCompanyName] = useState('');
  const [newCompanyEmail, setNewCompanyEmail] = useState('');
  const [newCompanyCode, setNewCompanyCode] = useState('');
  const [newCompanyCycle, setNewCompanyCycle] = useState<'daily' | 'monthly'>('monthly');
  const [newCompanyDays, setNewCompanyDays] = useState('30');

  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editCode, setEditCode] = useState('');
  const [editCycle, setEditCycle] = useState<'daily' | 'monthly'>('monthly');
  const [editDays, setEditDays] = useState('30');

  const companiesQuery = useMemoFirebase(() => {
    if (!db) return null;
    return query(collection(db, 'companies'), orderBy('createdAt', 'desc'));
  }, [db]);
  const { data: companies, loading: companiesLoading } = useCollection<Company>(companiesQuery);

  const filteredCompanies = companies?.filter(c => 
    c.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    c.slug.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.email?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db) return;
    
    if (newCompanyCode.length !== 6) {
      toast({ variant: "destructive", title: "Senha inválida", description: "A senha deve ter exatamente 6 dígitos." });
      return;
    }

    setIsSubmitting(true);

    let secondaryApp;
    try {
      const appName = `SecondaryAuth_${Date.now()}`;
      secondaryApp = initializeApp(firebaseConfig, appName);
      const secondaryAuth = getAuth(secondaryApp);
      
      const authResult = await createUserWithEmailAndPassword(secondaryAuth, newCompanyEmail, newCompanyCode);
      const newOwnerId = authResult.user.uid;

      const generatedSlug = newCompanyName
        .toLowerCase()
        .trim()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^\w\s-]/g, '')
        .replace(/[\s_-]+/g, '-')
        .replace(/^-+|-+$/g, '');

      const days = parseInt(newCompanyDays) || 30;
      const expiresAt = Date.now() + (days * 24 * 60 * 60 * 1000);

      const companyData: Omit<Company, 'id'> = {
        name: newCompanyName,
        email: newCompanyEmail,
        slug: generatedSlug,
        ownerId: newOwnerId, 
        accessCode: newCompanyCode,
        plan: 'basic',
        billingCycle: newCompanyCycle,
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

      await setDoc(doc(db, 'users', newOwnerId), {
        id: newOwnerId,
        name: newCompanyName + " Admin",
        email: newCompanyEmail,
        role: 'admin',
        companyId: companyRef.id,
        accessCode: newCompanyCode,
        active: true,
        createdAt: Date.now()
      });

      toast({ 
        title: "Empresa Cadastrada!", 
        description: `${newCompanyName} já pode acessar o sistema com o e-mail e senha configurados.` 
      });

      setIsDialogOpen(false);
      setNewCompanyName(''); 
      setNewCompanyEmail('');
      setNewCompanyCode('');
      setNewCompanyDays('30');
      
    } catch (error: any) {
      console.error("Erro no cadastro:", error);
      let msg = "Verifique os dados e tente novamente.";
      if (error.code === 'auth/email-already-in-use') msg = "Este e-mail já está sendo usado no sistema.";
      if (error.code === 'auth/invalid-email') msg = "E-mail inválido.";
      
      toast({ variant: "destructive", title: "Erro ao cadastrar", description: msg });
    } finally {
      if (secondaryApp) await deleteApp(secondaryApp);
      setIsSubmitting(false);
    }
  };

  const handleUpdateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !editingCompany) return;
    
    if (editCode.length !== 6) {
      toast({ variant: "destructive", title: "Senha inválida", description: "A senha deve ter exatamente 6 dígitos." });
      return;
    }

    setIsSubmitting(true);
    try {
      const days = parseInt(editDays) || 30;
      const expiresAt = Date.now() + (days * 24 * 60 * 60 * 1000);

      await updateDoc(doc(db, 'companies', editingCompany.id), {
        name: editName,
        email: editEmail,
        accessCode: editCode,
        billingCycle: editCycle,
        expiresAt: expiresAt
      });
      toast({ title: "Empresa Atualizada!" });
      setEditingCompany(null);
    } catch (error) {
      toast({ variant: "destructive", title: "Erro ao atualizar" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditClick = (company: Company) => {
    setEditingCompany(company);
    setEditName(company.name);
    setEditEmail(company.email || '');
    setEditCode(company.accessCode || '');
    setEditCycle(company.billingCycle);
    
    const remainingDays = company.expiresAt ? Math.max(0, Math.ceil((company.expiresAt - Date.now()) / (24 * 60 * 60 * 1000))) : 0;
    setEditDays(remainingDays.toString());
  };

  const toggleCompanyStatus = async (company: Company) => {
    if (!db) return;
    try {
      await updateDoc(doc(db, 'companies', company.id), {
        active: !company.active
      });
      toast({ title: `Empresa ${company.active ? 'Desativada' : 'Ativada'}` });
    } catch (e) {
      toast({ variant: "destructive", title: "Erro na operação" });
    }
  };

  const deleteCompany = async (company: Company) => {
    if (!db) return;
    if (!confirm(`Deseja realmente EXCLUIR a empresa ${company.name}? Esta ação é irreversível e impedirá o acesso de todos os funcionários vinculados.`)) return;
    
    try {
      await deleteDoc(doc(db, 'companies', company.id));
      toast({ title: "Empresa Excluída", description: "O registro foi removido com sucesso." });
    } catch (e) {
      toast({ variant: "destructive", title: "Erro ao excluir", description: "Ocorreu um problema ao tentar remover o registro." });
    }
  };

  if (activeTab === 'plans') {
    return <PlanManagementView />;
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-primary font-headline uppercase tracking-tighter">Gestão de Empresas</h1>
          <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Controle global de parceiros e faturamento</p>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button className="h-14 rounded-2xl gap-3 font-black uppercase text-xs tracking-widest shadow-xl shadow-primary/20 transition-all hover:scale-105">
              <Plus className="h-5 w-5" /> Nova Empresa
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-lg rounded-[2.5rem] p-8 border-none shadow-2xl bg-background">
            <DialogHeader>
              <DialogTitle className="text-2xl font-black uppercase font-headline">Cadastrar Parceiro</DialogTitle>
              <DialogDescription className="text-[10px] font-bold uppercase tracking-widest">Inicie uma nova licença no ecossistema MesaDireta</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreateCompany} className="space-y-5 py-4">
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Nome Comercial</Label>
                <Input 
                  placeholder="Ex: Pizzaria do Bairro" 
                  className="h-14 rounded-2xl bg-muted/30 border-none shadow-inner font-bold" 
                  value={newCompanyName} 
                  onChange={e => setNewCompanyName(e.target.value)}
                  required 
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Ciclo de Cobrança</Label>
                  <Select value={newCompanyCycle} onValueChange={(v: any) => setNewCompanyCycle(v)}>
                    <SelectTrigger className="h-14 rounded-2xl bg-muted/30 border-none shadow-inner font-bold text-xs uppercase">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="monthly" className="text-xs font-bold uppercase">Mensal</SelectItem>
                      <SelectItem value="daily" className="text-xs font-bold uppercase">Diário (Variável)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Dias de Licença</Label>
                  <div className="relative">
                    <Timer className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground opacity-40" />
                    <Input 
                      type="number"
                      min="1"
                      className="h-14 rounded-2xl bg-muted/30 border-none shadow-inner font-bold pl-12 text-center" 
                      value={newCompanyDays} 
                      onChange={e => setNewCompanyDays(e.target.value)}
                      required 
                    />
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">E-mail de Contato</Label>
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground opacity-40" />
                  <Input 
                    type="email"
                    placeholder="email@empresa.com" 
                    className="h-14 rounded-2xl bg-muted/30 border-none shadow-inner font-bold pl-12" 
                    value={newCompanyEmail} 
                    onChange={e => setNewCompanyEmail(e.target.value)}
                    required 
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Senha de Acesso (6 dígitos)</Label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground opacity-40" />
                  <Input 
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="••••••" 
                    className="h-14 rounded-2xl bg-muted/30 border-none shadow-inner font-bold pl-12 text-center text-2xl tracking-[0.3em]" 
                    value={newCompanyCode} 
                    onChange={e => setNewCompanyCode(e.target.value.replace(/\D/g, ''))}
                    required 
                  />
                </div>
                <p className="text-[9px] font-bold text-muted-foreground uppercase px-1">Esta será a senha para o primeiro login da empresa.</p>
              </div>
              
              <Button type="submit" className="w-full h-16 rounded-2xl font-black uppercase text-sm mt-4 shadow-lg shadow-primary/20 transition-all hover:bg-primary/90" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="animate-spin h-5 w-5" /> : 'Finalizar Cadastro'}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="rounded-[2rem] border-none bg-primary text-primary-foreground shadow-2xl shadow-primary/20 transition-all hover:scale-[1.02]">
          <CardHeader className="pb-2">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] opacity-70">Empresas Ativas</span>
              <Building2 className="h-5 w-5 opacity-50" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-black font-headline">{companies?.filter(c => c.active).length || 0}</div>
            <p className="text-[9px] font-bold uppercase tracking-widest opacity-60 mt-2">Total na base: {companies?.length || 0}</p>
          </CardContent>
        </Card>
        
        <Card className="rounded-[2rem] border-none bg-emerald-500 text-white shadow-2xl shadow-emerald-500/20 transition-all hover:scale-[1.02]">
          <CardHeader className="pb-2">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] opacity-70">MRR Estimado</span>
              <TrendingUp className="h-5 w-5 opacity-50" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-black font-headline">{fmt((companies?.filter(c => c.billingCycle === 'monthly').length || 0) * 199.90)}</div>
            <p className="text-[9px] font-bold uppercase tracking-widest opacity-60 mt-2">Baseado no plano Basic (R$ 199,90)</p>
          </CardContent>
        </Card>

        <Card className="rounded-[2rem] border-none bg-muted/20 shadow-sm border border-border/50 transition-all hover:bg-muted/30">
          <CardHeader className="pb-2">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">Novas (30 dias)</span>
              <Calendar className="h-5 w-5 text-muted-foreground/40" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-black font-headline">+{companies?.filter(c => c.createdAt > (Date.now() - 30 * 24 * 60 * 60 * 1000)).length || 0}</div>
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-card/60 backdrop-blur-sm">
        <CardHeader className="p-8 pb-4 flex flex-row items-center justify-between">
          <div className="relative w-full max-w-md">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
            <Input 
              placeholder="Buscar por nome, slug ou e-mail..." 
              className="pl-12 h-14 rounded-2xl bg-background border-none shadow-inner font-bold"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
            />
          </div>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {companiesLoading ? (
            <div className="py-20 flex justify-center"><Loader2 className="animate-spin text-primary h-10 w-10" /></div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/10 border-b">
                <tr className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                  <th className="px-8 py-5">Nome da Empresa</th>
                  <th className="px-8 py-5">Expiração</th>
                  <th className="px-8 py-5">Status</th>
                  <th className="px-8 py-5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {filteredCompanies?.map(company => {
                  const isExpired = company.expiresAt ? Date.now() > company.expiresAt : false;
                  return (
                    <tr key={company.id} className="group hover:bg-primary/5 transition-colors">
                      <td className="px-8 py-5">
                        <div className="flex flex-col">
                          <span className="font-black text-base uppercase tracking-tight">{company.name}</span>
                          <span className="text-[10px] font-mono text-muted-foreground">slug: /{company.slug}</span>
                        </div>
                      </td>
                      <td className="px-8 py-5">
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-2">
                             <Badge variant="outline" className={cn(
                               "text-[9px] font-black uppercase border-none",
                               isExpired ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"
                             )}>
                               {company.billingCycle}
                             </Badge>
                             {company.expiresAt && (
                               <span className={cn(
                                 "text-[10px] font-bold",
                                 isExpired ? "text-destructive" : "text-muted-foreground"
                               )}>
                                 {new Date(company.expiresAt).toLocaleDateString('pt-BR')}
                               </span>
                             )}
                          </div>
                          {isExpired && (
                            <span className="text-[8px] font-black uppercase text-destructive animate-pulse flex items-center gap-1">
                               <ShieldAlert className="h-2 w-2" /> ACESSO BLOQUEADO
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-8 py-5">
                         <Badge className={cn(
                           "text-[9px] font-black uppercase border-none px-3",
                           company.active && !isExpired ? "bg-emerald-500/10 text-emerald-600" : "bg-destructive/10 text-destructive"
                         )}>
                           {company.active ? (isExpired ? 'Expirada' : 'Ativa') : 'Bloqueada'}
                         </Badge>
                      </td>
                      <td className="px-8 py-5 text-right">
                        <div className="flex justify-end gap-2">
                           <Button 
                            variant="ghost" 
                            size="icon" 
                            className="h-10 w-10 rounded-xl hover:bg-primary/10 text-primary transition-all active:scale-90"
                            onClick={() => setCertCompany(company)}
                            title="Comprovante de Cadastro"
                          >
                            <FileText className="h-4 w-4" />
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="icon" 
                            className="h-10 w-10 rounded-xl hover:bg-primary/10 text-primary transition-all active:scale-90"
                            onClick={() => handleEditClick(company)}
                            title="Editar Cadastro / Renovar"
                          >
                            <Edit2 className="h-4 w-4" />
                          </Button>
                           <Button 
                            variant="ghost" 
                            size="icon" 
                            className={cn(
                              "h-10 w-10 rounded-xl transition-all active:scale-90",
                              company.active ? "text-destructive hover:bg-destructive/10" : "text-emerald-500 hover:bg-emerald-500/10"
                            )}
                            onClick={() => toggleCompanyStatus(company)}
                            title={company.active ? 'Desativar Empresa' : 'Ativar Empresa'}
                          >
                            <Power className="h-4 w-4" />
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="icon" 
                            className="h-10 w-10 rounded-xl hover:bg-destructive/10 text-destructive/40 hover:text-destructive transition-all active:scale-90"
                            onClick={() => deleteCompany(company)}
                            title="Excluir Empresa"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
                {filteredCompanies?.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-20 text-center opacity-30">
                       <Building2 className="h-12 w-12 mx-auto mb-4" />
                       <p className="font-black uppercase text-xs">Nenhuma empresa encontrada</p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Comprovante Térmico de Licença */}
      <Dialog open={!!certCompany} onOpenChange={() => setCertCompany(null)}>
        <DialogContent className="sm:max-w-2xl rounded-[2.5rem] p-0 border-none shadow-2xl overflow-hidden bg-white text-black">
          <DialogHeader className="sr-only">
            <DialogTitle>Comprovante de Licença - {certCompany?.name}</DialogTitle>
            <DialogDescription>Documento contendo os dados de acesso e ciclo de cobrança da empresa parceira.</DialogDescription>
          </DialogHeader>

          <div className="p-10 space-y-8 print:p-0 thermal-print-voucher" id="license-voucher-print">
            <div className="flex flex-col items-center text-center gap-4 border-b-4 border-black pb-8">
              <div className="h-20 w-20 rounded-[2rem] bg-black flex items-center justify-center text-white shadow-xl rotate-3">
                <ClipboardCheck className="h-10 w-10 -rotate-3" />
              </div>
              <div>
                <h2 className="text-3xl font-black uppercase font-headline tracking-tighter">LICENCA ATIVA</h2>
                <p className="text-[10px] font-bold uppercase tracking-[0.3em] opacity-60">MESA DIRETA SMART INTELLIGENCE</p>
              </div>
            </div>

            <div className="space-y-6">
               <div className="grid grid-cols-1 gap-4 thermal-voucher-grid">
                 <div className="space-y-1">
                   <Label className="text-[10px] font-black uppercase opacity-60">EMPRESA:</Label>
                   <p className="text-2xl font-black uppercase tracking-tight">{certCompany?.name}</p>
                 </div>
                 <div className="space-y-1">
                   <Label className="text-[10px] font-black uppercase opacity-60">URL DE ACESSO:</Label>
                   <p className="text-xl font-mono font-bold">mesadireta.com/{certCompany?.slug}</p>
                 </div>
                 <div className="space-y-1">
                   <Label className="text-[10px] font-black uppercase opacity-60">E-MAIL:</Label>
                   <p className="text-lg font-bold">{certCompany?.email}</p>
                 </div>
                 <div className="space-y-1">
                   <Label className="text-[10px] font-black uppercase opacity-60">VALIDADE:</Label>
                   <div className="flex items-center gap-2">
                     <p className="text-xl font-black uppercase">
                       {certCompany?.expiresAt ? new Date(certCompany.expiresAt).toLocaleDateString('pt-BR') : 'ILIMITADO'}
                     </p>
                   </div>
                 </div>
               </div>

               <div className="p-8 bg-black/5 rounded-[2rem] border-4 border-dashed border-black flex flex-col items-center justify-center text-center gap-3">
                  <div className="flex items-center gap-2 text-black">
                    <Zap className="h-5 w-5 fill-current" />
                    <span className="text-[11px] font-black uppercase tracking-widest">SENHA DE PRIMEIRO ACESSO</span>
                  </div>
                  <p className="text-7xl font-black tracking-[0.4em] font-mono leading-none my-2">{certCompany?.accessCode}</p>
                  <p className="text-[10px] font-bold uppercase opacity-70 max-w-[280px]">Mantenha este código em segurança. Ele permite o primeiro login administrativo.</p>
               </div>
            </div>

            <div className="pt-8 border-t-4 border-black flex flex-col items-center gap-6">
              <p className="text-[9px] font-black uppercase text-center italic">EMITIDO EM {new Date().toLocaleString('pt-BR')}</p>
              
              <div className="grid grid-cols-2 gap-3 w-full print:hidden">
                <Button variant="outline" className="h-14 rounded-2xl gap-2 font-black uppercase text-[10px] tracking-widest border-2" onClick={() => setCertCompany(null)}>
                  <X className="h-4 w-4" /> Fechar
                </Button>
                <Button className="h-14 rounded-2xl gap-2 font-black uppercase text-[10px] tracking-widest bg-black hover:bg-black/90 shadow-xl transition-all active:scale-95" onClick={() => window.print()}>
                  <Printer className="h-4 w-4" /> Imprimir Cupom
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editingCompany} onOpenChange={(open) => !open && setEditingCompany(null)}>
        <DialogContent className="sm:max-w-lg rounded-[2.5rem] p-8 border-none shadow-2xl bg-background">
          <DialogHeader>
            <DialogTitle className="text-2xl font-black uppercase font-headline">Editar Parceiro</DialogTitle>
            <DialogDescription className="text-[10px] font-bold uppercase tracking-widest">Atualize as informações e renove a licença</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpdateCompany} className="space-y-5 py-4">
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Nome Comercial</Label>
              <Input 
                placeholder="Ex: Pizzaria do Bairro" 
                className="h-14 rounded-2xl bg-muted/30 border-none shadow-inner font-bold" 
                value={editName} 
                onChange={e => setEditName(e.target.value)}
                required 
              />
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Ciclo de Cobrança</Label>
                <Select value={editCycle} onValueChange={(v: any) => setEditCycle(v)}>
                  <SelectTrigger className="h-14 rounded-2xl bg-muted/30 border-none shadow-inner font-bold text-xs uppercase">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="monthly" className="text-xs font-bold uppercase">Mensal</SelectItem>
                    <SelectItem value="daily" className="text-xs font-bold uppercase">Diário (Variável)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Adicionar Dias</Label>
                <div className="relative">
                  <Timer className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground opacity-40" />
                  <Input 
                    type="number"
                    className="h-14 rounded-2xl bg-muted/30 border-none shadow-inner font-bold pl-12 text-center" 
                    value={editDays} 
                    onChange={e => setEditDays(e.target.value)}
                    required 
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">E-mail de Contato</Label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground opacity-40" />
                <Input 
                  type="email"
                  placeholder="email@empresa.com" 
                  className="h-14 rounded-2xl bg-muted/30 border-none shadow-inner font-bold pl-12" 
                  value={editEmail} 
                  onChange={e => setEditEmail(e.target.value)}
                  required 
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Senha de Acesso (6 dígitos)</Label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground opacity-40" />
                <Input 
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="••••••" 
                  className="h-14 rounded-2xl bg-muted/30 border-none shadow-inner font-bold pl-12 text-center text-2xl tracking-[0.3em]" 
                  value={editCode} 
                  onChange={e => setEditCode(e.target.value.replace(/\D/g, ''))}
                  required 
                />
              </div>
            </div>
            
            <div className="grid grid-cols-2 gap-3 pt-2">
              <Button type="button" variant="ghost" className="h-16 rounded-2xl font-black uppercase text-sm" onClick={() => setEditingCompany(null)}>Cancelar</Button>
              <Button type="submit" className="h-16 rounded-2xl font-black uppercase text-sm shadow-lg shadow-primary/20 transition-all hover:bg-primary/90" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="animate-spin h-5 w-5" /> : 'Salvar Alterações'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <style jsx global>{`
        @media print {
          @page { margin: 0; size: 80mm auto; }
          body { 
            background-color: white !important; 
            margin: 0 !important; 
            padding: 0 !important; 
            color: black !important; 
          }
          body * {
            visibility: hidden !important;
          }
          #license-voucher-print, #license-voucher-print * {
            visibility: visible !important;
            display: block !important;
          }
          #license-voucher-print {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 72mm !important;
            margin: 0 !important;
            padding: 5mm !important;
            box-shadow: none !important;
            border: none !important;
            background: white !important;
            font-family: 'Courier New', Courier, monospace !important;
          }
          .thermal-voucher-grid { display: block !important; }
          .thermal-voucher-grid > div { margin-bottom: 4mm; border-bottom: 0.2mm dashed #000; padding-bottom: 2mm; }
          .print\:hidden {
            display: none !important;
          }
        }
      `}</style>
    </div>
  );
}

function CompanyAdminDashboard({ profile }: { profile: User }) {
  const router = useRouter();
  const db = useFirestore();
  const { toast } = useToast();

  const companyRef = useMemo(() => db && profile?.companyId ? doc(db, 'companies', profile.companyId) : null, [db, profile?.companyId]);
  const { data: company } = useDoc<Company>(companyRef);

  const tablesQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(collection(db, 'tables'), where('companyId', '==', profile.companyId));
  }, [db, profile?.companyId]);
  const { data: allTables } = useCollection<TableType>(tablesQuery);

  const maxTablesLimit = company?.settings?.maxTables || 0;
  const filteredTables = allTables?.filter(t => t.number <= maxTablesLimit) || [];
  const activeTables = filteredTables.filter(t => t.status !== 'available');
  const billingTables = filteredTables.filter(t => t.status === 'billing');

  const ordersQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    const startOfDay = new Date(); startOfDay.setHours(0,0,0,0);
    return query(
      collection(db, 'orders'), 
      where('companyId', '==', profile.companyId),
      where('createdAt', '>=', startOfDay.getTime()),
      orderBy('createdAt', 'desc')
    );
  }, [db, profile?.companyId]);
  const { data: todayOrders } = useCollection<Order>(ordersQuery);

  const chartData = useMemo(() => {
    if (!todayOrders) return [];
    return [...todayOrders]
      .sort((a, b) => a.createdAt - b.createdAt)
      .slice(-10)
      .map(o => ({
        mesa: `Mesa ${o.tableNumber}`,
        valor: o.total
      }));
  }, [todayOrders]);

  const totalRevenue = todayOrders?.reduce((acc, o) => acc + (o.status === 'closed' ? o.total : 0), 0) ?? 0;
  const pendingRevenue = todayOrders?.reduce((acc, o) => acc + (o.status !== 'closed' ? o.total : 0), 0) ?? 0;

  const releaseTable = async (table: TableType) => {
    if (!db) return;
    try {
      await updateDoc(doc(db, 'tables', table.id), {
        status: 'available',
        currentOrderId: null,
        guestsCount: 0,
        waiterId: null,
        waiterName: null,
        clientName: null,
        lastUpdated: Date.now()
      });
      toast({ title: `Mesa #${table.number} liberada!` });
    } catch (e) {
      toast({ variant: "destructive", title: "Erro ao liberar mesa" });
    }
  };

  const menu = [
    { title: "Relatórios", icon: BarChart3, path: "/admin/analytics", color: "text-blue-500", bg: "bg-blue-500/10" },
    { title: "Cardápio", icon: BookOpen, path: "/admin/menu", color: "text-emerald-500", bg: "bg-emerald-500/10" },
    { title: "Equipe", icon: Users, path: "/admin/staff", color: "text-purple-500", bg: "bg-purple-500/10" },
    { title: "Empresa", icon: Settings, path: "/admin/company-settings", color: "text-amber-500", bg: "bg-amber-500/10" },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold md:text-3xl text-primary font-headline uppercase tracking-tight">Painel Executivo</h1>
          <p className="text-sm text-muted-foreground mt-1">Bem-vindo, {profile?.name}. Aqui está o resumo de hoje.</p>
        </div>
        <div className="flex items-center gap-2">
           <Badge variant="outline" className="px-3 py-1 bg-emerald-500/10 text-emerald-500 border-emerald-500/20 font-bold">
            <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse mr-2" />
            SISTEMA ONLINE
           </Badge>
        </div>
      </header>

      {billingTables.length > 0 && (
        <div className="grid grid-cols-1 gap-4">
          {billingTables.map(table => (
            <div 
              key={table.id} 
              className="flex items-center justify-between rounded-2xl border border-amber-500/30 bg-amber-500/10 px-6 py-4 animate-in fade-in slide-in-from-top-4 duration-500 shadow-lg shadow-amber-500/5"
            >
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500 text-white shadow-lg">
                  <Receipt className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-sm font-black uppercase tracking-tight">Pagamento Solicitado</h3>
                  <p className="text-xs text-amber-700 font-medium">A Mesa <strong className="text-amber-900">#{table.number}</strong> está aguardando a conta.</p>
                </div>
              </div>
              <Button 
                onClick={() => router.push('/cashier')}
                className="h-10 rounded-xl bg-amber-600 hover:bg-amber-700 font-bold text-xs uppercase tracking-widest px-6"
              >
                Ir para o Caixa
              </Button>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 md:gap-6 lg:grid-cols-4">
        <Card className="rounded-2xl border-none shadow-sm bg-primary/5 transition-all hover:bg-primary/10">
          <CardHeader className="pb-2 p-4 flex flex-row items-center justify-between">
            <CardTitle className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground">Faturamento Pago</CardTitle>
            <TrendingUp className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-xl font-bold md:text-2xl">{fmt(totalRevenue)}</div>
          </CardContent>
        </Card>
        
        <Card className="rounded-2xl border-none shadow-sm bg-amber-500/5 transition-all hover:bg-amber-500/10">
          <CardHeader className="pb-2 p-4 flex flex-row items-center justify-between">
            <CardTitle className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground">Em Aberto</CardTitle>
            <ShoppingCart className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-xl font-bold md:text-2xl">{fmt(pendingRevenue)}</div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-none shadow-sm transition-all hover:bg-muted/10">
          <CardHeader className="pb-2 p-4 flex flex-row items-center justify-between">
            <CardTitle className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground">Mesas Ativas</CardTitle>
            <TableIcon className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-xl font-bold md:text-2xl">{activeTables.length} / {maxTablesLimit}</div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-none shadow-sm transition-all hover:bg-muted/10">
          <CardHeader className="pb-2 p-4 flex flex-row items-center justify-between">
            <CardTitle className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground">Novos Pedidos</CardTitle>
            <Clock className="h-4 w-4 text-purple-500" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-xl font-bold md:text-2xl">{todayOrders?.length || 0}</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 rounded-2xl border-border/50 shadow-sm overflow-hidden">
          <CardHeader>
            <CardTitle className="text-base uppercase tracking-wider font-bold">Fluxo de Vendas (Hoje)</CardTitle>
            <CardDescription>Últimas 10 mesas atendidas</CardDescription>
          </CardHeader>
          <CardContent className="h-[300px] w-full pt-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--muted)/0.3)" />
                <XAxis dataKey="mesa" fontSize={10} axisLine={false} tickLine={false} />
                <YAxis fontSize={10} axisLine={false} tickLine={false} tickFormatter={(v) => `R$${v}`} />
                <Tooltip 
                  cursor={{fill: 'hsl(var(--muted)/0.2)'}}
                  contentStyle={{ backgroundColor: 'hsl(var(--card))', borderRadius: '12px', border: '1px solid hsl(var(--border))' }}
                />
                <Bar dataKey="valor" radius={[6, 6, 0, 0]}>
                  {chartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={index % 2 === 0 ? 'hsl(var(--primary))' : 'hsl(var(--accent))'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/50 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base uppercase tracking-wider font-bold">Status Ocupação</CardTitle>
              <CardDescription>Mesas em atendimento</CardDescription>
            </div>
            <TableIcon className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="p-0">
            <div className="space-y-1">
              {filteredTables.filter(t => t.status !== 'available').slice(0, 10).map((table) => (
                <div key={table.id} className="flex items-center justify-between px-6 py-3 hover:bg-muted/30 transition-colors group">
                  <div className="flex items-center gap-3">
                    <div className={cn(
                      "flex h-8 w-8 items-center justify-center rounded-lg font-bold text-xs shadow-inner",
                      table.status === 'billing' ? "bg-amber-500 text-white animate-pulse" : 
                      table.status === 'cleaning' ? "bg-muted-foreground/20 text-muted-foreground" :
                      "bg-primary/20 text-primary"
                    )}>
                      #{table.number}
                    </div>
                    <div>
                      <p className="text-xs font-bold uppercase line-clamp-1">{table.clientName || 'Consumidor'}</p>
                      <p className="text-[10px] text-muted-foreground font-medium">
                        {table.status === 'cleaning' ? 'Em Limpeza' : (table.waiterName || 'Sem garçom')}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge 
                      variant={table.status === 'billing' ? "default" : "outline"} 
                      className={cn(
                        "text-[9px] font-bold uppercase transition-all",
                        table.status === 'billing' ? "bg-amber-500 text-white border-none" : 
                        table.status === 'cleaning' ? "bg-muted-foreground/10 text-muted-foreground border-none" :
                        "text-muted-foreground"
                      )}
                    >
                      {table.status === 'occupied' ? 'Servindo' : table.status === 'billing' ? 'Conta' : 'Limpeza'}
                    </Badge>
                    <Button 
                      variant="outline" 
                      size="sm" 
                      className="hidden group-hover:flex h-7 rounded-lg text-[9px] font-bold uppercase border-emerald-500/30 text-emerald-500 hover:bg-emerald-500 hover:text-white"
                      onClick={() => releaseTable(table)}
                    >
                      {table.status === 'cleaning' ? <><Sparkles className="h-3 w-3 mr-1" /> Ativar</> : <><CheckCircle2 className="h-3 w-3 mr-1" /> Liberar</>}
                    </Button>
                  </div>
                </div>
              ))}
              {activeTables.length === 0 && (
                <div className="py-12 flex flex-col items-center justify-center text-muted-foreground opacity-40">
                  <Users2 className="h-8 w-8 mb-2" />
                  <p className="text-xs font-bold uppercase tracking-widest">Salão Vazio</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {menu.map((item) => (
          <button 
            key={item.path} 
            className="group flex flex-col items-start gap-4 rounded-2xl border border-border/50 bg-card p-5 shadow-sm transition-all duration-300 hover:border-primary/50 hover:shadow-lg active:scale-95 text-left"
            onClick={() => router.push(item.path)}
          >
            <div className={cn("flex h-12 w-12 items-center justify-center rounded-2xl transition-all duration-300 group-hover:scale-110 shadow-inner", item.bg, item.color)}>
              <item.icon className="h-6 w-6" />
            </div>
            <div className="w-full flex items-center justify-between">
              <span className="font-black text-sm uppercase tracking-tighter">{item.title}</span>
              <ArrowRight className="h-4 w-4 opacity-0 -translate-x-2 transition-all group-hover:opacity-100 group-hover:translate-x-0" />
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

export default function AdminDashboardPage(props: { params: Promise<any>, searchParams: Promise<any> }) {
  const searchParams = use(props.searchParams || Promise.resolve({}));
  const { user } = useUser();
  const db = useFirestore();

  const adminDocRef = useMemo(() => db && user ? doc(db, 'users', user.uid) : null, [db, user?.uid]);
  const { data: profile, loading } = useDoc<User>(adminDocRef);

  if (loading) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;
  if (!profile) return null;

  return (
    <div className="p-4 md:p-6 lg:p-8">
      {profile.role === 'master' ? (
        <MasterAdminDashboard profile={profile} searchParams={searchParams} />
      ) : (
        <CompanyAdminDashboard profile={profile} />
      )}
    </div>
  );
}
