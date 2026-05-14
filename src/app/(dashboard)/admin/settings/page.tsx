
"use client"

import { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useDoc, useFirestore, useUser } from '@/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { SystemConfig } from '@/lib/types';
import { useToast } from "@/hooks/use-toast";
import { 
  Save, 
  Loader2, 
  ShieldAlert, 
  Database, 
  Mail, 
  FileText, 
  Settings2,
  AlertCircle
} from "lucide-react";
import { cn } from "@/lib/utils";

export default function GlobalSettingsPage() {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();
  const [isSaving, setIsSaving] = useState(false);

  // Aguarda login para evitar erro de permissão prematuro
  const configRef = useMemo(() => db && user ? doc(db, 'system', 'config') : null, [db, user?.uid]);
  const { data: systemConfig, loading } = useDoc<SystemConfig>(configRef);

  const [formData, setFormData] = useState<Partial<SystemConfig>>({
    maintenanceMode: false,
    supportEmail: '',
    backupEnabled: false,
    backupEmail: '',
    termsOfUse: '',
  });

  useEffect(() => {
    if (systemConfig) {
      setFormData({
        maintenanceMode: systemConfig.maintenanceMode ?? false,
        supportEmail: systemConfig.supportEmail ?? '',
        backupEnabled: systemConfig.backupEnabled ?? false,
        backupEmail: systemConfig.backupEmail ?? '',
        termsOfUse: systemConfig.termsOfUse ?? '',
      });
    }
  }, [systemConfig]);

  const handleSave = async () => {
    if (!db || !configRef) return;
    setIsSaving(true);
    try {
      await setDoc(configRef, formData, { merge: true });
      toast({ 
        title: "Configurações Atualizadas",
        description: "As alterações globais foram aplicadas em todo o sistema."
      });
    } catch (error) {
      toast({ 
        variant: "destructive",
        title: "Erro ao salvar",
        description: "Não foi possível atualizar as configurações."
      });
    } finally {
      setIsSaving(false);
    }
  };

  if (loading) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;

  return (
    <div className="p-4 md:p-6 lg:p-8 space-y-8 max-w-5xl mx-auto">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-black text-primary font-headline uppercase tracking-tighter">Configurações Globais</h1>
          <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Controle de diretrizes e infraestrutura do sistema</p>
        </div>
        <Button 
          className="h-14 px-8 rounded-2xl gap-2 font-black uppercase text-xs tracking-widest shadow-xl shadow-primary/20" 
          onClick={handleSave} 
          disabled={isSaving}
        >
          {isSaving ? <Loader2 className="animate-spin h-4 w-4" /> : <Save className="h-4 w-4" />}
          Salvar Tudo
        </Button>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Manutenção e Suporte */}
        <Card className="rounded-[2rem] border-none shadow-xl bg-card/60 backdrop-blur-sm">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-500">
                <Settings2 className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-lg font-black uppercase font-headline">Operação</CardTitle>
                <CardDescription className="text-[10px] font-bold uppercase tracking-widest">Status e contatos de suporte</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center justify-between p-4 bg-background/50 rounded-2xl border border-dashed border-border/60">
              <div className="space-y-0.5">
                <Label className="text-[11px] font-black uppercase tracking-tight">Modo de Manutenção</Label>
                <p className="text-[9px] text-muted-foreground uppercase font-bold">Bloqueia o acesso de todos exceto Master Admin</p>
              </div>
              <Switch 
                checked={formData.maintenanceMode} 
                onCheckedChange={v => setFormData({...formData, maintenanceMode: v})} 
              />
            </div>
            
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">E-mail de Suporte ao Cliente</Label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground opacity-40" />
                <Input 
                  placeholder="suporte@mesadireta.com" 
                  className="h-14 rounded-2xl bg-muted/30 border-none shadow-inner font-bold pl-12"
                  value={formData.supportEmail}
                  onChange={e => setFormData({...formData, supportEmail: e.target.value})}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Segurança e Backup */}
        <Card className="rounded-[2rem] border-none shadow-xl bg-card/60 backdrop-blur-sm">
          <CardHeader>
             <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                <Database className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-lg font-black uppercase font-headline">Segurança & Backup</CardTitle>
                <CardDescription className="text-[10px] font-bold uppercase tracking-widest">Proteção de dados e integridade</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center justify-between p-4 bg-background/50 rounded-2xl border border-dashed border-border/60">
              <div className="space-y-0.5">
                <Label className="text-[11px] font-black uppercase tracking-tight">Backup Diário Automático</Label>
                <p className="text-[9px] text-muted-foreground uppercase font-bold">Envia um dump do Firestore para o e-mail</p>
              </div>
              <Switch 
                checked={formData.backupEnabled} 
                onCheckedChange={v => setFormData({...formData, backupEnabled: v})} 
              />
            </div>

            <div className={cn("space-y-2 transition-all", !formData.backupEnabled && "opacity-40 grayscale pointer-events-none")}>
              <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">E-mail para Recebimento de Backup</Label>
              <div className="relative">
                <Database className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground opacity-40" />
                <Input 
                  placeholder="seguranca@mesadireta.com" 
                  className="h-14 rounded-2xl bg-muted/30 border-none shadow-inner font-bold pl-12"
                  value={formData.backupEmail}
                  onChange={e => setFormData({...formData, backupEmail: e.target.value})}
                />
              </div>
              <div className="flex items-center gap-2 p-3 bg-primary/5 rounded-xl text-primary mt-2">
                 <AlertCircle className="h-3 w-3 shrink-0" />
                 <p className="text-[9px] font-black uppercase leading-tight">O backup é gerado às 03:00 AM (Horário de Brasília) e contém todas as transações das últimas 24h.</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Termos de Uso */}
        <Card className="md:col-span-2 rounded-[2rem] border-none shadow-xl bg-card/60 backdrop-blur-sm overflow-hidden">
          <CardHeader className="bg-muted/10 border-b border-dashed">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-500">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-lg font-black uppercase font-headline">Termos de Uso do Ecossistema</CardTitle>
                <CardDescription className="text-[10px] font-bold uppercase tracking-widest">Regras, conformidade e políticas de privacidade</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
             <Textarea 
               placeholder="Digite aqui o texto completo dos termos de uso que serão exibidos aos usuários..."
               className="min-h-[400px] rounded-none border-none bg-transparent p-8 font-mono text-sm leading-relaxed resize-none focus-visible:ring-0"
               value={formData.termsOfUse}
               onChange={e => setFormData({...formData, termsOfUse: e.target.value})}
             />
             <div className="p-4 bg-muted/20 border-t border-dashed flex items-center justify-between">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <ShieldAlert className="h-4 w-4" />
                  <span className="text-[10px] font-black uppercase tracking-widest">Qualquer alteração neste campo afeta todos os contratos vigentes.</span>
                </div>
                <span className="text-[10px] font-mono text-muted-foreground opacity-50">{formData.termsOfUse?.length || 0} caracteres</span>
             </div>
          </CardContent>
        </Card>
      </div>

      <div className="pt-8 border-t border-dashed flex justify-center opacity-30">
        <p className="text-[9px] font-black uppercase tracking-[0.4em] italic">MesaDireta Global System Infrastructure v2.5</p>
      </div>
    </div>
  );
}
