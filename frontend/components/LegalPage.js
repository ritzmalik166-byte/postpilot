import Link from 'next/link';
import { Logo } from '@/components/brand';
import { ThemeToggle } from '@/components/theme';

// Edit these two lines if the legal entity or contact mailbox changes.
export const LEGAL = {
  company: 'Ritz Media World',
  email: 'support@ritzmediaworld.com',
  site: 'https://postpilot.ritzmediaworld.com',
  updated: '10 December 2026',
};

export function LegalPage({ title, children }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="border-b">
        <div className="container flex h-14 items-center justify-between gap-3 sm:h-16">
          <Logo />
          <div className="flex items-center gap-2 sm:gap-3">
            <Link href="/login" className="whitespace-nowrap text-sm text-muted-foreground hover:text-foreground">Sign in</Link>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="container max-w-3xl flex-1 py-8 sm:py-12">
        <h1 className="text-balance font-display text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Last updated: {LEGAL.updated}</p>
        <div className="legal mt-6 space-y-4 break-words text-[15px] leading-7 sm:mt-8 [&_h2]:mt-8 sm:[&_h2]:mt-10 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-bold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-6 [&_a]:text-primary [&_a]:underline">
          {children}
        </div>
      </main>
      <footer className="border-t py-6 sm:py-8">
        <div className="container flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
          <Link href="/privacy">Privacy Policy</Link>
          <Link href="/terms">Terms of Service</Link>
          <Link href="/data-deletion">Data Deletion</Link>
          <span>© {new Date().getFullYear()} PostPilot by {LEGAL.company}</span>
        </div>
      </footer>
    </div>
  );
}
