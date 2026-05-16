"use client"

import { useState, useEffect, use, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import { 
  TrendingUp, 
  Users, 
  Building2, 
  Wallet, 
  ArrowUpRight, 
  ArrowDownRight, 
  FileText, 
  Loader2,
  Trophy,
  Activity,
  Target,
  ArrowRight,
  ChevronRight,
  DollarSign
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

const REVENUE_DATA = [
  { month: 'Jan', revenue: 4500, trans: 120 },
  { month: 'Fev', revenue: 5200, trans: 145 },
  { month: 'Mar', revenue: 6100, trans: 180 },
  { month: 'Abr', revenue: 5800, trans: 160 },
  { month: 'Mai', revenue: 7200, trans: 210 },
  { month: 'Jun', revenue: 8500, trans: 250 },
];

const PLAN_DISTRIBUTION = [
  { name: 'Mensal (Basic)', value: 65, color: 'hsl(var(--primary))' },
  { name: 'Diário (Flex)', value: 35, color: 'hsl(var(--accent))' },
];

const TOP_ESTABLISHMENTS = [
  { name: 'Pizzaria do Chef', city: 'São Paulo', revenue: 4200, orders: 840, growth: '+12%' },
  { name: 'Burger Station', city: 'Curitiba', revenue: 3800, orders: 1250, growth: '+8%' },
  { name: 'Sushi Zen', city: 'Rio de Janeiro', revenue: 3100, orders: 560, growth: '+15%' },
  { name: 'Café de France', city: 'Belo Horizonte', revenue: 2900, orders: 920, growth: '-2%' },
];

export default function AnalyticsPage(props: { params: Promise<any>, searchParams: Promise<any> }) {
  // Desembrulha os parâmetros conforme exigido pelo Next.js 15
  use(props.params);
  use(props.searchParams);
  
  const { toast } = useToast();
  const [isGenerating, setIsGenerating] = useState(false);
  const [currentDate, setCurrentDate] = useState("");

  useEffect(() => {
    // Definimos a data apenas no cliente para evitar erro de hidratação
    setCurrentDate(new Date().toLocaleString('pt-BR'));
  }, []);

  const handleGeneratePDF = async () => {
    setIsGenerating(true);
    toast({
      title: "Processando Relatório",
      description: "Compilando dados e gráficos para o documento...",
    });
    
    try {
      // Importações dinâmicas para evitar inchaço do bundle inicial e erro no lado do servidor
      const html2canvas = (await import('html2canvas')).default;
      const { jsPDF } = await import('jspdf');
      
      const element = document.querySelector('.printable-report') as HTMLElement;
      if (!element) return;

      // Esconde elementos temporários
      const controls = element.querySelectorAll('.print\\:hidden');
      controls.forEach(c => (c as HTMLElement).style.display = 'none');

      const canvas = await html2canvas(element, {
        scale: 2, // Alta qualidade
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
        windowWidth: 1200
      });

      // Restaura elementos
      controls.forEach(c => (c as HTMLElement).style.display = '');

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
      
      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
      pdf.save(`Relatorio_MesaDireta_Intelligence_${new Date().getTime()}.pdf`);
      
      toast({
        title: "Download Concluído!",
        description: "O relatório gerencial foi salvo em seu dispositivo.",
      });
    } catch (error) {
      console.error("Erro na geração de PDF:", error);
      toast({
        variant: "destructive",
        title: "Erro na Exportação",
        description: "Verifique se o seu navegador permite downloads automáticos.",
      });
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="p-4 md:p-6 lg:p-8 space-y-8 max-w-7xl mx-auto printable-report bg-background">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6 border-b pb-8">
        <div className="space-y-1">
          <div className="flex items-center gap-2 mb-2 print:hidden">
             <Badge className="bg-primary/10 text-primary border-none font-black text-[10px] uppercase">Relatório Gerencial v2.5</Badge>
          </div>
          <h1 className="text-3xl font-black md:text-5xl text-primary uppercase font-headline leading-none tracking-tighter">Performance de Mercado</h1>
          <p className="text-sm text-muted-foreground uppercase tracking-[0.3em] font-black opacity-70">Painel Consolidado — MesaDireta Intelligence</p>
        </div>
        <div className="flex gap-3 print:hidden">
           <Button 
            className="h-16 px-8 rounded-2xl gap-3 font-black uppercase text-xs tracking-widest shadow-2xl shadow-primary/20 transition-all hover:scale-105 active:scale-95 bg-primary text-primary-foreground" 
            onClick={handleGeneratePDF}
            disabled={isGenerating}
           >
              {isGenerating ? <Loader2 className="h-5 w-5 animate-spin" /> : <FileText className="h-5 w-5" />}
              Baixar Relatório PDF
           </Button>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-4 md:gap-6 lg:grid-cols-4">
        <Card className="rounded-[2.5rem] border-none shadow-xl bg-primary text-primary-foreground overflow-hidden relative group">
          <div className="absolute top-0 right-0 -mt-4 -mr-4 h-24 w-24 bg-white/10 rounded-full blur-2xl group-hover:scale-150 transition-all duration-700" />
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-[10px] font-black uppercase tracking-widest opacity-70">Receita Estimada</CardTitle>
            <Wallet className="h-4 w-4 opacity-50" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl md:text-4xl font-black font-headline tracking-tighter leading-none">R$ 12.450,00</div>
            <p className="flex items-center gap-1 text-[9px] font-bold text-emerald-300 mt-3 uppercase">
              <ArrowUpRight className="h-3 w-3" /> +15.2% vs mês anterior
            </p>
          </CardContent>
        </Card>
        
        <Card className="rounded-[2.5rem] border-none shadow-xl bg-card/60 backdrop-blur-sm border-l-4 border-l-accent">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Ticket Médio (Licença)</CardTitle>
            <DollarSign className="h-4 w-4 text-accent opacity-50" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl md:text-4xl font-black font-headline tracking-tighter leading-none text-accent">R$ 158,20</div>
            <p className="flex items-center gap-1 text-[9px] font-bold text-muted-foreground mt-3 uppercase tracking-widest">Base consolidada 2024</p>
          </CardContent>
        </Card>

        <Card className="rounded-[2.5rem] border-none shadow-xl bg-card/60 backdrop-blur-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Usuários Ativos</CardTitle>
            <Users className="h-4 w-4 text-primary opacity-50" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl md:text-4xl font-black font-headline tracking-tighter leading-none text-primary">1.240</div>
            <p className="flex items-center gap-1 text-[9px] font-bold text-muted-foreground mt-3 uppercase">Pico aos Sábados (22:00h)</p>
          </CardContent>
        </Card>

        <Card className="rounded-[2.5rem] border-none shadow-xl bg-card/60 backdrop-blur-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Novos Parceiros</CardTitle>
            <Building2 className="h-4 w-4 text-destructive opacity-50" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl md:text-4xl font-black font-headline tracking-tighter leading-none text-foreground">+12</div>
            <p className="flex items-center gap-1 text-[9px] font-bold text-emerald-500 mt-3 uppercase">
              <ArrowUpRight className="h-3 w-3" /> +4 esta semana
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <Card className="lg:col-span-8 rounded-[3rem] border-none shadow-xl bg-card/40 backdrop-blur-md overflow-hidden">
          <CardHeader className="p-8 border-b border-dashed">
            <div className="flex items-center gap-4">
               <div className="h-12 w-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-inner">
                  <Activity className="h-6 w-6" />
               </div>
               <div>
                  <CardTitle className="text-xl font-black uppercase font-headline">Progressão de Faturamento</CardTitle>
                  <CardDescription className="text-[10px] font-bold uppercase tracking-widest">Evolução mensal consolidada da rede (Licenças).</CardDescription>
               </div>
            </div>
          </CardHeader>
          <CardContent className="h-[350px] p-8">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={REVENUE_DATA}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--muted)/0.2)" vertical={false} />
                <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={10} tickFormatter={(v) => `R$${v}`} tickLine={false} axisLine={false} />
                <Tooltip 
                  contentStyle={{ backgroundColor: 'hsl(var(--card))', borderRadius: '1.5rem', border: 'none', boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1)' }}
                  itemStyle={{ fontWeight: 'black', textTransform: 'uppercase', fontSize: '10px' }}
                />
                <Line type="monotone" dataKey="revenue" stroke="hsl(var(--primary))" strokeWidth={5} dot={{ r: 6, strokeWidth: 0, fill: 'hsl(var(--primary))' }} activeDot={{ r: 10, strokeWidth: 4, stroke: 'white' }} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-4 rounded-[3rem] border-none shadow-xl bg-card/40 backdrop-blur-md">
          <CardHeader className="p-8">
            <CardTitle className="text-xl font-black uppercase font-headline">Mix de Planos</CardTitle>
            <CardDescription className="text-[10px] font-bold uppercase tracking-widest">Distribuição percentual da base ativa.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col h-[350px] items-center justify-between pb-10">
            <div className="flex-1 w-full">
               <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie 
                    data={PLAN_DISTRIBUTION} 
                    cx="50%" 
                    cy="50%" 
                    innerRadius={70} 
                    outerRadius={100} 
                    dataKey="value"
                    paddingAngle={8}
                    stroke="none"
                  >
                    {PLAN_DISTRIBUTION.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="grid grid-cols-1 gap-3 w-full px-6">
               {PLAN_DISTRIBUTION.map(p => (
                 <div key={p.name} className="flex items-center justify-between p-3 rounded-2xl bg-muted/30 border border-dashed">
                    <div className="flex items-center gap-2">
                       <div className="h-3 w-3 rounded-full" style={{ backgroundColor: p.color }} />
                       <span className="text-[10px] font-black uppercase tracking-tighter">{p.name}</span>
                    </div>
                    <span className="text-xs font-black">{p.value}%</span>
                 </div>
               ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 mt-8">
        <Card className="lg:col-span-7 rounded-[3rem] border-none shadow-xl bg-card/40 backdrop-blur-md overflow-hidden">
           <CardHeader className="p-8 bg-muted/10 border-b border-dashed">
              <div className="flex items-center gap-3">
                 <Trophy className="h-6 w-6 text-amber-500" />
                 <CardTitle className="text-xl font-black uppercase font-headline">Ranking de Parceiros</CardTitle>
              </div>
           </CardHeader>
           <CardContent className="p-0">
              <div className="overflow-x-auto">
                 <table className="w-full text-left">
                    <thead className="bg-muted/10 border-b">
                       <tr className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">
                          <th className="px-8 py-4">Empresa / Cidade</th>
                          <th className="px-8 py-4">Faturamento</th>
                          <th className="px-8 py-4">Pedidos</th>
                          <th className="px-8 py-4 text-right">Crescimento</th>
                       </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                       {TOP_ESTABLISHMENTS.map((co, i) => (
                         <tr key={i} className="hover:bg-primary/5 transition-colors">
                            <td className="px-8 py-5">
                               <div className="flex flex-col">
                                  <span className="text-sm font-black uppercase tracking-tight">{co.name}</span>
                                  <span className="text-[9px] font-bold text-muted-foreground uppercase">{co.city}</span>
                               </div>
                            </td>
                            <td className="px-8 py-5 font-black text-xs">R$ {co.revenue.toFixed(2)}</td>
                            <td className="px-8 py-5 text-xs font-bold text-muted-foreground">{co.orders} UN</td>
                            <td className="px-8 py-5 text-right">
                               <Badge className={cn("text-[9px] font-black px-2 py-0.5", co.growth.startsWith('+') ? "bg-emerald-500/10 text-emerald-600" : "bg-destructive/10 text-destructive")}>
                                  {co.growth}
                                </Badge>
                            </td>
                         </tr>
                       ))}
                    </tbody>
                 </table>
              </div>
           </CardContent>
        </Card>

        <Card className="lg:col-span-5 rounded-[3rem] border-none shadow-xl bg-primary text-primary-foreground p-8 flex flex-col justify-between">
           <div className="space-y-6">
              <div className="flex items-center justify-between">
                 <Target className="h-10 w-10 text-white/40" />
                 <span className="text-[10px] font-black uppercase tracking-[0.3em] bg-white/20 px-3 py-1 rounded-full">Meta Mensal</span>
              </div>
              <div className="space-y-2">
                 <div className="flex justify-between items-baseline">
                    <p className="text-5xl font-black font-headline tracking-tighter">72%</p>
                    <p className="text-[10px] font-bold uppercase opacity-60 text-right">R$ 18.000 / R$ 25.000</p>
                 </div>
                 <Progress value={72} className="h-4 bg-white/20 rounded-full" />
              </div>
              <p className="text-[11px] font-bold leading-relaxed uppercase tracking-tight opacity-80">
                O ecossistema MesaDireta está com performance 12% superior ao mesmo período de 2023. A retenção de parceiros (Churn) permanece em níveis saudáveis abaixo de 2%.
              </p>
           </div>
           <div className="grid grid-cols-2 gap-4 mt-8">
              <div className="p-4 bg-white/10 rounded-3xl border border-white/10">
                 <p className="text-[9px] font-black uppercase opacity-60">Novos Leads</p>
                 <p className="text-2xl font-black font-headline">48</p>
              </div>
              <div className="p-4 bg-white/10 rounded-3xl border border-white/10">
                 <p className="text-[9px] font-black uppercase opacity-60">Renovações</p>
                 <p className="text-2xl font-black font-headline">94%</p>
              </div>
           </div>
        </Card>
      </div>

      <div className="text-center mt-12 pt-8 border-t border-dashed border-black/10 opacity-30">
        <p className="text-[10px] font-black uppercase tracking-[0.5em]">MesaDireta Smart Intelligence — Relatório Gerencial v2.5</p>
        {currentDate && <p className="text-[9px] font-bold uppercase mt-2">Documento gerado em: {currentDate}</p>}
      </div>

      <style jsx global>{`
        @media print {
          @page { margin: 10mm; size: A4 portrait; }
          body { 
            background-color: white !important; 
            color: black !important; 
            padding: 0 !important;
          }
          .printable-report {
            padding: 0 !important;
            margin: 0 !important;
            max-width: 100% !important;
            background: white !important;
          }
          .shadow-xl, .shadow-2xl {
            box-shadow: none !important;
            border: 1px solid #eee !important;
          }
          .bg-card\/40, .bg-card\/60 {
             background-color: #fcfcfc !important;
             backdrop-filter: none !important;
          }
          .recharts-responsive-container {
             background: white !important;
          }
        }
      `}</style>
    </div>
  );
}
