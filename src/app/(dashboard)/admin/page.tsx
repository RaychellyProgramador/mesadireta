
"use client"

import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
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
  CheckCircle2
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy, limit, doc, updateDoc } from 'firebase/firestore';
import { User, Order, Table } from '@/lib/types';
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

const fmt = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function AdminDashboardPage() {
  const router = useRouter();
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  // Perfil do Admin
  const adminDocRef = useMemo(() => db && user ? doc(db, 'users', user.uid) : null, [db, user?.uid]);
  const { data: profile } = useDoc<User>(adminDocRef);

  // Mesas Ativas
  const tablesQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(collection(db, 'tables'), where('companyId', '==', profile.companyId));
  }, [db, profile?.companyId]);
  const { data: allTables } = useCollection<Table>(tablesQuery);

  const activeTables = allTables?.filter(t => t.status !== 'available') || [];

  // Pedidos de Hoje (para receita e KPIs)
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

  // Dados para Gráfico (Últimos 10 Pedidos por valor)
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

  const releaseTable = async (table: Table) => {
    if (!db) return;
    try {
      await updateDoc(doc(db, 'tables', table.id), {
        status: 'available',
        currentOrderId: null,
        guestsCount: 0,
        waiterId: null,
        waiterName: null,
        lastUpdated: Date.now()
      });
      toast({ title: `Mesa #${table.number} liberada!` });
    } catch (e) {
      toast({ variant: "destructive", title: "Erro ao liberar mesa" });
    }
  };

  const menu = [
    { title: "Relatórios", icon: BarChart3, path: "/admin/analytics", color: "text-blue-500", bg: "bg-blue-500/10" },
    { title: "Equipe", icon: Users, path: "/admin/staff", color: "text-purple-500", bg: "bg-purple-500/10" },
    { title: "Empresa", icon: Settings, path: "/admin/company-settings", color: "text-amber-500", bg: "bg-amber-500/10" },
    { title: "Global", icon: Building2, path: "/admin/settings", color: "text-emerald-500", bg: "bg-emerald-500/10" },
  ];

  return (
    <div className="p-4 md:p-6 lg:p-8 space-y-6">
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

      {/* KPIs Rápidos */}
      <div className="grid grid-cols-2 gap-3 md:gap-6 lg:grid-cols-4">
        <Card className="rounded-2xl border-none shadow-sm bg-primary/5">
          <CardHeader className="pb-2 p-4 flex flex-row items-center justify-between">
            <CardTitle className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground">Faturamento Pago</CardTitle>
            <TrendingUp className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-xl font-bold md:text-2xl">{fmt(totalRevenue)}</div>
          </CardContent>
        </Card>
        
        <Card className="rounded-2xl border-none shadow-sm bg-amber-500/5">
          <CardHeader className="pb-2 p-4 flex flex-row items-center justify-between">
            <CardTitle className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground">Em Aberto</CardTitle>
            <ShoppingCart className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-xl font-bold md:text-2xl">{fmt(pendingRevenue)}</div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-none shadow-sm">
          <CardHeader className="pb-2 p-4 flex flex-row items-center justify-between">
            <CardTitle className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground">Mesas Ativas</CardTitle>
            <TableIcon className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-xl font-bold md:text-2xl">{activeTables.length} / {allTables?.length || 0}</div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-none shadow-sm">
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
        {/* Gráfico de Vendas */}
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

        {/* Status de Mesas Ativas */}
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
              {activeTables.slice(0, 6).map((table) => (
                <div key={table.id} className="flex items-center justify-between px-6 py-3 hover:bg-muted/30 transition-colors group">
                  <div className="flex items-center gap-3">
                    <div className={cn(
                      "flex h-8 w-8 items-center justify-center rounded-lg font-bold text-xs",
                      table.status === 'billing' ? "bg-amber-500/20 text-amber-500" : "bg-primary/20 text-primary"
                    )}>
                      #{table.number}
                    </div>
                    <div>
                      <p className="text-xs font-bold uppercase">{table.waiterName || 'Sem garçom'}</p>
                      <p className="text-[10px] text-muted-foreground">{table.guestsCount} pessoas</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={table.status === 'billing' ? "outline" : "default"} className="text-[9px] font-bold uppercase group-hover:hidden transition-all">
                      {table.status === 'occupied' ? 'Servindo' : 'Conta'}
                    </Badge>
                    <Button 
                      variant="outline" 
                      size="sm" 
                      className="hidden group-hover:flex h-7 rounded-lg text-[9px] font-bold uppercase border-emerald-500/30 text-emerald-500 hover:bg-emerald-500 hover:text-white"
                      onClick={() => releaseTable(table)}
                    >
                      <CheckCircle2 className="h-3 w-3 mr-1" /> Liberar
                    </Button>
                  </div>
                </div>
              ))}
              {activeTables.length === 0 && (
                <div className="py-12 flex flex-col items-center justify-center text-muted-foreground opacity-40">
                  <Users2 className="h-8 w-8 mb-2" />
                  <p className="text-xs font-bold">Nenhuma mesa ocupada</p>
                </div>
              )}
            </div>
            {activeTables.length > 6 && (
              <div className="p-4 text-center border-t border-dashed">
                <button className="text-[10px] font-bold uppercase text-primary hover:underline" onClick={() => router.push('/admin/company-settings')}>
                  Gerenciar todas as mesas
                </button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Atalhos Rápidos */}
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

      {/* Ultimos Pedidos */}
      <Card className="rounded-2xl border-border/50 shadow-sm overflow-hidden">
        <CardHeader>
          <CardTitle className="text-base uppercase tracking-wider font-bold">Atividade Recente</CardTitle>
          <CardDescription>Últimos pedidos realizados hoje</CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full">
            <thead className="bg-muted/20 border-y border-border/50">
              <tr className="text-[10px] uppercase font-black text-muted-foreground tracking-widest text-left">
                <th className="px-6 py-4">Mesa</th>
                <th className="px-6 py-4">Itens</th>
                <th className="px-6 py-4">Valor</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4">Horário</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {todayOrders?.slice(0, 5).map((order) => (
                <tr key={order.id} className="hover:bg-muted/10 transition-colors">
                  <td className="px-6 py-4 font-black text-sm">#{order.tableNumber}</td>
                  <td className="px-6 py-4">
                    <div className="flex flex-wrap gap-1">
                      {order.items.slice(0, 2).map((item, idx) => (
                        <Badge key={idx} variant="secondary" className="text-[10px] font-bold px-1.5 py-0 bg-muted/50">
                          {item.quantity}x {item.productName}
                        </Badge>
                      ))}
                      {order.items.length > 2 && <span className="text-[10px] text-muted-foreground font-bold">+{order.items.length - 2}</span>}
                    </div>
                  </td>
                  <td className="px-6 py-4 font-bold text-sm text-primary">{fmt(order.total)}</td>
                  <td className="px-6 py-4">
                    <Badge variant={order.status === 'closed' ? "outline" : "default"} className={cn(
                      "text-[9px] font-bold uppercase",
                      order.status === 'closed' ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20" : "bg-amber-500/10 text-amber-500 border-amber-500/20"
                    )}>
                      {order.status === 'closed' ? 'Finalizado' : 'Aberto'}
                    </Badge>
                  </td>
                  <td className="px-6 py-4 text-xs font-bold text-muted-foreground">
                    {new Date(order.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                  </td>
                </tr>
              ))}
              {(!todayOrders || todayOrders.length === 0) && (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-muted-foreground opacity-50 italic text-xs">
                    Nenhum pedido registrado hoje até o momento.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
