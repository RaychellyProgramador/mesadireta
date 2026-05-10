
"use client"

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { 
  Plus, 
  Trash2, 
  Loader2, 
  Utensils, 
  Tag, 
  BookOpen, 
  Edit3,
  CheckCircle2,
  AlertCircle
} from "lucide-react";
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase } from '@/firebase';
import { collection, doc, addDoc, deleteDoc, updateDoc, query, where, orderBy } from 'firebase/firestore';
import { Category, Product, User } from '@/lib/types';
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

export default function MenuManagementPage() {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Perfil do Admin
  const adminDocRef = useMemo(() => db && user ? doc(db, 'users', user.uid) : null, [db, user?.uid]);
  const { data: profile } = useDoc<User>(adminDocRef);

  // Categorias
  const categoriesQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(collection(db, 'categories'), where('companyId', '==', profile.companyId), orderBy('name', 'asc'));
  }, [db, profile?.companyId]);
  const { data: categories, loading: categoriesLoading } = useCollection<Category>(categoriesQuery);

  // Produtos
  const productsQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(collection(db, 'products'), where('companyId', '==', profile.companyId), orderBy('name', 'asc'));
  }, [db, profile?.companyId]);
  const { data: products, loading: productsLoading } = useCollection<Product>(productsQuery);

  // Estados para formulários
  const [newCatName, setNewCatName] = useState('');
  const [newProdName, setNewProdName] = useState('');
  const [newProdPrice, setNewProdPrice] = useState('');
  const [newProdCatId, setNewProdCatId] = useState('');
  const [isCatDialogOpen, setIsCatDialogOpen] = useState(false);
  const [isProdDialogOpen, setIsProdDialogOpen] = useState(false);

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !profile?.companyId) return;
    setIsSubmitting(true);
    try {
      await addDoc(collection(db, 'categories'), {
        name: newCatName,
        companyId: profile.companyId,
      });
      toast({ title: "Categoria adicionada!" });
      setNewCatName('');
      setIsCatDialogOpen(false);
    } catch (e) {
      toast({ variant: "destructive", title: "Erro ao adicionar categoria" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !profile?.companyId || !newProdCatId) return;
    setIsSubmitting(true);
    try {
      await addDoc(collection(db, 'products'), {
        name: newProdName,
        price: parseFloat(newProdPrice),
        categoryId: newProdCatId,
        companyId: profile.companyId,
        available: true,
      });
      toast({ title: "Produto adicionado!" });
      setNewProdName('');
      setNewProdPrice('');
      setNewProdCatId('');
      setIsProdDialogOpen(false);
    } catch (e) {
      toast({ variant: "destructive", title: "Erro ao adicionar produto" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    if (!db || !confirm("Deseja excluir esta categoria?")) return;
    try {
      await deleteDoc(doc(db, 'categories', id));
      toast({ title: "Categoria excluída." });
    } catch (e) {
      toast({ variant: "destructive", title: "Erro ao excluir" });
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (!db || !confirm("Deseja excluir este produto?")) return;
    try {
      await deleteDoc(doc(db, 'products', id));
      toast({ title: "Produto excluído." });
    } catch (e) {
      toast({ variant: "destructive", title: "Erro ao excluir" });
    }
  };

  const toggleProductAvailability = async (product: Product) => {
    if (!db) return;
    try {
      await updateDoc(doc(db, 'products', product.id), {
        available: !product.available
      });
    } catch (e) {
      toast({ variant: "destructive", title: "Erro ao atualizar status" });
    }
  };

  return (
    <div className="p-4 md:p-6 lg:p-8 space-y-8">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold md:text-3xl text-primary uppercase font-headline">Gestão de Cardápio</h1>
          <p className="text-sm text-muted-foreground mt-1">Organize categorias e produtos do seu restaurante.</p>
        </div>
        <div className="flex gap-2">
          <Dialog open={isCatDialogOpen} onOpenChange={setIsCatDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" className="h-12 rounded-xl gap-2">
                <Tag className="h-4 w-4" /> Nova Categoria
              </Button>
            </DialogTrigger>
            <DialogContent className="rounded-2xl sm:max-w-md">
              <DialogHeader>
                <DialogTitle className="text-xl font-bold font-headline uppercase">Adicionar Categoria</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleAddCategory} className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label>Nome da Categoria</Label>
                  <Input 
                    placeholder="Ex: Bebidas, Pizzas, Sobremesas" 
                    value={newCatName} 
                    onChange={e => setNewCatName(e.target.value)} 
                    required 
                    className="h-12 rounded-xl"
                  />
                </div>
                <Button type="submit" className="w-full h-12 rounded-xl font-bold" disabled={isSubmitting}>
                  {isSubmitting ? <Loader2 className="animate-spin h-4 w-4" /> : "Salvar Categoria"}
                </Button>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={isProdDialogOpen} onOpenChange={setIsProdDialogOpen}>
            <DialogTrigger asChild>
              <Button className="h-12 rounded-xl gap-2 shadow-lg shadow-primary/20">
                <Plus className="h-4 w-4" /> Novo Produto
              </Button>
            </DialogTrigger>
            <DialogContent className="rounded-2xl sm:max-w-md">
              <DialogHeader>
                <DialogTitle className="text-xl font-bold font-headline uppercase">Adicionar Produto</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleAddProduct} className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label>Nome do Produto</Label>
                  <Input 
                    placeholder="Ex: Coca-Cola 350ml" 
                    value={newProdName} 
                    onChange={e => setNewProdName(e.target.value)} 
                    required 
                    className="h-12 rounded-xl"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Preço (R$)</Label>
                    <Input 
                      type="number" 
                      step="0.01" 
                      placeholder="0.00" 
                      value={newProdPrice} 
                      onChange={e => setNewProdPrice(e.target.value)} 
                      required 
                      className="h-12 rounded-xl"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Categoria</Label>
                    <Select value={newProdCatId} onValueChange={setNewProdCatId} required>
                      <SelectTrigger className="h-12 rounded-xl">
                        <SelectValue placeholder="Selecione..." />
                      </SelectTrigger>
                      <SelectContent>
                        {categories?.map(cat => (
                          <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                        ))}
                        {(!categories || categories.length === 0) && (
                          <p className="p-2 text-xs text-muted-foreground">Nenhuma categoria encontrada</p>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <Button type="submit" className="w-full h-12 rounded-xl font-bold" disabled={isSubmitting || !newProdCatId}>
                  {isSubmitting ? <Loader2 className="animate-spin h-4 w-4" /> : "Salvar Produto"}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Categorias */}
        <div className="lg:col-span-4 space-y-4">
          <div className="flex items-center gap-2 mb-2">
            <Tag className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-bold uppercase tracking-tight">Categorias</h2>
          </div>
          <div className="space-y-2">
            {categories?.map(cat => (
              <Card key={cat.id} className="rounded-xl border-border/50 group">
                <CardContent className="p-4 flex items-center justify-between">
                  <span className="font-bold">{cat.name}</span>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={() => handleDeleteCategory(cat.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
            {(!categories || categories.length === 0) && !categoriesLoading && (
              <div className="text-center py-8 border-2 border-dashed rounded-2xl opacity-40">
                <AlertCircle className="h-8 w-8 mx-auto mb-2" />
                <p className="text-xs font-bold uppercase">Nenhuma categoria</p>
              </div>
            )}
            {categoriesLoading && <Loader2 className="animate-spin h-6 w-6 mx-auto text-primary" />}
          </div>
        </div>

        {/* Produtos */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center gap-2 mb-2">
            <BookOpen className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-bold uppercase tracking-tight">Produtos</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {products?.map(prod => {
              const category = categories?.find(c => c.id === prod.categoryId);
              return (
                <Card key={prod.id} className={cn("rounded-2xl border-border/50 overflow-hidden", !prod.available && "opacity-60")}>
                  <CardContent className="p-0">
                    <div className="p-5 flex justify-between items-start">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <Badge variant="outline" className="text-[10px] font-bold uppercase py-0">{category?.name || 'Sem Categoria'}</Badge>
                        </div>
                        <h3 className="text-lg font-black leading-tight mb-1">{prod.name}</h3>
                        <p className="text-xl font-black text-primary">R$ {prod.price.toFixed(2)}</p>
                      </div>
                      <div className="flex flex-col gap-2">
                        <Button 
                          variant={prod.available ? "outline" : "default"} 
                          size="sm" 
                          className="h-8 rounded-lg text-[10px] font-bold uppercase"
                          onClick={() => toggleProductAvailability(prod)}
                        >
                          {prod.available ? "Pausar" : "Ativar"}
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          onClick={() => handleDeleteProduct(prod.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
            {(!products || products.length === 0) && !productsLoading && (
              <div className="col-span-full text-center py-16 border-2 border-dashed rounded-3xl opacity-40">
                <Utensils className="h-12 w-12 mx-auto mb-3" />
                <p className="text-sm font-bold uppercase">Cardápio Vazio</p>
                <p className="text-xs">Cadastre seu primeiro produto para começar a vender.</p>
              </div>
            )}
            {productsLoading && <div className="col-span-full flex justify-center py-12"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>}
          </div>
        </div>
      </div>
    </div>
  );
}
