'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Image as ImageIcon, Images, Film, CircleDashed, X, ArrowLeft, ArrowRight, Plus, FolderOpen, Send, CalendarClock, Save,
  Sparkles, AlertTriangle, Clock, Globe, Lock, MessageSquare,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useSession, useAccounts } from '@/lib/session';
import { IG_CAPTION_LIMIT, IG_MAX_HASHTAGS, countHashtags, igProblems } from '@/lib/instagram';
import { zonedToUtc, inTz, addDays, fmt, WEEKDAY_NAMES } from '@/lib/time';
import { cn } from '@/lib/utils';
import { Button, Card, Input, Textarea, Field, Switch, Segmented, Skeleton, Tip, Badge, Avatar, Select } from '@/components/ui';
import { PlatformIcon } from '@/components/brand';
import { InstagramPreview } from '@/components/app/InstagramPreview';
import { YouTubePreview } from '@/components/app/YouTubePreview';
import { ytProblems, YT_TITLE_LIMIT } from '@/lib/youtube';
import { liProblems, liPostType, LI_TEXT_LIMIT } from '@/lib/linkedin';
import { LinkedInPreview } from '@/components/app/LinkedInPreview';
import { fbProblems, FB_TEXT_LIMIT } from '@/lib/facebook';
import { FacebookPreview } from '@/components/app/FacebookPreview';
import { MediaPicker, DropArea, useUpload } from '@/components/app/MediaUpload';
import { useNow, MediaView } from '@/components/app/bits';
import { countdown } from '@/lib/time';

const TYPES = [
  { value: 'feed', label: 'Post', icon: <ImageIcon /> },
  { value: 'carousel', label: 'Carousel', icon: <Images /> },
  { value: 'reel', label: 'Reel', icon: <Film /> },
  { value: 'story', label: 'Story', icon: <CircleDashed /> },
];
const SOON = ['threads', 'tiktok', 'x'];
// Instagram accounts and Facebook Pages can share one post. YouTube and LinkedIn posts are made on their own.
const META = ['instagram', 'facebook'];
const DEFAULT_YT = { privacy: 'public', tags: [], categoryId: '22', madeForKids: false };

function useBestTimes(tz) {
  const { workspace } = useSession();
  const { data } = useQuery({ queryKey: ['best-times', workspace.id], queryFn: () => api('/analytics/best-times') });
  return useMemo(() => {
    if (!data) return { source: null, chips: [] };
    const today = inTz(new Date(), tz).dateStr;
    const chips = [];
    for (let k = 0; k < 8 && chips.length < 5; k += 1) {
      const dateStr = addDays(today, k);
      const wd = new Date(`${dateStr}T12:00:00Z`).getUTCDay();
      for (const s of data.slots.filter((x) => x.weekday === wd)) {
        const timeStr = `${String(s.hour).padStart(2, '0')}:00`;
        if (zonedToUtc(dateStr, timeStr, tz).getTime() > Date.now() + 5 * 60_000) chips.push({ dateStr, timeStr, label: `${k === 0 ? 'Today' : k === 1 ? 'Tomorrow' : WEEKDAY_NAMES[wd]} ${fmt(zonedToUtc(dateStr, timeStr, tz), tz, { hour: 'numeric' })}` });
      }
    }
    return { source: data.source, chips };
  }, [data, tz]);
}

function Composer() {
  const router = useRouter();
  const params = useSearchParams();
  const editId = params.get('edit');
  const qc = useQueryClient();
  const { workspace } = useSession();
  const tz = workspace.timezone;
  const { data: accounts, isLoading: accountsLoading } = useAccounts();
  const best = useBestTimes(tz);
  const now = useNow();

  const [accountIds, setAccountIds] = useState([]);
  const [postType, setPostType] = useState('feed');
  const [media, setMedia] = useState([]);
  const [caption, setCaption] = useState('');
  const [withComment, setWithComment] = useState(false);
  const [firstComment, setFirstComment] = useState('');
  const [when, setWhen] = useState('schedule');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [previewAccount, setPreviewAccount] = useState(null);
  const [serverProblems, setServerProblems] = useState([]);
  const [title, setTitle] = useState('');
  const [ytOptions, setYtOptions] = useState(DEFAULT_YT);
  const [tagsText, setTagsText] = useState('');
  const [liCarousel, setLiCarousel] = useState(false); // LinkedIn: post the images as a swipeable PDF carousel

  const active = (accounts || []).filter((a) => a.status === 'active');
  // A post goes to Instagram accounts and Facebook Pages together, or to one YouTube channel, or to LinkedIn.
  const picked = active.filter((a) => accountIds.includes(a.id)).map((a) => a.platform);
  const mode = picked.includes('instagram') ? 'instagram' : picked[0] || 'instagram';
  const youtube = mode === 'youtube';
  const linkedin = mode === 'linkedin';
  const withInstagram = picked.includes('instagram') || !picked.length;
  const withFacebook = picked.includes('facebook');
  const facebookOnly = withFacebook && !picked.includes('instagram');
  const NET = { instagram: 'Instagram', facebook: 'Facebook', youtube: 'YouTube', linkedin: 'LinkedIn' };
  const toggleAccount = (a) => setAccountIds((ids) => {
    if (ids.includes(a.id)) return ids.filter((x) => x !== a.id);
    const current = active.find((x) => ids.includes(x.id))?.platform;
    if (a.platform === 'youtube' || (current && current !== a.platform && !(META.includes(current) && META.includes(a.platform)))) {
      setPostType(a.platform === 'youtube' ? 'video' : 'feed');
      return [a.id];
    }
    return [...ids, a.id];
  });

  // Defaults: first active account, one hour from now (rounded), or ?date= from the calendar.
  useEffect(() => {
    if (editId || date) return;
    const d = new Date(Date.now() + 60 * 60_000);
    const p = inTz(d, tz);
    setDate(params.get('date') || p.dateStr);
    setTime(`${String(p.hour).padStart(2, '0')}:${p.timeStr.slice(3, 4) >= '3' ? '30' : '00'}`);
  }, [editId, tz, params, date]);
  useEffect(() => {
    if (!editId && accounts && !accountIds.length && active.length) {
      const first = active.find((a) => a.platform === 'instagram') || active[0];
      setAccountIds([first.id]);
      if (first.platform === 'youtube') setPostType('video');
    }
  }, [accounts]);
  // Facebook Pages have no story type: fall back to a normal post.
  useEffect(() => { if (withFacebook && postType === 'story') setPostType('feed'); }, [withFacebook, postType]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data: existing, isLoading: loadingPost } = useQuery({ queryKey: ['post', workspace.id, editId], queryFn: () => api(`/posts/${editId}`), enabled: !!editId });
  useEffect(() => {
    const p = existing?.post;
    if (!p) return;
    setAccountIds(p.targets.map((t) => t.social_account_id));
    setPostType(p.post_type);
    setTitle(p.title || '');
    setYtOptions({ ...DEFAULT_YT, ...(p.options || {}) });
    setTagsText((p.options?.tags || []).join(', '));
    setLiCarousel(Boolean(p.options?.linkedinDocument));
    setMedia(p.media);
    setCaption(p.caption || '');
    setFirstComment(p.first_comment || '');
    setWithComment(!!p.first_comment);
    setWhen(p.status === 'draft' ? 'draft' : 'schedule');
    const at = p.scheduled_at && new Date(p.scheduled_at) > new Date() ? p.scheduled_at : new Date(Date.now() + 3600_000);
    const z = inTz(at, tz);
    setDate(z.dateStr); setTime(z.timeStr);
  }, [existing, tz]);

  const upload = useUpload((m) => setMedia((cur) => [...cur, ...m].slice(0, 10)));

  // The carousel switch only counts while it can apply: LinkedIn, 2+ files, images only.
  const liCanCarousel = linkedin && media.length > 1 && media.every((m) => m.kind === 'image');
  const liDoc = liCanCarousel && liCarousel;
  const problems = youtube ? ytProblems({ title, caption, media }) : linkedin ? liProblems({ caption, media, asDocument: liDoc }) : [
    ...(withInstagram ? igProblems({ postType, caption, firstComment: withComment ? firstComment : '', media }) : []),
    ...(withFacebook ? fbProblems({ postType, caption, media }).map((e) => (withInstagram ? `Facebook: ${e}` : e)) : []),
  ];
  if (!accountIds.length) problems.unshift('Choose an account to post to.');
  const scheduledAt = date && time ? zonedToUtc(date, time, tz) : null;
  if (when === 'schedule' && scheduledAt && scheduledAt.getTime() < now - 30_000) problems.push('That time has already passed.');
  const tags = countHashtags(caption) + (withComment ? countHashtags(firstComment) : 0);
  const ytTags = tagsText.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean).slice(0, 30);

  const save = useMutation({
    mutationFn: (action) => api(editId ? `/posts/${editId}` : '/posts', {
      method: editId ? 'PUT' : 'POST',
      body: {
        action, postType: youtube ? 'video' : linkedin ? liPostType(media) : postType, caption, accountIds, mediaIds: media.map((m) => m.id), timezone: tz,
        firstComment: !youtube && !linkedin && withComment && firstComment.trim() ? firstComment : null,
        title: youtube || liDoc ? title.slice(0, 100) || null : null, options: youtube ? { ...ytOptions, tags: ytTags } : liDoc ? { linkedinDocument: true } : null,
        scheduledAt: action === 'publish_now' ? null : scheduledAt?.toISOString() ?? null,
      },
    }),
    onSuccess: (d, action) => {
      qc.invalidateQueries({ queryKey: ['posts'] });
      qc.invalidateQueries({ queryKey: ['overview'] });
      toast.success(action === 'draft' ? 'Draft saved' : action === 'publish_now' ? 'Publishing now…' : `Scheduled for ${fmt(d.post.scheduled_at, tz, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`);
      router.push(`/app/posts?open=${d.post.id}`);
    },
    onError: (e) => { setServerProblems(e.details?.problems || []); toast.error(e.message); },
  });

  const move = (i, dir) => setMedia((m) => { const c = [...m]; [c[i], c[i + dir]] = [c[i + dir], c[i]]; return c; });
  const previewAcc = active.find((a) => a.id === (previewAccount ?? accountIds[0])) || active[0];
  const action = when === 'now' ? 'publish_now' : when;
  const blocked = action !== 'draft' && problems.length > 0;

  if (editId && loadingPost) return <Skeleton className="h-[600px]" />;
  if (editId && existing && !['draft', 'scheduled', 'failed', 'partially_published', 'cancelled'].includes(existing.post.status)) {
    return <p className="text-muted-foreground">This post is {existing.post.status} and can no longer be edited.</p>;
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">{editId ? 'Edit post' : 'Create post'}</h1>
          <p className="text-sm text-muted-foreground">Times are in {tz.replace('_', ' ')}.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-4 sm:space-y-5">
          {/* Accounts */}
          <Card className="p-4 sm:p-5">
            <h2 className="mb-3 text-sm font-semibold">Post to</h2>
            {accountsLoading ? <Skeleton className="h-12" /> : (
              <div className="flex flex-wrap gap-2">
                {active.map((a) => {
                  const on = accountIds.includes(a.id);
                  return (
                    <button key={a.id} type="button" onClick={() => toggleAccount(a)}
                      className={cn('flex max-w-full items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-sm transition max-lg:min-h-10', on ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'opacity-60 hover:opacity-100')}>
                      <span className="relative"><Avatar src={a.avatar_url} name={a.username} className="size-7" /><PlatformIcon platform={a.platform} size="sm" className="absolute -bottom-1 -right-1 size-3.5 rounded-full ring-2 ring-card" /></span>
                      {a.platform === 'instagram' ? '@' : ''}{['linkedin', 'facebook'].includes(a.platform) ? a.display_name || a.username : a.username}{a.is_simulated ? <Badge tone="outline">demo</Badge> : null}
                    </button>
                  );
                })}
                {!active.length && <Link href="/app/accounts" className="flex items-center gap-2 rounded-full border border-dashed px-3 py-1.5 text-sm text-primary"><Plus className="size-4" />Connect an account</Link>}
                {SOON.map((p) => (
                  <Tip key={p} content="Coming soon">
                    <span className="flex cursor-not-allowed items-center rounded-full border border-dashed p-1 opacity-40 grayscale"><PlatformIcon platform={p} size="sm" className="size-6 rounded-full" /></span>
                  </Tip>
                ))}
              </div>
            )}
          </Card>

          {/* Type + media */}
          <Card className="space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold">Content</h2>
              {youtube ? <Badge tone="outline"><Film />YouTube video · one file</Badge>
                : linkedin ? <Badge tone="outline"><Images />LinkedIn · text, images or one video</Badge>
                : <Segmented value={postType} onChange={setPostType} options={facebookOnly ? TYPES.filter((t) => t.value !== 'story') : TYPES} />}
            </div>
            {media.length > 0 && (
              <div className="flex flex-wrap gap-3">
                {media.map((m, i) => (
                  <div key={m.id} className="group relative size-24 overflow-hidden rounded-lg border bg-muted xs:size-28">
                    <MediaView item={m} className="size-full" />
                    <span className="absolute left-1 top-1 rounded bg-black/60 px-1.5 text-[11px] font-medium text-white">{i + 1}</span>
                    <button type="button" onClick={() => setMedia((x) => x.filter((y) => y.id !== m.id))} className="touch-show absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white opacity-0 transition focus-visible:opacity-100 group-hover:opacity-100" aria-label="Remove"><X className="size-4" /></button>
                    {media.length > 1 && (
                      <div className="touch-show absolute inset-x-1 bottom-1 flex justify-between opacity-0 transition focus-within:opacity-100 group-hover:opacity-100">
                        <button type="button" disabled={i === 0} onClick={() => move(i, -1)} className="rounded bg-black/60 p-1 text-white disabled:opacity-0" aria-label="Move left"><ArrowLeft className="size-4" /></button>
                        <button type="button" disabled={i === media.length - 1} onClick={() => move(i, 1)} className="rounded bg-black/60 p-1 text-white disabled:opacity-0" aria-label="Move right"><ArrowRight className="size-4" /></button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
            {liCanCarousel && (
              <div className="rounded-xl border bg-muted/30 p-3">
                <label className="flex cursor-pointer items-start gap-3">
                  <Switch checked={liCarousel} onCheckedChange={setLiCarousel} className="mt-0.5" />
                  <span className="text-sm">
                    <span className="font-semibold">Post as swipeable carousel</span>
                    <span className="block text-xs text-muted-foreground">Your {media.length} images are joined into one PDF, in this order, and LinkedIn shows it as slides to swipe through. Off: they post as a photo grid.</span>
                  </span>
                </label>
                {liCarousel && (
                  <div className="mt-3">
                    <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} placeholder="Carousel title, shown above the slides (optional)" />
                    <p className="mt-1 text-xs text-muted-foreground">Left empty, the first line of your post text is used. Every slide takes the shape of image 1, so use images of the same size.</p>
                  </div>
                )}
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
              <DropArea compact className="min-h-[96px]" onFiles={(f) => upload.mutate(f)} uploading={upload.isPending} progress={upload.progress} />
              <Button variant="outline" className="h-auto py-4 sm:px-6" onClick={() => setPickerOpen(true)}><FolderOpen />From library</Button>
            </div>
          </Card>

          {/* Caption */}
          <Card className="space-y-4 p-4 sm:p-5">
            {youtube && (
              <Field label="Title">
                <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={YT_TITLE_LIMIT + 20} placeholder="What is the video about?" />
                <p className={cn('text-xs text-muted-foreground', title.length > YT_TITLE_LIMIT && 'font-semibold text-destructive')}>{title.length} / {YT_TITLE_LIMIT}</p>
              </Field>
            )}
            <Field label={youtube ? 'Description' : linkedin || facebookOnly ? 'Post text' : 'Caption'}>
              <Textarea value={caption} onChange={(e) => setCaption(e.target.value)} rows={7} placeholder="Write a caption… use #hashtags and @mentions"
                disabled={!youtube && postType === 'story'} className={!youtube && postType === 'story' ? 'opacity-60' : ''} />
            </Field>
            <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              {youtube ? <span>{new TextEncoder().encode(caption).length} / 5000 bytes</span>
                : linkedin ? <span className={cn(caption.length > LI_TEXT_LIMIT && 'font-semibold text-destructive')}>{caption.length} / {LI_TEXT_LIMIT} characters · #hashtags stay clickable</span>
                : facebookOnly ? <span className={cn(caption.length > FB_TEXT_LIMIT && 'font-semibold text-destructive')}>{caption.length} / {FB_TEXT_LIMIT} characters · a Facebook post can be text only</span>
                : postType === 'story' ? <span>Instagram stories have no caption.</span> : (
                <>
                  <span className={cn(caption.length > IG_CAPTION_LIMIT && 'font-semibold text-destructive')}>{caption.length} / {IG_CAPTION_LIMIT} characters</span>
                  <span className={cn(tags > IG_MAX_HASHTAGS && 'font-semibold text-destructive')}>{tags} / {IG_MAX_HASHTAGS} hashtags</span>
                </>
              )}
            </div>
            {youtube && (
              <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
                <Field label="Visibility">
                  <Select value={ytOptions.privacy} onChange={(e) => setYtOptions((o) => ({ ...o, privacy: e.target.value }))}>
                    <option value="public">Public</option><option value="unlisted">Unlisted</option><option value="private">Private</option>
                  </Select>
                </Field>
                <Field label="Tags" hint="Comma separated">
                  <Input value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder="digital marketing, agency, delhi" />
                </Field>
                <label className="flex items-center gap-2 text-sm sm:col-span-2"><Switch checked={ytOptions.madeForKids} onCheckedChange={(v) => setYtOptions((o) => ({ ...o, madeForKids: v }))} />Made for kids</label>
                {ytOptions.privacy === 'public' && when === 'schedule' && <p className="text-xs text-muted-foreground sm:col-span-2">The video uploads about an hour early as private. YouTube makes it public at exactly the scheduled time.</p>}
              </div>
            )}
            {!youtube && !linkedin && postType !== 'story' && (
              <div className="rounded-lg border p-3">
                <label className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex items-center gap-2 font-medium"><MessageSquare className="size-4 text-muted-foreground" />First comment</span>
                  <Switch checked={withComment} onCheckedChange={setWithComment} />
                </label>
                {withComment && (
                  <Textarea value={firstComment} onChange={(e) => setFirstComment(e.target.value)} rows={3} className="mt-3" placeholder="Posted as the first comment right after publishing. Many brands keep hashtags here." />
                )}
              </div>
            )}
          </Card>

          {/* When */}
          <Card className="space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold">When</h2>
              <Segmented value={when} onChange={setWhen} options={[
                { value: 'schedule', label: 'Schedule', icon: <CalendarClock /> },
                { value: 'now', label: 'Publish now', icon: <Send /> },
                { value: 'draft', label: 'Draft', icon: <Save /> },
              ]} />
            </div>
            {when !== 'now' && (
              <>
                <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                  <Field label="Date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
                  <Field label="Time"><Input type="time" value={time} onChange={(e) => setTime(e.target.value)} step={60} /></Field>
                  {when === 'schedule' && scheduledAt && (
                    <div className="flex h-10 items-center gap-2 rounded-lg bg-primary/10 px-3 font-mono text-sm font-medium tabular-nums text-primary">
                      <Clock className="size-4" />{countdown(scheduledAt.getTime() - now) ? `in ${countdown(scheduledAt.getTime() - now)}` : 'now'}
                    </div>
                  )}
                </div>
                {best.chips.length > 0 && (
                  <div>
                    <p className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground"><Sparkles className="size-3.5 text-primary" />Best times {best.source === 'your-data' ? 'from your past posts' : linkedin ? '(industry average)' : 'for Instagram (industry average)'}</p>
                    <div className="flex flex-wrap gap-2">
                      {best.chips.map((c) => (
                        <button key={c.dateStr + c.timeStr} type="button" onClick={() => { setDate(c.dateStr); setTime(c.timeStr); }}
                          className={cn('rounded-full border px-3 py-1 text-xs font-medium transition hover:border-primary hover:text-primary max-lg:min-h-9', date === c.dateStr && time === c.timeStr && 'border-primary bg-primary/5 text-primary')}>
                          {c.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {when === 'draft' && <p className="text-xs text-muted-foreground">Drafts are never published. The date only places it on the calendar.</p>}
              </>
            )}
          </Card>

          {(problems.length > 0 || serverProblems.length > 0) && action !== 'draft' && (
            <div className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm">
              <p className="mb-1 flex items-center gap-2 font-medium"><AlertTriangle className="size-4 text-warning" />Fix before {when === 'now' ? 'publishing' : 'scheduling'}</p>
              <ul className="list-disc space-y-0.5 pl-6 text-muted-foreground">{[...new Set([...problems, ...serverProblems])].map((p) => <li key={p}>{p}</li>)}</ul>
            </div>
          )}

          <div className="sticky bottom-0 z-10 -mx-3 flex items-center justify-end gap-2 border-t bg-background/90 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur xs:-mx-4 xs:px-4 lg:mx-0 lg:rounded-xl lg:border lg:pb-3 [&>button]:max-sm:flex-1">
            <Button variant="ghost" className="max-sm:hidden" onClick={() => router.back()}>Cancel</Button>
            {action !== 'draft' && <Button variant="outline" onClick={() => save.mutate('draft')} loading={save.isPending && save.variables === 'draft'}><Save />Save draft</Button>}
            <Button variant="brand" disabled={blocked} onClick={() => save.mutate(action)} loading={save.isPending && save.variables === action}>
              {action === 'publish_now' ? <><Send />Publish now</> : action === 'draft' ? <><Save />Save draft</> : <><CalendarClock />Schedule</>}
            </Button>
          </div>
        </div>

        {/* Preview */}
        <div className="min-w-0 xl:sticky xl:top-20 xl:self-start">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Preview</h2>
            {accountIds.length > 1 && (
              <Select value={previewAcc?.id} onChange={(e) => setPreviewAccount(Number(e.target.value))} className="h-9 w-44 max-w-[60%] text-xs lg:h-8" aria-label="Preview profile">
                {active.filter((a) => accountIds.includes(a.id)).map((a) => (
                  <option key={a.id} value={a.id}>
                    <span className="inline-flex min-w-0 items-center gap-2 align-middle"><PlatformIcon platform={a.platform} size="sm" variant="app" className={a.platform === 'instagram' ? '' : 'size-[18px] rounded-full shadow-sm'} /><span className="truncate">{a.platform === 'instagram' ? `@${a.username}` : a.display_name || a.username}</span></span>
                  </option>
                ))}
              </Select>
            )}
          </div>
          <div className="rounded-2xl bg-muted/50 p-3 sm:p-6">
            {linkedin ? <LinkedInPreview account={previewAcc} media={media} caption={caption} asDocument={liDoc} title={title} />
              : previewAcc?.platform === 'facebook' ? <FacebookPreview account={previewAcc} media={media} caption={caption} />
              : youtube
              ? <YouTubePreview account={previewAcc} media={media} title={title} caption={caption} options={{ ...ytOptions, tags: ytTags }} scheduledAt={when === 'schedule' ? scheduledAt : null} tz={tz} />
              : <InstagramPreview account={previewAcc} postType={postType} media={media} caption={postType === 'story' ? '' : caption} firstComment={withComment ? firstComment : ''} />}
          </div>
          <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
            {previewAcc?.is_simulated ? <><Lock className="size-3" />Demo account: publishing is simulated</> : <><Globe className="size-3" />Publishes through the official {NET[previewAcc?.platform] || NET[mode] || 'Instagram'} API</>}
          </p>
        </div>
      </div>

      <MediaPicker open={pickerOpen} onOpenChange={setPickerOpen} selectedIds={media.map((m) => m.id)} max={10 - media.length}
        onPick={(picked) => setMedia((m) => [...m, ...picked].slice(0, 10))} />
    </div>
  );
}

export default function Page() {
  return <Suspense><Composer /></Suspense>;
}
