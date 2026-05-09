"use client"

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Navbar from "@/components/layout/Navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Plus, Minus, Search, ShoppingCart, Trash2, ArrowLeft, Send } from "lucide-react";
import Image from 'next/image';
import { cn } from "@/lib/utils";

const MOCK_CATEGORIES = [
  { id: 'c1', name: 'Lanches' },
  { id: 'c2', name: 'Bebidas' },
  { id: 'c3', name: 'Porções' },
  { id: 'c4', name: 'Pratos' },
];

const MOCK_PRODUCTS = [
  { id: 'p1', name: 'X-Burger Classic', price: 28.90, categoryId: 'c1', image: 'https://picsum.photos/seed/burger1/400/300' },
  { id: 'p2', name: 'X-Bacon Supreme', price: 34.90, categoryId: 'c1', image: 'https://picsum.photos/seed/burger2/400/300' },
  { id: 'p3', name: 'Cerveja Artesanal', price: 18.00, categoryId: 'c2', image: 'https://picsum.photos/seed/beer/400/300' },
  { id: 'p4', name: 'Refrigerante 350ml', price: 7.50, categoryId: 'c2', image: 'https://picsum.photos/seed/soda/400/300' },
  { id: 'p5', name: 'Batata Frita G', price: 24.00, categoryId: 'c3', image: 'https://picsum.photos/seed/fries/400/300' },
  { id: 'p6', name: 'Anéis de Cebola', price: 22.00, categoryId: 'c3', image: 'https://picsum.photos/seed/onion/400/300' },
];

export default function TableDetails() {
  const { id } = useParams();
  const router = useRouter();
  const [cart, setCart] = useState<{ productId: string, name: string, price: number, quantity: number }[]>([]);
  const [searchTerm, setSearchTerm] = useState('');

  const addToCart = (product: any) => {
    setCart(prev => {
      const existing = prev.find(item => item.productId === product.id);
      if (existing) {
        return prev.map(item => item.productId === product.id ? { ...item, quantity: item.quantity + 1 } : item);
      }
      return [...prev, { productId: product.id, name: product.name, price: product.price, quantity: 1 }];
    });
  };

  const removeFromCart = (productId: string) => {
    setCart(prev => prev.map(item => {
      if (item.productId === productId) {
        return { ...item, quantity: Math.max(0, item.quantity - 1) };
      }
      return item;
    }).filter(item => item.quantity > 0));
  };

  const total = cart.reduce((acc, item) => acc + (item.price * item.quantity), 0);

  return (
    <div className="flex h-screen flex-col bg-background md:pt-16">
      <Navbar />
      
      <div className="flex flex-1 overflow-hidden">
        {/* Main Content: Products Selection */}
        <div className="flex flex-1 flex-col overflow-hidden border-r bg-background">
          <header className="flex h-16 items-center justify-between border-b px-4">
            <div className="flex items-center gap-3">
              <Button variant="ghost" size="icon" onClick={() => router.push('/waiter')}>
                <ArrowLeft className="h-5 w-5" />
              </Button>
              <h2 className="font-headline text-xl font-bold">Mesa #{id}</h2>
            </div>
            <div className="relative w-full max-w-xs">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input 
                className="pl-10" 
                placeholder="Buscar produto..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </header>

          <Tabs defaultValue="c1" className="flex flex-1 flex-col overflow-hidden">
            <div className="bg-card/50 p-2">
              <TabsList className="flex h-auto w-full justify-start gap-2 overflow-x-auto bg-transparent p-0">
                {MOCK_CATEGORIES.map(cat => (
                  <TabsTrigger 
                    key={cat.id} 
                    value={cat.id}
                    className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                  >
                    {cat.name}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>

            <ScrollArea className="flex-1 p-4">
              {MOCK_CATEGORIES.map(cat => (
                <TabsContent key={cat.id} value={cat.id} className="m-0">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {MOCK_PRODUCTS.filter(p => p.categoryId === cat.id && p.name.toLowerCase().includes(searchTerm.toLowerCase())).map(product => (
                      <Card key={product.id} className="overflow-hidden border-border/40 bg-card/40 transition-colors hover:bg-card">
                        <div className="relative aspect-[4/3] w-full">
                          <Image 
                            src={product.image} 
                            alt={product.name} 
                            fill 
                            className="object-cover"
                            data-ai-hint="food item"
                          />
                        </div>
                        <CardContent className="p-3">
                          <h3 className="font-bold">{product.name}</h3>
                          <div className="mt-2 flex items-center justify-between">
                            <span className="text-lg font-bold text-primary">R$ {product.price.toFixed(2)}</span>
                            <Button size="sm" onClick={() => addToCart(product)}>
                              <Plus className="h-4 w-4" />
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </TabsContent>
              ))}
            </ScrollArea>
          </Tabs>
        </div>

        {/* Sidebar: Current Cart/Order */}
        <aside className="hidden w-80 flex-col bg-card/20 md:flex">
          <header className="flex h-16 items-center border-b px-4">
            <ShoppingCart className="mr-2 h-5 w-5 text-primary" />
            <h3 className="font-headline font-bold">Comanda Atual</h3>
          </header>

          <ScrollArea className="flex-1 p-4">
            {cart.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center text-muted-foreground">
                <ShoppingCart className="mb-4 h-12 w-12 opacity-20" />
                <p>Nenhum item selecionado</p>
              </div>
            ) : (
              <div className="space-y-4">
                {cart.map(item => (
                  <div key={item.productId} className="flex flex-col gap-2 rounded-lg bg-card p-3 shadow-sm">
                    <div className="flex justify-between">
                      <span className="font-medium">{item.name}</span>
                      <span className="font-bold text-primary">R$ {(item.price * item.quantity).toFixed(2)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => removeFromCart(item.productId)}>
                          <Minus className="h-3 w-3" />
                        </Button>
                        <span className="w-4 text-center text-sm font-bold">{item.quantity}</span>
                        <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => addToCart({ id: item.productId, name: item.name, price: item.price })}>
                          <Plus className="h-3 w-3" />
                        </Button>
                      </div>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => setCart(prev => prev.filter(i => i.productId !== item.productId))}>
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>

          <footer className="border-t bg-card/80 p-4">
            <div className="mb-4 space-y-2">
              <div className="flex justify-between text-sm text-muted-foreground">
                <span>Subtotal</span>
                <span>R$ {total.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-lg font-bold">
                <span>Total</span>
                <span className="text-primary">R$ {total.toFixed(2)}</span>
              </div>
            </div>
            <Button className="w-full gap-2 py-6 text-lg font-bold" disabled={cart.length === 0}>
              <Send className="h-5 w-5" /> Enviar Pedido
            </Button>
          </footer>
        </aside>
      </div>

      {/* Mobile Cart Trigger */}
      <div className="fixed bottom-20 left-4 right-4 z-50 md:hidden">
        <Button className="h-14 w-full justify-between rounded-full px-8 shadow-2xl" onClick={() => {}}>
          <div className="flex items-center gap-2">
            <ShoppingCart className="h-5 w-5" />
            <span className="font-bold">{cart.length} itens</span>
          </div>
          <span className="text-lg font-bold">R$ {total.toFixed(2)}</span>
        </Button>
      </div>
    </div>
  );
}
