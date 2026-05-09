"use client"

import { useState, useEffect } from 'react';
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

  const userDocRef = db && user ? doc(db, 'users', user.uid) : null;
  const { data: profile } = useDoc<User>(userDocRef);

  const companyRef = db && profile?.companyId ? doc(db, 'companies', profile.companyId) : null;
  const { data: company, loading } = useDoc<Company>(companyRef);

  const [methods, setMethods] = useState({ pix: true, card: true, cash: true });
  const [pixDetails, setPixDetails] = useState({ key: '', qrCode: '' });
  const [cardDetails, setCardDetails] = useState({ provider: 'stone', terminalId: '', apiKey: '' });

  useEffect(() => {
    if (company?.settings?.paymentMethods) setMethods(company.settings.paymentMethods);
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
    const updateData = {
      'settings.paymentMethods': methods,
      'settings.pixKey': pixDetails.key,
      'settings.pixQrCode': pixDetails.qrCode,
      'settings.cardMachine': cardDetails
    };

    updateDoc(companyRef, updateData)
      .then(() => {
        toast({ title: "Configurações Salvas" });
      })
      .catch((e) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: companyRef.path,
          operation: 'update',
          requestResourceData: updateData
        }));
      })
      .finally(() => setIsSaving(false));
  };

  if (loading) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin" /></div>;

  return (
    <div className="container mx-auto max-w-2xl p-4 md:p-8">
      <header className="mb-8">
        <h1 className="text-3xl font-bold text-primary">Configurações do Local</h1>
        <p className="text-muted-foreground">Gerencie pagamentos e integrações.</p>
      </header>
      <Card>
        <CardContent className="pt-6 space-y-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 border rounded-lg">
              <Label>PIX Ativo</Label>
              <Switch checked={methods.pix} onCheckedChange={v => setMethods({...methods, pix: v})} />
            </div>
            {methods.pix && (
              <div className="p-4 bg-muted/30 rounded-lg space-y-4">
                <Input placeholder="Chave PIX" value={pixDetails.key} onChange={e => setPixDetails({...pixDetails, key: e.target.value})} />
              </div>
            )}
          </div>
          <Button className="w-full" onClick={handleSave} disabled={isSaving}>
            {isSaving ? <Loader2 className="animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            Salvar
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
