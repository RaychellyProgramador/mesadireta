
"use client"

import { useState, useMemo, useEffect, use } from 'react';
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
  Eraser,
  RefreshCw,
  AlertTriangle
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
const formatTime = (ts: number) => 
  new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

function CompanyAdminDashboard({ profile }: { profile: User }) {
  const db = useFirestore();
  const router = useRouter();

  const tablesQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(collection(db, 'tables'), where('companyId', '==', profile.companyId));
  }, [db, profile?.companyId]);
  const { data: tables } = useCollection<TableType>(tablesQuery);

  const closedOrdersQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    const startOfDay = new Date(); startOfDay.setHours(0,0,0,0);
    return query(
      collection(db, 'orders'),
      where('companyId', '==', profile.companyId),
      where('status', '==', 'closed'),
      where('closedAt', '>=', startOfDay.getTime())
    );
  }, [db, profile?.companyId]);
  const { data: closedOrders } = useCollection<Order>(closedOrdersQuery);

  const activeOrdersQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(
      collection(db, 'orders'),
      where('companyId', '==', profile.companyId),
      where('status', 'in', ['open', 'billing'])
    );
  }, [db, profile?.companyId]);
  const { data: activeOrders } = useCollection<Order>(activeOrdersQuery);

  const stats = useMemo(() => {
    const revenue = closedOrders.reduce((acc, o) => acc + (o.total || 0), 0);
    const occupied = tables.filter(t => t.status === 'occupied' || t.status === 'billing').length;
    const available = tables.filter(t => t.status === 'available').length;
    return { revenue, occupied, available, activeOrdersCount: activeOrders.length };
  }, [closedOrders, tables, activeOrders]);

  return (
    <div className="space-y-8 animate-in fade-in duration-700">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-primary font-headline uppercase tracking-tighter">Dashboard Operacional</h1>
          <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Monitoramento em tempo real do salão</p>
        </div>
        <div className="flex gap-2">
           <Button variant="outline" className="h-12 rounded-xl font-bold uppercase text-[10px] tracking-widest gap-2" onClick={() => router.push('/admin/menu')}>
              <BookOpen className="h-4 w-4" /> Gerenciar Cardápio
           </Button>
           <Button className="h-12 rounded-xl font-bold uppercase text-[10px] tracking-widest gap-2 shadow-lg shadow-primary/20" onClick={() => router.push('/waiter')}>
              <TableIcon className="h-4 w-4" /> Ver Salão
           </Button>
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card className="rounded-[2rem] border-none bg-primary text-primary-foreground shadow-2xl shadow-primary/20 transition-all hover:scale-[1.02]">
          <CardHeader className="pb-2">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] opacity-70">Faturamento Hoje</span>
              <TrendingUp className="h-5 w-5 opacity-50" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-black font-headline">{fmt(stats.revenue)}</div>
            <p className="text-[9px] font-bold uppercase tracking-widest opacity-60 mt-2">Total de vendas pagas</p>
          </CardContent>
        </Card>
        
        <Card className="rounded-[2rem] border-none bg-card shadow-xl border border-border/50 transition-all hover:bg-muted/10">
          <CardHeader className="pb-2">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">Mesas Ocupadas</span>
              <TableIcon className="h-5 w-5 text-primary/40" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-black font-headline text-primary">{stats.occupied}</div>
            <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground/60 mt-2">Capacidade total: {tables.length}</p>
          </CardContent>
        </Card>

        <Card className="rounded-[2rem] border-none bg-card shadow-xl border border-border/50 transition-all hover:bg-muted/10">
          <CardHeader className="pb-2">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">Pedidos Ativos</span>
              <ShoppingCart className="h-5 w-5 text-primary/40" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-black font-headline text-primary">{stats.activeOrdersCount}</div>
            <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground/60 mt-2">Em preparo / fechamento</p>
          </CardContent>
        </Card>

        <Card className="rounded-[2rem] border-none bg-card shadow-xl border border-border/50 transition-all hover:bg-muted/10">
          <CardHeader className="pb-2">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">Status do Salão</span>
              <Zap className="h-5 w-5 text-amber-500/40" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-black font-headline text-amber-600">{Math.round((stats.occupied / (tables.length || 1)) * 100)}%</div>
            <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground/60 mt-2">Ocupação atual</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <Card className="lg:col-span-2 rounded-[2.5rem] border-none shadow-xl bg-card/60 backdrop-blur-sm overflow-hidden">
           <CardHeader className="p-8 pb-4 bg-muted/10 border-b border-dashed">
              <CardTitle className="text-lg font-black uppercase font-headline">Movimentação Recente</CardTitle>
           </CardHeader>
           <CardContent className="p-0">
              <div className="divide-y divide-border/40">
                {closedOrders.slice(0, 5).map(order => (
                  <div key={order.id} className="flex items-center justify-between p-6 hover:bg-primary/5 transition-colors">
                     <div className="flex items-center gap-4">
                        <div className="h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center font-black text-xl">#{order.tableNumber}</div>
                        <div className="flex flex-col">
                           <span className="font-black text-sm uppercase">{order.clientName || 'Consumidor'}</span>
                           <span className="text-[10px] font-bold text-muted-foreground uppercase">{formatTime(order.closedAt!)} • {order.waiterName}</span>
                        </div>
                     </div>
                     <span className="text-lg font-black text-primary">{fmt(order.total)}</span>
                  </div>
                ))}
                {closedOrders.length === 0 && (
                  <div className="py-20 text-center opacity-30">
                     <Clock className="h-12 w-12 mx-auto mb-4" />
                     <p className="text-xs font-black uppercase tracking-widest">Nenhuma venda concluída hoje</p>
                  </div>
                )}
              </div>
           </CardContent>
        </Card>

        <Card className="rounded-[2.5rem] border-none shadow-xl bg-primary text-primary-foreground p-8 flex flex-col justify-between relative overflow-hidden group">
           <div className="absolute top-0 right-0 -mt-10 -mr-10 h-64 w-64 bg-white/10 rounded-full blur-3xl group-hover:scale-150 transition-all duration-1000" />
           <div className="relative z-10 space-y-6">
              <div className="h-16 w-16 rounded-[1.5rem] bg-white/20 flex items-center justify-center backdrop-blur-md">
                 <Users2 className="h-8 w-8" />
              </div>
              <div className="space-y-2">
                 <h3 className="text-2xl font-black uppercase font-headline leading-tight">Equipe & Acessos</h3>
                 <p className="text-xs font-bold uppercase tracking-widest opacity-80 leading-relaxed">
                   Monitore a performance dos seus garçons e gerencie códigos de acesso rápido.
                 </p>
              </div>
           </div>
           <Button variant="secondary" className="relative z-10 w-full h-16 rounded-2xl font-black uppercase text-[10px] tracking-widest mt-8 shadow-xl transition-all active:scale-95" onClick={() => router.push('/admin/staff')}>
              Gerenciar Colaboradores
           </Button>
        </Card>
      </div>
    </div>
  );
}

function PlanManagementView({ profile }: { profile: User }) {
  const db = useFirestore();
  const { toast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  
  const configRef = useMemo(() => db && profile ? doc(db, 'system', 'config') : null, [db, profile?.id]);
  const { data: config, loading } = useDoc<SystemConfig>(configRef);
  
  const [monthlyPrice, setMonthlyPrice] = useState('199,90');
  const [dailyPrice, setDailyPrice] = useState('9,90');

  useEffect(() => {
    if (config?.plans?.basic) {
      setMonthlyPrice(config.plans.basic.monthly.toString().replace('.', ','));
      setDailyPrice(config.plans.basic.daily.toString().replace('.', ','));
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
      toast({ 
        title: "Planos Atualizados!", 
        description: "Os novos valores de licença foram salvos com sucesso." 
      });
    } catch (e) {
      toast({ 
        variant: "destructive", 
        title: "Erro ao salvar", 
        description: "Não foi possível atualizar os valores dos planos." 
      });
    } finally {
      setIsSaving(false);
    }
  };

  if (loading) return (
    <div className="py-20 flex flex-col items-center justify-center gap-4">
      <Loader2 className="animate-spin text-primary h-12 w-12" />
      <p className="text-xs font-black uppercase tracking-widest text-muted-foreground animate-pulse">Carregando Configurações...</p>
    </div>
  );

  return (
    <div className="max-w-4xl mx-auto space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <header className="flex flex-col items-center text-center gap-4">
        <div className="h-20 w-20 rounded-[2rem] bg-primary/10 flex items-center justify-center text-primary shadow-inner rotate-3">
          <Wallet2 className="h-10 w-10 -rotate-3" />
        </div>
        <div>
          <h2 className="text-4xl font-black uppercase font-headline tracking-tighter">Gestão de Precificação</h2>
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-muted-foreground mt-1">Configuração central de custos e faturamento</p>
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <Card className="rounded-[3rem] border-none shadow-2xl bg-card/40 backdrop-blur-xl overflow-hidden group hover:bg-card transition-all duration-500">
           <CardHeader className="p-10 pb-6 border-b border-dashed">
             <div className="flex justify-between items-start">
                <div>
                  <CardTitle className="text-2xl font-black uppercase font-headline leading-none">Plano Basic</CardTitle>
                  <CardDescription className="text-[10px] font-black uppercase tracking-widest text-primary mt-2">CICLO MENSAL</CardDescription>
                </div>
                <Badge className="bg-primary/20 text-primary border-none font-black text-[10px]">PADRÃO</Badge>
             </div>
           </CardHeader>
           <CardContent className="p-10 space-y-6">
              <div className="space-y-3">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Valor da Mensalidade</Label>
                <div className="relative">
                  <span className="absolute left-6 top-1/2 -translate-y-1/2 font-black text-2xl text-muted-foreground opacity-30">R$</span>
                  <Input 
                    placeholder="0,00" 
                    className="h-20 rounded-3xl bg-background border-none shadow-inner font-black text-4xl pl-16 focus-visible:ring-primary/20 transition-all" 
                    value={monthlyPrice} 
                    onChange={e => setMonthlyPrice(e.target.value)}
                  />
                </div>
                <div className="p-4 bg-muted/30 rounded-2xl border border-dashed">
                  <p className="text-[10px] font-bold text-muted-foreground uppercase leading-relaxed">
                    Cobrança recorrente a cada 30 dias. Ideal para estabelecimentos com fluxo constante de clientes.
                  </p>
                </div>
              </div>
           </CardContent>
        </Card>

        <Card className="rounded-[3rem] border-none shadow-2xl bg-card/40 backdrop-blur-xl overflow-hidden group hover:bg-card transition-all duration-500">
           <CardHeader className="p-10 pb-6 border-b border-dashed">
             <div className="flex justify-between items-start">
                <div>
                  <CardTitle className="text-2xl font-black uppercase font-headline leading-none">Diária Variável</CardTitle>
                  <CardDescription className="text-[10px] font-black uppercase tracking-widest text-accent mt-2">SISTEMA PRÉ-PAGO</CardDescription>
                </div>
                <Badge className="bg-accent/20 text-accent border-none font-black text-[10px]">FLEX</Badge>
             </div>
           </CardHeader>
           <CardContent className="p-10 space-y-6">
              <div className="space-y-3">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Valor por Dia de Uso</Label>
                <div className="relative">
                  <span className="absolute left-6 top-1/2 -translate-y-1/2 font-black text-2xl text-muted-foreground opacity-30">R$</span>
                  <Input 
                    placeholder="0,00" 
                    className="h-20 rounded-3xl bg-background border-none shadow-inner font-black text-4xl pl-16 focus-visible:ring-primary/20 transition-all" 
                    value={dailyPrice} 
                    onChange={e => setDailyPrice(e.target.value)}
                  />
                </div>
                <div className="p-4 bg-muted/30 rounded-2xl border border-dashed">
                  <p className="text-[10px] font-bold text-muted-foreground uppercase leading-relaxed">
                    Custo calculado por 24h de licença ativa. Bloqueia Garçom e Cozinha automaticamente após expirar.
                  </p>
                </div>
              </div>
           </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-6">
        <Button 
          className="w-full h-24 rounded-[2.5rem] font-black uppercase text-lg tracking-[0.2em] shadow-2xl shadow-primary/20 gap-4 transition-all hover:scale-[1.01] active:scale-95 bg-primary hover:bg-primary/90" 
          onClick={handleSave} 
          disabled={isSaving}
        >
          {isSaving ? <Loader2 className="animate-spin h-8 w-8" /> : <Save className="h-8 w-8" />}
          Salvar Alterações de Mercado
        </Button>

        <div className="p-8 bg-amber-500/5 rounded-[2.5rem] border-2 border-dashed border-amber-500/20 flex items-start gap-6">
           <ShieldAlert className="h-8 w-8 text-amber-500 shrink-0 mt-1" />
           <div className="space-y-2">
              <p className="text-sm font-black uppercase tracking-tight text-amber-700">Atenção às Regras de Bloqueio</p>
              <p className="text-[11px] font-bold text-amber-600/80 uppercase leading-relaxed">
                As alterações de preço não afetam licenças já pagas, apenas novas renovações. O bloqueio operacional (Cozinha/Garçom) é ativado no momento exato em que o timestamp de expiração da empresa é menor que a hora atual do servidor.
              </p>
           </div>
        </div>
      </div>
    </div>
  );
}

function MasterAdminDashboard({ profile, searchParamsData }: { profile: User, searchParamsData: any }) {
  const db = useFirestore();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [nowStr, setNowStr] = useState('');

  useEffect(() => {
    setNowStr(new Date().toLocaleString('pt-BR'));
  }, []);
  
  const activeTab = searchParamsData?.tab || 'companies';

  const [certCompany, setCertCompany] = useState<Company | null>(null);
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);
  const [companyToDelete, setCompanyToDelete] = useState<Company | null>(null);
  const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);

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

  const configRef = useMemo(() => db && profile ? doc(db, 'system', 'config') : null, [db, profile?.id]);
  const { data: systemConfig } = useDoc<SystemConfig>(configRef);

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

  const totalMRR = useMemo(() => {
    if (!companies || !systemConfig) return 0;
    const monthlyCompanies = companies.filter(c => c.active && c.billingCycle === 'monthly').length;
    const price = systemConfig.plans?.basic?.monthly || 199.90;
    return monthlyCompanies * price;
  }, [companies, systemConfig]);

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
      const daysToAdd = parseInt(editDays) || 0;
      const currentExpiry = editingCompany.expiresAt || Date.now();
      
      const baseTime = currentExpiry > Date.now() ? currentExpiry : Date.now();
      const newExpiry = baseTime + (daysToAdd * 24 * 60 * 60 * 1000);

      await updateDoc(doc(db, 'companies', editingCompany.id), {
        name: editName,
        email: editEmail,
        accessCode: editCode,
        billingCycle: editCycle,
        expiresAt: newExpiry
      });
      toast({ title: "Licença Renovada!", description: `${editName} agora tem acesso garantido.` });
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
    setEditDays('30');
  };

  const toggleCompanyStatus = async (company: Company) => {
    if (!db) return;
    try {
      await updateDoc(doc(db, 'companies', company.id), {
        active: !company.active
      });
      toast({ title: `Empresa ${company.active ? 'Bloqueada' : 'Desbloqueada'}` });
    } catch (e) {
      toast({ variant: "destructive", title: "Erro na operação" });
    }
  };

  const handleDeleteRequest = (company: Company) => {
    setCompanyToDelete(company);
    setIsConfirmDeleteOpen(true);
  };

  const confirmDelete = async () => {
    if (!db || !companyToDelete) return;
    setIsSubmitting(true);
    try {
      await deleteDoc(doc(db, 'companies', companyToDelete.id));
      toast({ title: "Empresa Excluída", description: "O registro foi removido com sucesso." });
      setIsConfirmDeleteOpen(false);
      setCompanyToDelete(null);
    } catch (e) {
      toast({ variant: "destructive", title: "Erro ao excluir", description: "Ocorreu um problema ao tentar remover o registro." });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (activeTab === 'plans') {
    return <PlanManagementView profile={profile} />;
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-700">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-primary font-headline uppercase tracking-tighter">Gestão de Parceiros</h1>
          <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Controle global de licenças e faturamento</p>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button className="h-14 rounded-2xl gap-3 font-black uppercase text-xs tracking-widest shadow-xl shadow-primary/20 transition-all hover:scale-105 active:scale-95">
              <Plus className="h-5 w-5" /> Novo Parceiro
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
            <div className="text-4xl font-black font-headline">{fmt(totalMRR)}</div>
            <p className="text-[9px] font-bold uppercase tracking-widest opacity-60 mt-2">Baseado no plano configurado</p>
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
                            title={company.active ? 'Bloquear Empresa' : 'Desbloquear Empresa'}
                          >
                            <Power className="h-4 w-4" />
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="icon" 
                            className="h-10 w-10 rounded-xl hover:bg-destructive/10 text-destructive/40 hover:text-destructive transition-all active:scale-90"
                            onClick={() => handleDeleteRequest(company)}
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
              <p className="text-[9px] font-black uppercase text-center italic">EMITIDO EM {nowStr}</p>
              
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
                  <RefreshCw className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground opacity-40" />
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
                {isSubmitting ? <Loader2 className="animate-spin h-5 w-5" /> : 'Salvar e Renovar'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isConfirmDeleteOpen} onOpenChange={setIsConfirmDeleteOpen}>
        <AlertDialogContent className="rounded-[2.5rem] border-none shadow-2xl p-8">
          <AlertDialogHeader className="flex flex-col items-center text-center gap-4">
            <div className="h-20 w-20 rounded-3xl bg-destructive/10 text-destructive flex items-center justify-center animate-pulse">
              <AlertTriangle className="h-10 w-10" />
            </div>
            <div>
              <AlertDialogTitle className="text-2xl font-black uppercase font-headline tracking-tighter">Confirmar Exclusão</AlertDialogTitle>
              <AlertDialogDescription className="text-sm font-medium text-muted-foreground uppercase tracking-tight mt-2">
                Deseja realmente remover <span className="text-foreground font-black">{companyToDelete?.name}</span>? Esta ação é irreversível e impedirá o acesso de todos os colaboradores vinculados.
              </AlertDialogDescription>
            </div>
          </AlertDialogHeader>
          <AlertDialogFooter className="grid grid-cols-2 gap-4 mt-6">
            <AlertDialogCancel className="h-14 rounded-2xl border-2 font-black uppercase text-[10px] tracking-widest mt-0">Cancelar</AlertDialogCancel>
            <AlertDialogAction 
              className="h-14 rounded-2xl bg-destructive hover:bg-destructive/90 text-white font-black uppercase text-[10px] tracking-widest shadow-xl shadow-destructive/20"
              onClick={confirmDelete}
              disabled={isSubmitting}
            >
              {isSubmitting ? <Loader2 className="animate-spin h-4 w-4" /> : "Sim, Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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

export default function AdminDashboardPage(props: { params: Promise<any>, searchParams: Promise<any> }) {
  const resolvedParams = use(props.params);
  const resolvedSearchParams = use(props.searchParams);
  const { user } = useUser();
  const db = useFirestore();

  const adminDocRef = useMemo(() => db && user ? doc(db, 'users', user.uid) : null, [db, user?.uid]);
  const { data: profile, loading } = useDoc<User>(adminDocRef);

  if (loading) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;
  if (!profile) return null;

  return (
    <div className="p-4 md:p-6 lg:p-8">
      {profile.role === 'master' ? (
        <MasterAdminDashboard profile={profile} searchParamsData={resolvedSearchParams} />
      ) : (
        <CompanyAdminDashboard profile={profile} />
      )}
    </div>
  );
}
