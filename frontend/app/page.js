import Link from 'next/link';
import {
  CalendarClock, LayoutGrid, ScrollText, BarChart3, Users, Timer, ShieldCheck, Sparkles, Check, ArrowRight, Images, Film,
  MessageSquare, RefreshCw, IndianRupee, MessagesSquare, Megaphone, Send,
} from 'lucide-react';
import { Logo, PlatformIcon, BrandLogo, PLATFORM_NAMES } from '@/components/brand';
import { Button } from '@/components/ui';
import { SignedInRedirect } from '@/components/SignedInRedirect';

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

const PLANS = [
  { name: 'Free', price: '0', desc: 'Try it out', items: ['1 brand', '3 profiles', '10 scheduled posts / month', 'Activity logs'] },
  { name: 'Starter', price: '799', desc: 'Solo creators and small businesses', items: ['1 brand', '8 profiles', 'Unlimited scheduling', 'Analytics'] },
  { name: 'Pro', price: '2,499', desc: 'Growing brands', items: ['5 brands', '2 team members', 'Approvals', 'Best-time insights'], featured: true },
  { name: 'Agency', price: '6,999', desc: 'Agencies managing clients', items: ['25 brands', '10 team members', 'White-label reports', 'Client portal'] },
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
    <div className="relative mx-auto mt-16 max-w-5xl text-left">
      <div className="absolute -inset-x-10 -top-10 bottom-0 -z-10 rounded-[3rem] bg-brand-gradient opacity-20 blur-3xl" />
      <div className="overflow-hidden rounded-2xl border bg-card shadow-2xl">
        <div className="flex items-center gap-1.5 border-b bg-muted/50 px-4 py-2.5">
          <span className="size-2.5 rounded-full bg-red-400" /><span className="size-2.5 rounded-full bg-amber-400" /><span className="size-2.5 rounded-full bg-green-400" />
          <span className="ml-3 text-xs text-muted-foreground">app.postpilot.in/calendar</span>
        </div>
        <div className="grid gap-0 md:grid-cols-[1fr_260px]">
          <div className="p-4">
            <div className="mb-3 grid grid-cols-7 text-center text-[10px] font-medium text-muted-foreground">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <span key={d}>{d}</span>)}</div>
            <div className="grid grid-cols-7 gap-1.5">
              {days.map((d) => (
                <div key={d} className="h-14 rounded-md border bg-background p-1 sm:h-16">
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
    <div className="overflow-x-hidden">
      <SignedInRedirect />
      <header className="sticky top-0 z-40 border-b bg-card/85 backdrop-blur-md">
        <div className="container flex h-16 items-center gap-6">
          <Logo />
          <nav className="hidden items-center gap-6 text-sm font-semibold text-muted-foreground md:flex">
            <a href="#features" className="hover:text-foreground">Features</a>
            <a href="#pricing" className="hover:text-foreground">Pricing</a>
            <a href="#faq" className="hover:text-foreground">FAQ</a>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Button asChild variant="ghost"><Link href="/login">Sign in</Link></Button>
            <Button asChild variant="brand"><Link href="/signup">Start free</Link></Button>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden pb-20 pt-16 sm:pt-24">
        <div className="absolute inset-x-0 top-0 -z-10 h-[620px] bg-gradient-to-b from-accent via-background to-background" />
        <div className="absolute inset-0 -z-10 grid-bg opacity-70 [mask-image:radial-gradient(ellipse_at_top,black_25%,transparent_65%)]" />
        <div className="container text-center">
          <span className="inline-flex animate-fade-up items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-medium shadow-sm">
            <PlatformIcon platform="instagram" size="sm" /><PlatformIcon platform="facebook" size="sm" /><PlatformIcon platform="youtube" size="sm" /><PlatformIcon platform="linkedin" size="sm" />Instagram, Facebook, YouTube and LinkedIn are live
          </span>
          <h1 className="mx-auto mt-6 max-w-4xl animate-fade-up text-4xl font-extrabold leading-[1.05] sm:text-6xl">
            Plan, publish and measure <span className="text-gradient">every brand</span> from one place.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl animate-fade-up text-lg text-muted-foreground">
            Plan posts, carousels, Reels and stories on a visual calendar. PostPilot publishes on time through the official APIs, brings Facebook and Instagram comments and messages into one inbox, and logs every step.
          </p>
          <div className="mt-8 flex animate-fade-up flex-wrap justify-center gap-3">
            <Button asChild variant="brand" size="lg"><Link href="/signup">Start free, no card<ArrowRight /></Link></Button>
            <Button asChild variant="outline" size="lg"><a href="#features">See features</a></Button>
          </div>
          <div className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
            {FORMATS.map(({ icon: Icon, label }) => <span key={label} className="flex items-center gap-1.5"><Icon className="size-4 text-primary" />{label}</span>)}
          </div>
          <ProductMock />
        </div>
      </section>

      <section id="features" className="border-t bg-card py-20">
        <div className="container">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-bold sm:text-4xl">Everything you need to run your social media on schedule</h2>
            <p className="mt-3 text-muted-foreground">Built for agencies and brands that can&apos;t afford a missed post.</p>
          </div>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-2xl border bg-card p-6 shadow-card transition hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lift">
                <span className="inline-grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground shadow-md shadow-primary/25"><Icon className="size-5" /></span>
                <h3 className="mt-4 font-semibold">{title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20">
        <div className="container grid items-center gap-10 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl font-bold">One home for every network</h2>
            <p className="mt-3 text-muted-foreground">Instagram, Facebook Pages, YouTube and LinkedIn share the same calendar, timer and logs, so your workflow stays the same on every network.</p>
            <ul className="mt-6 space-y-3 text-sm">
              {[[ShieldCheck, 'Official APIs only. Tokens encrypted with AES-256.'], [Sparkles, 'Best posting times learned from your own data'], [IndianRupee, 'INR pricing with GST invoices']].map(([Icon, t]) => (
                <li key={t} className="flex items-center gap-3"><Icon className="size-4 text-primary" />{t}</li>
              ))}
            </ul>
          </div>
          <div className="grid grid-cols-3 gap-3">
            {[['instagram', 'Live'], ['facebook', 'Live'], ['linkedin', 'Live'], ['youtube', 'Live'], ['threads', 'Soon'], ['tiktok', 'Soon'], ['x', 'Soon'], ['pinterest', 'Soon'], ['gbp', 'Soon']].map(([p, s]) => (
              <div key={p} className={`flex flex-col items-center gap-2 rounded-2xl border bg-card p-5 ${s === 'Live' ? 'ring-2 ring-primary' : ''}`}>
                <BrandLogo platform={p} className={s === 'Live' ? '' : 'opacity-60 grayscale-[30%]'} />
                <span className="text-sm font-semibold">{PLATFORM_NAMES[p]}</span>
                <span className={`text-xs font-medium ${s === 'Live' ? 'text-primary' : 'text-muted-foreground'}`}>{s === 'Live' ? 'Live now' : 'Coming soon'}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="pricing" className="border-t bg-card py-20">
        <div className="container">
          <div className="text-center"><h2 className="text-3xl font-bold sm:text-4xl">Simple pricing in rupees</h2><p className="mt-3 text-muted-foreground">Start free. Paid plans launch with billing in the next phase.</p></div>
          <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {PLANS.map((p) => (
              <div key={p.name} className={`relative flex flex-col rounded-2xl border bg-card p-6 shadow-sm ${p.featured ? 'ring-2 ring-primary' : ''}`}>
                {p.featured && <span className="absolute -top-3 left-6 rounded-full bg-primary px-3 py-0.5 text-xs font-semibold text-primary-foreground">Most popular</span>}
                <h3 className="font-semibold">{p.name}</h3>
                <p className="text-xs text-muted-foreground">{p.desc}</p>
                <p className="mt-4"><span className="font-display text-4xl font-bold">₹{p.price}</span><span className="text-sm text-muted-foreground">/month</span></p>
                <ul className="mt-5 flex-1 space-y-2 text-sm">{p.items.map((i) => <li key={i} className="flex items-center gap-2"><Check className="size-4 text-success" />{i}</li>)}</ul>
                <Button asChild variant={p.featured ? 'brand' : 'outline'} className="mt-6"><Link href="/signup">{p.price === '0' ? 'Start free' : 'Join early access'}</Link></Button>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="faq" className="py-20">
        <div className="container max-w-3xl">
          <h2 className="text-center text-3xl font-bold">Questions</h2>
          <div className="mt-10 divide-y rounded-2xl border bg-card">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group p-5">
                <summary className="flex cursor-pointer list-none items-center justify-between font-medium">{q}<span className="text-muted-foreground transition group-open:rotate-45">+</span></summary>
                <p className="mt-2 text-sm text-muted-foreground">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="pb-20">
        <div className="container">
          <div className="relative overflow-hidden rounded-3xl bg-navy-gradient px-8 py-16 text-center text-white">
            <div className="absolute inset-0 grid-bg opacity-[0.07]" />
            <div className="absolute -right-20 -top-20 size-80 rounded-full bg-fuchsia-400/25 blur-3xl" />
            <h2 className="relative text-3xl font-bold sm:text-4xl">Never miss a posting slot again.</h2>
            <p className="relative mt-3 text-white/80">Connect Instagram or a Facebook Page and schedule your first post in under five minutes.</p>
            <Button asChild size="lg" className="relative mt-8 bg-white text-navy-900 hover:bg-white/90"><Link href="/signup">Create your free account<ArrowRight /></Link></Button>
          </div>
        </div>
      </section>

      <footer className="border-t py-8">
        <div className="container flex flex-col items-center justify-between gap-4 text-sm text-muted-foreground sm:flex-row">
          <Logo />
          <div className="flex gap-5">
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
