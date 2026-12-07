import { AuthPage } from '@/components/app/AuthForm';
import { SignedInRedirect } from '@/components/SignedInRedirect';

export const metadata = { title: 'Create your account' };
export default function Page() {
  return <><SignedInRedirect /><AuthPage mode="signup" /></>;
}
