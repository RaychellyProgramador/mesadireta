import './globals.css';

export const metadata = {
  title: 'MesaDireta - Gestão de Restaurantes',
  description: 'Sistema inteligente para mesas e comandas',
};

/**
 * Root Layout Minimalista (Passo 3 & 4).
 * Contém apenas o shell HTML base para evitar conflitos de hidratação e auth global.
 * A lógica de Sidebar e Providers foi movida para os layouts de grupo.
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body className="font-body antialiased selection:bg-primary selection:text-primary-foreground">
        {children}
      </body>
    </html>
  );
}
