
"use client"

import { useState } from 'react';
import Navbar from "@/components/layout/Navbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Building2, Users, CreditCard, LayoutDashboard, Search } from "lucide-react";
import { Input } from "@/components/ui/input";

const MOCK_COMPANIES = [
  { id: '1', name: 'Restaurante Sabor Real', slug: 'sabor-real', plan: 'Premium', status: 'Ativo', users: 8 },
  { id: '2', name: 'Burger & Co', slug: 'burger-co', plan: 'Basic', status: 'Ativo', users: 4 },
  { id: '3', name: 'Pizzaria Toscana', slug: 'toscana', plan: 'Premium', status: 'Inativo', users: 12 },
];

export default function MasterAdminPage() {
  return (
    <div className="min-h-screen bg-background pb-24 md:pt-20">
      <Navbar />
      <main className="container mx-auto p-4">
        <header className="mb-8">
          <h1 className="font-headline text-3xl font-bold">Painel Master Admin</h1>
          <p className="text-muted-foreground">Gerenciamento global de empresas e assinaturas.</p>
        </header>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total de Empresas</CardTitle>
              <Building2 className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">124</div>
              <p className="text-xs text-muted-foreground">+5 este mês</p>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Usuários Ativos</CardTitle>
              <Users className="h-4 w-4 text-accent" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">1.250</div>
              <p className="text-xs text-muted-foreground">Em todas as empresas</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Receita Mensal (MRR)</CardTitle>
              <CreditCard className="h-4 w-4 text-emerald-400" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">R$ 15.400,00</div>
              <p className="text-xs text-muted-foreground">+8% em relação ao mês anterior</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Planos Premium</CardTitle>
              <LayoutDashboard className="h-4 w-4 text-amber-400" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">60%</div>
              <p className="text-xs text-muted-foreground">Da base de clientes</p>
            </CardContent>
          </Card>
        </div>

        <Card className="mt-8">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="font-headline">Empresas Cadastradas</CardTitle>
              <div className="relative w-64">
                <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input className="pl-8" placeholder="Buscar empresa..." />
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Empresa</TableHead>
                  <TableHead>Plano</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Usuários</TableHead>
                  <TableHead className="text-right">Ação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {MOCK_COMPANIES.map((company) => (
                  <TableRow key={company.id}>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-bold">{company.name}</span>
                        <span className="text-xs text-muted-foreground">/{company.slug}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{company.plan}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={company.status === 'Ativo' ? "default" : "destructive"}>
                        {company.status}
                      </Badge>
                    </TableCell>
                    <TableCell>{company.users}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm">Gerenciar</Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
