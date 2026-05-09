"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  LineChart, 
  Line,
  Cell,
  PieChart,
  Pie
} from 'recharts';
import { TrendingUp, Users, Building2, Wallet, ArrowUpRight, ArrowDownRight } from "lucide-react";

const REVENUE_DATA = [
  { month: 'Jan', revenue: 4500 },
  { month: 'Fev', revenue: 5200 },
  { month: 'Mar', revenue: 6100 },
  { month: 'Abr', revenue: 5800 },
  { month: 'Mai', revenue: 7200 },
  { month: 'Jun', revenue: 8500 },
];

const PLAN_DISTRIBUTION = [
  { name: 'Mensal', value: 45, color: 'hsl(var(--primary))' },
  { name: 'Diário', value: 25, color: 'hsl(var(--accent))' },
];

const GROWTH_DATA = [
  { day: 'Seg', users: 120 },
  { day: 'Ter', users: 150 },
  { day: 'Qua', users: 180 },
  { day: 'Qui', users: 220 },
  { day: 'Sex', users: 310 },
  { day: 'Sáb', users: 450 },
  { day: 'Dom', users: 380 },
];

export default function AnalyticsPage() {
  return (
    <div className="container mx-auto p-4 md:p-8">
      <header className="mb-8">
        <h1 className="font-headline text-3xl font-bold text-primary">Relatórios do Sistema</h1>
        <p className="text-muted-foreground">Visão geral de crescimento, adesão e movimentação financeira.</p>
      </header>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <Card className="border-primary/20 bg-primary/5">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Receita Estimada</CardTitle>
            <Wallet className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">R$ 12.450,00</div>
            <p className="flex items-center gap-1 text-xs text-emerald-400">
              <ArrowUpRight className="h-3 w-3" /> +15.2% este mês
            </p>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Novas Empresas</CardTitle>
            <Building2 className="h-4 w-4 text-accent" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">+12</div>
            <p className="flex items-center gap-1 text-xs text-emerald-400">
              <ArrowUpRight className="h-3 w-3" /> +4 em relação à semana passada
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Usuários Ativos</CardTitle>
            <Users className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">1.240</div>
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              Pico de acessos: Sábados
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Taxa de Churn</CardTitle>
            <TrendingUp className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">1.2%</div>
            <p className="flex items-center gap-1 text-xs text-emerald-400">
              <ArrowDownRight className="h-3 w-3" /> -0.5% este mês
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Card className="border-border/50 bg-card/40">
          <CardHeader>
            <CardTitle>Crescimento de Receita</CardTitle>
            <CardDescription>Faturamento mensal consolidado.</CardDescription>
          </CardHeader>
          <CardContent className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={REVENUE_DATA}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--muted)/0.2)" vertical={false} />
                <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickFormatter={(v) => `R$${v}`} />
                <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))' }} />
                <Line type="monotone" dataKey="revenue" stroke="hsl(var(--primary))" strokeWidth={3} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="border-border/50 bg-card/40">
          <CardHeader>
            <CardTitle>Ciclos de Cobrança</CardTitle>
            <CardDescription>Planos ativos.</CardDescription>
          </CardHeader>
          <CardContent className="flex h-[300px] items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={PLAN_DISTRIBUTION} cx="50%" cy="50%" innerRadius={60} outerRadius={80} dataKey="value">
                  {PLAN_DISTRIBUTION.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
