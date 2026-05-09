/**
 * Layout exclusivo para páginas de autenticação (Login).
 * Sem sidebar, sem navbar, focado apenas no formulário.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      {children}
    </div>
  );
}
