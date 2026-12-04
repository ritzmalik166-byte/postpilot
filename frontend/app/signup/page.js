import { AuthPage } from '@/components/app/AuthForm';

export const metadata = { title: 'Create your account' };
export default function Page() {
  return <AuthPage mode="signup" />;
}
