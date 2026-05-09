/**
 * Layout exclusivo para páginas de autenticação.
 * Não carrega Sidebar ou Navbar para garantir foco total e evitar erros de hidratação.
 */
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background">
      {children}
    </div>
  );
}
