
"use client"

import { useState } from 'react';
import Navbar from "@/components/layout/Navbar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Building2, Search, Plus, Power, ShieldAlert, Key, Loader2, Copy, Check } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useCollection, useFirestore } from '@/firebase';
import { collection, doc, updateDoc, query, orderBy, addDoc, serverTimestamp } from 'firebase/firestore';
import { Company } from '@/lib/types';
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

export default function MasterAdminPage() {
  const db = useFirestore();
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);

  // Form states
  const [newCompany, setNewCompany] = useState({
    name: '',
    slug: '',
    plan: 'basic',
    ownerEmail: '',
    ownerName: '',
    password: ''
  });

  // Busca as empresas para o Master gerenciar
  const companiesQuery = db ? query(collection(db, 'companies'), orderBy('createdAt', 'desc')) : null;
  const { data: companies, loading: loadingCompanies, error } = useCollection<Company>(companiesQuery);

  const generatePassword = () => {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()";
    let password = "";
    for (let i = 0; i < 12; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setNewCompany(prev => ({ ...prev, password }));
    toast({
      title: "Senha Gerada",
      description: "Uma nova senha segura foi gerada.",
    });
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast({
      description: "Senha copiada para a área de transferência.",
    });
  };

  const handleToggleCompanyStatus = (company: Company) => {
    if (!db) return;
    const ref = doc(db, 'companies', company.id);
    const newStatus = !company.active;
    
    updateDoc(ref, { active: newStatus })
      .catch(async (error) => {
        const permissionError = new FirestorePermissionError({
          path: ref.path,
          operation: 'update',
          requestResourceData: { active: newStatus },
        });
        errorEmitter.emit('permission-error', permissionError);
      });
  };

  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db) return;

    setIsSubmitting(true);
    try {
      // 1. Cria o documento da empresa
      const companyRef = await addDoc(collection(db, 'companies'), {
        name: newCompany.name,
        slug: newCompany.slug.toLowerCase().replace(/\s+/g, '-'),
        plan: newCompany.plan,
        active: true,
        createdAt: Date.now(),
        ownerId: 'pending_setup', // Em um fluxo real, criaríamos o user auth primeiro
        settings: {
          currency: 'BRL',
          maxTables: newCompany.plan === 'premium' ? 50 : 10
        }
      });

      // 2. Simula criação do usuário admin (Em produção isso usaria uma Cloud Function ou Admin SDK)
      // Aqui apenas registramos a intenção ou criamos o doc do usuário se as regras permitirem
      await addDoc(collection(db, 'users'), {
        name: newCompany.ownerName,
        email: newCompany.ownerEmail,
        role: 'admin',
        companyId: companyRef.id,
        active: true,
        createdAt: Date.now()
      });

      toast({
        title: "Empresa Cadastrada!",
        description: `A empresa ${newCompany.name} foi registrada com sucesso.`,
      });
      
      setIsDialogOpen(false);
      setNewCompany({
        name: '',
        slug: '',
        plan: 'basic',
        ownerEmail: '',
        ownerName: '',
        password: ''
      });
    } catch (e: any) {
      toast({
        variant: "destructive",
        title: "Erro ao cadastrar",
        description: e.message || "Ocorreu um erro inesperado.",
      });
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
        {error && (
          <div className="mb-6 flex items-center gap-3 rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-destructive">
            <ShieldAlert className="h-5 w-5" />
            <div className="flex flex-col">
              <span className="font-bold">Erro de Acesso</span>
              <span className="text-sm">Você não tem permissão para visualizar a lista de empresas.</span>
            </div>
          </div>
        )}

        <header className="mb-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="font-headline text-3xl font-bold text-foreground">Gestão de Empresas</h1>
            <p className="text-muted-foreground">Administre todos os restaurantes cadastrados na plataforma.</p>
          </div>

          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2 shadow-lg shadow-primary/20">
                <Plus className="h-4 w-4" /> Nova Empresa
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[500px]">
              <form onSubmit={handleCreateCompany}>
                <DialogHeader>
                  <DialogTitle className="font-headline text-2xl">Cadastrar Empresa</DialogTitle>
                  <DialogDescription>
                    Preencha os dados abaixo para criar uma nova conta de cliente.
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="name">Nome da Empresa</Label>
                      <Input 
                        id="name" 
                        placeholder="Ex: Restaurante do Juca" 
                        value={newCompany.name}
                        onChange={e => setNewCompany({...newCompany, name: e.target.value})}
                        required 
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="slug">Slug / URL</Label>
                      <Input 
                        id="slug" 
                        placeholder="restaurante-juca" 
                        value={newCompany.slug}
                        onChange={e => setNewCompany({...newCompany, slug: e.target.value})}
                        required 
                      />
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="plan">Plano de Assinatura</Label>
                    <Select 
                      value={newCompany.plan} 
                      onValueChange={v => setNewCompany({...newCompany, plan: v as any})}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione o plano" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="basic">Plano Básico (10 mesas)</SelectItem>
                        <SelectItem value="premium">Plano Premium (50 mesas)</SelectItem>
                        <SelectItem value="master">Plano Enterprise (Ilimitado)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="border-t pt-4 mt-2">
                    <h3 className="text-sm font-bold mb-3 text-primary">Dados do Administrador</h3>
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="ownerName">Nome Completo</Label>
                          <Input 
                            id="ownerName" 
                            placeholder="João Silva" 
                            value={newCompany.ownerName}
                            onChange={e => setNewCompany({...newCompany, ownerName: e.target.value})}
                            required 
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="ownerEmail">E-mail</Label>
                          <Input 
                            id="ownerEmail" 
                            type="email" 
                            placeholder="joao@email.com" 
                            value={newCompany.ownerEmail}
                            onChange={e => setNewCompany({...newCompany, ownerEmail: e.target.value})}
                            required 
                          />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="password">Senha de Acesso</Label>
                        <div className="flex gap-2">
                          <div className="relative flex-1">
                            <Input 
                              id="password" 
                              type="text" 
                              placeholder="Mínimo 8 caracteres" 
                              value={newCompany.password}
                              onChange={e => setNewCompany({...newCompany, password: e.target.value})}
                              required 
                            />
                            {newCompany.password && (
                              <Button 
                                type="button" 
                                variant="ghost" 
                                size="icon" 
                                className="absolute right-1 top-1 h-8 w-8"
                                onClick={() => copyToClipboard(newCompany.password)}
                              >
                                {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                              </Button>
                            )}
                          </div>
                          <Button type="button" variant="outline" onClick={generatePassword} className="shrink-0 gap-2">
                            <Key className="h-4 w-4" /> Gerar
                          </Button>
                        </div>
                        <p className="text-[10px] text-muted-foreground italic">
                          * Copie a senha e envie ao cliente. Ela não será exibida novamente.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="ghost" type="button" onClick={() => setIsDialogOpen(false)}>Cancelar</Button>
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : "Finalizar Cadastro"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </header>

        <div className="grid gap-6 md:grid-cols-3 mb-8">
          <Card className="border-primary/20 bg-card/50 backdrop-blur-sm">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total de Empresas</CardTitle>
              <Building2 className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{companies?.length || 0}</div>
            </CardContent>
          </Card>
          
          <Card className="bg-card/50 backdrop-blur-sm">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Ativas</CardTitle>
              <div className="h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {companies?.filter(c => c.active).length || 0}
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card/50 backdrop-blur-sm">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Planos Premium</CardTitle>
              <Badge variant="outline" className="text-primary border-primary/30">Premium</Badge>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {companies?.filter(c => c.plan === 'premium' || c.plan === 'master').length || 0}
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="border-border/40 bg-card/30 backdrop-blur-md">
          <CardHeader>
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <CardTitle className="font-headline text-xl">Empresas Cadastradas</CardTitle>
                <CardDescription>Visualize e controle o acesso dos clientes.</CardDescription>
              </div>
              <div className="relative w-full md:w-80">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input 
                  className="pl-10 bg-background/50" 
                  placeholder="Buscar por nome ou slug..." 
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent border-border/60">
                  <TableHead>Empresa / URL</TableHead>
                  <TableHead>Plano</TableHead>
                  <TableHead>Criado em</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingCompanies ? (
                  <TableRow><TableCell colSpan={5} className="text-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary" />
                    <span className="text-sm mt-2 block">Carregando empresas...</span>
                  </TableCell></TableRow>
                ) : filteredCompanies?.length === 0 ? (
                  <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">Nenhuma empresa encontrada.</TableCell></TableRow>
                ) : (
                  filteredCompanies?.map((company) => (
                    <TableRow key={company.id} className="border-border/40 hover:bg-muted/30">
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-bold">{company.name}</span>
                          <span className="text-xs text-primary font-mono">/{company.slug}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={company.plan === 'basic' ? "secondary" : "default"} className="capitalize">
                          {company.plan}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {company.createdAt ? format(company.createdAt, "dd/MM/yyyy", { locale: ptBR }) : '-'}
                      </TableCell>
                      <TableCell>
                        <Badge variant={company.active ? "outline" : "destructive"} className={cn(
                          "transition-all",
                          company.active ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" : ""
                        )}>
                          {company.active ? 'Ativa' : 'Bloqueada'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className={cn(
                            "gap-2 hover:bg-transparent",
                            company.active ? "text-destructive hover:text-red-400" : "text-emerald-400 hover:text-emerald-300"
                          )}
                          onClick={() => handleToggleCompanyStatus(company)}
                        >
                          <Power className="h-3 w-3" />
                          {company.active ? 'Bloquear' : 'Ativar'}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
