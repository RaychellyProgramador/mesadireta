import { redirect } from 'next/navigation';

/**
 * Página Raiz.
 * Redireciona automaticamente para o login, que agora está em (auth)/login.
 */
export default function Home() {
  redirect('/login');
}
