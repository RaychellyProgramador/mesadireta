
"use client"

import { usePathname, useRouter } from 'next/navigation';
import { Button } from "@/components/ui/button";
import { Utensils, ChefHat, Wallet, UserCircle, LayoutDashboard, LogOut, Building2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth, useUser, useDoc, useFirestore } from "@/firebase";
import { signOut } from "firebase/auth";
import { doc } from 'firebase/firestore';
import { User } from '@/lib/types';

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const auth = useAuth();
  const { user } = useUser();
  const db = useFirestore();

  const userDocRef = db && user ? doc(db, 'users', user.uid) : null;
  const { data: profile } = useDoc<User>(userDocRef);

  const handleLogout = async () => {
    try {
      if (auth) {
        await signOut(auth);
      }
      router.push('/login');
    } catch (error) {
      router.push('/login');
    }
  };

  // Define itens de navegação baseados no cargo
  const getNavItems = () => {
    if (!profile) return [];

    if (profile.role === 'master') {
      return [
        { name: 'Empresas', icon: Building2, path: '/admin' },
      ];
    }

    return [
      { name: 'Garçom', icon: Utensils, path: '/waiter' },
      { name: 'Cozinha', icon: ChefHat, path: '/kitchen' },
      { name: 'Caixa', icon: Wallet, path: '/cashier' },
      { name: 'Painel', icon: LayoutDashboard, path: '/admin' },
    ].filter(item => {
      // Se for admin da empresa, vê tudo exceto master (ou lógica similar)
      if (profile.role === 'admin') return true;
      if (profile.role === 'waiter') return item.path === '/waiter';
      if (profile.role === 'kitchen') return item.path === '/kitchen';
      if (profile.role === 'cashier') return item.path === '/cashier';
      return false;
    });
  };

  const navItems = getNavItems();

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
              const isActive = pathname === item.path;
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
            <Button 
              variant="ghost" 
              className="flex items-center gap-3 rounded-full bg-secondary/50 py-1 pl-1 pr-3 h-auto hover:bg-secondary group transition-all"
              onClick={handleLogout}
              title="Sair do sistema"
            >
              <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center group-hover:bg-primary/20 transition-colors">
                <UserCircle className="h-6 w-6 text-muted-foreground group-hover:text-primary" />
              </div>
              <div className="flex flex-col items-start text-left">
                <span className="text-xs font-semibold leading-none">{profile?.name || 'Usuário'}</span>
                <span className="text-[10px] text-muted-foreground group-hover:text-primary capitalize">{profile?.role || 'Acessando...'}</span>
              </div>
              <LogOut className="h-4 w-4 text-muted-foreground group-hover:text-primary" />
            </Button>
          </div>
        </div>
      </div>
    </nav>
  );
}
