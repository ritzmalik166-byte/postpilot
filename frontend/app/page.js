import Link from 'next/link';
import {
  CalendarClock, LayoutGrid, ScrollText, BarChart3, Users, Timer, ShieldCheck, Sparkles, Check, ArrowRight, Images, Film,
  MessageSquare, RefreshCw, IndianRupee, MessagesSquare, Megaphone, Send, Braces, Menu,
} from 'lucide-react';
import { Logo, PlatformIcon, BrandLogo, PLATFORM_NAMES } from '@/components/brand';
import { Button, Dialog, DialogTrigger, DialogClose, DialogContent } from '@/components/ui';
import { ThemeToggle } from '@/components/theme';
import { SignedInRedirect } from '@/components/SignedInRedirect';
import { HomePricing } from '@/components/HomePricing';

const FEATURES = [
  { icon: Timer, title: 'Exact-time scheduler', text: 'Pick the minute. A live countdown shows what goes out next, and failed attempts retry automatically.' },
  { icon: CalendarClock, title: 'Visual calendar', text: 'Month and week views. Drag a post to another day to reschedule it.' },
  { icon: LayoutGrid, title: 'Grid planner', text: 'See your profile grid with queued posts in place before anything goes live.' },
  { icon: Send, title: 'Facebook Page publishing', text: 'Post and schedule text, photos, multi-photo posts and videos to the Facebook Pages you manage, alongside Instagram.' },
  { icon: MessagesSquare, title: 'One inbox for comments and DMs', text: 'Comments and direct messages from your Facebook Pages (Messenger) and Instagram accounts arrive in one inbox. Your team reads and replies from there.' },
  { icon: Megaphone, title: 'Meta ads reporting', text: 'See spend, reach, clicks and cost per click for your Facebook and Instagram ad campaigns. Read only: PostPilot never changes your ads.' },
  { icon: ScrollText, title: 'Complete audit logs', text: 'Who did what and when, plus every publishing API call with its response. Export to CSV.' },
  { icon: BarChart3, title: 'Analytics and best times', text: 'Followers, reach and engagement for Instagram accounts and Facebook Pages, plus best times to post learned from your own results.' },
  { icon: Users, title: 'Built for agencies', text: 'One workspace per brand or client, with roles for owners, admins, editors and viewers.' },
];

const FORMATS = [
  { icon: Images, label: 'Posts and carousels' },
  { icon: Film, label: 'Reels' },
  { icon: RefreshCw, label: 'Stories' },
  { icon: MessageSquare, label: 'First comment' },
];


const FAQ = [
  ['Which Instagram accounts work?', 'Business and Creator accounts. A personal account can switch for free in the Instagram app settings.'],
  ['Is it the official API?', 'Yes. PostPilot uses Meta’s official APIs for Instagram and Facebook Pages. You sign in on Meta’s own screen and choose what to share. We never ask for your password.'],
  ['What happens if a post fails?', 'It retries automatically (after 1, 5 and 15 minutes). You get a notification, and the publish log shows exactly what the network replied.'],
  ['Which networks are supported?', 'Instagram, Facebook Pages, YouTube and LinkedIn are live today, including Google Drive auto-import for YouTube. Threads is next, then TikTok, X, Pinterest and Google Business Profile.'],
  ['What can I do with a Facebook Page?', 'Publish and schedule posts, photos and videos; read and answer comments and Messenger messages in the inbox; and see Page insights. You sign in with Facebook and choose the Pages yourself.'],
  ['Does PostPilot send automatic messages?', 'No. Every reply in the inbox is written and sent by a person on your team. Direct messages can only be answered within 24 hours of the customer writing to you, as Meta requires.'],
  ['How do I delete my data?', 'Disconnect an account under Connections to delete its tokens and stored comments and messages at once, or follow the steps on the Data deletion page to remove everything.'],
];

function ProductMock() {
  const days = Array.from({ length: 35 }, (_, i) => i);
  const filled = { 3: 'bg-primary', 8: 'bg-success', 10: 'bg-primary', 15: 'bg-fuchsia-500', 17: 'bg-success', 22: 'bg-primary', 24: 'bg-amber-500', 29: 'bg-primary', 31: 'bg-fuchsia-500' };
  return (
    <div className="relative mx-auto mt-10 max-w-5xl text-left sm:mt-16">
      <div className="absolute -inset-x-10 -top-10 bottom-0 -z-10 rounded-[3rem] bg-brand-gradient opacity-20 blur-3xl" />
      <div className="overflow-hidden rounded-2xl border bg-card shadow-2xl">
        <div className="flex items-center gap-1.5 border-b bg-muted/50 px-4 py-2.5">
          <span className="size-2.5 rounded-full bg-red-400" /><span className="size-2.5 rounded-full bg-amber-400" /><span className="size-2.5 rounded-full bg-green-400" />
          <span className="ml-3 truncate text-xs text-muted-foreground">app.postpilot.in/calendar</span>
        </div>
        <div className="grid gap-0 md:grid-cols-[1fr_260px]">
          <div className="min-w-0 p-2.5 sm:p-4">
            <div className="mb-3 grid grid-cols-7 text-center text-[10px] font-medium text-muted-foreground">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <span key={d}>{d}</span>)}</div>
            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {days.map((d) => (
                <div key={d} className="h-12 min-w-0 rounded-md border bg-background p-1 sm:h-16">
                  <span className="text-[9px] text-muted-foreground">{(d % 31) + 1}</span>
                  {filled[d] && <div className="mt-1 flex items-center gap-1 rounded bg-muted px-1 py-0.5"><span className={`size-1.5 rounded-full ${filled[d]}`} /><span className="h-1 flex-1 rounded bg-muted-foreground/30" /></div>}
                </div>
              ))}
            </div>
          </div>
          <div className="hidden border-l p-4 md:block">
            <p className="mb-3 text-xs font-semibold">Up next</p>
            {[['Diwali offer carousel', '2h 14m 05s', 'instagram'], ['Behind the scenes Reel', '1d 03h 40m', 'youtube'], ['Client testimonial', '2d 18h 05m', 'linkedin']].map(([t, c, pf], i) => (
              <div key={t} className="mb-2 flex items-center gap-2 rounded-lg border p-2">
                <div className="relative shrink-0">
                  <div className={`size-9 rounded-md ${['bg-ig-gradient', 'bg-brand-gradient', 'bg-gradient-to-br from-fuchsia-400 to-violet-600'][i]}`} />
                  <BrandLogo platform={pf} className="absolute -bottom-1 -right-1 size-4 rounded-full bg-white ring-2 ring-card" />
                </div>
                <div className="min-w-0 flex-1"><p className="truncate text-[11px] font-medium">{t}</p><p className="flex items-center gap-1 font-mono text-[10px] text-primary"><Timer className="size-3" />{c}</p></div>
              </div>
            ))}
            <div className="mt-4 rounded-lg bg-success/10 p-2.5 text-[11px] text-success"><Check className="mr-1 inline size-3" />Published · @ritzmediaworld · 1.2s</div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Landing() {
  return (
    <div className="overflow-x-clip">
      <SignedInRedirect />
      <header className="sticky top-0 z-40 border-b bg-card/85 backdrop-blur-md">
        <div className="container flex h-14 items-center gap-3 sm:h-16 sm:gap-6">
          <Logo />
          <nav className="hidden items-center gap-6 text-sm font-semibold text-muted-foreground md:flex">
            <a href="#features" className="hover:text-foreground">Features</a>
            <a href="#pricing" className="hover:text-foreground">Pricing</a>
            <a href="#faq" className="hover:text-foreground">FAQ</a>
            <Link href="/docs/api" className="hover:text-foreground">API &amp; Docs</Link>
          </nav>
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
            <Button asChild variant="ghost" className="hidden sm:inline-flex"><Link href="/login">Sign in</Link></Button>
            <Button asChild variant="brand" className="hidden min-[400px]:inline-flex"><Link href="/signup">Start free</Link></Button>
            <Dialog>
              <DialogTrigger asChild><Button variant="ghost" size="icon" className="md:hidden" aria-label="Open menu"><Menu /></Button></DialogTrigger>
              <DialogContent title="Menu">
                <nav className="flex flex-col text-[15px] font-semibold">
                  <DialogClose asChild><a href="#features" className="rounded-lg px-3 py-3 hover:bg-muted">Features</a></DialogClose>
                  <DialogClose asChild><a href="#pricing" className="rounded-lg px-3 py-3 hover:bg-muted">Pricing</a></DialogClose>
                  <DialogClose asChild><a href="#faq" className="rounded-lg px-3 py-3 hover:bg-muted">FAQ</a></DialogClose>
                  <DialogClose asChild><Link href="/docs/api" className="rounded-lg px-3 py-3 hover:bg-muted">API &amp; Docs</Link></DialogClose>
                </nav>
                <div className="mt-4 grid gap-2 border-t pt-4">
                  <DialogClose asChild><Button asChild variant="outline" size="lg"><Link href="/login">Sign in</Link></Button></DialogClose>
                  <DialogClose asChild><Button asChild variant="brand" size="lg"><Link href="/signup">Start free</Link></Button></DialogClose>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden pb-12 pt-10 sm:pb-20 sm:pt-24">
        <div className="absolute inset-x-0 top-0 -z-10 h-[620px] bg-gradient-to-b from-accent via-background to-background" />
        <div className="absolute inset-0 -z-10 grid-bg opacity-70 [mask-image:radial-gradient(ellipse_at_top,black_25%,transparent_65%)]" />
        <div className="container text-center">
          <span className="inline-flex max-w-full animate-fade-up flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-2xl border bg-card px-3 py-1 text-xs font-medium shadow-sm sm:rounded-full">
            <PlatformIcon platform="instagram" size="sm" /><PlatformIcon platform="facebook" size="sm" /><PlatformIcon platform="youtube" size="sm" /><PlatformIcon platform="linkedin" size="sm" />Instagram, Facebook, YouTube and LinkedIn are live
          </span>
          <h1 className="mx-auto mt-6 max-w-4xl animate-fade-up text-balance text-3xl font-extrabold leading-[1.1] min-[400px]:text-4xl sm:text-5xl sm:leading-[1.05] lg:text-6xl">
            Plan, publish and measure <span className="text-gradient">every brand</span> from one place.
          </h1>
          <p className="mx-auto mt-4 max-w-2xl animate-fade-up text-base text-muted-foreground sm:mt-6 sm:text-lg">
            Plan posts, carousels, Reels and stories on a visual calendar. PostPilot publishes on time through the official APIs, brings Facebook and Instagram comments and messages into one inbox, and logs every step.
          </p>
          <div className="mt-6 flex animate-fade-up flex-col justify-center gap-3 sm:mt-8 sm:flex-row">
            <Button asChild variant="brand" size="lg" className="w-full sm:w-auto"><Link href="/signup">Start free, no card<ArrowRight /></Link></Button>
            <Button asChild variant="outline" size="lg" className="w-full sm:w-auto"><a href="#features">See features</a></Button>
          </div>
          <div className="mt-6 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-muted-foreground sm:mt-8 sm:gap-x-6">
            {FORMATS.map(({ icon: Icon, label }) => <span key={label} className="flex items-center gap-1.5"><Icon className="size-4 text-primary" />{label}</span>)}
          </div>
          <ProductMock />
        </div>
      </section>

      <section id="features" className="border-t bg-card py-12 sm:py-20">
        <div className="container">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-balance text-2xl font-bold sm:text-4xl">Everything you need to run your social media on schedule</h2>
            <p className="mt-3 text-muted-foreground">Built for agencies and brands that can&apos;t afford a missed post.</p>
          </div>
          <div className="mt-8 grid gap-4 sm:mt-12 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-2xl border bg-card p-5 shadow-card transition dark:bg-muted/50 sm:p-6 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lift">
                <span className="inline-grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground shadow-md shadow-primary/25"><Icon className="size-5" /></span>
                <h3 className="mt-4 font-semibold">{title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-12 sm:py-20">
        <div className="container grid items-center gap-8 sm:gap-10 lg:grid-cols-2">
          <div className="min-w-0">
            <h2 className="text-balance text-2xl font-bold sm:text-3xl">One home for every network</h2>
            <p className="mt-3 text-muted-foreground">Instagram, Facebook Pages, YouTube and LinkedIn share the same calendar, timer and logs, so your workflow stays the same on every network.</p>
            <ul className="mt-6 space-y-3 text-sm">
              {[[ShieldCheck, 'Official APIs only. Tokens encrypted with AES-256.'], [Sparkles, 'Best posting times learned from your own data'], [IndianRupee, 'INR pricing with GST invoices']].map(([Icon, t]) => (
                <li key={t} className="flex items-start gap-3"><Icon className="mt-0.5 size-4 shrink-0 text-primary" />{t}</li>
              ))}
            </ul>
          </div>
          <div className="grid min-w-0 grid-cols-3 gap-2 sm:gap-3">
            {[['instagram', 'Live'], ['facebook', 'Live'], ['linkedin', 'Live'], ['youtube', 'Live'], ['threads', 'Soon'], ['tiktok', 'Soon'], ['x', 'Soon'], ['pinterest', 'Soon'], ['gbp', 'Soon']].map(([p, s]) => (
              <div key={p} className={`flex min-w-0 flex-col items-center gap-1.5 rounded-2xl border bg-card px-1.5 py-4 text-center sm:gap-2 sm:p-5 ${s === 'Live' ? 'ring-2 ring-primary' : ''}`}>
                <BrandLogo platform={p} className={s === 'Live' ? '' : 'opacity-60 grayscale-[30%]'} />
                <span className="text-xs font-semibold sm:text-sm">{PLATFORM_NAMES[p]}</span>
                <span className={`text-[11px] font-medium sm:text-xs ${s === 'Live' ? 'text-primary' : 'text-muted-foreground'}`}>{s === 'Live' ? 'Live now' : 'Coming soon'}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="pricing" className="border-t bg-card py-12 dark:bg-card/40 sm:py-20">
        <div className="container">
          <div className="text-center"><h2 className="text-balance text-2xl font-bold sm:text-4xl">Simple pricing, in rupees or dollars</h2><p className="mt-3 text-muted-foreground">Start free. Upgrade inside the app when you need more.</p></div>
          <div className="mt-8 sm:mt-10"><HomePricing /></div>
          <div className="mx-auto mt-10 flex max-w-3xl flex-col items-center gap-4 rounded-2xl border bg-background p-5 text-center dark:bg-card sm:flex-row sm:p-6 sm:text-left">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground"><Braces className="size-5" /></span>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold">Developer API on every paid plan</h3>
              <p className="text-sm text-muted-foreground">Connect your website, CRM or app: read profiles, posts and results, and create scheduled posts. Sign in to read the docs and create API keys.</p>
            </div>
            <Button asChild variant="outline" className="w-full sm:w-auto"><Link href="/docs/api">API &amp; Docs<ArrowRight /></Link></Button>
          </div>
        </div>
      </section>

      <section id="faq" className="py-12 sm:py-20">
        <div className="container max-w-3xl">
          <h2 className="text-center text-2xl font-bold sm:text-3xl">Questions</h2>
          <div className="mt-6 divide-y sm:mt-10 rounded-2xl border bg-card">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group p-4 sm:p-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden">{q}<span className="shrink-0 text-lg leading-none text-muted-foreground transition group-open:rotate-45">+</span></summary>
                <p className="mt-2 text-sm text-muted-foreground">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="pb-12 sm:pb-20">
        <div className="container">
          <div className="relative overflow-hidden rounded-3xl bg-navy-gradient px-5 py-12 text-center text-white sm:px-8 sm:py-16">
            <div className="absolute inset-0 grid-bg opacity-[0.07]" />
            <div className="absolute -right-20 -top-20 size-80 rounded-full bg-fuchsia-400/25 blur-3xl" />
            <h2 className="relative text-balance text-2xl font-bold sm:text-4xl">Never miss a posting slot again.</h2>
            <p className="relative mt-3 text-white/80">Connect Instagram or a Facebook Page and schedule your first post in under five minutes.</p>
            <Button asChild size="lg" className="relative mt-6 w-full bg-white px-3 text-navy-900 hover:bg-white/90 sm:mt-8 sm:w-auto sm:px-5"><Link href="/signup">Create your free account<ArrowRight /></Link></Button>
          </div>
        </div>
      </section>

      <footer className="border-t py-8">
        <div className="container flex flex-col items-center justify-between gap-4 text-center text-sm text-muted-foreground lg:flex-row lg:text-left">
          <Logo />
          <div className="flex flex-wrap justify-center gap-x-5 gap-y-2">
            <Link href="/docs/api" className="hover:text-foreground">API &amp; Docs</Link>
            <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
            <Link href="/terms" className="hover:text-foreground">Terms</Link>
            <Link href="/data-deletion" className="hover:text-foreground">Data deletion</Link>
          </div>
          <p>© {new Date().getFullYear()} PostPilot. Facebook, Instagram and Messenger are trademarks of Meta Platforms, Inc.</p>
        </div>
      </footer>
    </div>
  );
}
