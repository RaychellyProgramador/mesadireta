"use client"

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DollarSign, CreditCard, Receipt, TrendingUp, Users, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { User } from '@/lib/types';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useDoc } from '@/firebase';
import { doc } from 'firebase/firestore';

export default function CashierPage() {
  const router = useRouter();
  const { user, loading: loadingAuth } = useUser();
  const db = useFirestore();

  const userDocRef = db && user ? doc(db, 'users', user.uid) : null;
  const { data: profile, loading: loadingProfile } = useDoc<User>(userDocRef);

  if (loadingAuth || loadingProfile) {
    return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin" /></div>;
  }

  return (
    <div className="container mx-auto p-4 md:p-8">
      <header className="mb-8">
        <h1 className="text-3xl font-bold">Frente de Caixa</h1>
      </header>
      <div className="grid gap-6 md:grid-cols-4">
        <Card className="bg-primary/5">
          <CardHeader><CardTitle className="text-sm">Vendas Hoje</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold">R$ 0,00</div></CardContent>
        </Card>
      </div>
    </div>
  );
}
