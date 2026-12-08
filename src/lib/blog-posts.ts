/**
 * Bài viết blog lấy từ community API lúc build (`GET {COMMUNITY_API_ORIGIN}/api/posts`).
 * Không khai biến môi trường → blog rỗng (build local/CI không cần API). Đã khai mà API lỗi hoặc
 * payload sai hợp đồng → dừng build (fail closed): thà không deploy còn hơn xuất trang thiếu/sai bài.
 * Markdown → HTML bằng Sätteri (bộ xử lý Markdown của Astro); HTML thô bị bỏ, link/ảnh chỉ nhận
 * scheme an toàn.
 */
import { markdownToHtml } from 'satteri';
import { SITE_LOCALES, isSiteLocale, localePath, pick } from '../../js/i18n.js';
import { EXTERNAL_REL } from './official-links.ts';
import { maskEmailAddresses } from './cloudflare-safe-email.ts';
import type { SiteLocale } from './locale-routes.ts';

export interface BlogFaq {
  q: string;
  a: string;
}

export interface BlogPost {
  id: string;
  slug: string;
  lang: SiteLocale;
  translationKey: string | null;
  title: string;
  description: string;
  bodyMarkdown: string;
  faq: BlogFaq[];
  tags: string[];
  coverImage: string | null;
  author: { name: string };
  publishedAt: string;
  updatedAt: string;
  createdAt: string;
}

export interface BlogHeading {
  depth: 2 | 3;
  id: string;
  text: string;
}

export interface RenderedMarkdown {
  html: string;
  headings: BlogHeading[];
  text: string;
}

export interface RenderedBlogPost extends BlogPost {
  /** Pathname công khai, có tiền tố `/zh` với bài tiếng Trung. */
  path: string;
  html: string;
  headings: BlogHeading[];
  readingMinutes: number;
}

export const SITE_ORIGIN = 'https://tqccl.com';
export const BLOG_BASE_PATH = '/bai-viet/';
export const POST_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,100}$/u;
const TRANSLATION_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,120}$/u;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/u;
const LIMITS = { id: 100, title: 200, description: 500, body: 200_000, faq: 50, faqText: 2000, tags: 20, tag: 50, author: 100, url: 2048 };

/** Id do trang bài viết tự dùng: heading trong thân bài không được trùng. */
const RESERVED_IDS = ['main-content', 'section-menu-items', 'blog-article-title', 'blog-summary', 'blog-toc', 'blog-body', 'blog-faq', 'blog-faq-title', 'blog-related', 'blog-related-title', 'blog-list-title'];

// ---------- Kiểm tra payload ----------

function fail(message: string): never {
  throw new Error(`Blog posts payload invalid: ${message}`);
}

function text(value: unknown, field: string, max: number): string {
  if (typeof value !== 'string' || !value.trim()) fail(`${field} must be a non-empty string`);
  if (value.length > max) fail(`${field} exceeds ${max} characters`);
  return value.trim();
}

/** Chữ hiện trên trang: email bị che (src/lib/cloudflare-safe-email.ts) để Cloudflare không viết lại thành link 404. */
function shownText(value: unknown, field: string, max: number): string {
  return maskEmailAddresses(text(value, field, max));
}

function isoDate(value: unknown, field: string): string {
  if (typeof value !== 'string' || !ISO_DATE_PATTERN.test(value) || !Number.isFinite(Date.parse(value))) {
    fail(`${field} must be an ISO 8601 date-time`);
  }
  return new Date(value).toISOString();
}

/** Ảnh bìa: https tuyệt đối, hoặc đường dẫn cùng site (`/api/media/<key>`). */
function coverImage(value: unknown, field: string): string | null {
  if (value === null) return null;
  const url = text(value, field, LIMITS.url);
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    fail(`${field} must be an https URL or a same-site path`);
  }
  if (parsed.protocol !== 'https:') fail(`${field} must use https`);
  return parsed.href;
}

function validatePost(raw: unknown, index: number): BlogPost {
  const at = `items[${index}]`;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail(`${at} must be an object`);
  const item = raw as Record<string, unknown>;
  const slug = item.slug;
  if (typeof slug !== 'string' || !POST_SLUG_PATTERN.test(slug)) fail(`${at}.slug is not a valid slug`);
  if (!isSiteLocale(item.lang)) fail(`${at}.lang must be ${SITE_LOCALES.map((locale) => `"${locale}"`).join(' or ')}`);
  if (item.status !== 'published') fail(`${at}.status must be "published"`);
  const translationKey = item.translationKey;
  if (translationKey !== null && (typeof translationKey !== 'string' || !TRANSLATION_KEY_PATTERN.test(translationKey))) {
    fail(`${at}.translationKey must be null or a key`);
  }
  if (!Array.isArray(item.faq) || item.faq.length > LIMITS.faq) fail(`${at}.faq must be an array of at most ${LIMITS.faq}`);
  const faq = item.faq.map((entry: unknown, faqIndex: number) => {
    if (!entry || typeof entry !== 'object') fail(`${at}.faq[${faqIndex}] must be an object`);
    const pair = entry as Record<string, unknown>;
    return { q: shownText(pair.q, `${at}.faq[${faqIndex}].q`, LIMITS.faqText), a: shownText(pair.a, `${at}.faq[${faqIndex}].a`, LIMITS.faqText) };
  });
  if (!Array.isArray(item.tags) || item.tags.length > LIMITS.tags) fail(`${at}.tags must be an array of at most ${LIMITS.tags}`);
  const tags = item.tags.map((tag: unknown, tagIndex: number) => shownText(tag, `${at}.tags[${tagIndex}]`, LIMITS.tag));
  if (new Set(tags.map((tag) => tag.toLowerCase())).size !== tags.length) fail(`${at}.tags contains duplicates`);
  const author = item.author;
  if (!author || typeof author !== 'object') fail(`${at}.author must be an object`);
  if (typeof item.bodyMarkdown !== 'string' || !item.bodyMarkdown.trim()) fail(`${at}.bodyMarkdown must be non-empty`);
  if (item.bodyMarkdown.length > LIMITS.body) fail(`${at}.bodyMarkdown exceeds ${LIMITS.body} characters`);
  return {
    id: text(item.id, `${at}.id`, LIMITS.id),
    slug,
    lang: item.lang,
    translationKey: translationKey as string | null,
    title: shownText(item.title, `${at}.title`, LIMITS.title),
    description: shownText(item.description, `${at}.description`, LIMITS.description),
    bodyMarkdown: item.bodyMarkdown,
    faq,
    tags,
    coverImage: coverImage(item.coverImage, `${at}.coverImage`),
    author: { name: shownText((author as Record<string, unknown>).name, `${at}.author.name`, LIMITS.author) },
    publishedAt: isoDate(item.publishedAt, `${at}.publishedAt`),
    updatedAt: isoDate(item.updatedAt, `${at}.updatedAt`),
    createdAt: isoDate(item.createdAt, `${at}.createdAt`),
  };
}

/** Kiểm payload `GET /api/posts`; mọi sai lệch (kể cả trùng id, slug, translationKey) đều throw. */
export function validatePostsPayload(payload: unknown): BlogPost[] {
  if (!payload || typeof payload !== 'object' || !Array.isArray((payload as { items?: unknown }).items)) {
    fail('expected an object with an `items` array');
  }
  const posts = (payload as { items: unknown[] }).items.map(validatePost);
  const seen = new Set<string>();
  const claim = (key: string, message: string) => {
    if (seen.has(key)) fail(message);
    seen.add(key);
  };
  for (const post of posts) {
    claim(`id:${post.id}`, `duplicate id ${post.id}`);
    claim(`slug:${post.lang}:${post.slug}`, `duplicate slug ${post.lang}/${post.slug}`);
    if (post.translationKey !== null) {
      claim(`tk:${post.lang}:${post.translationKey}`, `duplicate translationKey ${post.lang}/${post.translationKey}`);
    }
  }
  return posts;
}

// ---------- Markdown ----------

/** Id heading đọc được: bỏ dấu tiếng Việt, giữ chữ Hán, gạch nối thay khoảng trắng/ký hiệu. */
export function headingSlug(value: string): string {
  const slug = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/gu, '')
    .replace(/[đĐ]/gu, 'd')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/gu, '');
  return slug || 'muc';
}

type HastProps = Record<string, unknown>;
type HastElement = { type: 'element'; tagName: string; properties?: HastProps; children?: unknown[] };

/**
 * Link: chỉ `#`, đường dẫn cùng site và http(s). Trả null khi phải bỏ href. Không nhận `mailto:` (kể cả email GFM tự
 * thành link): Cloudflare viết lại mọi `mailto:` trong HTML thành /cdn-cgi/l/email-protection (404, #192).
 */
function safeHref(href: unknown, siteOrigin: string): { href: string; external: boolean } | null {
  if (typeof href !== 'string') return null;
  const value = href.trim();
  if (value.startsWith('#') || (value.startsWith('/') && !value.startsWith('//'))) return { href: value, external: false };
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  return { href: parsed.href, external: parsed.origin !== siteOrigin };
}

/**
 * Địa chỉ của link `mailto:` đã che (`ten [at] mien.vn`), null khi không phải `mailto:` có email. Bỏ href là chưa đủ:
 * `[Liên hệ](mailto:…)` chỉ còn chữ "Liên hệ" và người đọc mất địa chỉ, nên địa chỉ đã che phải hiện cạnh chữ link.
 */
function maskedMailtoAddress(href: unknown): string | null {
  if (typeof href !== 'string' || !/^mailto:/iu.test(href.trim())) return null;
  let address: string;
  try {
    address = decodeURIComponent(href.trim().slice('mailto:'.length).split('?')[0]).trim();
  } catch {
    return null;
  }
  const masked = maskEmailAddresses(address);
  return masked !== address ? masked : null;
}

/** Chữ trong `title`/`alt` cũng hiện ra cho người đọc: che email như chữ thường. */
function maskEmailProperties(node: HastElement, ctx: { setProperty(node: never, key: string, value: unknown): void }): void {
  for (const key of ['title', 'alt']) {
    const value = node.properties?.[key];
    if (typeof value === 'string' && maskEmailAddresses(value) !== value) ctx.setProperty(node as never, key, maskEmailAddresses(value));
  }
}

function safeImageSrc(src: unknown): string | null {
  if (typeof src !== 'string') return null;
  const value = src.trim();
  if (value.startsWith('/') && !value.startsWith('//')) return value;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' ? parsed.href : null;
  } catch {
    return null;
  }
}

type HastNode = { type: string; tagName?: string; value?: string; properties?: HastProps; children?: HastNode[] };

const hastText = (node: HastNode): string =>
  node.type === 'text' ? node.value ?? '' : (node.children ?? []).map(hastText).join('');

/** Căn lề cột GFM (`style="text-align: …"`) đổi thành class `bv-align-<lề>`: trang không dùng style nội tuyến. */
function alignedCell(cell: HastNode, rowHeader: boolean): HastNode {
  const { style, className, ...rest } = cell.properties ?? {};
  const align = typeof style === 'string' ? /text-align:\s*(left|right|center)/u.exec(style)?.[1] : null;
  const classes = [...(Array.isArray(className) ? className : []), ...(align ? [`bv-align-${align}`] : [])];
  return {
    ...cell,
    tagName: rowHeader ? 'th' : cell.tagName,
    properties: { ...rest, ...(rowHeader ? { scope: 'row' } : {}), ...(classes.length ? { className: classes } : {}) },
  };
}

const elementsOf = (node: HastNode | undefined) => (node?.children ?? []).filter((child) => child.type === 'element');
const NUMERIC_CELL = /^[\s\d.,%+\-–—/:]*$/u;

/**
 * Cột đầu là cột nhãn (mỗi hàng một tên riêng) thì ô đầu mỗi hàng là tiêu đề hàng. Markdown không có cú pháp đánh dấu
 * tiêu đề hàng, nên đoán theo dữ liệu, chỉ khi chắc: ô tiêu đề cột đầu có chữ, cột không căn phải (cột số), mọi ô thân
 * bảng của cột có chữ, không phải số và không trùng nhau. Không chắc thì giữ `td` (bảng vẫn đọc được theo cột).
 */
function firstColumnIsRowHeader(head: HastNode | undefined, body: HastNode | undefined): boolean {
  const headCell = elementsOf(elementsOf(head)[0])[0];
  if (!headCell || !hastText(headCell).trim()) return false;
  if (typeof headCell.properties?.style === 'string' && /text-align:\s*right/u.test(headCell.properties.style)) return false;
  const labels = elementsOf(body).map((row) => hastText(elementsOf(row)[0] ?? { type: 'text', value: '' }).trim());
  if (!labels.length || labels.some((label) => !label || NUMERIC_CELL.test(label))) return false;
  return new Set(labels.map((label) => label.toLocaleLowerCase('vi'))).size === labels.length;
}

/**
 * Bảng Markdown → khung cuộn ngang có tên (`role=region`, `tabindex=0` để cuộn bằng bàn phím; `js/blog-article.js` bỏ
 * hai thuộc tính đó khi bảng vừa khung) — artboard BaiVietDetail `.bvd-table-wrap`. Tên vùng là chữ của hàng tiêu đề.
 * Ô đầu mỗi hàng thân bảng là tiêu đề hàng (`th scope=row`) khi cột đầu là cột nhãn (`firstColumnIsRowHeader`).
 */
function tableFrame(table: HastNode): HastNode {
  const rowHeaders = firstColumnIsRowHeader(
    elementsOf(table).find((part) => part.tagName === 'thead'),
    elementsOf(table).find((part) => part.tagName === 'tbody'),
  );
  const section = (part: HastNode): HastNode => ({
    ...part,
    children: (part.children ?? []).map((row) => {
      if (row.type !== 'element') return row;
      let first = rowHeaders && part.tagName === 'tbody';
      return {
        ...row,
        children: (row.children ?? []).map((cell) => {
          if (cell.type !== 'element') return cell;
          const header = first && cell.tagName === 'td';
          first = false;
          return alignedCell(cell, header);
        }),
      };
    }),
  });
  const parts = (table.children ?? []).map((part) => (part.type === 'element' ? section(part) : part));
  const head = parts.find((part) => part.tagName === 'thead');
  const label = head
    ? (head.children ?? []).flatMap((row) => (row.children ?? []).filter((cell) => cell.type === 'element').map((cell) => hastText(cell).trim())).filter(Boolean).join(' · ')
    : '';
  return {
    type: 'element',
    tagName: 'div',
    properties: { className: ['bv-table-wrap'], role: 'region', tabIndex: 0, ...(label ? { ariaLabel: label } : {}) },
    children: [{ ...table, children: parts }],
  };
}

/**
 * Markdown → HTML an toàn. HTML thô và comment bị bỏ; heading cấp 1 hạ xuống cấp 2 (trang đã có h1);
 * heading nhận id; link ngoài mở tab mới với `rel` an toàn; ảnh lười tải; bảng nằm trong khung cuộn ngang có tên.
 */
export function renderBlogMarkdown(markdown: string, { siteOrigin = SITE_ORIGIN }: { siteOrigin?: string } = {}): RenderedMarkdown {
  const headings: BlogHeading[] = [];
  const used = new Set(RESERVED_IDS);
  const uniqueId = (base: string) => {
    let id = base;
    for (let suffix = 2; used.has(id); suffix += 1) id = `${base}-${suffix}`;
    used.add(id);
    return id;
  };
  const { html } = markdownToHtml(markdown, {
    features: { gfm: { footnotes: false }, frontmatter: false },
    hastPlugins: [
      {
        name: 'blog-sanitize',
        raw(node, ctx) {
          ctx.removeNode(node);
        },
        comment(node, ctx) {
          ctx.removeNode(node);
        },
        text(node) {
          const value = maskEmailAddresses(node.value);
          if (value !== node.value) return { type: 'text', value } as never;
        },
        element: [
          {
            filter: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'],
            visit(node, ctx) {
              const depth = Math.max(2, Number(node.tagName.slice(1)));
              const label = ctx.textContent(node).trim();
              const id = uniqueId(headingSlug(label));
              if (depth <= 3 && label) headings.push({ depth: depth as 2 | 3, id, text: maskEmailAddresses(label) });
              return { type: 'element', tagName: `h${depth}`, properties: { id }, children: node.children } as never;
            },
          },
          {
            filter: ['a'],
            visit(node, ctx) {
              maskEmailProperties(node as HastElement, ctx);
              const href = (node as HastElement).properties?.href;
              const target = safeHref(href, siteOrigin);
              if (!target) {
                const address = maskedMailtoAddress(href);
                const label = ctx.textContent(node);
                if (address && !label.includes(address) && !maskEmailAddresses(label).includes(address)) {
                  const { href: _dropped, ...properties } = (node as HastElement).properties ?? {};
                  if (typeof properties.title === 'string') properties.title = maskEmailAddresses(properties.title);
                  return {
                    type: 'element',
                    tagName: 'a',
                    properties,
                    children: [...((node as HastElement).children ?? []), { type: 'text', value: ` (${address})` }],
                  } as never;
                }
                ctx.setProperty(node, 'href', null);
                return;
              }
              ctx.setProperty(node, 'href', target.href);
              if (target.external) {
                ctx.setProperty(node, 'rel', EXTERNAL_REL.split(' '));
                ctx.setProperty(node, 'target', '_blank');
              }
            },
          },
          {
            filter: ['table'],
            visit(node) {
              return tableFrame(node as unknown as HastNode) as never;
            },
          },
          {
            filter: ['img'],
            visit(node, ctx) {
              const src = safeImageSrc((node as HastElement).properties?.src);
              if (!src) {
                ctx.removeNode(node);
                return;
              }
              maskEmailProperties(node as HastElement, ctx);
              ctx.setProperty(node, 'src', src);
              ctx.setProperty(node, 'loading', 'lazy');
              ctx.setProperty(node, 'decoding', 'async');
            },
          },
        ],
      },
    ],
  });
  const plain = html.replace(/<[^>]*>/gu, ' ').replace(/&[a-z#0-9]+;/giu, ' ').replace(/\s+/gu, ' ').trim();
  return { html, headings, text: plain };
}

/** Phút đọc: tiếng Việt ~220 từ/phút, tiếng Trung ~400 chữ/phút, tiếng Nhật ~500 chữ (Hán + kana)/phút; tối thiểu 1 phút. */
export function readingMinutes(plain: string, lang: SiteLocale): number {
  const han = plain.match(/[\u3400-\u9fff\uf900-\ufaff]/gu)?.length ?? 0;
  const words = plain.replace(/[\u3400-\u9fff\uf900-\ufaff]/gu, ' ').split(/\s+/u).filter(Boolean).length;
  const kana = plain.match(/[\u3040-\u30ff]/gu)?.length ?? 0;
  const latinWords = plain.replace(/[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/gu, ' ').split(/\s+/u).filter(Boolean).length;
  const minutes = pick(lang, words / 220 + han / 400, (han + words) / 400, (han + kana) / 500 + latinWords / 220);
  return Math.max(1, Math.ceil(minutes));
}

export function postPath(post: Pick<BlogPost, 'lang' | 'slug'>): string {
  return localePath(`${BLOG_BASE_PATH}${post.slug}/`, post.lang);
}

export function blogIndexPath(locale: SiteLocale): string {
  return localePath(BLOG_BASE_PATH, locale);
}

// ---------- Nạp lúc build ----------

type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;

/** Origin API: bỏ trống → null (blog rỗng); có giá trị mà không phải http(s) → lỗi build. */
export function communityApiOrigin(env: Record<string, string | undefined> = process.env): string | null {
  const value = env.COMMUNITY_API_ORIGIN?.trim();
  if (!value) return null;
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('COMMUNITY_API_ORIGIN must be an absolute http(s) URL');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new Error('COMMUNITY_API_ORIGIN must use http(s)');
  return parsed.origin;
}

/** Bài mới nhất trước; cùng thời điểm thì theo slug để thứ tự build ổn định. */
function byNewest(a: BlogPost, b: BlogPost) {
  return b.publishedAt.localeCompare(a.publishedAt) || a.slug.localeCompare(b.slug);
}

export async function fetchBlogPosts({
  env = process.env,
  fetchImpl = fetch,
  siteOrigin = SITE_ORIGIN,
}: { env?: Record<string, string | undefined>; fetchImpl?: FetchLike; siteOrigin?: string } = {}): Promise<RenderedBlogPost[]> {
  const origin = communityApiOrigin(env);
  if (!origin) return [];
  let response: Response;
  try {
    response = await fetchImpl(new URL('/api/posts', origin), {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    throw new Error(`Blog posts fetch failed: ${(error as Error).message}`);
  }
  if (!response.ok) throw new Error(`Blog posts fetch failed: HTTP ${response.status}`);
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    fail('response is not JSON');
  }
  return validatePostsPayload(payload)
    .sort(byNewest)
    .map((post) => {
      const rendered = renderBlogMarkdown(post.bodyMarkdown, { siteOrigin });
      return {
        ...post,
        path: postPath(post),
        html: rendered.html,
        headings: rendered.headings,
        readingMinutes: readingMinutes(rendered.text, post.lang),
      };
    });
}

let memo: { origin: string | null; posts: Promise<RenderedBlogPost[]> } | null = null;

/** Một lần gọi API cho cả lần build: index, bài, RSS, llms.txt và sitemap dùng chung kết quả. */
export function loadBlogPosts(): Promise<RenderedBlogPost[]> {
  const origin = communityApiOrigin();
  if (!memo || memo.origin !== origin) memo = { origin, posts: fetchBlogPosts() };
  return memo.posts;
}

export async function postsForLocale(locale: SiteLocale): Promise<RenderedBlogPost[]> {
  return (await loadBlogPosts()).filter((post) => post.lang === locale);
}

/**
 * Mọi bản của một bài theo ngôn ngữ: chính bài cộng bản dịch cùng `translationKey` ở các ngôn ngữ khác (bản đầu tiên
 * của mỗi ngôn ngữ). Hreflang, nút chuyển ngôn ngữ và sitemap dùng chung; chỉ có một khóa nghĩa là bài đơn ngữ.
 */
export function translationsOf<T extends BlogPost>(post: T, posts: readonly T[]): Partial<Record<SiteLocale, T>> {
  const versions: Partial<Record<SiteLocale, T>> = { [post.lang]: post };
  if (!post.translationKey) return versions;
  for (const other of posts) {
    if (other.lang !== post.lang && other.translationKey === post.translationKey && !versions[other.lang]) versions[other.lang] = other;
  }
  return versions;
}

/** Bài liên quan: cùng ngôn ngữ, chung nhiều thẻ nhất, rồi mới nhất. Không chung thẻ nào thì không tính. */
export function relatedPosts(post: BlogPost, posts: readonly RenderedBlogPost[], limit = 3): RenderedBlogPost[] {
  const tags = new Set(post.tags.map((tag) => tag.toLowerCase()));
  return posts
    .filter((other) => other.lang === post.lang && other.id !== post.id)
    .map((other) => ({ other, shared: other.tags.filter((tag) => tags.has(tag.toLowerCase())).length }))
    .filter(({ shared }) => shared > 0)
    .sort((a, b) => b.shared - a.shared || byNewest(a.other, b.other))
    .slice(0, limit)
    .map(({ other }) => other);
}

/** JSON-LD nhúng trong `<script>`: chặn `</script>` và ký tự phân dòng JS trong chuỗi. */
export function jsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</gu, '\\u003c')
    .replace(/>/gu, '\\u003e')
    .replace(/&/gu, '\\u0026')
    .replace(/\u2028/gu, '\\u2028')
    .replace(/\u2029/gu, '\\u2029');
}
