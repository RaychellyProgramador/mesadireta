
"use client"

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Users, UserPlus, Loader2, Search, Link as LinkIcon, Copy, Check, Save } from "lucide-react";
import { useUser, useFirestore, useCollection, useDoc, useMemoFirebase } from '@/firebase';
import { collection, doc, query, where, addDoc } from 'firebase/firestore';
import { User, Role } from '@/lib/types';
import { useToast } from "@/hooks/use-toast";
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
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

const roleLabels: Record<string, string> = {
  admin: 'Administrador',
  waiter: 'Garçom',
  kitchen: 'Cozinha',
  cashier: 'Caixa',
  master: 'Master Admin'
};

export default function StaffManagementPage() {
  const { user: currentUser } = useUser();
  const db = useFirestore();
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form states
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<Role>('waiter');
  const [newCode, setNewCode] = useState('');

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

  const filteredStaff = staff?.filter(s => 
    s.name.toLowerCase().includes(searchTerm.toLowerCase()) && s.role !== 'master'
  );

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !adminProfile?.companyId) return;
    setIsSubmitting(true);
    const newUser: Omit<User, 'id'> = {
      name: newName,
      email: newEmail,
      role: newRole,
      companyId: adminProfile.companyId,
      accessCode: newCode,
      active: true,
      createdAt: Date.now(),
    };
    addDoc(collection(db, 'users'), newUser)
      .then(() => {
        toast({ title: "Integrante Adicionado" });
        setIsDialogOpen(false);
        setNewName(''); setNewEmail(''); setNewRole('waiter'); setNewCode('');
      })
      .catch((error) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: 'users', operation: 'create', requestResourceData: newUser
        }));
      })
      .finally(() => setIsSubmitting(false));
  };

  const copyAccessLink = (member: User) => {
    if (typeof window === 'undefined') return;
    const baseUrl = window.location.origin;
    const path = member.role === 'kitchen' ? '/kitchen' : '/waiter';
    const params = new URLSearchParams({
      email: member.email,
      name: member.name
    });
    const url = `${baseUrl}${path}?${params.toString()}`;
    
    navigator.clipboard.writeText(url);
    toast({
      title: "Link Copiado!",
      description: `O link de acesso para ${member.name} está na área de transferência.`,
    });
  };

  return (
    <div className="p-4 md:p-6 lg:p-8">
      <header className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold md:text-3xl text-primary uppercase">Gestão de Equipe</h1>
          <p className="text-sm text-muted-foreground mt-1">Gerencie acessos dos colaboradores.</p>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button className="h-12 w-full gap-2 rounded-xl md:w-auto shadow-lg shadow-primary/20"><UserPlus className="h-4 w-4" /> Novo Colaborador</Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px] rounded-3xl">
            <DialogHeader><DialogTitle className="text-2xl font-black">Adicionar Integrante</DialogTitle></DialogHeader>
            <form onSubmit={handleAddMember} className="space-y-4 py-4">
              <div className="grid gap-2"><Label>Nome</Label><Input className="h-12 rounded-xl" value={newName} onChange={e => setNewName(e.target.value)} required /></div>
              <div className="grid gap-2"><Label>E-mail</Label><Input className="h-12 rounded-xl" type="email" value={newEmail} onChange={e => setNewEmail(e.target.value)} required /></div>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2"><Label>Cargo</Label>
                  <Select value={newRole} onValueChange={(v: Role) => setNewRole(v)}>
                    <SelectTrigger className="h-12 rounded-xl"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="waiter">Garçom</SelectItem>
                      <SelectItem value="kitchen">Cozinha</SelectItem>
                      <SelectItem value="cashier">Caixa</SelectItem>
                      <SelectItem value="admin">Administrador</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2"><Label>Código</Label><Input className="h-12 rounded-xl text-center font-mono text-xl" value={newCode} onChange={e => setNewCode(e.target.value)} maxLength={6} required /></div>
              </div>
              <Button type="submit" className="w-full h-14 rounded-2xl font-bold text-lg mt-4" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="animate-spin" /> : 'Salvar Colaborador'}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </header>
      <Card className="rounded-2xl border-border/50 shadow-sm overflow-hidden">
        <CardHeader className="pb-4 bg-muted/20">
          <div className="relative w-full md:max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="h-11 rounded-xl pl-9 border-none bg-background shadow-inner" placeholder="Buscar colaborador..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
          </div>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {loading ? <div className="flex justify-center py-12"><Loader2 className="animate-spin text-primary h-8 w-8" /></div> : (
            <Table>
              <TableHeader className="bg-muted/30">
                <TableRow>
                  <TableHead className="font-bold">Nome</TableHead>
                  <TableHead className="font-bold">Cargo</TableHead>
                  <TableHead className="hidden md:table-cell font-bold">Código</TableHead>
                  <TableHead className="font-bold">Status</TableHead>
                  <TableHead className="text-right font-bold">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredStaff?.map(member => (
                  <TableRow key={member.id} className="hover:bg-muted/10 transition-colors">
                    <TableCell className="font-bold">{member.name}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-medium bg-background">
                        {roleLabels[member.role] || member.role}
                      </Badge>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <code className="bg-muted px-2 py-1 rounded text-primary font-bold">{member.accessCode}</code>
                    </TableCell>
                    <TableCell>
                      <Badge variant={member.active ? "default" : "destructive"} className="rounded-md">
                        {member.active ? 'Ativo' : 'Inativo'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {(member.role === 'waiter' || member.role === 'kitchen') && (
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="h-9 gap-2 rounded-lg hover:bg-primary/10 hover:text-primary"
                          onClick={() => copyAccessLink(member)}
                        >
                          <LinkIcon className="h-4 w-4" />
                          <span className="hidden lg:inline text-xs font-bold uppercase tracking-wider">Copiar Link</span>
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
