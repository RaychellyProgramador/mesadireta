
"use client"

import { useState, useEffect } from 'react';
import Navbar from "@/components/layout/Navbar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { useUser, useDoc, useFirestore } from '@/firebase';
import { doc, updateDoc } from 'firebase/firestore';
import { Company, User } from '@/lib/types';
import { useToast } from "@/hooks/use-toast";
import { Loader2, Save, CreditCard, DollarSign, QrCode, Key, Cpu } from "lucide-react";
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { cn } from '@/lib/utils';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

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

  const [pixDetails, setPixDetails] = useState({
    key: '',
    qrCode: ''
  });

  const [cardDetails, setCardDetails] = useState({
    provider: 'stone',
    terminalId: '',
    apiKey: ''
  });

  useEffect(() => {
    if (company?.settings?.paymentMethods) {
      setMethods(company.settings.paymentMethods);
    }
    if (company?.settings) {
      setPixDetails({
        key: company.settings.pixKey || '',
        qrCode: company.settings.pixQrCode || ''
      });
      if (company.settings.cardMachine) {
        setCardDetails({
          provider: company.settings.cardMachine.provider || 'stone',
          terminalId: company.settings.cardMachine.terminalId || '',
          apiKey: company.settings.cardMachine.apiKey || ''
        });
      }
    }
  }, [company]);

  const handleSave = async () => {
    if (!db || !companyRef) return;

    setIsSaving(true);
    updateDoc(companyRef, {
      'settings.paymentMethods': methods,
      'settings.pixKey': pixDetails.key,
      'settings.pixQrCode': pixDetails.qrCode,
      'settings.cardMachine': cardDetails
    })
    .then(() => {
      toast({
        title: "Configurações Salvas",
        description: "Seus métodos de pagamento e integrações foram atualizados.",
      });
    })
    .catch((e) => {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: companyRef.path,
        operation: 'update',
        requestResourceData: { 
          'settings.paymentMethods': methods,
          'settings.pixKey': pixDetails.key,
          'settings.pixQrCode': pixDetails.qrCode,
          'settings.cardMachine': cardDetails
        }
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
          <p className="text-muted-foreground">Gerencie como seus clientes podem pagar e integre sua maquininha.</p>
        </header>

        <div className="grid gap-6">
          <Card className="border-border/50 bg-card/30 backdrop-blur-sm">
            <CardHeader>
              <CardTitle>Métodos de Pagamento</CardTitle>
              <CardDescription>Ative ou desative as opções disponíveis e configure as integrações.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* PIX Section */}
              <div className="space-y-4">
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

                <div className={cn(
                  "grid gap-4 overflow-hidden transition-all duration-300",
                  methods.pix ? "max-h-[500px] opacity-100" : "max-h-0 opacity-0"
                )}>
                  <div className="rounded-lg bg-muted/30 p-4 border space-y-4">
                    <div className="space-y-2">
                      <Label className="flex items-center gap-2">
                        <Key className="h-3.5 w-3.5" /> Chave PIX
                      </Label>
                      <Input 
                        placeholder="CPF, E-mail, Celular ou Chave Aleatória" 
                        value={pixDetails.key}
                        onChange={(e) => setPixDetails(prev => ({ ...prev, key: e.target.value }))}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="flex items-center gap-2">
                        <QrCode className="h-3.5 w-3.5" /> QR Code (Payload ou Link)
                      </Label>
                      <Input 
                        placeholder="Cole o código 'Copia e Cola' ou link do QR Code" 
                        value={pixDetails.qrCode}
                        onChange={(e) => setPixDetails(prev => ({ ...prev, qrCode: e.target.value }))}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* CARD Section */}
              <div className="space-y-4">
                <div className="flex items-center justify-between rounded-lg border p-4">
                  <div className="flex items-center gap-4">
                    <div className="rounded-full bg-accent/10 p-2">
                      <CreditCard className="h-5 w-5 text-accent" />
                    </div>
                    <div>
                      <Label className="text-base">Cartão de Crédito/Débito</Label>
                      <p className="text-xs text-muted-foreground">Integre sua maquininha para fechamento automático.</p>
                    </div>
                  </div>
                  <Switch 
                    checked={methods.card} 
                    onCheckedChange={(v) => setMethods(prev => ({ ...prev, card: v }))}
                  />
                </div>

                <div className={cn(
                  "grid gap-4 overflow-hidden transition-all duration-300",
                  methods.card ? "max-h-[600px] opacity-100" : "max-h-0 opacity-0"
                )}>
                  <div className="rounded-lg bg-muted/30 p-4 border space-y-4">
                    <div className="space-y-2">
                      <Label className="flex items-center gap-2">Provedor da Maquininha</Label>
                      <Select 
                        value={cardDetails.provider} 
                        onValueChange={(v) => setCardDetails(prev => ({ ...prev, provider: v }))}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione o provedor" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="stone">Stone / Ton</SelectItem>
                          <SelectItem value="pagseguro">PagSeguro (Moderninha)</SelectItem>
                          <SelectItem value="mercadopago">Mercado Pago (Point)</SelectItem>
                          <SelectItem value="getnet">Getnet</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label className="flex items-center gap-2">
                          <Cpu className="h-3.5 w-3.5" /> ID do Terminal
                        </Label>
                        <Input 
                          placeholder="Ex: 12345678" 
                          value={cardDetails.terminalId}
                          onChange={(e) => setCardDetails(prev => ({ ...prev, terminalId: e.target.value }))}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="flex items-center gap-2">
                          <Key className="h-3.5 w-3.5" /> Chave de API
                        </Label>
                        <Input 
                          type="password"
                          placeholder="Secret Key" 
                          value={cardDetails.apiKey}
                          onChange={(e) => setCardDetails(prev => ({ ...prev, apiKey: e.target.value }))}
                        />
                      </div>
                    </div>
                    <p className="text-[10px] text-muted-foreground">Estes dados são necessários para que o sistema MesaDireta envie o valor da comanda diretamente para o visor da sua maquininha.</p>
                  </div>
                </div>
              </div>

              {/* CASH Section */}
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
        </div>
      </main>
    </div>
  );
}
