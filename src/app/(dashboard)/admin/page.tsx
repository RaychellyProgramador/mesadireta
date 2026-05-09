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
    <div className="container mx-auto p-4 md:p-8">
      <header className="mb-8">
        <h1 className="text-3xl font-bold text-primary">Painel Administrativo</h1>
        <p className="text-muted-foreground">Bem-vindo ao centro de controle do MesaDireta.</p>
      </header>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        {menu.map((item) => (
          <Card 
            key={item.path} 
            className="cursor-pointer hover:border-primary transition-all hover:shadow-lg"
            onClick={() => router.push(item.path)}
          >
            <CardHeader className="flex flex-row items-center gap-4">
              <div className="rounded-lg bg-primary/10 p-2 text-primary">
                <item.icon className="h-6 w-6" />
              </div>
              <CardTitle className="text-xl">{item.title}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">{item.description}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
