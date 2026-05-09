
"use client"

import { useState, useEffect } from 'react';
import Navbar from "@/components/layout/Navbar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useUser, useDoc, useFirestore } from '@/firebase';
import { doc, updateDoc } from 'firebase/firestore';
import { Company, User } from '@/lib/types';
import { useToast } from "@/hooks/use-toast";
import { Loader2, Save, CreditCard, DollarSign, QrCode } from "lucide-react";
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

export default function CompanySettingsPage() {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();
  const [isSaving, setIsSaving] = useState(false);

  // Perfil do admin atual para saber o companyId
  const userDocRef = db && user ? doc(db, 'users', user.uid) : null;
  const { data: profile } = useDoc<User>(userDocRef);

  // Dados da empresa
  const companyRef = db && profile?.companyId ? doc(db, 'companies', profile.companyId) : null;
  const { data: company, loading } = useDoc<Company>(companyRef);

  const [methods, setMethods] = useState({
    pix: true,
    card: true,
    cash: true
  });

  useEffect(() => {
    if (company?.settings?.paymentMethods) {
      setMethods(company.settings.paymentMethods);
    }
  }, [company]);

  const handleSave = async () => {
    if (!db || !companyRef) return;

    setIsSaving(true);
    updateDoc(companyRef, {
      'settings.paymentMethods': methods
    })
    .then(() => {
      toast({
        title: "Configurações Salvas",
        description: "Seus métodos de pagamento foram atualizados.",
      });
    })
    .catch((e) => {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: companyRef.path,
        operation: 'update',
        requestResourceData: { 'settings.paymentMethods': methods }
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
      <main className="container mx-auto max-w-2xl p-4">
        <header className="mb-8">
          <h1 className="font-headline text-3xl font-bold text-primary">Configurações do Estabelecimento</h1>
          <p className="text-muted-foreground">Gerencie como seus clientes podem pagar as comandas.</p>
        </header>

        <Card className="border-border/50 bg-card/30 backdrop-blur-sm">
          <CardHeader>
            <CardTitle>Métodos de Pagamento</CardTitle>
            <CardDescription>Ative ou desative as opções disponíveis no fechamento da conta.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center justify-between rounded-lg border p-4">
              <div className="flex items-center gap-4">
                <div className="rounded-full bg-primary/10 p-2">
                  <QrCode className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <Label className="text-base">PIX</Label>
                  <p className="text-xs text-muted-foreground">Pagamento instantâneo via QR Code ou chave.</p>
                </div>
              </div>
              <Switch 
                checked={methods.pix} 
                onCheckedChange={(v) => setMethods(prev => ({ ...prev, pix: v }))}
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border p-4">
              <div className="flex items-center gap-4">
                <div className="rounded-full bg-accent/10 p-2">
                  <CreditCard className="h-5 w-5 text-accent" />
                </div>
                <div>
                  <Label className="text-base">Cartão de Crédito/Débito</Label>
                  <p className="text-xs text-muted-foreground">Pagamentos via maquininha ou online.</p>
                </div>
              </div>
              <Switch 
                checked={methods.card} 
                onCheckedChange={(v) => setMethods(prev => ({ ...prev, card: v }))}
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border p-4">
              <div className="flex items-center gap-4">
                <div className="rounded-full bg-emerald-500/10 p-2">
                  <DollarSign className="h-5 w-5 text-emerald-500" />
                </div>
                <div>
                  <Label className="text-base">Dinheiro</Label>
                  <p className="text-xs text-muted-foreground">Pagamento físico em espécie no caixa.</p>
                </div>
              </div>
              <Switch 
                checked={methods.cash} 
                onCheckedChange={(v) => setMethods(prev => ({ ...prev, cash: v }))}
              />
            </div>

            <div className="pt-4">
              <Button 
                className="w-full gap-2" 
                onClick={handleSave} 
                disabled={isSaving}
              >
                {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Salvar Alterações
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
