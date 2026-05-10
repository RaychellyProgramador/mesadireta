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

export default function AnalyticsPage() {
  return (
    <div className="p-4 md:p-6 lg:p-8">
      <header className="mb-6 md:mb-8">
        <h1 className="text-2xl font-bold md:text-3xl text-primary">Relatórios do Sistema</h1>
        <p className="text-sm text-muted-foreground mt-1">Visão geral de crescimento e movimentação financeira.</p>
      </header>

      <div className="grid grid-cols-2 gap-3 md:gap-6 lg:grid-cols-4">
        <Card className="rounded-2xl border-primary/20 bg-primary/5">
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
        
        <Card className="rounded-2xl">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Novas Empresas</CardTitle>
            <Building2 className="h-4 w-4 text-accent" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">+12</div>
            <p className="flex items-center gap-1 text-xs text-emerald-400">
              <ArrowUpRight className="h-3 w-3" /> +4 esta semana
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Usuários Ativos</CardTitle>
            <Users className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">1.240</div>
            <p className="flex items-center gap-1 text-xs text-muted-foreground">Pico aos Sábados</p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Taxa de Churn</CardTitle>
            <TrendingUp className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">1.2%</div>
            <p className="flex items-center gap-1 text-xs text-emerald-400">
              <ArrowDownRight className="h-3 w-3" /> -0.5%
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 md:mt-8 grid grid-cols-1 gap-4 md:gap-6 lg:grid-cols-2">
        <Card className="rounded-2xl border-border/50 bg-card/40">
          <CardHeader>
            <CardTitle>Crescimento de Receita</CardTitle>
            <CardDescription>Faturamento mensal consolidado.</CardDescription>
          </CardHeader>
          <CardContent className="h-[220px] md:h-[300px]">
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

        <Card className="rounded-2xl border-border/50 bg-card/40">
          <CardHeader>
            <CardTitle>Ciclos de Cobrança</CardTitle>
            <CardDescription>Distribuição de planos ativos.</CardDescription>
          </CardHeader>
          <CardContent className="flex h-[220px] md:h-[300px] items-center justify-center">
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
