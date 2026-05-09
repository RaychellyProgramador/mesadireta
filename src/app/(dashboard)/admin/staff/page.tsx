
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

export default function StaffManagementPage() {
  const { user: currentUser } = useUser();
  const db = useFirestore();
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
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
        toast({
          title: "Integrante Adicionado",
          description: `${newName} agora faz parte da equipe.`,
        });
        setIsDialogOpen(false);
        resetForm();
      })
      .catch((error) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: 'users',
          operation: 'create',
          requestResourceData: newUser
        }));
      })
      .finally(() => setIsSubmitting(false));
  };

  const resetForm = () => {
    setNewName('');
    setNewEmail('');
    setNewRole('waiter');
    setNewCode('');
  };

  const getAccessLink = (member: User) => {
    if (typeof window === 'undefined') return '';
    const baseUrl = window.location.origin;
    const queryParams = `?email=${encodeURIComponent(member.email)}&name=${encodeURIComponent(member.name)}`;
    
    switch (member.role) {
      case 'kitchen': return `${baseUrl}/kitchen${queryParams}`;
      case 'waiter': return `${baseUrl}/waiter${queryParams}`;
      case 'cashier': return `${baseUrl}/cashier${queryParams}`;
      case 'admin': return `${baseUrl}/admin${queryParams}`;
      default: return `${baseUrl}/login${queryParams}`;
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    if (typeof navigator === 'undefined') return;
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast({
      title: "Link Copiado",
      description: "O link de acesso foi copiado para a área de transferência.",
    });
    setTimeout(() => setCopiedId(null), 2000);
  };

  const roleTranslations: Record<string, string> = {
    admin: 'Administrador',
    waiter: 'Garçom',
    kitchen: 'Cozinha',
    cashier: 'Caixa',
    master: 'Master',
  };

  return (
    <div className="container mx-auto p-4 md:p-8">
      <header className="mb-8 flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-black text-primary tracking-tighter">Gestão de Equipe</h1>
          <p className="text-muted-foreground">Gerencie acessos e links dos colaboradores.</p>
        </div>
        
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button className="gap-2 font-bold uppercase tracking-widest text-xs h-11 px-6 shadow-lg shadow-primary/20">
              <UserPlus className="h-4 w-4" /> Novo Integrante
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle className="text-2xl font-black tracking-tight">Adicionar Integrante</DialogTitle>
              <DialogDescription>
                Cadastre um novo colaborador para sua empresa. Eles usarão o código para login rápido.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleAddMember} className="space-y-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="name" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Nome Completo</Label>
                <Input 
                  id="name" 
                  value={newName} 
                  onChange={(e) => setNewName(e.target.value)} 
                  placeholder="Ex: João Silva" 
                  required 
                  className="h-11"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="email" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">E-mail</Label>
                <Input 
                  id="email" 
                  type="email" 
                  value={newEmail} 
                  onChange={(e) => setNewEmail(e.target.value)} 
                  placeholder="joao@empresa.com" 
                  required 
                  className="h-11"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="role" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Cargo</Label>
                  <Select value={newRole} onValueChange={(v: Role) => setNewRole(v)}>
                    <SelectTrigger className="h-11">
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="waiter">Garçom</SelectItem>
                      <SelectItem value="kitchen">Cozinha</SelectItem>
                      <SelectItem value="cashier">Caixa</SelectItem>
                      <SelectItem value="admin">Administrador</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="code" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Código de Acesso</Label>
                  <Input 
                    id="code" 
                    value={newCode} 
                    onChange={(e) => setNewCode(e.target.value.replace(/\D/g, '').slice(0, 6))} 
                    placeholder="123456" 
                    maxLength={6}
                    required 
                    className="h-11 font-mono tracking-widest text-center"
                  />
                </div>
              </div>
              <DialogFooter className="pt-4">
                <Button type="submit" className="w-full h-12 font-bold uppercase tracking-widest" disabled={isSubmitting}>
                  {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : (
                    <>
                      <Save className="mr-2 h-4 w-4" />
                      Salvar Integrante
                    </>
                  )}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </header>

      <Card className="glass border-white/5">
        <CardHeader>
          <div className="relative w-full max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input 
              className="pl-9 bg-white/5 border-white/10" 
              placeholder="Buscar colaborador..." 
              value={searchTerm} 
              onChange={e => setSearchTerm(e.target.value)} 
            />
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex flex-col items-center py-12 gap-4">
              <Loader2 className="animate-spin h-8 w-8 text-primary" />
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Carregando Equipe...</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent border-white/5">
                  <TableHead className="text-xs font-black uppercase tracking-widest">Nome</TableHead>
                  <TableHead className="text-xs font-black uppercase tracking-widest">Cargo</TableHead>
                  <TableHead className="text-xs font-black uppercase tracking-widest">Código</TableHead>
                  <TableHead className="text-xs font-black uppercase tracking-widest">Link de Acesso</TableHead>
                  <TableHead className="text-xs font-black uppercase tracking-widest">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredStaff?.map(member => {
                  const accessLink = getAccessLink(member);
                  return (
                    <TableRow key={member.id} className="border-white/5 hover:bg-white/[0.02] transition-colors">
                      <TableCell className="font-bold">{member.name}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="font-bold border-primary/20 bg-primary/5 text-primary">
                          {roleTranslations[member.role] || member.role}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <code className="bg-muted px-2 py-1 rounded text-xs font-mono font-bold">
                          {member.accessCode || '---'}
                        </code>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            className="h-8 gap-2 text-[10px] font-black uppercase tracking-tighter hover:bg-primary/10 hover:text-primary transition-all"
                            onClick={() => copyToClipboard(accessLink, member.id)}
                          >
                            {copiedId === member.id ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-500" />
                                Copiado
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                Copiar Link
                              </>
                            )}
                          </Button>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={member.active ? "default" : "destructive"} className="font-black text-[10px] uppercase tracking-widest">
                          {member.active ? 'Ativo' : 'Inativo'}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {filteredStaff?.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-10 text-muted-foreground font-medium">
                      Nenhum integrante encontrado.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
