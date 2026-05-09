"use client"

import { usePathname, useRouter } from 'next/navigation';
import { Button } from "@/components/ui/button";
import { Utensils, ChefHat, Wallet, UserCircle, LayoutDashboard, Menu } from "lucide-react";
import { cn } from "@/lib/utils";
import { Role } from "@/lib/types";

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();

  const navItems = [
    { name: 'Garçom', icon: Utensils, path: '/waiter', role: 'waiter' },
    { name: 'Cozinha', icon: ChefHat, path: '/kitchen', role: 'kitchen' },
    { name: 'Caixa', icon: Wallet, path: '/cashier', role: 'cashier' },
    { name: 'Painel', icon: LayoutDashboard, path: '/admin', role: 'admin' },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 border-t bg-card/80 backdrop-blur-lg md:top-0 md:bottom-auto md:border-t-0 md:border-b">
      <div className="container mx-auto px-4">
        <div className="flex h-16 items-center justify-between">
          <div className="hidden items-center gap-2 md:flex">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
              <Utensils className="h-5 w-5 text-primary-foreground" />
            </div>
            <span className="font-headline text-xl font-bold tracking-tight">MesaDireta</span>
          </div>

          <div className="flex w-full items-center justify-around gap-2 md:w-auto md:justify-end">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = pathname.startsWith(item.path);
              return (
                <Button
                  key={item.path}
                  variant={isActive ? "default" : "ghost"}
                  className={cn(
                    "flex flex-col h-auto py-2 px-3 md:flex-row md:h-10 md:py-2 md:px-4 gap-1 md:gap-2",
                    isActive ? "text-primary-foreground" : "text-muted-foreground hover:text-primary"
                  )}
                  onClick={() => router.push(item.path)}
                >
                  <Icon className="h-5 w-5" />
                  <span className="text-[10px] md:text-sm font-medium">{item.name}</span>
                </Button>
              );
            })}
          </div>

          <div className="hidden items-center gap-4 md:flex">
            <div className="flex items-center gap-3 rounded-full bg-secondary py-1 pl-1 pr-3">
              <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center">
                <UserCircle className="h-6 w-6 text-muted-foreground" />
              </div>
              <div className="flex flex-col">
                <span className="text-xs font-semibold leading-none">Admin</span>
                <span className="text-[10px] text-muted-foreground">Logado</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </nav>
  );
}
