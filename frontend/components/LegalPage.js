import Link from 'next/link';
import { Logo } from '@/components/brand';

// Edit these two lines if the legal entity or contact mailbox changes.
export const LEGAL = {
  company: 'Ritz Media World',
  email: 'support@ritzmediaworld.com',
  site: 'https://postpilot.ritzmediaworld.com',
  updated: '10 December 2026',
};

export function LegalPage({ title, children }) {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="container flex h-16 items-center justify-between">
          <Logo />
          <Link href="/login" className="text-sm text-muted-foreground hover:text-foreground">Sign in</Link>
        </div>
      </header>
      <main className="container max-w-3xl py-12">
        <h1 className="font-display text-3xl font-extrabold tracking-tight">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Last updated: {LEGAL.updated}</p>
        <div className="legal mt-8 space-y-4 text-[15px] leading-7 [&_h2]:mt-10 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-bold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-6 [&_a]:text-primary [&_a]:underline">
          {children}
        </div>
      </main>
      <footer className="border-t py-8">
        <div className="container flex flex-wrap items-center justify-center gap-6 text-sm text-muted-foreground">
          <Link href="/privacy">Privacy Policy</Link>
          <Link href="/terms">Terms of Service</Link>
          <Link href="/data-deletion">Data Deletion</Link>
          <span>© {new Date().getFullYear()} {LEGAL.company}</span>
        </div>
      </footer>
    </div>
  );
}
