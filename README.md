# PostPilot

Social media scheduling SaaS. **Phase 1: Instagram** (posts, carousels, Reels, stories) and **YouTube** (with automatic import from Google Drive), a **ChatGPT connector**, exact-time scheduler, visual calendar, grid planner, analytics and full activity/publish logs. Other networks show as "coming soon" and plug into the same engine.

Stack (same as the RMW CRM):

| Part | Tech |
|---|---|
| Frontend | Next.js 15 (App Router), React 19, Tailwind CSS 3, Radix UI (shadcn-style), TanStack Query, Recharts, lucide icons, sonner, react-dropzone |
| Backend | Node 20+, Express, Zod, pino, BullMQ (optional), sharp |
| Database | MySQL 8 with raw SQL migrations (`backend/src/db/migrations`), `mysql2` |
| Queue | Redis + BullMQ for exact-time publishing (optional) |

See [docs/MARKET_ANALYSIS.md](docs/MARKET_ANALYSIS.md) for the competitor research behind the feature set.

## Run it locally

```bash
docker compose up -d                 # MySQL on :3309, Redis on :6380

cd backend
cp .env.example .env                 # set APP_ENCRYPTION_KEY (32+ random chars)
npm install
npm run migrate
npm run dev                          # API on http://localhost:4100

cd ../frontend
cp .env.example .env.local
npm install
npm run dev                          # Web app on http://localhost:3100
```

Open http://localhost:3100, create an account, go to **Accounts → Add demo account**, and schedule a post. With `INSTAGRAM_SIMULATOR=true` publishing is simulated, so you can try the timer, retries and logs without a real Instagram account. Put `#fail` in a caption to see a failure, an automatic retry and a notification.

## Connecting real Instagram

1. In [Meta for Developers](https://developers.facebook.com/), create an app → add **Instagram** → *API setup with Instagram login*.
2. Add the redirect URI `{APP_URL}/api/accounts/instagram/callback` (it goes through the web app so the session cookie is sent).
3. Put the Instagram app ID and secret in `backend/.env` (`INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`).
4. **Media must be on a public HTTPS URL.** Instagram downloads it from `PUBLIC_MEDIA_URL`. Locally, expose the API with a tunnel (`cloudflared tunnel --url http://localhost:4100`) and set `PUBLIC_MEDIA_URL=https://<tunnel>/media`. In production, serve `/media` from the API domain or move storage to S3/R2 + CDN.
5. In development, add your Instagram account as a tester in the app's roles. To launch for customers, complete **Business Verification** and **App Review** for the four `instagram_business_*` permissions.

The account must be an Instagram **Business** or **Creator** account.

## Facebook Pages, inbox and Meta ads reporting

These use the same Meta app and the same Facebook Login for Business configuration (`INSTAGRAM_CONFIG_ID`) as Instagram. One sign-in adds the Pages and the Instagram accounts the person ticks.

| Feature | Where | Permissions |
|---|---|---|
| Publish and schedule to a Page (text, photo, multi-photo, video, first comment) | Create post | `pages_manage_posts`, `pages_manage_engagement` |
| Inbox: Page comments and Messenger, Instagram comments and DMs, reply from the app | Inbox | `pages_read_user_content`, `pages_manage_engagement`, `pages_messaging`, `instagram_manage_comments`, `instagram_manage_messages` |
| Page insights | Analytics (choose a Page) | `read_insights` |
| Ads reporting, read only | Ads reporting | `ads_read` |
| Webhook subscription of each Page on connect | automatic | `pages_manage_metadata` |

Setup:

1. `npm run migrate` (adds `006_facebook_inbox.sql`).
2. Set `META_WEBHOOK_VERIFY_TOKEN` in `backend/.env`. In the Meta app open **Webhooks**, set the callback URL to `{APP_URL}/api/webhooks/meta` with the same verify token, and subscribe **Page** → `feed`, `messages` and **Instagram** → `comments`, `messages`.
3. Reconnect Facebook under **Connections** so the token carries the new permissions.

Rules the inbox enforces: replies are written by a person, one conversation at a time; a direct message can only be answered within 24 hours of the customer's last message; nothing is sent automatically or in bulk. PostPilot has no code that creates or edits ads.

### Meta App Review account

The reviewer cannot receive SMS. Set `REVIEW_LOGIN_EMAIL` and `REVIEW_LOGIN_CODE` (6 digits) in `backend/.env`, restart, and run `npm run review-user` in `backend/`. That one account signs in with its password and the fixed code instead of an SMS; every other account still gets an SMS code. Remove the two settings when the review is over.

## AI connector (Instagram content from ChatGPT, Claude, Lovable and other MCP tools)

ChatGPT has no API for reading your chats, so it pushes to PostPilot instead: PostPilot is an **MCP server** that you add to ChatGPT as a connector. From any chat you can then say *"write 3 Diwali posts with images and send them to PostPilot"*.

1. In PostPilot go to **Integrations → Create connector link**. You can choose drafts only, or drafts + scheduling.
2. In ChatGPT open **Settings → Apps & Connectors → Advanced** and turn on **Developer mode**. Then click **Create**, paste the link as the MCP server URL and pick **No authentication**.
3. ChatGPT must reach the URL from the internet. Set `PUBLIC_API_URL` to your public HTTPS domain: the API domain, or the web domain, since Next.js forwards `/mcp`. Locally, use a tunnel.

| Tool | What it does |
|---|---|
| `create_instagram_post` | caption, images (ChatGPT files or URLs), post type, first comment, accounts, `status` draft/schedule, `schedule_at` |
| `list_posts` | what's already planned, so ChatGPT avoids clashes |
| `list_accounts` | connected accounts and the workspace time zone |
| `get_best_times` | best posting slots |

- Images are downloaded into the media library and converted to JPEG.
- If something blocks scheduling (no image, a time in the past), the post is kept as a draft and ChatGPT is told why.
- Posts are tagged with the tool's name (**ChatGPT**, **Claude**, ...), and every call is in the activity log.
- **Any MCP client works**, not only ChatGPT: add the same kind of link as a custom connector / remote MCP server (Streamable HTTP, no authentication) in Claude, Lovable, Cursor and others. Use one link per tool. The tool names itself in the MCP handshake (`clientInfo.name`); PostPilot stores that on the link (`api_keys.client`, migration `007_ai_connectors.sql`) and shows the tool's logo on the Integrations card once it has connected. Tool detection is in `backend/src/services/aiClients.js`, logos in `frontend/components/brand.js`.
- Image and video generators that are not MCP clients (Freepik, Kling) cannot connect by themselves. Generate there, then give the public file URL to a connected assistant, which passes it in `media_urls`.
- The key in the URL is stored hashed and can be revoked at any time.

## Google Drive → YouTube

Connecting a YouTube channel (Google OAuth: `youtube.upload`, `youtube.readonly`, `drive.readonly`) also lets PostPilot read Drive folders you choose. Under **Integrations → Watch a folder**, paste a Drive folder link. Every `DRIVE_SCAN_MINUTES` (10 by default) new videos become YouTube posts:

- **Publish date**: taken from a `Publish: 15-01-2027 6:30 pm` line in the file's Drive description, otherwise from the file name, e.g. `2027-01-15 18-30 Launch teaser.mp4`, `Launch 15-01-2027 6pm.mp4`, `15 Jan 2027 Promo.mov`. Dates are read day-first (Indian style). With no time, the folder's default time is used.
- **Title** is the file name without the date. **Description** and **#tags** come from the Drive description.
- A future date means the video is **scheduled**. No date, or a date that has passed, means it's saved as a **draft** with the reason shown in the folder history.
- Each file is imported once, even if its post is later deleted.
- Videos are not copied to our server. At upload time they stream from Drive to YouTube in 16 MB chunks.
- Public videos upload ~60 minutes early as private with YouTube's `publishAt`, so they go live at exactly the scheduled time.

Google setup: in Google Cloud Console, enable **YouTube Data API v3** and **Google Drive API**. Create an OAuth client (Web), add the redirect URI `{APP_URL}/api/accounts/youtube/callback`, and set `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.

**Before launch:**
- Until Google audits the project, videos uploaded through the API by an unverified project are locked to **private**. Apply for the YouTube API audit early.
- `drive.readonly` is a *restricted* scope, so Google verification includes a security assessment. To avoid it later, switch to the Drive Picker with `drive.file`.

## How publishing works

```
Composer ──► POST /api/posts ──► posts + post_targets (MySQL)
                                     │
             ┌───────────────────────┴───────────────────────┐
   Redis set: BullMQ delayed job fires at the exact second    │
   always:    sweep every SCHEDULER_SWEEP_SECONDS catches     │
              anything missed + runs due retries              │
             └───────────────────────┬───────────────────────┘
                                     ▼
          runPost(): atomic claim (UPDATE … WHERE status='scheduled')
                                     ▼
       Instagram adapter: create container → wait FINISHED → publish
                          → permalink → first comment
                                     ▼
     every step → publish_logs     result → post_targets / posts
     failure → retry after 1, 5, 15 min (PUBLISH_MAX_ATTEMPTS) → notification
```

- **Without Redis** (default): the API process runs the sweep. Posts go out within `SCHEDULER_SWEEP_SECONDS` (15s default).
- **With Redis**: set `REDIS_URL`, run `npm run worker` next to the API. The worker owns publishing and fires on the scheduled second. The sweep still runs as a safety net.
- The claim decides "due" by the server's own clock, so clock drift on a managed database cannot delay a post.
- The claim also stops a post from publishing twice when the timer and the sweep both fire.
- Retries reuse the Instagram container, so media is not uploaded twice. Expired containers are rebuilt.
- An invalid token (Instagram error 190) marks the account *Reconnect needed* and notifies the workspace.
- Hourly maintenance: refresh 60-day tokens 10 days before expiry, snapshot followers daily, and pull post insights every 6 hours.

## Logs

| Table | What | Where in the app |
|---|---|---|
| `activity_logs` | Every user/system action: who, what, before/after, IP, device | Activity logs → Activity |
| `publish_logs` | Every API call while publishing: stage, HTTP status, Instagram's response, duration | Activity logs → Publishing, and each post's drawer |
| `notifications` | Published / failed / reconnect alerts | Bell icon |

Both log tabs filter by date and type and export to CSV. Tokens and passwords are never logged.

## Project layout

```
backend/src
  config/        env (zod), MySQL pool, logger
  db/            migrate.js + migrations/*.sql
  middleware/    session auth, workspace + role check, errors
  modules/       auth, workspaces, accounts, media, posts, logs, analytics, notifications, integrations, mcp (AI connector)
  platforms/     network registry. Add a network = one adapter + one line here
  integrations/instagram/   Graph API client + adapter (validate, publish, sync)
  integrations/google/      Google OAuth, YouTube upload adapter, Drive client + demo simulator
  services/      posts, media, publisher, scheduler (timer + sweep), Drive import, maintenance, activity log
  workers/       BullMQ worker (only with Redis)
frontend
  app/           landing page, login/signup, /app/* (dashboard, compose, calendar, posts, grid, media, analytics, accounts, logs, settings)
  components/    ui.js (design system), brand, app/* (preview, media picker, post drawer)
  lib/           api client, time-zone helpers, Instagram rules
```

## Adding the next network (e.g. LinkedIn)

1. Write `integrations/linkedin/linkedin.adapter.js` exporting `{ validate, publish, syncAccount, syncPostMetrics }`.
2. Register it in `platforms/index.js` and set `available: true`.
3. Add connect/callback routes in `modules/accounts.routes.js`.

No database change is needed: `social_accounts.platform` is open-ended.

## Roadmap

- **Phase 2:** team invites, client approval links, Razorpay billing + GST invoices, AI captions, Threads
- **Phase 3:** TikTok, X, Pinterest, Google Business Profile, white-label PDF reports, public API
