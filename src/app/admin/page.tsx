
"use client"

import { useState } from 'react';
import Navbar from "@/components/layout/Navbar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Building2, Users, CreditCard, LayoutDashboard, Search, Settings, Megaphone, ShieldAlert, Save } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCollection, useDoc, useFirestore } from '@/firebase';
import { collection, doc, updateDoc, query, orderBy } from 'firebase/firestore';
import { Company, SystemConfig } from '@/lib/types';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useToast } from '@/hooks/use-toast';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

export default function MasterAdminPage() {
  const db = useFirestore();
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');

  // Firebase Data
  const companiesQuery = db ? query(collection(db, 'companies'), orderBy('createdAt', 'desc')) : null;
  const { data: companies, loading: loadingCompanies } = useCollection<Company>(companiesQuery);
  
  const systemConfigRef = db ? doc(db, 'system', 'config') : null;
  const { data: systemConfig, loading: loadingConfig } = useDoc<SystemConfig>(systemConfigRef);

  const handleToggleCompanyStatus = (company: Company) => {
    if (!db) return;
    const ref = doc(db, 'companies', company.id);
    updateDoc(ref, { active: !company.active })
      .catch(async (error) => {
        const permissionError = new FirestorePermissionError({
          path: ref.path,
          operation: 'update',
          requestResourceData: { active: !company.active },
        });
        errorEmitter.emit('permission-error', permissionError);
      });
  };

  const handleUpdateSystemConfig = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!db || !systemConfig) return;

    const formData = new FormData(e.currentTarget);
    const updateData = {
      maintenanceMode: formData.get('maintenanceMode') === 'on',
      announcement: formData.get('announcement') as string,
      supportEmail: formData.get('supportEmail') as string,
    };

    const ref = doc(db, 'system', 'config');
    updateDoc(ref, updateData)
      .then(() => {
        toast({
          title: "Configurações atualizadas",
          description: "As alterações globais foram aplicadas com sucesso.",
        });
      })
      .catch(async (error) => {
        const permissionError = new FirestorePermissionError({
          path: ref.path,
          operation: 'update',
          requestResourceData: updateData,
        });
        errorEmitter.emit('permission-error', permissionError);
      });
  };

  const filteredCompanies = companies?.filter(c => 
    c.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    c.slug.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-background pb-24 md:pt-20">
      <Navbar />
      <main className="container mx-auto p-4">
        <header className="mb-8">
          <h1 className="font-headline text-3xl font-bold">Painel Master Admin</h1>
          <p className="text-muted-foreground">Gerenciamento global de empresas, usuários e plataforma.</p>
        </header>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4 mb-8">
          <Card className="border-primary/20">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total de Empresas</CardTitle>
              <Building2 className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{companies?.length || 0}</div>
              <p className="text-xs text-muted-foreground">Empresas cadastradas no sistema</p>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Empresas Ativas</CardTitle>
              <Users className="h-4 w-4 text-accent" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {companies?.filter(c => c.active).length || 0}
              </div>
              <p className="text-xs text-muted-foreground">Acesso liberado no momento</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Planos Premium</CardTitle>
              <CreditCard className="h-4 w-4 text-emerald-400" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {companies?.filter(c => c.plan === 'premium' || c.plan === 'master').length || 0}
              </div>
              <p className="text-xs text-muted-foreground">Clientes com recursos avançados</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Status do Sistema</CardTitle>
              <ShieldAlert className={cn("h-4 w-4", systemConfig?.maintenanceMode ? "text-destructive" : "text-emerald-500")} />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {systemConfig?.maintenanceMode ? "Manutenção" : "Operacional"}
              </div>
              <p className="text-xs text-muted-foreground">Status global da plataforma</p>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="companies" className="space-y-6">
          <TabsList className="bg-card border w-full justify-start h-12 p-1">
            <TabsTrigger value="companies" className="gap-2 px-6">
              <Building2 className="h-4 w-4" /> Empresas
            </TabsTrigger>
            <TabsTrigger value="config" className="gap-2 px-6">
              <Settings className="h-4 w-4" /> Configurações Globais
            </TabsTrigger>
          </TabsList>

          <TabsContent value="companies">
            <Card>
              <CardHeader>
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div>
                    <CardTitle className="font-headline text-xl">Gestão de Empresas</CardTitle>
                    <CardDescription>Visualize e controle o acesso de todos os restaurantes.</CardDescription>
                  </div>
                  <div className="relative w-full md:w-80">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input 
                      className="pl-10" 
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
                    <TableRow>
                      <TableHead>Empresa / URL</TableHead>
                      <TableHead>Plano</TableHead>
                      <TableHead>Criado em</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingCompanies ? (
                      <TableRow><TableCell colSpan={5} className="text-center py-8">Carregando empresas...</TableCell></TableRow>
                    ) : filteredCompanies?.length === 0 ? (
                      <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">Nenhuma empresa encontrada.</TableCell></TableRow>
                    ) : (
                      filteredCompanies?.map((company) => (
                        <TableRow key={company.id}>
                          <TableCell>
                            <div className="flex flex-col">
                              <span className="font-bold">{company.name}</span>
                              <span className="text-xs text-muted-foreground text-primary">/{company.slug}</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant={company.plan === 'basic' ? "secondary" : "default"} className="capitalize">
                              {company.plan}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs">
                            {format(company.createdAt, "dd 'de' MMM, yyyy", { locale: ptBR })}
                          </TableCell>
                          <TableCell>
                            <Badge variant={company.active ? "default" : "destructive"} className={cn(
                              company.active ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" : ""
                            )}>
                              {company.active ? 'Ativa' : 'Bloqueada'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button 
                              variant="outline" 
                              size="sm" 
                              className={cn(company.active ? "text-destructive hover:text-destructive" : "text-emerald-400 hover:text-emerald-400")}
                              onClick={() => handleToggleCompanyStatus(company)}
                            >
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
          </TabsContent>

          <TabsContent value="config">
            <div className="grid gap-6 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <Settings className="h-5 w-5 text-primary" />
                    <CardTitle className="font-headline text-xl">Configurações do Sistema</CardTitle>
                  </div>
                  <CardDescription>Controle o comportamento global da plataforma.</CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleUpdateSystemConfig} className="space-y-6">
                    <div className="flex items-center justify-between rounded-lg border p-4 bg-muted/20">
                      <div className="space-y-0.5">
                        <Label className="text-base">Modo Manutenção</Label>
                        <CardDescription>Bloqueia o acesso de todos os usuários (exceto Master Admin).</CardDescription>
                      </div>
                      <Switch 
                        name="maintenanceMode" 
                        defaultChecked={systemConfig?.maintenanceMode} 
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="supportEmail">E-mail de Suporte Técnico</Label>
                      <Input 
                        id="supportEmail" 
                        name="supportEmail" 
                        defaultValue={systemConfig?.supportEmail} 
                        placeholder="suporte@mesadireta.com"
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center gap-2 mb-1">
                        <Megaphone className="h-4 w-4 text-accent" />
                        <Label htmlFor="announcement">Comunicado Global</Label>
                      </div>
                      <Textarea 
                        id="announcement" 
                        name="announcement" 
                        defaultValue={systemConfig?.announcement}
                        placeholder="Ex: Teremos uma atualização programada hoje às 23:00..."
                        className="min-h-[100px]"
                      />
                      <p className="text-[10px] text-muted-foreground">Esta mensagem aparecerá no dashboard de todos os clientes.</p>
                    </div>

                    <Button type="submit" className="w-full gap-2 py-6 text-lg font-bold">
                      <Save className="h-5 w-5" /> Salvar Configurações Globais
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="h-5 w-5 text-amber-500" />
                    <CardTitle className="font-headline text-xl">Ações Críticas</CardTitle>
                  </div>
                  <CardDescription>Ações que afetam a infraestrutura da plataforma.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-4">
                    <h4 className="font-bold text-destructive mb-2">Logs de Erros de Permissão</h4>
                    <p className="text-xs text-muted-foreground mb-4">
                      Monitore tentativas de acesso não autorizado ou erros críticos de regras de segurança.
                    </p>
                    <Button variant="outline" className="w-full border-destructive/30 text-destructive hover:bg-destructive/10">
                      Ver Logs do Console
                    </Button>
                  </div>
                  
                  <div className="rounded-lg border p-4 bg-secondary/20">
                    <h4 className="font-bold mb-2">Backup do Sistema</h4>
                    <p className="text-xs text-muted-foreground mb-4">
                      Gere um snapshot completo do estado atual das empresas e planos.
                    </p>
                    <Button variant="outline" className="w-full">
                      Agendar Exportação
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

function cn(...classes: any[]) {
  return classes.filter(Boolean).join(' ');
}
