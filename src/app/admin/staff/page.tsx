
"use client"

import { useState, useEffect, useMemo } from 'react';
import Navbar from "@/components/layout/Navbar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { 
  Users, 
  UserPlus, 
  Power, 
  Copy, 
  Check, 
  Loader2, 
  Search, 
  RefreshCw,
  ChefHat,
  Utensils,
  Wallet,
  Key
} from "lucide-react";
import { useUser, useFirestore, useCollection, useDoc, useMemoFirebase } from '@/firebase';
import { collection, doc, updateDoc, query, where, setDoc } from 'firebase/firestore';
import { User } from '@/lib/types';
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import { firebaseConfig } from '@/firebase/config';

export default function StaffManagementPage() {
  const { user: currentUser } = useUser();
  const db = useFirestore();
  const { toast } = useToast();
  
  const [searchTerm, setSearchTerm] = useState('');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const adminDocRef = useMemo(() => {
    if (!db || !currentUser) return null;
    return doc(db, 'users', currentUser.uid);
  }, [db, currentUser?.uid]);
  
  const { data: adminProfile } = useDoc<User>(adminDocRef);

  const staffQuery = useMemoFirebase(() => {
    if (!db || !adminProfile?.companyId) return null;
    return query(collection(db, 'users'), where('companyId', '==', adminProfile.companyId));
  }, [db, adminProfile?.companyId]);

  const { data: staff, loading } = useCollection<User>(staffQuery);

  const [newStaff, setNewStaff] = useState({
    name: '',
    role: 'waiter' as User['role'],
    accessCode: ''
  });

  const generateCode = () => {
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    setNewStaff(prev => ({ ...prev, accessCode: code }));
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !adminProfile?.companyId) return;

    if (newStaff.accessCode.length < 6) {
      toast({ variant: "destructive", title: "Erro", description: "O código deve ter 6 dígitos." });
      return;
    }

    setIsSubmitting(true);
    
    const uniqueId = Math.random().toString(36).substring(2, 10);
    const fakeEmail = `staff-${uniqueId}@mesadireta.com`;
    
    const secondaryAppName = `StaffApp-${Date.now()}`;
    const secondaryApp = initializeApp(firebaseConfig, secondaryAppName);
    const secondaryAuth = getAuth(secondaryApp);

    try {
      const userCredential = await createUserWithEmailAndPassword(
        secondaryAuth, 
        fakeEmail, 
        newStaff.accessCode
      );
      const uid = userCredential.user.uid;

      await signOut(secondaryAuth);
      await deleteApp(secondaryApp);

      await setDoc(doc(db, 'users', uid), {
        name: newStaff.name,
        email: fakeEmail,
        role: newStaff.role,
        companyId: adminProfile.companyId,
        accessCode: newStaff.accessCode,
        active: true,
        createdAt: Date.now()
      });

      toast({ 
        title: "Colaborador Adicionado", 
        description: `${newStaff.name} agora pode acessar o sistema usando o código ${newStaff.accessCode}.` 
      });
      
      setIsDialogOpen(false);
      setNewStaff({ name: '', role: 'waiter', accessCode: '' });
    } catch (e: any) {
      console.error(e);
      toast({ 
        variant: "destructive", 
        title: "Erro ao criar acesso", 
        description: e.message 
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = (member: User) => {
    if (!db) return;
    const ref = doc(db, 'users', member.id);
    updateDoc(ref, { active: !member.active });
  };

  const copyAccessLink = (member: User) => {
    const baseUrl = window.location.origin;
    let path = '/login';
    if (member.role === 'kitchen') path = '/kitchen';
    if (member.role === 'waiter') path = '/waiter';
    if (member.role === 'cashier') path = '/cashier';

    const link = `${baseUrl}${path}?email=${member.email}&name=${encodeURIComponent(member.name)}`;
    
    navigator.clipboard.writeText(link);
    setCopiedId(member.id);
    setTimeout(() => setCopiedId(null), 2000);
    
    toast({ 
      title: "Link de Acesso Copiado", 
      description: `O link para o painel de ${member.role} foi copiado com sucesso.` 
    });
  };

  const filteredStaff = staff?.filter(s => 
    s.name.toLowerCase().includes(searchTerm.toLowerCase()) && s.role !== 'admin' && s.role !== 'master'
  );

  const getRoleBadge = (role: string) => {
    switch(role) {
      case 'waiter': return <Badge variant="secondary">Garçom</Badge>;
      case 'kitchen': return <Badge variant="outline" className="border-primary/50 text-primary">Cozinha</Badge>;
      case 'cashier': return <Badge variant="outline" className="border-emerald-500/50 text-emerald-400">Caixa</Badge>;
      default: return <Badge>{role}</Badge>;
    }
  };

  const getRoleIcon = (role: string) => {
    switch(role) {
      case 'waiter': return <Utensils className="h-3.5 w-3.5" />;
      case 'kitchen': return <ChefHat className="h-3.5 w-3.5" />;
      case 'cashier': return <Wallet className="h-3.5 w-3.5" />;
      default: return <Copy className="h-3.5 w-3.5" />;
    }
  };

  return (
    <div className="min-h-screen bg-background pb-24 md:pt-20">
      <Navbar />
      <main className="container mx-auto p-4">
        <header className="mb-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="font-headline text-3xl font-bold text-primary">Gestão de Equipe</h1>
            <p className="text-muted-foreground">Cadastre e gerencie os acessos dos seus colaboradores via código.</p>
          </div>

          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2 shadow-lg shadow-primary/20">
                <UserPlus className="h-4 w-4" /> Novo Colaborador
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[450px]">
              <form onSubmit={handleCreateStaff}>
                <DialogHeader>
                  <DialogTitle>Adicionar Colaborador</DialogTitle>
                  <DialogDescription>O código definido aqui será a única senha necessária para o funcionário entrar no painel dele.</DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="space-y-2">
                    <Label>Nome Completo</Label>
                    <Input 
                      placeholder="Ex: João Silva" 
                      value={newStaff.name} 
                      onChange={e => setNewStaff({...newStaff, name: e.target.value})} 
                      required 
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Função / Cargo</Label>
                    <Select value={newStaff.role} onValueChange={v => setNewStaff({...newStaff, role: v as any})}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="waiter">Garçom / Atendimento</SelectItem>
                        <SelectItem value="kitchen">Cozinha / Preparo</SelectItem>
                        <SelectItem value="cashier">Caixa / Financeiro</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="flex items-center gap-2">
                      <Key className="h-3 w-3" /> Código de Acesso (6 dígitos)
                    </Label>
                    <div className="flex gap-2">
                      <Input 
                        placeholder="000000" 
                        maxLength={6}
                        className="font-mono text-center tracking-widest"
                        value={newStaff.accessCode} 
                        onChange={e => setNewStaff({...newStaff, accessCode: e.target.value.replace(/\D/g, '')})} 
                        required 
                      />
                      <Button type="button" variant="outline" size="icon" onClick={generateCode}>
                        <RefreshCw className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
                <DialogFooter>
                  <Button type="submit" disabled={isSubmitting} className="w-full">
                    {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : "Criar Acesso por Código"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </header>

        <Card className="border-border/50 bg-card/30 backdrop-blur-sm">
          <CardHeader className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5 text-primary" /> Colaboradores Ativos
            </CardTitle>
            <div className="relative w-full md:w-64">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input 
                className="pl-9 h-9" 
                placeholder="Filtrar por nome..." 
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
              />
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex h-32 items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-primary/50" />
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Função</TableHead>
                    <TableHead>Código</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredStaff?.map((member) => (
                    <TableRow key={member.id}>
                      <TableCell className="font-medium">{member.name}</TableCell>
                      <TableCell>{getRoleBadge(member.role)}</TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="font-mono tracking-wider font-bold">
                          {member.accessCode}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={member.active ? "default" : "destructive"} className="h-5 text-[10px] px-1.5">
                          {member.active ? 'Ativo' : 'Inativo'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right space-x-2">
                        <Button 
                          variant="outline" 
                          size="sm" 
                          className={cn(
                            "h-8 px-2 text-xs gap-1.5",
                            member.active ? "border-primary/50 text-primary hover:bg-primary/10" : ""
                          )}
                          onClick={() => copyAccessLink(member)}
                        >
                          {copiedId === member.id ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : getRoleIcon(member.role)}
                          {member.role === 'kitchen' ? 'Link Cozinha' : member.role === 'waiter' ? 'Link Garçom' : 'Link Caixa'}
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className={member.active ? "text-destructive" : "text-emerald-400"}
                          onClick={() => handleToggleStatus(member)}
                        >
                          <Power className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredStaff?.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                        Nenhum colaborador encontrado.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
