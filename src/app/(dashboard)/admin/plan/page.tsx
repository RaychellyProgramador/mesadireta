
"use client"

import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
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
  Copy
} from "lucide-react";
import { useUser, useDoc, useFirestore } from '@/firebase';
import { doc } from 'firebase/firestore';
import { User, Company, SystemConfig } from '@/lib/types';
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

  return (
    <div className="p-4 md:p-6 lg:p-10 space-y-10 max-w-6xl mx-auto animate-in fade-in duration-700">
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-8">
          <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-card/60 backdrop-blur-sm">
             <CardHeader className="p-10 pb-6 border-b border-dashed bg-muted/10">
                <div className="flex justify-between items-center">
                   <div>
                     <CardTitle className="text-2xl font-black uppercase font-headline">Plano {company.plan.toUpperCase()}</CardTitle>
                     <CardDescription className="text-[10px] font-black uppercase tracking-widest text-primary mt-2">
                       Ciclo de Cobrança: {company.billingCycle === 'monthly' ? 'MENSAL' : 'DIÁRIO (VARIÁVEL)'}
                     </CardDescription>
                   </div>
                   <div className="h-14 w-14 rounded-2xl bg-primary text-white flex items-center justify-center shadow-lg shadow-primary/20">
                     <Zap className="h-7 w-7 fill-current" />
                   </div>
                </div>
             </CardHeader>
             <CardContent className="p-10 space-y-10">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                   <div className="space-y-4">
                      <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Vencimento da Licença</Label>
                      <div className="p-6 rounded-[2rem] bg-background shadow-inner flex items-center gap-6 group hover:scale-[1.02] transition-all">
                         <Calendar className={cn("h-10 w-10", isExpired ? "text-destructive" : "text-primary")} />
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
                      <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Custo de Renovação</Label>
                      <div className="p-6 rounded-[2rem] bg-background shadow-inner flex items-center gap-6 group hover:scale-[1.02] transition-all">
                         <TrendingUp className="h-10 w-10 text-emerald-500" />
                         <div className="flex flex-col">
                            <span className="text-2xl font-black tracking-tighter">{fmt(currentPrice)}</span>
                            <span className="text-[10px] font-black uppercase text-muted-foreground">POR {company.billingCycle === 'monthly' ? 'MÊS' : 'DIA'}</span>
                         </div>
                      </div>
                   </div>
                </div>

                <div className="p-8 rounded-[2rem] border-2 border-dashed bg-primary/5 border-primary/20 flex flex-col md:flex-row items-center justify-between gap-6">
                   <div className="flex items-center gap-6">
                      <div className="h-12 w-12 rounded-2xl bg-primary text-white flex items-center justify-center shadow-lg"><Info className="h-6 w-6" /></div>
                      <div className="space-y-1">
                         <p className="text-sm font-black uppercase tracking-tight">Como renovar meu acesso?</p>
                         <p className="text-[11px] font-bold text-muted-foreground uppercase leading-relaxed max-w-sm">
                           Para garantir a continuidade operacional, realize o pagamento via PIX abaixo e envie o comprovante para nosso suporte.
                         </p>
                      </div>
                   </div>
                   <Button className="h-14 rounded-2xl font-black uppercase text-[10px] tracking-widest px-8 shadow-xl shadow-primary/20 gap-2">
                      Falar com Suporte <ArrowRight className="h-4 w-4" />
                   </Button>
                </div>
             </CardContent>
          </Card>

          {systemConfig?.pixKey && (
            <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-primary/5 border-2 border-dashed border-primary/20">
               <CardHeader className="p-10 pb-4">
                  <CardTitle className="text-xl font-black uppercase font-headline flex items-center gap-3">
                    <QrCode className="h-6 w-6 text-primary" /> Pagamento de Renovação
                  </CardTitle>
               </CardHeader>
               <CardContent className="p-10 pt-4 grid grid-cols-1 md:grid-cols-2 gap-10 items-center">
                  <div className="flex flex-col items-center gap-4">
                     <div className="h-56 w-56 bg-white p-4 rounded-[2rem] shadow-xl border-4 border-primary/10 flex items-center justify-center overflow-hidden">
                        {systemConfig.pixQrCode ? (
                          <img src={systemConfig.pixQrCode} alt="PIX QR Code" className="w-full h-full object-contain" />
                        ) : (
                          <QrCode className="h-20 w-20 text-muted/20" />
                        )}
                     </div>
                     <Badge variant="outline" className="font-black text-[10px] uppercase tracking-widest px-4 py-1">QR CODE PIX</Badge>
                  </div>
                  <div className="space-y-6">
                     <div className="space-y-2">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Chave PIX do Sistema</Label>
                        <div className="flex items-center gap-2 bg-background p-4 rounded-2xl shadow-inner border group">
                           <span className="font-mono font-bold text-primary truncate flex-1">{systemConfig.pixKey}</span>
                           <Button size="icon" variant="ghost" className="h-10 w-10 rounded-xl hover:bg-primary/10" onClick={() => copyPix(systemConfig.pixKey!)}>
                              <Copy className="h-4 w-4" />
                           </Button>
                        </div>
                     </div>
                     <div className="p-5 bg-background rounded-2xl border border-dashed text-center">
                        <p className="text-[9px] font-black uppercase text-muted-foreground mb-1">Valor a Transferir</p>
                        <p className="text-3xl font-black text-primary font-headline tracking-tighter">{fmt(currentPrice)}</p>
                     </div>
                  </div>
               </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-8">
          <Card className="rounded-[2.5rem] border-none shadow-xl bg-card/40 backdrop-blur-sm overflow-hidden">
             <CardHeader className="bg-primary/5 border-b border-dashed">
                <CardTitle className="text-lg font-black uppercase font-headline flex items-center gap-3">
                   <ShieldAlert className="h-5 w-5 text-primary" /> Regras do Plano
                </CardTitle>
             </CardHeader>
             <CardContent className="p-8 space-y-6">
                <ul className="space-y-4">
                  {[
                    { label: `Limite de ${company.settings.maxTables} Mesas Ativas`, ok: true },
                    { label: 'Acesso Administrativo Completo', ok: true },
                    { label: 'Cozinha e Garçom Liberados', ok: !isExpired },
                    { label: 'Relatórios de Vendas Diários', ok: true },
                    { label: 'Backup Automático de Dados', ok: true },
                  ].map((rule, i) => (
                    <li key={i} className="flex items-center gap-3 text-[11px] font-bold uppercase tracking-tight">
                       {rule.ok ? <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" /> : <XCircle className="h-4 w-4 text-destructive shrink-0" />}
                       <span className={cn(!rule.ok && "text-muted-foreground line-through")}>{rule.label}</span>
                    </li>
                  ))}
                </ul>
             </CardContent>
          </Card>

          <Card className="rounded-[2.5rem] border-none shadow-xl bg-emerald-500 text-white overflow-hidden relative group">
             <div className="absolute top-0 right-0 -mt-4 -mr-4 h-32 w-32 bg-white/10 rounded-full blur-3xl group-hover:scale-150 transition-all duration-700" />
             <CardHeader>
                <CardTitle className="text-lg font-black uppercase font-headline">Status do Caixa</CardTitle>
             </CardHeader>
             <CardContent className="space-y-4">
                <p className="text-[11px] font-bold uppercase leading-relaxed opacity-90">
                  O painel de Caixa e Gerenciamento Administrativo nunca são bloqueados, permitindo que você visualize seus dados mesmo após a expiração.
                </p>
                <div className="h-px bg-white/20 border-dashed border" />
                <div className="flex items-center gap-2">
                   <Receipt className="h-5 w-5" />
                   <span className="text-[10px] font-black uppercase tracking-widest">Faturamento em dia</span>
                </div>
             </CardContent>
          </Card>
        </div>
      </div>

      <div className="flex justify-center opacity-30 pt-10">
         <p className="text-[9px] font-black uppercase tracking-[0.4em] italic text-center">MesaDireta Global Licensing v2.5 — ID: {company.id}</p>
      </div>
    </div>
  );
}
