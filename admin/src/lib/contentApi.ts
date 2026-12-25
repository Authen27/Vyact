// Vyact Admin v8 — Content CRUD against Supabase
// content_items rows authored here are surfaced to the consumer app's
// Insights page for any user (RLS: anyone authenticated sees status='published').

import { sb } from './supabase';
import type { Article, ContentStatus } from '../types';

// v9.5.4 — Insights Hub formats. 'article' = legacy editorial; 'card' = evergreen
// lesson (visual+text, Learn tab); 'external' = curated link-out (What's New).
export type ContentFormat = 'article' | 'card' | 'external';
export type VisualKind = 'icon' | 'stat' | 'diagram';
export type CardTone = 'neutral' | 'positive' | 'constructive';
export type SourceName = 'RBI' | 'SEBI' | 'IncomeTax' | 'PFRDA_NPS' | 'GovScheme';

export interface ContentRow {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  body: string;
  topic: Article['topic'];
  status: ContentStatus;
  author_id: string | null;
  author_name: string;
  read_minutes: number;
  cover_emoji: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  // Insights Hub additive columns
  format: ContentFormat | null;
  category: string | null;
  visual_kind: VisualKind | null;
  visual_ref: unknown | null;
  body_md: string | null;
  tags: string[] | null;
  reading_seconds: number | null;
  tone: CardTone | null;
  india_relevant: boolean | null;
  source_name: SourceName | null;
  source_url: string | null;
  why_it_matters: string | null;
  video_url: string | null;
  video_updated_at: string | null;
  infographic_url: string | null;
  infographic_updated_at: string | null;
}

export type EnrichedContent = Article & {
  summary: string; body: string; readMinutes: number; coverEmoji: string;
  format: ContentFormat;
  category: string | null;
  visualKind: VisualKind | null;
  visualRef: unknown | null;
  bodyMd: string | null;
  tags: string[];
  readingSeconds: number | null;
  tone: CardTone | null;
  indiaRelevant: boolean;
  sourceName: SourceName | null;
  // sourceUrl is inherited from Article (optional string)
  whyItMatters: string | null;
  videoUrl: string | null;
  videoUpdatedAt: string | null;
  infographicUrl: string | null;
  infographicUpdatedAt: string | null;
};

/** Where a published item can be read: a card is a public lesson, an external item its source. A draft has no page. */
export function publicUrl(a: Pick<EnrichedContent, 'status' | 'format' | 'slug' | 'sourceUrl'>): string | null {
  if (a.status !== 'published') return null;
  if (a.format === 'card') return `https://vyact.app/learn/${encodeURIComponent(a.slug)}`;
  return a.format === 'external' ? a.sourceUrl ?? null : null;
}

// Exported for unit testing (ADM-UNIT-008..011); see docs/TEST_SCENARIOS.md.
export function rowToArticle(r: ContentRow): EnrichedContent {
  return {
    id: r.id,
    title: r.title,
    slug: r.slug,
    topic: r.topic,
    status: r.status,
    author: r.author_name,
    publishedAt: r.published_at ?? undefined,
    updatedAt: r.updated_at,
    views: 0,
    source: 'original',
    summary: r.summary ?? '',
    body: r.body,
    readMinutes: r.read_minutes,
    coverEmoji: r.cover_emoji ?? '📰',
    format: r.format ?? 'article',
    category: r.category,
    visualKind: r.visual_kind,
    visualRef: r.visual_ref,
    bodyMd: r.body_md,
    tags: r.tags ?? [],
    readingSeconds: r.reading_seconds,
    tone: r.tone,
    indiaRelevant: r.india_relevant ?? false,
    sourceName: r.source_name,
    sourceUrl: r.source_url ?? undefined,
    whyItMatters: r.why_it_matters,
    videoUrl: r.video_url,
    videoUpdatedAt: r.video_updated_at,
    infographicUrl: r.infographic_url,
    infographicUpdatedAt: r.infographic_updated_at,
  };
}

export async function listAllContent() {
  const { data, error } = await sb()
    .from('content_items')
    .select('*')
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return (data as ContentRow[]).map(rowToArticle);
}

export interface ContentInput {
  id?: string;
  format?: ContentFormat;
  slug: string;
  title: string;
  summary?: string;
  body?: string;
  topic: Article['topic'];
  status: ContentStatus;
  read_minutes?: number;
  cover_emoji?: string;
  author_name: string;
  // card-only
  category?: string | null;
  visual_kind?: VisualKind | null;
  visual_ref?: unknown | null;
  body_md?: string | null;
  tags?: string[] | null;
  reading_seconds?: number | null;
  tone?: CardTone | null;
  india_relevant?: boolean | null;
  // external-only
  source_name?: SourceName | null;
  source_url?: string | null;
  why_it_matters?: string | null;
  /** Explicit source date for externals; otherwise set on publish. */
  published_at?: string | null;
  // video short (any content format) — v9.9.0
  video_url?: string | null;
  /** Previous value, so upsertContent only bumps video_updated_at when the URL actually changes. */
  prev_video_url?: string | null;
  // portrait infographic image (any content format) — v9.9.1 / admin v1.3.1
  infographic_url?: string | null;
  /** Previous value, so upsertContent only bumps infographic_updated_at when the URL actually changes. */
  prev_infographic_url?: string | null;
  /** W8c (ADM-11): the item's existing publish date, kept on edit. */
  prev_published_at?: string | null;
}

/** W8c (audit ADM-11, owner decision) — the public byline on every item. An editor's email address used to be
 *  published as the author. */
export const CONTENT_BYLINE = 'Vyact';

/**
 * W8c (audit ADM-11) — when an item counts as published. An explicit date wins (external items); otherwise
 * a published item keeps the date it was first published, and only a draft going live gets today. Every
 * edit used to reset it to now, re-dating old lessons as new.
 */
export function resolvePublishedAt(input: Pick<ContentInput, 'published_at' | 'status' | 'prev_published_at'>, now = new Date()): string | null {
  if (input.published_at !== undefined) return input.published_at;
  if (input.status !== 'published') return null;
  return input.prev_published_at ?? now.toISOString();
}

export async function upsertContent(input: ContentInput) {
  const format = input.format ?? 'article';
  const defaultEmoji = format === 'card' ? '📚' : format === 'external' ? '🔗' : '📰';
  // `body` is NOT NULL on the table; for cards the prose lives in body_md, so we
  // mirror it into body to satisfy the column (and keep any legacy reader working).
  const body = input.body ?? input.body_md ?? '';
  const publishedAt = resolvePublishedAt(input);

  const videoUrl = input.video_url?.trim() || null;
  const videoChanged = videoUrl !== (input.prev_video_url ?? null);
  const infographicUrl = input.infographic_url?.trim() || null;
  const infographicChanged = infographicUrl !== (input.prev_infographic_url ?? null);

  const row: Partial<ContentRow> = {
    slug: input.slug,
    title: input.title,
    summary: input.summary ?? null,
    body,
    topic: input.topic,
    status: input.status,
    read_minutes: input.read_minutes ?? Math.max(1, Math.round((input.reading_seconds ?? 180) / 60)),
    cover_emoji: input.cover_emoji ?? defaultEmoji,
    author_name: CONTENT_BYLINE,   // W8c (ADM-11): never an editor's email
    published_at: publishedAt,
    format,
    category: input.category ?? null,
    visual_kind: input.visual_kind ?? null,
    visual_ref: input.visual_ref ?? null,
    body_md: input.body_md ?? null,
    tags: input.tags ?? null,
    reading_seconds: input.reading_seconds ?? null,
    tone: input.tone ?? null,
    india_relevant: input.india_relevant ?? false,
    source_name: input.source_name ?? null,
    source_url: input.source_url ?? null,
    why_it_matters: input.why_it_matters ?? null,
    video_url: videoUrl,
    video_updated_at: videoUrl ? (videoChanged ? new Date().toISOString() : undefined) : null,
    infographic_url: infographicUrl,
    infographic_updated_at: infographicUrl ? (infographicChanged ? new Date().toISOString() : undefined) : null,
  };
  if (row.video_updated_at === undefined) delete row.video_updated_at;
  if (row.infographic_updated_at === undefined) delete row.infographic_updated_at;
  if (input.id) {
    const { data, error } = await sb()
      .from('content_items').update(row).eq('id', input.id).select().single();
    if (error) throw error;
    return rowToArticle(data as ContentRow);
  } else {
    const { data, error } = await sb()
      .from('content_items').insert(row).select().single();
    if (error) throw error;
    return rowToArticle(data as ContentRow);
  }
}

export async function deleteContent(id: string) {
  const { error } = await sb().from('content_items').delete().eq('id', id);
  if (error) throw error;
}

export function slugify(s: string): string {
  return s.toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 80);
}

// ── Infographic upload (v9.9.1 / admin v1.3.1) ─────────────────────────────
// Portrait infographics are authored outside Vyact and uploaded as real image
// files — unlike the YouTube-hosted video short, there's no free third-party
// CDN for an arbitrary image, so this is the app's first Supabase Storage
// bucket. RLS on storage.objects gates writes to is_admin('content') (same
// role check as content_items itself); reads are public.
const INFOGRAPHIC_BUCKET = 'insight-infographics';

/** ADM-10 (v1.5.0): what the bucket accepts (migration 20261109120300 sets the same on the bucket). */
export const INFOGRAPHIC_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export const INFOGRAPHIC_MAX_BYTES = 5 * 1024 * 1024;

/** Why an image cannot be an infographic, or null when it can. Checked before anything is uploaded. */
export function infographicProblem(file: Pick<File, 'type' | 'size'>): string | null {
  if (!(INFOGRAPHIC_TYPES as readonly string[]).includes(file.type)) return 'Use a PNG, JPEG or WebP image.';
  if (file.size > INFOGRAPHIC_MAX_BYTES) return 'That image is over 5 MB. Export it smaller and try again.';
  return null;
}

/** Uploads a new infographic image and returns its public URL. */
export async function uploadInfographic(file: File): Promise<string> {
  const problem = infographicProblem(file);
  if (problem) throw new Error(problem);
  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const path = `${crypto.randomUUID()}.${ext}`;
  const { error } = await sb().storage.from(INFOGRAPHIC_BUCKET).upload(path, file, {
    contentType: file.type || undefined,
    upsert: false,
  });
  if (error) throw error;
  const { data } = sb().storage.from(INFOGRAPHIC_BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

/** Best-effort delete of a previously-uploaded infographic (called before replacing/removing one). */
export async function deleteInfographic(publicUrl: string): Promise<void> {
  const marker = `/object/public/${INFOGRAPHIC_BUCKET}/`;
  const idx = publicUrl.indexOf(marker);
  if (idx === -1) return;
  const path = publicUrl.slice(idx + marker.length);
  await sb().storage.from(INFOGRAPHIC_BUCKET).remove([path]).catch(() => { /* fault-ok: an image file left behind is only tidy-up; nothing points at it */ });
}
