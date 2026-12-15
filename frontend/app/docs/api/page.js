import Link from 'next/link';
import { Logo } from '@/components/brand';
import { LEGAL } from '@/components/LegalPage';
import { DocsGate, ApiLimitsTable } from '@/components/DocsParts';
import { ThemeToggle } from '@/components/theme';

export const metadata = { title: 'API documentation', description: 'Connect your website, CRM or app to PostPilot with the REST API.' };

const BASE = `${LEGAL.site}/api/v1`;

const NAV = [
  ['start', 'Getting started'], ['auth', 'Authentication'], ['limits', 'Plans and limits'], ['responses', 'Responses and errors'],
  ['workspace', 'Workspace'], ['accounts', 'Accounts'], ['posts-list', 'List posts'], ['posts-get', 'Get a post'], ['posts-create', 'Create a post'],
  ['media', 'Media'], ['analytics', 'Analytics'], ['changes', 'Versions and support'],
];

const Code = ({ children }) => <pre className="max-w-full overflow-x-auto rounded-xl border bg-[#0f172a] p-3 text-xs leading-6 text-slate-100 dark:border-white/10 sm:p-4 sm:text-[13px]"><code>{children}</code></pre>;
const Method = ({ m }) => <span className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold ${m === 'GET' ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-violet-500/15 text-violet-600 dark:text-violet-400'}`}>{m}</span>;

function Endpoint({ id, method, path, title, access, children }) {
  return (
    <section id={id} className="scroll-mt-24 border-t pt-10">
      <h2 className="font-display text-xl font-bold">{title}</h2>
      <p className="mt-2 flex flex-wrap items-center gap-2 font-mono text-sm"><Method m={method} /><span className="break-all">{path}</span>
        <span className="rounded-md border px-2 py-0.5 font-sans text-xs text-muted-foreground">{access === 'write' ? 'Needs a read and write key' : 'Any key'}</span>
      </p>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

function Params({ rows }) {
  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-left text-xs text-muted-foreground"><tr><th className="px-3 py-2 font-semibold">Field</th><th className="px-3 py-2 font-semibold">Type</th><th className="px-3 py-2 font-semibold">What it does</th></tr></thead>
        <tbody className="divide-y">
          {rows.map(([name, type, what]) => (
            <tr key={name}><td className="min-w-[9rem] px-3 py-2 align-top font-mono text-[13px] sm:whitespace-nowrap">{name}</td><td className="whitespace-nowrap px-3 py-2 align-top text-muted-foreground">{type}</td><td className="min-w-[14rem] px-3 py-2 align-top">{what}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ApiDocsPage() {
  return (
    <DocsGate>
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-10 border-b bg-background/90 backdrop-blur">
        <div className="container flex h-14 items-center justify-between gap-3 sm:h-16">
          <div className="flex shrink-0 items-center gap-2 sm:gap-3"><Logo collapsed className="sm:hidden" /><Logo className="hidden sm:flex" /><span className="whitespace-nowrap rounded-md bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">API v1</span></div>
          <div className="flex min-w-0 items-center gap-3 text-sm font-semibold sm:gap-5"><Link href="/app/billing" className="hidden text-muted-foreground hover:text-foreground min-[400px]:inline">Plans</Link><Link href="/app/integrations" className="whitespace-nowrap text-primary hover:underline">Get an API key</Link><ThemeToggle /></div>
        </div>
      </header>

      <div className="container grid grid-cols-1 gap-6 py-6 sm:py-10 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10">
        <nav aria-label="On this page" className="-mx-4 min-w-0 overflow-x-auto px-4 scrollbar-none lg:mx-0 lg:overflow-visible lg:px-0">
          <div className="flex w-max gap-2 text-sm lg:sticky lg:top-24 lg:block lg:w-auto lg:space-y-1">
            {NAV.map(([id, label]) => <a key={id} href={`#${id}`} className="block whitespace-nowrap rounded-full border bg-card px-3 py-1.5 text-muted-foreground hover:bg-muted hover:text-foreground lg:whitespace-normal lg:rounded-md lg:border-0 lg:bg-transparent">{label}</a>)}
          </div>
        </nav>

        <main className="min-w-0 max-w-3xl space-y-10 text-[15px] leading-7 [&_li]:break-words [&_p]:break-words [&_code]:font-mono [&_p_code]:rounded [&_p_code]:bg-muted [&_p_code]:px-1.5 [&_p_code]:py-0.5 [&_p_code]:text-[13px] [&_li_code]:rounded [&_li_code]:bg-muted [&_li_code]:px-1.5 [&_li_code]:py-0.5 [&_li_code]:text-[13px] [&_td_code]:text-[13px]">
          <section id="start" className="scroll-mt-24">
            <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">PostPilot API</h1>
            <p className="mt-3 text-muted-foreground">Use the API to connect your own website, CRM or app to PostPilot. You can read your connected profiles, posts and results, and create drafts or scheduled posts.</p>
            <ol className="mt-5 list-decimal space-y-2 pl-6">
              <li>The API comes with every paid plan. If your brand is on Free, upgrade it under <Link href="/app/billing" className="text-primary underline">Plans &amp; billing</Link>.</li>
              <li>In PostPilot, open <b>Integrations → Developer API</b> and click <b>Create API key</b>. Only owners and admins of a brand can do this.</li>
              <li>Copy the key. It is shown once.</li>
              <li>Call the API from your server with the key in the <code>Authorization</code> header.</li>
            </ol>
            <p className="mt-5 text-sm font-semibold">Base URL</p>
            <Code>{BASE}</Code>
            <p className="mt-5 text-sm font-semibold">Your first request</p>
            <Code>{`curl ${BASE}/accounts \\
  -H "Authorization: Bearer pp_api_YOUR_KEY"`}</Code>
          </section>

          <section id="auth" className="scroll-mt-24 border-t pt-10">
            <h2 className="font-display text-xl font-bold">Authentication</h2>
            <p className="mt-3">Send your key on every request:</p>
            <Code>{'Authorization: Bearer pp_api_YOUR_KEY'}</Code>
            <ul className="mt-4 list-disc space-y-2 pl-6">
              <li>A key belongs to one brand (workspace) and only sees that brand&apos;s data.</li>
              <li>A key is either <b>read only</b> or <b>read and write</b>. Only a read and write key can add media or create posts.</li>
              <li>Keep keys on your server. Never put one in a web page, a mobile app or a public repository.</li>
              <li>If a key leaks, revoke it under Integrations → Developer API. It stops working at once.</li>
            </ul>
          </section>

          <section id="limits" className="scroll-mt-24 border-t pt-10">
            <h2 className="font-display text-xl font-bold">Plans and limits</h2>
            <p className="mt-3">Every request counts towards your brand&apos;s monthly quota, including requests that return an error after the key is accepted. The quota is shared by all keys of the brand and starts again on the 1st of each month (UTC). The Free plan has no API access.</p>
            <ApiLimitsTable />
            <p className="mt-4">Each response tells you where you stand:</p>
            <Params rows={[
              ['X-RateLimit-Limit', 'header', 'Requests allowed per minute for this key.'],
              ['X-RateLimit-Remaining', 'header', 'Requests left in the current minute.'],
              ['X-Quota-Limit', 'header', 'Requests allowed per month for the brand.'],
              ['X-Quota-Remaining', 'header', 'Requests left this month.'],
              ['Retry-After', 'header', 'On a 429 for the minute limit: seconds to wait before trying again.'],
            ]} />
            <p className="mt-4">Over a limit, the API answers <code>429</code> with the code <code>rate_limited</code> (wait and retry) or <code>quota_exceeded</code> (wait for next month or upgrade the plan under <Link href="/app/billing" className="text-primary underline">Plans &amp; billing</Link>).</p>
          </section>

          <section id="responses" className="scroll-mt-24 border-t pt-10">
            <h2 className="font-display text-xl font-bold">Responses and errors</h2>
            <p className="mt-3">Everything is JSON. A success has a <code>data</code> field; lists also have <code>paging</code>. Times are ISO 8601 in UTC.</p>
            <Code>{`{
  "data": [ ... ],
  "paging": { "limit": 25, "offset": 0, "has_more": true }
}`}</Code>
            <p className="mt-4">An error has an <code>error</code> field with a fixed <code>code</code> you can check in your program and a <code>message</code> written for people:</p>
            <Code>{`{
  "error": {
    "code": "read_only_key",
    "message": "This API key is read-only. Create a key with write access to do this."
  }
}`}</Code>
            <div className="mt-4"><Params rows={[
              ['400 invalid_request', 'error', 'A field is missing or wrong. details lists the fields.'],
              ['400 media_import_failed', 'error', 'A media URL could not be downloaded or is not an image or video we accept.'],
              ['401 missing_key / invalid_key', 'error', 'No key was sent, or the key is wrong or revoked.'],
              ['402 plan_required', 'error', 'The brand is on the Free plan, or its paid period has ended. Upgrade to use the API.'],
              ['403 read_only_key', 'error', 'The key cannot create things.'],
              ['404 not_found / account_not_found / media_not_found', 'error', 'The thing does not exist in this brand.'],
              ['422 validation_failed', 'error', 'The post breaks a platform rule. details.problems says what to fix.'],
              ['429 rate_limited / quota_exceeded', 'error', 'Too many requests. See Plans and limits.'],
              ['500 server_error', 'error', 'Our fault. Try again; if it continues, tell us.'],
            ]} /></div>
          </section>

          <Endpoint id="workspace" method="GET" path="/workspace" title="Workspace">
            <p>The brand this key belongs to, and your API usage this month. A good first call to check a key works.</p>
            <Code>{`{
  "data": {
    "id": 12, "name": "Acme", "timezone": "Asia/Kolkata", "plan": "pro",
    "api": {
      "key_name": "Company website", "access": "read",
      "requests_per_minute": 120, "requests_per_month": 50000,
      "used_this_month": 1840, "quota_resets_at": "2027-01-01T00:00:00.000Z"
    }
  }
}`}</Code>
          </Endpoint>

          <Endpoint id="accounts" method="GET" path="/accounts" title="Accounts">
            <p>The social profiles connected to the brand. You need an account&apos;s <code>id</code> to create a post.</p>
            <Code>{`{
  "data": [
    {
      "id": 31, "platform": "instagram", "username": "acme", "name": "Acme",
      "avatar_url": "https://...", "type": "BUSINESS", "status": "active",
      "followers": 12400, "following": 180, "posts": 320,
      "last_synced_at": "2026-12-11T05:10:00.000Z"
    }
  ]
}`}</Code>
            <p><code>platform</code> is <code>instagram</code>, <code>facebook</code>, <code>youtube</code> or <code>linkedin</code>. A profile whose <code>status</code> is not <code>active</code> must be reconnected in PostPilot before it can publish.</p>
          </Endpoint>

          <Endpoint id="posts-list" method="GET" path="/posts" title="List posts">
            <p>Posts of the brand, newest first.</p>
            <Params rows={[
              ['status', 'text', 'One or more of draft, scheduled, publishing, published, partially_published, failed, cancelled. Separate with commas.'],
              ['account_id', 'number', 'Only posts sent to this account.'],
              ['from, to', 'date', 'Only posts dated on or after from, and before to. ISO 8601.'],
              ['limit', 'number', '1 to 100. Default 25.'],
              ['offset', 'number', 'Skip this many posts. Use with paging.has_more to read the next page.'],
            ]} />
            <Code>{`curl "${BASE}/posts?status=published&limit=10" \\
  -H "Authorization: Bearer pp_api_YOUR_KEY"`}</Code>
          </Endpoint>

          <Endpoint id="posts-get" method="GET" path="/posts/{id}" title="Get a post">
            <p>One post, with its media and where it went. Each target carries the live link and the numbers last synced from the platform.</p>
            <Code>{`{
  "data": {
    "id": 845, "status": "published", "type": "carousel",
    "title": null, "caption": "Our new collection is here", "first_comment": null,
    "source": "api", "scheduled_at": "2026-12-10T12:30:00.000Z",
    "published_at": "2026-12-10T12:30:21.000Z", "created_at": "2026-12-09T08:02:11.000Z",
    "created_by": "Asha",
    "media": [ { "id": 77, "kind": "image", "url": "https://...", "width": 1080, "height": 1350, "name": "look-1.jpg" } ],
    "targets": [
      {
        "account_id": 31, "platform": "instagram", "username": "acme", "status": "published",
        "permalink": "https://www.instagram.com/p/...", "published_at": "2026-12-10T12:30:21.000Z",
        "error": null,
        "metrics": { "reach": 5210, "views": 7800, "likes": 340, "comments": 12, "saved": 41, "shares": 9 }
      }
    ]
  }
}`}</Code>
            <p><code>metrics</code> is <code>null</code> until the first sync after publishing, and the fields in it differ by platform.</p>
          </Endpoint>

          <Endpoint id="posts-create" method="POST" path="/posts" title="Create a post" access="write">
            <p>Creates a draft, or schedules a post. The API cannot publish instantly: to post soon, schedule a few minutes ahead.</p>
            <Params rows={[
              ['account_ids', 'number[]', 'Required. Where to post. Instagram and Facebook accounts can share a post; YouTube and LinkedIn each take their own post.'],
              ['caption', 'text', 'The post text. Up to 5,000 characters; each platform has its own lower limit.'],
              ['media_urls', 'text[]', 'Public links to images (JPG, PNG, WEBP) or videos (MP4, MOV). We download and store them. Up to 10.'],
              ['media_ids', 'number[]', 'Media already in the library, from GET /media or POST /media. Used before media_urls, in the order given.'],
              ['status', 'text', 'draft (default) or scheduled.'],
              ['scheduled_at', 'date', 'Required to schedule. ISO 8601 with a time zone, for example 2027-01-15T18:30:00+05:30.'],
              ['type', 'text', 'feed, carousel, reel, story or video. Leave out and we choose from the media.'],
              ['title', 'text', 'YouTube video title. Up to 100 characters.'],
              ['first_comment', 'text', 'Instagram only: a comment added right after publishing.'],
            ]} />
            <Code>{`curl -X POST ${BASE}/posts \\
  -H "Authorization: Bearer pp_api_YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "account_ids": [31],
    "caption": "Our new collection is here #newarrivals",
    "media_urls": ["https://example.com/look-1.jpg", "https://example.com/look-2.jpg"],
    "status": "scheduled",
    "scheduled_at": "2027-01-15T18:30:00+05:30"
  }'`}</Code>
            <p>The answer is <code>201</code> with the post, in the same shape as <b>Get a post</b>. A draft is saved even if it breaks a platform rule; a scheduled post is checked first and refused with <code>422</code> and a list of problems. To see how it went, read the post again after its time: <code>status</code> becomes <code>published</code>, <code>partially_published</code> or <code>failed</code>.</p>
          </Endpoint>

          <section id="media" className="scroll-mt-24 border-t pt-10">
            <h2 className="font-display text-xl font-bold">Media</h2>
            <p className="mt-2 flex flex-wrap items-center gap-2 font-mono text-sm"><Method m="GET" /><span className="break-all">/media</span><span className="rounded-md border px-2 py-0.5 font-sans text-xs text-muted-foreground">Any key</span></p>
            <p className="mt-3">Files in the brand&apos;s media library, newest first. Takes <code>limit</code> and <code>offset</code> like List posts.</p>
            <p className="mt-6 flex flex-wrap items-center gap-2 font-mono text-sm"><Method m="POST" /><span className="break-all">/media</span><span className="rounded-md border px-2 py-0.5 font-sans text-xs text-muted-foreground">Needs a read and write key</span></p>
            <p className="mt-3">Adds a file to the library from a public link, so you can reuse it in several posts.</p>
            <div className="mt-4"><Params rows={[['url', 'text', 'Required. Public link to an image or video.'], ['name', 'text', 'File name to show in the library.']]} /></div>
            <div className="mt-4"><Code>{`{ "data": { "id": 78, "kind": "image", "url": "https://...", "width": 1080, "height": 1080, "name": "banner.jpg" } }`}</Code></div>
          </section>

          <Endpoint id="analytics" method="GET" path="/analytics/summary" title="Analytics">
            <p>Totals for posts published through PostPilot in a period, overall and per platform. The numbers are the ones last synced from each platform, so they can be a few hours old.</p>
            <Params rows={[['days', 'number', 'How far back to look. 1 to 365. Default 30.'], ['account_id', 'number', 'Only this account.']]} />
            <Code>{`{
  "data": {
    "days": 30,
    "totals": { "posts": 18, "reach": 64200, "views": 91800, "likes": 3120, "comments": 144, "shares": 96, "saves": 410 },
    "by_platform": {
      "instagram": { "posts": 12, "reach": 51000, "views": 80200, "likes": 2800, "comments": 120, "shares": 80, "saves": 410 },
      "linkedin": { "posts": 6, "reach": 13200, "views": 11600, "likes": 320, "comments": 24, "shares": 16, "saves": 0 }
    }
  }
}`}</Code>
          </Endpoint>

          <section id="changes" className="scroll-mt-24 border-t pt-10">
            <h2 className="font-display text-xl font-bold">Versions and support</h2>
            <ul className="mt-3 list-disc space-y-2 pl-6">
              <li>This is version 1, at <code>/api/v1</code>. We may add new fields and endpoints to it, so ignore fields you do not know.</li>
              <li>A change that could break your code will come as a new version, and version 1 will keep working for a notice period.</li>
              <li>Questions, a higher limit, or something missing? Write to <a className="text-primary underline" href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>.</li>
            </ul>
          </section>
        </main>
      </div>
    </div>
    </DocsGate>
  );
}
