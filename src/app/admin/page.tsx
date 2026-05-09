
"use client"

import { useState, useEffect } from 'react';
import Navbar from "@/components/layout/Navbar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Building2, Search, Plus, Power, ShieldAlert, Key, Loader2, Copy, Check, Settings2, Wallet2, Save, RefreshCw } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useCollection, useFirestore, useDoc } from '@/firebase';
import { collection, doc, updateDoc, query, orderBy, addDoc, setDoc } from 'firebase/firestore';
import { Company, SystemConfig, PlanPricing } from '@/lib/types';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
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

export default function MasterAdminPage() {
  const db = useFirestore();
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Configuração do Sistema
  const configRef = db ? doc(db, 'system', 'config') : null;
  const { data: systemConfig, loading: loadingConfig } = useDoc<SystemConfig>(configRef);

  // Form states para Planos
  const [planPrices, setPlanPrices] = useState<SystemConfig['plans'] | null>(null);

  useEffect(() => {
    if (systemConfig?.plans) {
      setPlanPrices(systemConfig.plans);
    }
  }, [systemConfig]);

  // Form states para Nova Empresa
  const [newCompany, setNewCompany] = useState({
    name: '',
    slug: '',
    plan: 'basic',
    billingCycle: 'monthly',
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

  // Busca as empresas
  const companiesQuery = db ? query(collection(db, 'companies'), orderBy('createdAt', 'desc')) : null;
  const { data: companies, loading: loadingCompanies, error } = useCollection<Company>(companiesQuery);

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

    setIsSubmitting(true);
    try {
      // Cria a empresa
      const companyRef = await addDoc(collection(db, 'companies'), {
        name: newCompany.name,
        slug: newCompany.slug.toLowerCase().replace(/\s+/g, '-'),
        plan: newCompany.plan,
        billingCycle: newCompany.billingCycle,
        active: true,
        createdAt: Date.now(),
        ownerId: 'pending_setup',
        settings: {
          currency: 'BRL',
          maxTables: 100 // Padrão sem limite restritivo
        }
      });

      // Cria o usuário admin da empresa
      await addDoc(collection(db, 'users'), {
        name: newCompany.ownerName,
        email: newCompany.ownerEmail,
        role: 'admin',
        companyId: companyRef.id,
        active: true,
        createdAt: Date.now()
      });

      toast({ title: "Empresa Cadastrada!", description: `A empresa ${newCompany.name} foi registrada. Senha enviada.` });
      setIsDialogOpen(false);
      setNewCompany({ name: '', slug: '', plan: 'basic', billingCycle: 'monthly', ownerEmail: '', ownerName: '', password: '' });
    } catch (e: any) {
      toast({ variant: "destructive", title: "Erro ao cadastrar", description: e.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredCompanies = companies?.filter(c => 
    c.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    c.slug.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-background pb-24 md:pt-20">
      <Navbar />
      <main className="container mx-auto p-4">
        <header className="mb-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="font-headline text-3xl font-bold text-primary">Painel Master</h1>
            <p className="text-muted-foreground">Gestão global de empresas e precificação.</p>
          </div>

          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2 shadow-lg shadow-primary/20">
                <Plus className="h-4 w-4" /> Nova Empresa
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[550px] border-primary/20">
              <form onSubmit={handleCreateCompany}>
                <DialogHeader>
                  <DialogTitle>Cadastrar Nova Empresa</DialogTitle>
                  <DialogDescription>Configure o acesso inicial e o plano do cliente.</DialogDescription>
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
                          <SelectItem value="premium">Premium</SelectItem>
                          <SelectItem value="enterprise">Enterprise</SelectItem>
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
                  <div className="space-y-4 rounded-lg bg-muted/30 p-4 border border-border/50">
                    <Label className="text-primary font-bold">Dados do Administrador</Label>
                    <div className="grid grid-cols-2 gap-4 mt-2">
                      <Input placeholder="Nome Completo" value={newCompany.ownerName} onChange={e => setNewCompany({...newCompany, ownerName: e.target.value})} required />
                      <Input placeholder="E-mail de Acesso" type="email" value={newCompany.ownerEmail} onChange={e => setNewCompany({...newCompany, ownerEmail: e.target.value})} required />
                    </div>
                    <div className="flex gap-2">
                      <Input 
                        placeholder="Senha de Acesso" 
                        value={newCompany.password} 
                        onChange={e => setNewCompany({...newCompany, password: e.target.value})} 
                        required 
                      />
                      <Button type="button" variant="outline" size="icon" onClick={generateRandomPassword}>
                        <RefreshCw className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
                <DialogFooter>
                  <Button type="submit" disabled={isSubmitting} className="w-full">Finalizar Cadastro e Ativar</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </header>

        <Tabs defaultValue="companies" className="space-y-6">
          <TabsList className="bg-card/50 border border-border/50">
            <TabsTrigger value="companies" className="gap-2">
              <Building2 className="h-4 w-4" /> Empresas
            </TabsTrigger>
            <TabsTrigger value="plans" className="gap-2">
              <Wallet2 className="h-4 w-4" /> Gestão de Planos
            </TabsTrigger>
          </TabsList>

          <TabsContent value="companies" className="space-y-6">
            <div className="grid gap-6 md:grid-cols-3">
              <Card className="bg-primary/5 border-primary/20">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">Empresas Totais</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{companies?.length || 0}</div>
                </CardContent>
              </Card>
              <Card className="bg-emerald-500/5 border-emerald-500/20">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">Empresas Ativas</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-emerald-400">
                    {companies?.filter(c => c.active).length || 0}
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card className="bg-card/30 backdrop-blur-md border-border/50">
              <CardHeader className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <CardTitle>Lista de Clientes</CardTitle>
                <div className="relative w-full md:w-64">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input 
                    className="pl-9 h-9" 
                    placeholder="Buscar empresa ou slug..." 
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                  />
                </div>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Empresa</TableHead>
                      <TableHead>Plano / Ciclo</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Ação</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredCompanies?.map((company) => (
                      <TableRow key={company.id} className="hover:bg-muted/30">
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="font-bold">{company.name}</span>
                            <span className="text-xs text-muted-foreground">/{company.slug}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-2">
                            <Badge variant="outline" className="capitalize border-primary/30">{company.plan}</Badge>
                            <Badge variant="secondary" className="capitalize">{company.billingCycle === 'monthly' ? 'Mensal' : 'Diário'}</Badge>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge className={company.active ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/40" : "bg-destructive/20 text-destructive border-destructive/40"}>
                            {company.active ? 'Ativa' : 'Bloqueada'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="sm" onClick={() => handleToggleCompanyStatus(company)} className={company.active ? "text-destructive" : "text-emerald-400"}>
                            <Power className="h-4 w-4 mr-2" /> {company.active ? 'Bloquear' : 'Ativar'}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                    {filteredCompanies?.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                          Nenhuma empresa encontrada.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="plans" className="space-y-6">
            <div className="grid gap-6 md:grid-cols-3">
              {(['basic', 'premium', 'enterprise'] as const).map((planKey) => (
                <Card key={planKey} className="border-border/40 bg-card/40">
                  <CardHeader>
                    <CardTitle className="capitalize text-primary">{planKey}</CardTitle>
                    <CardDescription>Configure valores para este nível de serviço.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label>Preço Mensal (R$)</Label>
                      <Input 
                        type="number" 
                        placeholder="0.00"
                        value={planPrices?.[planKey]?.monthly || 0}
                        onChange={e => setPlanPrices(prev => prev ? ({
                          ...prev,
                          [planKey]: { ...prev[planKey], monthly: Number(e.target.value) }
                        }) : null)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Preço Diário (R$)</Label>
                      <Input 
                        type="number" 
                        placeholder="0.00"
                        value={planPrices?.[planKey]?.daily || 0}
                        onChange={e => setPlanPrices(prev => prev ? ({
                          ...prev,
                          [planKey]: { ...prev[planKey], daily: Number(e.target.value) }
                        }) : null)}
                      />
                    </div>
                    <div className="pt-4 border-t border-border/50">
                      <p className="text-xs text-muted-foreground italic">Nota: Este plano agora possui mesas ilimitadas.</p>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
            <div className="mt-8 flex justify-end">
              <Button onClick={handleUpdatePlans} disabled={isSubmitting} className="gap-2 px-8">
                <Save className="h-4 w-4" /> Salvar Configurações de Planos
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
