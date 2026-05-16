"use client"

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { 
  Plus, 
  Trash2, 
  Loader2, 
  Utensils, 
  Tag, 
  BookOpen, 
  Edit2,
  PackageSearch,
  LayoutGrid,
  Filter,
  Check,
  AlertTriangle
} from "lucide-react";
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase } from '@/firebase';
import { collection, doc, addDoc, deleteDoc, updateDoc, query, where } from 'firebase/firestore';
import { Category, Product, User } from '@/lib/types';
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

export default function MenuManagementPage() {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [filterCatId, setFilterCatId] = useState<string | 'all'>('all');

  // Perfil do Admin
  const adminDocRef = useMemo(() => db && user ? doc(db, 'users', user.uid) : null, [db, user?.uid]);
  const { data: profile } = useDoc<User>(adminDocRef);

  // Categorias
  const categoriesQueryRaw = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(collection(db, 'categories'), where('companyId', '==', profile.companyId));
  }, [db, profile?.companyId]);
  const { data: categoriesRaw, loading: categoriesLoading } = useCollection<Category>(categoriesQueryRaw);

  const categories = useMemo(() => {
    if (!categoriesRaw) return [];
    return [...categoriesRaw].sort((a, b) => a.name.localeCompare(b.name));
  }, [categoriesRaw]);

  // Produtos
  const productsQueryRaw = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(collection(db, 'products'), where('companyId', '==', profile.companyId));
  }, [db, profile?.companyId]);
  const { data: productsRaw, loading: productsLoading } = useCollection<Product>(productsQueryRaw);

  const products = useMemo(() => {
    if (!productsRaw) return [];
    return [...productsRaw].sort((a, b) => a.name.localeCompare(b.name));
  }, [productsRaw]);

  const filteredProducts = useMemo(() => {
    if (filterCatId === 'all') return products;
    return products.filter(p => p.categoryId === filterCatId);
  }, [products, filterCatId]);

  // Estados para formulários
  const [newCatName, setNewCatName] = useState('');
  const [newProdName, setNewProdName] = useState('');
  const [newProdPrice, setNewProdPrice] = useState('');
  const [newProdCatId, setNewProdCatId] = useState('');
  const [isCatDialogOpen, setIsCatDialogOpen] = useState(false);
  const [isProdDialogOpen, setIsProdDialogOpen] = useState(false);

  // Estados para Edição
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editProdName, setEditProdName] = useState('');
  const [editProdPrice, setEditProdPrice] = useState('');
  const [editProdCatId, setEditProdCatId] = useState('');

  // Estado para Exclusão
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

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
        price: parseFloat(newProdPrice.replace(',', '.')) || 0,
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

  const handleOpenEdit = (prod: Product) => {
    setEditingProduct(prod);
    setEditProdName(prod.name);
    setEditProdPrice(prod.price.toString().replace('.', ','));
    setEditProdCatId(prod.categoryId);
  };

  const handleUpdateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !editingProduct) return;
    setIsSubmitting(true);
    try {
      await updateDoc(doc(db, 'products', editingProduct.id), {
        name: editProdName,
        price: parseFloat(editProdPrice.replace(',', '.')) || 0,
        categoryId: editProdCatId,
      });
      toast({ title: "Produto atualizado!" });
      setEditingProduct(null);
    } catch (e) {
      toast({ variant: "destructive", title: "Erro ao atualizar produto" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteClick = (prod: Product) => {
    setProductToDelete(prod);
    setIsDeleteDialogOpen(true);
  };

  const confirmDeleteProduct = async () => {
    if (!db || !productToDelete) return;
    setIsSubmitting(true);
    try {
      await deleteDoc(doc(db, 'products', productToDelete.id));
      toast({ title: "Produto excluído com sucesso." });
      setProductToDelete(null);
      setIsDeleteDialogOpen(false);
    } catch (e) {
      toast({ variant: "destructive", title: "Erro ao excluir o produto" });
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
    <div className="p-4 md:p-6 lg:p-8 space-y-8 max-w-7xl mx-auto">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-primary uppercase font-headline tracking-tighter">Cardápio Inteligente</h1>
          <p className="text-sm text-muted-foreground uppercase font-bold tracking-widest mt-1">Gestão centralizada de itens e categorias</p>
        </div>
        <div className="flex gap-2">
          <Dialog open={isCatDialogOpen} onOpenChange={setIsCatDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" className="h-14 rounded-2xl gap-2 font-black uppercase text-[10px] tracking-widest border-2">
                <Tag className="h-4 w-4" /> Nova Categoria
              </Button>
            </DialogTrigger>
            <DialogContent className="rounded-[2.5rem] p-8 border-none shadow-2xl">
              <DialogHeader>
                <DialogTitle className="text-2xl font-black uppercase font-headline">Adicionar Categoria</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleAddCategory} className="space-y-6 py-4">
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase ml-1">Nome da Categoria</Label>
                  <Input placeholder="Ex: Bebidas, Pizzas, Sobremesas" value={newCatName} onChange={e => setNewCatName(e.target.value)} required className="h-14 rounded-2xl bg-muted/30 border-none shadow-inner font-bold" />
                </div>
                <Button type="submit" className="w-full h-16 rounded-2xl font-black uppercase tracking-widest" disabled={isSubmitting}>
                  {isSubmitting ? <Loader2 className="animate-spin h-5 w-5" /> : "Salvar Categoria"}
                </Button>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={isProdDialogOpen} onOpenChange={setIsProdDialogOpen}>
            <DialogTrigger asChild>
              <Button className="h-14 rounded-2xl gap-2 font-black uppercase text-[10px] tracking-widest shadow-xl shadow-primary/20">
                <Plus className="h-4 w-4" /> Adicionar Produto
              </Button>
            </DialogTrigger>
            <DialogContent className="rounded-[2.5rem] p-8 border-none shadow-2xl sm:max-w-md">
              <DialogHeader>
                <DialogTitle className="text-2xl font-black uppercase font-headline">Novo Produto</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleAddProduct} className="space-y-5 py-4">
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase ml-1">Nome Comercial</Label>
                  <Input placeholder="Ex: Coca-Cola 350ml" value={newProdName} onChange={e => setNewProdName(e.target.value)} required className="h-14 rounded-2xl bg-muted/30 border-none shadow-inner font-bold" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase ml-1">Preço (R$)</Label>
                    <Input placeholder="0,00" value={newProdPrice} onChange={e => setNewProdPrice(e.target.value)} required className="h-14 rounded-2xl bg-muted/30 border-none shadow-inner font-black text-lg" />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase ml-1">Categoria</Label>
                    <Select value={newProdCatId} onValueChange={setNewProdCatId} required>
                      <SelectTrigger className="h-14 rounded-2xl bg-muted/30 border-none shadow-inner font-bold text-xs uppercase">
                        <SelectValue placeholder="Selecione..." />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl border-none shadow-2xl">
                        {categories.map(cat => (
                          <SelectItem key={cat.id} value={cat.id} className="text-xs font-bold uppercase">{cat.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <Button type="submit" className="w-full h-16 rounded-2xl font-black uppercase tracking-widest mt-4" disabled={isSubmitting || !newProdCatId}>
                  {isSubmitting ? <Loader2 className="animate-spin h-5 w-5" /> : "Finalizar Cadastro"}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </header>

      <Tabs defaultValue="products" className="space-y-8">
        <TabsList className="bg-muted/50 p-1.5 rounded-[1.5rem] h-16 w-full md:w-auto">
          <TabsTrigger value="products" className="rounded-xl font-black uppercase text-[10px] tracking-widest h-12 px-10 data-[state=active]:shadow-lg">
            <PackageSearch className="h-4 w-4 mr-2" /> Lista de Produtos
          </TabsTrigger>
          <TabsTrigger value="categories" className="rounded-xl font-black uppercase text-[10px] tracking-widest h-12 px-10 data-[state=active]:shadow-lg">
            <LayoutGrid className="h-4 w-4 mr-2" /> Categorias
          </TabsTrigger>
        </TabsList>

        <TabsContent value="products" className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-6">
          <div className="flex items-center gap-3 overflow-x-auto pb-4 scrollbar-none">
             <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                <Filter className="h-4 w-4" />
             </div>
             <button
               onClick={() => setFilterCatId('all')}
               className={cn(
                 "px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap border-2",
                 filterCatId === 'all' ? "bg-primary text-white border-primary shadow-lg shadow-primary/20" : "bg-card border-transparent text-muted-foreground hover:bg-muted"
               )}
             >
               Todos os Itens
             </button>
             {categories.map(cat => (
               <button
                 key={cat.id}
                 onClick={() => setFilterCatId(cat.id)}
                 className={cn(
                   "px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap border-2",
                   filterCatId === cat.id ? "bg-primary text-white border-primary shadow-lg shadow-primary/20" : "bg-card border-transparent text-muted-foreground hover:bg-muted"
                 )}
               >
                 {cat.name}
               </button>
             ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {filteredProducts.map(prod => {
              const category = categories.find(c => c.id === prod.categoryId);
              return (
                <Card key={prod.id} className={cn("rounded-[2.5rem] border-none shadow-xl overflow-hidden transition-all hover:scale-[1.02] group", !prod.available && "opacity-60 grayscale")}>
                  <CardContent className="p-8 flex flex-col justify-between h-full gap-6">
                    <div className="space-y-3">
                      <Badge variant="outline" className="text-[9px] font-black uppercase tracking-widest border-primary/20 text-primary bg-primary/5 px-3 py-1">
                        {category?.name || 'Sem Categoria'}
                      </Badge>
                      <h3 className="text-xl font-black leading-none uppercase tracking-tight line-clamp-2 min-h-[2.5rem]">{prod.name}</h3>
                      <p className="text-3xl font-black text-primary font-headline tracking-tighter">R$ {prod.price.toFixed(2)}</p>
                    </div>
                    <div className="flex gap-2 pt-2">
                      <Button 
                        variant={prod.available ? "outline" : "default"} 
                        className={cn("flex-1 h-12 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all", prod.available ? "border-emerald-500 text-emerald-500 hover:bg-emerald-500 hover:text-white" : "bg-destructive text-white")}
                        onClick={() => toggleProductAvailability(prod)}
                      >
                        {prod.available ? "Pausar Vendas" : "Ativar Produto"}
                      </Button>
                      <Button variant="ghost" size="icon" className="h-12 w-12 rounded-xl text-muted-foreground hover:bg-muted" onClick={() => handleOpenEdit(prod)}>
                        <Edit2 className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-12 w-12 rounded-xl text-muted-foreground hover:text-destructive hover:bg-destructive/5" onClick={() => handleDeleteClick(prod)}>
                        <Trash2 className="h-5 w-5" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
            {filteredProducts.length === 0 && !productsLoading && (
              <div className="col-span-full py-32 text-center border-4 border-dashed rounded-[3rem] bg-muted/5 opacity-40">
                <Utensils className="h-16 w-16 mx-auto mb-4 text-muted-foreground" />
                <p className="text-lg font-black uppercase tracking-widest">Nenhum produto encontrado</p>
                <p className="text-xs font-bold uppercase mt-2">Selecione outra categoria ou adicione um novo produto.</p>
              </div>
            )}
            {productsLoading && <div className="col-span-full flex justify-center py-20"><Loader2 className="animate-spin h-10 w-10 text-primary" /></div>}
          </div>
        </TabsContent>

        <TabsContent value="categories" className="animate-in fade-in slide-in-from-bottom-4 duration-500">
           <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {categories.map(cat => (
              <Card key={cat.id} className="rounded-[2.5rem] border-none shadow-xl bg-card/60 backdrop-blur-sm group hover:bg-card transition-all">
                <CardContent className="p-8 flex items-center justify-between">
                  <div className="space-y-1">
                    <span className="font-black text-xl uppercase tracking-tighter block">{cat.name}</span>
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                      {products.filter(p => p.categoryId === cat.id).length} itens vinculados
                    </span>
                  </div>
                  <Button variant="ghost" size="icon" className="h-12 w-12 rounded-2xl text-muted-foreground hover:text-destructive hover:bg-destructive/10" onClick={() => handleDeleteCategory(cat.id)}>
                    <Trash2 className="h-5 w-5" />
                  </Button>
                </CardContent>
              </Card>
            ))}
             {categories.length === 0 && !categoriesLoading && (
              <div className="col-span-full py-32 text-center border-4 border-dashed rounded-[3rem] bg-muted/5 opacity-40">
                <Tag className="h-16 w-16 mx-auto mb-4 text-muted-foreground" />
                <p className="text-lg font-black uppercase tracking-widest">Nenhuma categoria ativa</p>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* Dialog de Edição de Produto */}
      <Dialog open={!!editingProduct} onOpenChange={(open) => !open && setEditingProduct(null)}>
        <DialogContent className="rounded-[2.5rem] p-8 border-none shadow-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-2xl font-black uppercase font-headline">Editar Produto</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleUpdateProduct} className="space-y-5 py-4">
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase ml-1">Nome Comercial</Label>
              <Input value={editProdName} onChange={e => setEditProdName(e.target.value)} required className="h-14 rounded-2xl bg-muted/30 border-none shadow-inner font-bold" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase ml-1">Preço (R$)</Label>
                <Input value={editProdPrice} onChange={e => setEditProdPrice(e.target.value)} required className="h-14 rounded-2xl bg-muted/30 border-none shadow-inner font-black text-lg" />
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase ml-1">Categoria</Label>
                <Select value={editProdCatId} onValueChange={setEditProdCatId} required>
                  <SelectTrigger className="h-14 rounded-2xl bg-muted/30 border-none shadow-inner font-bold text-xs uppercase">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-2xl border-none shadow-2xl">
                    {categories.map(cat => (
                      <SelectItem key={cat.id} value={cat.id} className="text-xs font-bold uppercase">{cat.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 mt-4">
              <Button type="button" variant="ghost" className="h-16 rounded-2xl font-black uppercase tracking-widest" onClick={() => setEditingProduct(null)}>Cancelar</Button>
              <Button type="submit" className="h-16 rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-primary/20" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="animate-spin h-5 w-5" /> : <Check className="h-5 w-5 mr-2" />}
                Atualizar
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* AlertDialog de Confirmação de Exclusão */}
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent className="rounded-[2.5rem] p-8 border-none shadow-2xl">
          <AlertDialogHeader className="flex flex-col items-center text-center gap-4">
             <div className="h-20 w-20 rounded-3xl bg-destructive/10 text-destructive flex items-center justify-center animate-pulse">
                <AlertTriangle className="h-10 w-10" />
             </div>
             <div>
                <AlertDialogTitle className="text-2xl font-black uppercase font-headline tracking-tighter">Remover Produto?</AlertDialogTitle>
                <AlertDialogDescription className="text-sm font-medium text-muted-foreground uppercase tracking-tight mt-2">
                  Deseja realmente excluir <span className="text-foreground font-black">{productToDelete?.name}</span> do seu cardápio? Esta ação é irreversível.
                </AlertDialogDescription>
             </div>
          </AlertDialogHeader>
          <AlertDialogFooter className="grid grid-cols-2 gap-4 mt-6">
            <AlertDialogCancel className="h-14 rounded-2xl border-2 font-black uppercase text-[10px] tracking-widest mt-0">Cancelar</AlertDialogCancel>
            <AlertDialogAction 
              className="h-14 rounded-2xl bg-destructive hover:bg-destructive/90 text-white font-black uppercase text-[10px] tracking-widest shadow-xl shadow-destructive/20"
              onClick={confirmDeleteProduct}
              disabled={isSubmitting}
            >
              {isSubmitting ? <Loader2 className="animate-spin h-4 w-4" /> : "Sim, Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      
      <style jsx global>{`
        .scrollbar-none::-webkit-scrollbar { display: none; }
        .scrollbar-none { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
    </div>
  );
}
