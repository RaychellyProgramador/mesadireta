"use client"

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Users, UserPlus, Loader2, Search, Link as LinkIcon, Copy, Check } from "lucide-react";
import { useUser, useFirestore, useCollection, useDoc, useMemoFirebase } from '@/firebase';
import { collection, doc, query, where } from 'firebase/firestore';
import { User } from '@/lib/types';
import { useToast } from "@/hooks/use-toast";

export default function StaffManagementPage() {
  const { user: currentUser } = useUser();
  const db = useFirestore();
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');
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

  const filteredStaff = staff?.filter(s => 
    s.name.toLowerCase().includes(searchTerm.toLowerCase()) && s.role !== 'master'
  );

  const getAccessLink = (role: string) => {
    const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
    switch (role) {
      case 'kitchen': return `${baseUrl}/kitchen`;
      case 'waiter': return `${baseUrl}/waiter`;
      case 'cashier': return `${baseUrl}/cashier`;
      case 'admin': return `${baseUrl}/admin`;
      default: return `${baseUrl}/login`;
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast({
      title: "Link Copiado",
      description: "O link de acesso foi copiado para a área de transferência.",
    });
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="container mx-auto p-4 md:p-8">
      <header className="mb-8 flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-black text-primary tracking-tighter">Gestão de Equipe</h1>
          <p className="text-muted-foreground">Gerencie acessos e links dos colaboradores.</p>
        </div>
        <Button className="gap-2 font-bold uppercase tracking-widest text-xs h-11 px-6 shadow-lg shadow-primary/20">
          <UserPlus className="h-4 w-4" /> Novo Integrante
        </Button>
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
                  const accessLink = getAccessLink(member.role);
                  return (
                    <TableRow key={member.id} className="border-white/5 hover:bg-white/[0.02] transition-colors">
                      <TableCell className="font-bold">{member.name}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="capitalize font-bold border-primary/20 bg-primary/5 text-primary">
                          {member.role}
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
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
