import { AuthPage } from '@/components/app/AuthForm';
import { SignedInRedirect } from '@/components/SignedInRedirect';

export const metadata = { title: 'Sign in' };
export default function Page() {
  return <><SignedInRedirect /><AuthPage mode="login" /></>;
}
