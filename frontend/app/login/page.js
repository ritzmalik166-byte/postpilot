import { AuthPage } from '@/components/app/AuthForm';

export const metadata = { title: 'Sign in' };
export default function Page() {
  return <AuthPage mode="login" />;
}
