"use client"

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useDoc, useFirestore } from '@/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { SystemConfig } from '@/lib/types';
import { useToast } from "@/hooks/use-toast";
import { Save, Loader2 } from "lucide-react";

export default function GlobalSettingsPage() {
  const db = useFirestore();
  const { toast } = useToast();
  const [isSaving, setIsSaving] = useState(false);

  const configRef = db ? doc(db, 'system', 'config') : null;
  const { data: systemConfig, loading } = useDoc<SystemConfig>(configRef);

  const [formData, setFormData] = useState<Partial<SystemConfig>>({
    maintenanceMode: false,
    supportEmail: '',
  });

  useEffect(() => {
    if (systemConfig) {
      setFormData({
        maintenanceMode: systemConfig.maintenanceMode ?? false,
        supportEmail: systemConfig.supportEmail ?? '',
      });
    }
  }, [systemConfig]);

  const handleSave = async () => {
    if (!db || !configRef) return;
    setIsSaving(true);
    setDoc(configRef, formData, { merge: true })
      .then(() => toast({ title: "Configurações Atualizadas" }))
      .finally(() => setIsSaving(false));
  };

  if (loading) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin" /></div>;

  return (
    <div className="p-4 md:p-6 lg:p-8">
      <header className="mb-6 md:mb-8">
        <h1 className="text-2xl font-bold md:text-3xl">Configurações Globais</h1>
      </header>
      <div className="grid gap-4 max-w-2xl mx-auto">
        <Card className="rounded-2xl border-destructive/20 bg-destructive/5">
          <CardHeader><CardTitle>Manutenção</CardTitle></CardHeader>
          <CardContent className="flex items-center justify-between">
            <Label>Modo de Manutenção</Label>
            <Switch checked={formData.maintenanceMode} onCheckedChange={v => setFormData({...formData, maintenanceMode: v})} />
          </CardContent>
        </Card>
        <Button className="h-12 w-full rounded-xl md:w-auto" onClick={handleSave} disabled={isSaving}>
          {isSaving ? <Loader2 className="animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Salvar Alterações
        </Button>
      </div>
    </div>
  );
}
