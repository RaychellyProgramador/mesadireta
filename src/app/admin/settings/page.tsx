"use client"

import { useState, useEffect } from 'react';
import Navbar from "@/components/layout/Navbar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useDoc, useFirestore } from '@/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { SystemConfig } from '@/lib/types';
import { useToast } from "@/hooks/use-toast";
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { Save, ShieldAlert, Megaphone, Mail, Loader2 } from "lucide-react";

export default function GlobalSettingsPage() {
  const db = useFirestore();
  const { toast } = useToast();
  const [isSaving, setIsSaving] = useState(false);

  // Referência para o documento de configuração global
  const configRef = db ? doc(db, 'system', 'config') : null;
  const { data: systemConfig, loading } = useDoc<SystemConfig>(configRef);

  // Estado local para o formulário
  const [formData, setFormData] = useState<Partial<SystemConfig>>({
    maintenanceMode: false,
    announcement: '',
    supportEmail: ''
  });

  // Sincroniza estado local com dados do Firestore quando carregado
  useEffect(() => {
    if (systemConfig) {
      setFormData({
        maintenanceMode: systemConfig.maintenanceMode ?? false,
        announcement: systemConfig.announcement ?? '',
        supportEmail: systemConfig.supportEmail ?? ''
      });
    }
  }, [systemConfig]);

  const handleSave = async () => {
    if (!db || !configRef) return;

    setIsSaving(true);
    setDoc(configRef, formData, { merge: true })
      .then(() => {
        toast({
          title: "Configurações Salvas",
          description: "As alterações globais foram aplicadas com sucesso.",
        });
      })
      .catch((e) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: configRef.path,
          operation: 'update',
          requestResourceData: formData
        }));
      })
      .finally(() => setIsSaving(false));
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-24 md:pt-20">
      <Navbar />
      <main className="container mx-auto max-w-4xl p-4">
        <header className="mb-8">
          <h1 className="font-headline text-3xl font-bold text-primary">Configurações Globais</h1>
          <p className="text-muted-foreground">Controle parâmetros fundamentais que afetam todo o ecossistema do MesaDireta.</p>
        </header>

        <div className="grid gap-6">
          {/* Modo de Manutenção */}
          <Card className="border-destructive/20 bg-destructive/5">
            <CardHeader className="flex flex-row items-center gap-4">
              <div className="rounded-full bg-destructive/10 p-2">
                <ShieldAlert className="h-6 w-6 text-destructive" />
              </div>
              <div>
                <CardTitle>Modo de Manutenção</CardTitle>
                <CardDescription>Bloqueia o acesso de todos os clientes ao sistema.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="flex items-center justify-between">
              <div className="space-y-1">
                <Label htmlFor="maintenance-mode" className="text-base font-semibold">
                  Ativar Bloqueio Global
                </Label>
                <p className="text-sm text-muted-foreground">
                  Quando ativado, apenas Master Admins podem acessar as funcionalidades.
                </p>
              </div>
              <Switch 
                id="maintenance-mode"
                checked={formData.maintenanceMode}
                onCheckedChange={(v) => setFormData(prev => ({ ...prev, maintenanceMode: v }))}
              />
            </CardContent>
          </Card>

          {/* Comunicados do Sistema */}
          <Card className="border-primary/20 bg-card/40">
            <CardHeader className="flex flex-row items-center gap-4">
              <div className="rounded-full bg-primary/10 p-2">
                <Megaphone className="h-6 w-6 text-primary" />
              </div>
              <div>
                <CardTitle>Comunicado Global</CardTitle>
                <CardDescription>Mensagem exibida no topo do painel de todos os clientes.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="announcement">Texto do Comunicado</Label>
                <Textarea 
                  id="announcement"
                  placeholder="Ex: Teremos uma manutenção programada domingo às 23h..."
                  className="min-h-[100px] resize-none"
                  value={formData.announcement}
                  onChange={(e) => setFormData(prev => ({ ...prev, announcement: e.target.value }))}
                />
              </div>
            </CardContent>
          </Card>

          {/* Suporte Técnico */}
          <Card className="border-border/50 bg-card/40">
            <CardHeader className="flex flex-row items-center gap-4">
              <div className="rounded-full bg-muted p-2">
                <Mail className="h-6 w-6 text-muted-foreground" />
              </div>
              <div>
                <CardTitle>Suporte Técnico</CardTitle>
                <CardDescription>E-mail oficial para contato e auxílio aos clientes.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <Label htmlFor="support-email">E-mail de Suporte</Label>
                <Input 
                  id="support-email"
                  type="email"
                  placeholder="suporte@mesadireta.com.br"
                  value={formData.supportEmail}
                  onChange={(e) => setFormData(prev => ({ ...prev, supportEmail: e.target.value }))}
                />
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end pt-4">
            <Button 
              size="lg" 
              className="gap-2 px-8 shadow-lg shadow-primary/20"
              disabled={isSaving}
              onClick={handleSave}
            >
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Salvar Todas as Configurações
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
