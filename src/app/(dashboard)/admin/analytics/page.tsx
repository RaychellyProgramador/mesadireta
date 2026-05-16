
"use client"

import { useState, useEffect, use } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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
import { TrendingUp, Users, Building2, Wallet, ArrowUpRight, ArrowDownRight, FileText, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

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

export default function AnalyticsPage(props: { params: Promise<any>, searchParams: Promise<any> }) {
  // Desembrulhando parâmetros para compatibilidade com Next.js 15
  use(props.params);
  use(props.searchParams);
  
  const { toast } = useToast();
  const [isGenerating, setIsGenerating] = useState(false);
  const [currentDate, setCurrentDate] = useState("");

  useEffect(() => {
    setCurrentDate(new Date().toLocaleString('pt-BR'));
  }, []);

  const handleGeneratePDF = async () => {
    setIsGenerating(true);
    toast({
      title: "Gerando Relatório",
      description: "Capturando dados para download automático...",
    });
    
    try {
      // Importações dinâmicas para evitar problemas de SSR
      const html2canvas = (await import('html2canvas')).default;
      const { jsPDF } = await import('jspdf');
      
      const element = document.querySelector('.printable-report') as HTMLElement;
      if (!element) return;

      // Oculta botões que não devem sair no PDF
      const controls = element.querySelectorAll('.print\\:hidden');
      controls.forEach(c => (c as HTMLElement).style.display = 'none');

      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false
      });

      // Restaura a exibição dos controles
      controls.forEach(c => (c as HTMLElement).style.display = '');

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const imgProps = pdf.getImageProperties(imgData);
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
      
      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
      pdf.save(`relatorio-mesadireta-${new Date().getTime()}.pdf`);
      
      toast({
        title: "Download Iniciado!",
        description: "O PDF foi gerado e salvo em sua pasta de downloads.",
      });
    } catch (error) {
      console.error("Erro na geração de PDF:", error);
      toast({
        variant: "destructive",
        title: "Falha na Exportação",
        description: "Não foi possível gerar o PDF automaticamente. Tente novamente.",
      });
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="p-4 md:p-6 lg:p-8 space-y-8 max-w-7xl mx-auto printable-report bg-background">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-6">
        <div>
          <h1 className="text-2xl font-bold md:text-4xl text-primary uppercase font-headline">Relatório de Performance</h1>
          <p className="text-sm text-muted-foreground mt-1 uppercase tracking-widest font-black opacity-70">Consolidado Gerencial — MesaDireta Intelligence</p>
        </div>
        <div className="flex gap-3 print:hidden">
           <Button 
            className="h-14 rounded-2xl gap-3 font-black uppercase text-xs tracking-widest shadow-2xl shadow-primary/20 transition-all hover:scale-105 active:scale-95 bg-primary text-primary-foreground" 
            onClick={handleGeneratePDF}
            disabled={isGenerating}
           >
              {isGenerating ? <Loader2 className="h-5 w-5 animate-spin" /> : <FileText className="h-5 w-5" />}
              Baixar Relatório PDF
           </Button>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 md:gap-6 lg:grid-cols-4">
        <Card className="rounded-[2.5rem] border-none shadow-xl bg-primary text-primary-foreground">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-[10px] font-black uppercase tracking-widest opacity-70">Receita Estimada</CardTitle>
            <Wallet className="h-4 w-4 opacity-50" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl md:text-3xl font-black font-headline">R$ 12.450,00</div>
            <p className="flex items-center gap-1 text-[9px] font-bold text-emerald-400 mt-1">
              <ArrowUpRight className="h-3 w-3" /> +15.2% este mês
            </p>
          </CardContent>
        </Card>
        
        <Card className="rounded-[2.5rem] border-none shadow-xl bg-card/60 backdrop-blur-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Novas Empresas</CardTitle>
            <Building2 className="h-4 w-4 text-accent opacity-50" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl md:text-3xl font-black font-headline">+12</div>
            <p className="flex items-center gap-1 text-[9px] font-bold text-emerald-500 mt-1">
              <ArrowUpRight className="h-3 w-3" /> +4 esta semana
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-[2.5rem] border-none shadow-xl bg-card/60 backdrop-blur-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Usuários Ativos</CardTitle>
            <Users className="h-4 w-4 text-primary opacity-50" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl md:text-3xl font-black font-headline">1.240</div>
            <p className="flex items-center gap-1 text-[9px] font-bold text-muted-foreground mt-1">Pico aos Sábados</p>
          </CardContent>
        </Card>

        <Card className="rounded-[2.5rem] border-none shadow-xl bg-card/60 backdrop-blur-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Taxa de Churn</CardTitle>
            <TrendingUp className="h-4 w-4 text-destructive opacity-50" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl md:text-3xl font-black font-headline">1.2%</div>
            <p className="flex items-center gap-1 text-[9px] font-bold text-emerald-500 mt-1">
              <ArrowDownRight className="h-3 w-3" /> -0.5%
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 md:mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="rounded-[3rem] border-none shadow-xl bg-card/40 backdrop-blur-md">
          <CardHeader>
            <CardTitle className="text-lg font-black uppercase font-headline">Crescimento de Receita</CardTitle>
            <CardDescription className="text-[10px] font-bold uppercase tracking-widest">Faturamento mensal consolidado (Últimos 6 meses).</CardDescription>
          </CardHeader>
          <CardContent className="h-[300px] md:h-[350px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={REVENUE_DATA}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--muted)/0.2)" vertical={false} />
                <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={10} tickFormatter={(v) => `R$${v}`} tickLine={false} axisLine={false} />
                <Tooltip 
                  contentStyle={{ backgroundColor: 'hsl(var(--card))', borderRadius: '1rem', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                  itemStyle={{ fontWeight: 'bold', textTransform: 'uppercase', fontSize: '10px' }}
                />
                <Line type="monotone" dataKey="revenue" stroke="hsl(var(--primary))" strokeWidth={4} dot={{ r: 6, strokeWidth: 0, fill: 'hsl(var(--primary))' }} activeDot={{ r: 8 }} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="rounded-[3rem] border-none shadow-xl bg-card/40 backdrop-blur-md">
          <CardHeader>
            <CardTitle className="text-lg font-black uppercase font-headline">Ciclos de Cobrança</CardTitle>
            <CardDescription className="text-[10px] font-bold uppercase tracking-widest">Distribuição percentual de planos ativos na base.</CardDescription>
          </CardHeader>
          <CardContent className="flex h-[300px] md:h-[350px] items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie 
                  data={PLAN_DISTRIBUTION} 
                  cx="50%" 
                  cy="50%" 
                  innerRadius={70} 
                  outerRadius={100} 
                  dataKey="value"
                  paddingAngle={5}
                >
                  {PLAN_DISTRIBUTION.map((entry, i) => <Cell key={i} fill={entry.color} strokeWidth={0} />)}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex flex-col gap-2 ml-4">
               {PLAN_DISTRIBUTION.map(p => (
                 <div key={p.name} className="flex items-center gap-2">
                    <div className="h-3 w-3 rounded-full" style={{ backgroundColor: p.color }} />
                    <span className="text-[10px] font-black uppercase tracking-tighter">{p.name} ({p.value}%)</span>
                 </div>
               ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="text-center mt-12 pt-8 border-t border-dashed border-black/10 opacity-30">
        <p className="text-[10px] font-black uppercase tracking-[0.5em]">MesaDireta Smart Intelligence — Relatório Gerencial v2.5</p>
        {currentDate && <p className="text-[9px] font-bold uppercase mt-2">Documento gerado em: {currentDate}</p>}
      </div>
    </div>
  );
}
