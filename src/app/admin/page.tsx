
"use client"

import { useState } from 'react';
import Navbar from "@/components/layout/Navbar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Building2, Search, Plus, Power, ShieldAlert } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useCollection, useFirestore } from '@/firebase';
import { collection, doc, updateDoc, query, orderBy } from 'firebase/firestore';
import { Company } from '@/lib/types';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { cn } from '@/lib/utils';

export default function MasterAdminPage() {
  const db = useFirestore();
  const [searchTerm, setSearchTerm] = useState('');

  // Busca as empresas para o Master gerenciar
  const companiesQuery = db ? query(collection(db, 'companies'), orderBy('createdAt', 'desc')) : null;
  const { data: companies, loading: loadingCompanies, error } = useCollection<Company>(companiesQuery);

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
            <h1 className="font-headline text-3xl font-bold">Gestão de Empresas</h1>
            <p className="text-muted-foreground">Administre todos os restaurantes cadastrados na plataforma.</p>
          </div>
          <Button className="gap-2">
            <Plus className="h-4 w-4" /> Nova Empresa
          </Button>
        </header>

        <div className="grid gap-6 md:grid-cols-3 mb-8">
          <Card className="border-primary/20">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total de Empresas</CardTitle>
              <Building2 className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{companies?.length || 0}</div>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Ativas</CardTitle>
              <div className="h-2 w-2 rounded-full bg-emerald-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {companies?.filter(c => c.active).length || 0}
              </div>
            </CardContent>
          </Card>

          <Card>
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

        <Card>
          <CardHeader>
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <CardTitle className="font-headline text-xl">Empresas Cadastradas</CardTitle>
                <CardDescription>Visualize e controle o acesso dos clientes.</CardDescription>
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
                          <span className="text-xs text-primary">/{company.slug}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={company.plan === 'basic' ? "secondary" : "default"} className="capitalize">
                          {company.plan}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        {format(company.createdAt, "dd/MM/yyyy", { locale: ptBR })}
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
                          className={cn(
                            "gap-2",
                            company.active ? "text-destructive hover:text-destructive" : "text-emerald-400 hover:text-emerald-400"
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
