/**
 * Layout exclusivo para páginas de autenticação.
 * Não carrega Sidebar ou Navbar para evitar Hydration Mismatch e manter foco.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      {children}
    </div>
  );
}
