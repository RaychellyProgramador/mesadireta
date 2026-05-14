"use client"

import * as React from "react"
import { usePathname, useRouter } from "next/navigation"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarGroupContent,
} from "@/components/ui/sidebar"
import { 
  Utensils, 
  ChefHat, 
  Wallet, 
  LayoutDashboard, 
  Building2, 
  UserCircle, 
  LogOut,
  Settings,
  Wallet2,
  BarChart3,
  Users,
  BookOpen,
  WalletCards
} from "lucide-react"
import { useUser, useDoc, useFirestore, useAuth } from "@/firebase"
import { signOut } from "firebase/auth"
import { doc } from "firebase/firestore"
import { User } from "@/lib/types"
import { cn } from "@/lib/utils"

const roleLabels: Record<string, string> = {
  admin: 'Administrador',
  waiter: 'Garçom',
  kitchen: 'Cozinha',
  cashier: 'Caixa',
  master: 'Master Admin'
};

function AppSidebarInner() {
  const pathname = usePathname()
  const router = useRouter()
  const auth = useAuth()
  const { user } = useUser()
  const db = useFirestore()

  const userDocRef = React.useMemo(() => {
    if (!db || !user) return null;
    return doc(db, 'users', user.uid);
  }, [db, user?.uid]);
  
  const { data: profile } = useDoc<User>(userDocRef)

  const handleLogout = async () => {
    if (auth) {
      await signOut(auth)
      router.push('/login')
    }
  }

  const getNavItems = () => {
    if (!profile) return []

    if (profile.role === 'master') {
      return [
        { name: 'Empresas', icon: Building2, path: '/admin' },
        { name: 'Relatórios', icon: BarChart3, path: '/admin/analytics' },
        { name: 'Gestão de Planos', icon: Wallet2, path: '/admin?tab=plans' },
        { name: 'Configurações', icon: Settings, path: '/admin/settings' },
      ]
    }

    return [
      { name: 'Painel', icon: LayoutDashboard, path: '/admin', roles: ['admin'] },
      { name: 'Equipe', icon: Users, path: '/admin/staff', roles: ['admin'] },
      { name: 'Cardápio', icon: BookOpen, path: '/admin/menu', roles: ['admin'] },
      { name: 'Atendimento', icon: Utensils, path: '/waiter', roles: ['admin', 'waiter'] },
      { name: 'Cozinha', icon: ChefHat, path: '/kitchen', roles: ['admin', 'kitchen'] },
      { name: 'Caixa', icon: Wallet, path: '/cashier', roles: ['admin', 'cashier'] },
      { name: 'Meu Plano', icon: WalletCards, path: '/admin/plan', roles: ['admin'] },
      { name: 'Configurações', icon: Settings, path: '/admin/company-settings', roles: ['admin'] },
    ].filter(item => !item.roles || item.roles.includes(profile.role))
  }

  const navItems = getNavItems()

  return (
    <Sidebar collapsible="icon" suppressHydrationWarning>
      <SidebarHeader className="border-b border-border/50 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary">
            <Utensils className="h-5 w-5 text-primary-foreground" />
          </div>
          <span className="font-headline text-lg font-bold truncate group-data-[collapsible=icon]:hidden">
            MesaDireta
          </span>
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="group-data-[collapsible=icon]:hidden">Navegação</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.map((item) => {
                const isActive = pathname === item.path;
                return (
                  <SidebarMenuItem key={item.path}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive}
                      tooltip={item.name}
                      onClick={() => router.push(item.path)}
                      className="cursor-pointer"
                    >
                      <div className="flex items-center gap-3 w-full">
                        <item.icon className={cn("h-5 w-5", isActive ? "text-primary" : "text-muted-foreground")} />
                        <span className="font-medium">{item.name}</span>
                      </div>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-border/50 p-4">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton 
              onClick={handleLogout}
              tooltip="Sair"
              className="text-destructive hover:text-destructive hover:bg-destructive/10"
            >
              <LogOut className="h-5 w-5" />
              <span className="font-medium">Sair do Sistema</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem className="mt-2 group-data-[collapsible=icon]:hidden">
            <div className="flex items-center gap-3 rounded-lg bg-secondary/50 p-2">
              <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center shrink-0">
                <UserCircle className="h-6 w-6 text-muted-foreground" />
              </div>
              <div className="flex flex-col min-w-0 overflow-hidden">
                <span className="text-xs font-semibold truncate">{profile?.name || 'Usuário'}</span>
                <span className="text-[10px] text-muted-foreground truncate">
                  {profile?.role ? (roleLabels[profile.role] || profile.role) : 'Acessando...'}
                </span>
              </div>
            </div>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}

export function AppSidebar() {
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div className="hidden md:block w-[3rem] border-r h-screen bg-sidebar" suppressHydrationWarning />
    );
  }

  return <AppSidebarInner />;
}
