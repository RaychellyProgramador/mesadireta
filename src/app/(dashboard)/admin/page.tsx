"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Building2, Users, BarChart3, Settings } from "lucide-react";
import { useRouter } from "next/navigation";

export default function AdminDashboardPage() {
  const router = useRouter();

  const menu = [
    { title: "Relatórios", icon: BarChart3, path: "/admin/analytics", description: "Veja o crescimento do sistema" },
    { title: "Equipe", icon: Users, path: "/admin/staff", description: "Gerencie colaboradores" },
    { title: "Empresa", icon: Settings, path: "/admin/company-settings", description: "Configurações do local" },
    { title: "Sistema", icon: Building2, path: "/admin/settings", description: "Configurações globais" },
  ];

  return (
    <div className="p-4 md:p-6 lg:p-8">
      <header className="mb-6 md:mb-8">
        <h1 className="text-2xl font-bold md:text-3xl text-primary">Painel Administrativo</h1>
        <p className="text-sm text-muted-foreground mt-1">Centro de controle do MesaDireta.</p>
      </header>
      <div className="grid grid-cols-2 gap-3 md:gap-6 lg:grid-cols-4">
        {menu.map((item) => (
          <div key={item.path} className="group flex cursor-pointer flex-col gap-3 rounded-2xl border border-border/50 bg-card p-4 md:p-6 shadow-sm transition-all duration-200 hover:border-primary/50 hover:shadow-md active:scale-95" onClick={() => router.push(item.path)}>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
              <item.icon className="h-5 w-5 md:h-6 md:w-6" />
            </div>
            <div>
              <p className="font-semibold text-sm md:text-base">{item.title}</p>
              <p className="text-xs text-muted-foreground mt-0.5 hidden md:block">{item.description}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
