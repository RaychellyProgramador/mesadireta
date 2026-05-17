
"use client"

import { useMemo, useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { 
  WalletCards, 
  Calendar, 
  CheckCircle2, 
  XCircle, 
  Zap, 
  Loader2, 
  Info,
  ShieldAlert,
  ArrowRight,
  TrendingUp,
  Receipt,
  QrCode,
  Copy,
  LayoutGrid,
  ChefHat,
  MonitorDot,
  Smartphone,
  ShieldCheck,
  Percent
} from "lucide-react";
import { useUser, useDoc, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { doc, collection, query, where } from 'firebase/firestore';
import { User, Company, SystemConfig, Table } from '@/lib/types';
import { cn } from "@/lib/utils";
import { useToast } from '@/hooks/use-toast';

const fmt = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function MyPlanPage() {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  const userDocRef = useMemo(() => db && user ? doc(db, 'users', user.uid) : null, [db, user?.uid]);
  const { data: profile } = useDoc<User>(userDocRef);

  const companyRef = useMemo(() => db && profile?.companyId ? doc(db, 'companies', profile.companyId) : null, [db, profile?.companyId]);
  const { data: company, loading: companyLoading } = useDoc<Company>(companyRef);

  const configRef = useMemo(() => db && user ? doc(db, 'system', 'config') : null, [db, user?.uid]);
  const { data: systemConfig } = useDoc<SystemConfig>(configRef);

  const tablesQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(collection(db, 'tables'), where('companyId', '==', profile.companyId));
  }, [db, profile?.companyId]);
  const { data: tables } = useCollection<Table>(tablesQuery);

  const copyPix = (key: string) => {
    if (!key) return;
    navigator.clipboard.writeText(key);
    toast({ title: "Copiado!", description: "Chave PIX copiada para a área de transferência." });
  };

  if (companyLoading) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;
  if (!company) return null;

  const isExpired = company.expiresAt ? Date.now() > company.expiresAt : false;
  const daysRemaining = company.expiresAt 
    ? Math.ceil((company.expiresAt - Date.now()) / (1000 * 60 * 60 * 24))
    : 0;

  const currentPrice = company.billingCycle === 'monthly' 
    ? (systemConfig?.plans?.basic?.monthly || 199.90)
    : (systemConfig?.plans?.basic?.daily || 9.90);

  const tableUsagePercent = Math.min(100, ((tables?.length || 0) / (company.settings.maxTables || 1)) * 100);

  const planFeatures = [
    { name: "Gestão de Mesas Ilimitada", desc: "Controle total de status e ocupação.", icon: LayoutGrid },
    { name: "Painel da Cozinha (KDS)", desc: "Comandas digitais em tempo real.", icon: ChefHat },
    { name: "Frente de Caixa (PDV)", desc: "Fechamento de contas e emissão de recibos.", icon: MonitorDot },
    { name: "Acesso Mobile Garçom", desc: "Pedidos via smartphone ou tablet.", icon: Smartphone },
    { name: "Relatórios Gerenciais", desc: "Visão clara de faturamento e equipe.", icon: TrendingUp },
    { name: "Backup de Dados", desc: "Segurança total das suas transações.", icon: ShieldCheck },
  ];

  return (
    <div className="p-4 md:p-6 lg:p-10 space-y-10 max-w-7xl mx-auto animate-in fade-in duration-700">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-dashed pb-10">
        <div className="flex items-center gap-6">
          <div className="h-16 w-16 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-inner rotate-3">
             <WalletCards className="h-8 w-8 -rotate-3" />
          </div>
          <div>
            <h1 className="text-3xl font-black md:text-4xl text-foreground uppercase font-headline leading-none tracking-tighter">Minha Licença</h1>
            <p className="text-sm font-bold text-muted-foreground uppercase tracking-widest mt-2">Gestão de acesso e faturamento do sistema</p>
          </div>
        </div>
        
        <Badge className={cn(
          "px-6 py-3 border-none font-black text-xs rounded-2xl shadow-xl transition-all animate-pulse",
          isExpired ? "bg-destructive text-white" : "bg-emerald-500 text-white shadow-emerald-500/20"
        )}>
           {isExpired ? 'LICENÇA EXPIRADA' : 'LICENÇA ATIVA'}
        </Badge>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 space-y-8">
          <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-card/60 backdrop-blur-sm">
             <CardHeader className="p-10 pb-6 border-b border-dashed bg-muted/10">
                <div className="flex justify-between items-center">
                   <div>
                     <CardTitle className="text-3xl font-black uppercase font-headline tracking-tight">Plano {company.plan.toUpperCase()}</CardTitle>
                     <CardDescription className="text-[10px] font-black uppercase tracking-widest text-primary mt-2 flex items-center gap-2">
                       <Zap className="h-3 w-3 fill-current" />
                       Ciclo de Cobrança: {company.billingCycle === 'monthly' ? 'MENSAL RECORRENTE' : 'DIÁRIO FLEX (PAGUE O QUE USAR)'}
                     </CardDescription>
                   </div>
                   <Badge variant="outline" className="bg-background font-black text-lg py-2 px-6 rounded-2xl border-2 border-primary/20 text-primary shadow-sm">
                     R$ {currentPrice.toFixed(2)}
                   </Badge>
                </div>
             </CardHeader>
             <CardContent className="p-10 space-y-12">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                   <div className="space-y-4">
                      <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Status da Validade</Label>
                      <div className="p-8 rounded-[2.5rem] bg-background shadow-inner flex items-center gap-6 group hover:scale-[1.02] transition-all border border-transparent hover:border-primary/20">
                         <Calendar className={cn("h-12 w-12", isExpired ? "text-destructive" : "text-primary")} />
                         <div className="flex flex-col">
                            <span className="text-2xl font-black tracking-tighter">
                              {company.expiresAt ? new Date(company.expiresAt).toLocaleDateString('pt-BR') : 'Sem data'}
                            </span>
                            <span className={cn(
                              "text-[10px] font-black uppercase",
                              isExpired ? "text-destructive" : "text-emerald-500"
                            )}>
                               {isExpired ? 'EXPIRADO HÁ ' + Math.abs(daysRemaining) + ' DIAS' : daysRemaining + ' DIAS RESTANTES'}
                            </span>
                         </div>
                      </div>
                   </div>

                   <div className="space-y-4">
                      <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Uso de Limites (Mesas)</Label>
                      <div className="p-8 rounded-[2.5rem] bg-background shadow-inner space-y-4 border border-transparent hover:border-primary/20 transition-all">
                         <div className="flex justify-between items-end">
                            <div className="flex items-center gap-3">
                               <LayoutGrid className="h-6 w-6 text-primary/40" />
                               <span className="text-2xl font-black tracking-tighter">{tables?.length || 0} / {company.settings.maxTables}</span>
                            </div>
                            <span className="text-[10px] font-black uppercase text-muted-foreground">{Math.round(tableUsagePercent)}% UTILIZADO</span>
                         </div>
                         <Progress value={tableUsagePercent} className="h-3 bg-muted rounded-full" />
                      </div>
                   </div>
                </div>

                <div className="space-y-6">
                   <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Recursos Ativos na sua Licença</Label>
                   <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {planFeatures.map((f, i) => (
                        <div key={i} className="flex items-center gap-4 p-5 rounded-3xl bg-muted/20 border border-dashed border-border/60 hover:bg-muted/30 transition-colors">
                           <div className="h-10 w-10 rounded-2xl bg-white flex items-center justify-center text-primary shadow-sm">
                              <f.icon className="h-5 w-5" />
                           </div>
                           <div>
                              <p className="text-xs font-black uppercase leading-tight">{f.name}</p>
                              <p className="text-[10px] text-muted-foreground font-medium mt-0.5">{f.desc}</p>
                           </div>
                        </div>
                      ))}
                   </div>
                </div>

                <div className="p-8 rounded-[2.5rem] border-2 border-dashed bg-primary/5 border-primary/20 flex flex-col md:flex-row items-center justify-between gap-6">
                   <div className="flex items-center gap-6">
                      <div className="h-14 w-14 rounded-2xl bg-primary text-white flex items-center justify-center shadow-lg"><Info className="h-7 w-7" /></div>
                      <div className="space-y-1">
                         <p className="text-base font-black uppercase tracking-tight">Precisa de Ajuda ou Upgrade?</p>
                         <p className="text-[11px] font-bold text-muted-foreground uppercase leading-relaxed max-w-sm">
                           Para renovar, alterar o ciclo de cobrança ou aumentar o limite de mesas, entre em contato com nosso team de sucesso.
                         </p>
                      </div>
                   </div>
                   <Button className="h-16 rounded-[1.5rem] font-black uppercase text-[10px] tracking-widest px-10 shadow-xl shadow-primary/20 gap-2 transition-all hover:scale-105 active:scale-95">
                      Falar com Suporte <ArrowRight className="h-4 w-4" />
                   </Button>
                </div>
             </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-4 space-y-8">
           {systemConfig?.pixKey && (
            <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-primary/5 border-2 border-dashed border-primary/20">
               <CardHeader className="p-8 pb-4">
                  <CardTitle className="text-xl font-black uppercase font-headline flex items-center gap-3">
                    <QrCode className="h-6 w-6 text-primary" /> Renovação via PIX
                  </CardTitle>
               </CardHeader>
               <CardContent className="p-8 pt-4 space-y-8">
                  <div className="flex flex-col items-center gap-4">
                     <div className="h-64 w-64 bg-white p-6 rounded-[2.5rem] shadow-xl border-4 border-primary/10 flex items-center justify-center overflow-hidden transition-transform hover:scale-105">
                        {systemConfig.pixQrCode ? (
                          <img src={systemConfig.pixQrCode} alt="PIX QR Code" className="w-full h-full object-contain" />
                        ) : (
                          <QrCode className="h-24 w-24 text-muted/20" />
                        )}
                     </div>
                     <Badge variant="outline" className="font-black text-[10px] uppercase tracking-widest px-4 py-1.5 bg-background">ESCANEIE O QR CODE</Badge>
                  </div>
                  
                  <div className="space-y-4">
                     <div className="space-y-2">
                        <Label className="text-[10px) font-black uppercase text-muted-foreground ml-1">Chave de Pagamento</Label>
                        <div className="flex items-center gap-2 bg-background p-4 rounded-2xl shadow-inner border group">
                           <span className="font-mono font-bold text-primary truncate flex-1 text-xs">{systemConfig.pixKey}</span>
                           <Button size="icon" variant="ghost" className="h-10 w-10 rounded-xl hover:bg-primary/10" onClick={() => copyPix(systemConfig.pixKey!)}>
                              <Copy className="h-4 w-4" />
                           </Button>
                        </div>
                     </div>
                     <div className="p-6 bg-background rounded-3xl border border-dashed text-center">
                        <p className="text-[9px] font-black uppercase text-muted-foreground mb-1">Total para Renovação</p>
                        <p className="text-4xl font-black text-primary font-headline tracking-tighter">{fmt(currentPrice)}</p>
                        <p className="text-[9px] font-bold text-muted-foreground uppercase mt-2">Validade de +{company.billingCycle === 'monthly' ? '30' : '1'} dia(s)</p>
                     </div>
                  </div>
               </CardContent>
            </Card>
          )}

          <Card className="rounded-[2.5rem] border-none shadow-xl bg-card/40 backdrop-blur-sm overflow-hidden">
             <CardHeader className="bg-primary/5 border-b border-dashed p-8">
                <CardTitle className="text-lg font-black uppercase font-headline flex items-center gap-3">
                   <ShieldAlert className="h-5 w-5 text-primary" /> Regras de Conformidade
                </CardTitle>
             </CardHeader>
             <CardContent className="p-8 space-y-6">
                <ul className="space-y-5">
                  {[
                    { label: `Limite de ${company.settings.maxTables} Mesas Ativas`, ok: true },
                    { label: 'Acesso Administrativo 24/7', ok: true },
                    { label: 'Monitor de Cozinha e Garçom', ok: !isExpired },
                    { label: 'Inteligência de Vendas (BI)', ok: true },
                    { label: 'Backup Geográfico Redundante', ok: true },
                  ].map((rule, i) => (
                    <li key={i} className="flex items-start gap-3 text-[11px] font-bold uppercase tracking-tight leading-tight">
                       {rule.ok ? <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" /> : <XCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />}
                       <span className={cn(!rule.ok && "text-muted-foreground line-through")}>{rule.label}</span>
                    </li>
                  ))}
                </ul>
                <div className="pt-4 border-t border-dashed">
                   <p className="text-[9px] font-bold text-muted-foreground uppercase leading-relaxed italic">
                     * O bloqueio por expiração afeta apenas as áreas operacionais de lançamento de pedidos. O acesso aos seus dados financeiros e de caixa permanece garantido.
                   </p>
                </div>
             </CardContent>
          </Card>
        </div>
      </div>

      <div className="flex justify-center opacity-30 pt-10 pb-6">
         <p className="text-[9px] font-black uppercase tracking-[0.4em] italic text-center">MesaDireta Global Licensing v2.5 — ID: {company.id}</p>
      </div>
    </div>
  );
}
