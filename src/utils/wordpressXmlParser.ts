import { Article, ArticleStatus } from '../types';
import {
  generateArticleExcerpt,
  generateArticleSlug,
  isSafeHttpUrl,
  resolveArticleImageUrl,
  sanitizeArticleHtml,
} from './articleUtils';

export const MAX_WP_XML_SIZE_MB = 25;

export interface ParsedWordPressArticle {
  tempId: string;
  wpPostId: string;
  judul: string;
  slug: string;
  isi_artikel: string;
  cuplikan: string;
  thumbnail_url: string;
  wpStatus: string;
  mappedStatus: ArticleStatus;
  tanggal_dibuat: string;
  tanggal_dibuat_raw: string;
  created_by: string;
  categories: string[];
  isDuplicate: boolean;
  duplicateReason?: string;
}

export interface WordPressXmlParseResult {
  siteTitle: string;
  totalItemsInXml: number;
  skippedNonPosts: number;
  skippedTrashOrEmpty: number;
  articles: ParsedWordPressArticle[];
}

/**
 * Helper to find direct child elements by tag/localName regardless of XML namespace prefixes.
 */
function getDirectChildElements(parent: Element, localName: string, prefix?: string): Element[] {
  const targetLocal = localName.toLowerCase();
  const targetPrefixed = prefix ? `${prefix.toLowerCase()}:${targetLocal}` : '';
  const results: Element[] = [];
  for (let i = 0; i < parent.children.length; i++) {
    const child = parent.children[i];
    const childLocal = (child.localName || '').toLowerCase();
    const childTag = (child.tagName || child.nodeName || '').toLowerCase();
    if (targetPrefixed) {
      if (childTag === targetPrefixed || childLocal === targetLocal) {
        results.push(child);
      }
    } else if (childLocal === targetLocal || childTag === targetLocal) {
      results.push(child);
    }
  }
  return results;
}

function getChildText(parent: Element, localName: string, prefix?: string): string {
  const matches = getDirectChildElements(parent, localName, prefix);
  if (matches.length === 0) return '';
  return (matches[0].textContent || '').trim();
}

/**
 * Safely parses WordPress date strings into a valid ISO 8601 timestamp.
 * Handles:
 * - wp:post_date_gmt ("YYYY-MM-DD HH:mm:ss", UTC)
 * - wp:post_date ("YYYY-MM-DD HH:mm:ss", Indonesian WIB +07:00 fallback when GMT is empty/zero)
 * - RSS pubDate ("Thu, 17 Aug 2023 07:30:00 +0000")
 */
export function parseWordPressDateToIso(params: {
  postDateGmt?: string;
  postDate?: string;
  pubDate?: string;
  modifiedGmt?: string;
  modified?: string;
}): { iso: string; rawUsed: string } {
  const isZeroDate = (val?: string) => {
    const s = (val || '').trim();
    return !s || s.startsWith('0000-00-00') || s === '-0001-11-30 00:00:00';
  };

  const tryParseSqlDate = (val: string, assumeUtc: boolean): string | null => {
    const trimmed = val.trim();
    const match = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(trimmed);
    if (!match) {
      const fallback = new Date(trimmed);
      if (!Number.isNaN(fallback.getTime()) && fallback.getFullYear() >= 1990) {
        return fallback.toISOString();
      }
      return null;
    }
    const [, yyyy, mm, dd, hh = '00', mi = '00', ss = '00'] = match;
    const tz = assumeUtc ? 'Z' : '+07:00';
    const dt = new Date(`${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}${tz}`);
    if (Number.isNaN(dt.getTime()) || dt.getFullYear() < 1990) return null;
    return dt.toISOString();
  };

  // 1. Prefer wp:post_date_gmt (exact UTC creation/publish timestamp)
  if (!isZeroDate(params.postDateGmt)) {
    const iso = tryParseSqlDate(params.postDateGmt!, true);
    if (iso) return { iso, rawUsed: params.postDateGmt!.trim() };
  }

  // 2. Next prefer wp:post_date (site local time, default WIB +07:00)
  if (!isZeroDate(params.postDate)) {
    const iso = tryParseSqlDate(params.postDate!, false);
    if (iso) return { iso, rawUsed: params.postDate!.trim() };
  }

  // 3. Next try RFC-2822 RSS <pubDate>
  if (!isZeroDate(params.pubDate)) {
    const dt = new Date(params.pubDate!.trim());
    if (!Number.isNaN(dt.getTime()) && dt.getFullYear() >= 1990) {
      return { iso: dt.toISOString(), rawUsed: params.pubDate!.trim() };
    }
  }

  // 4. Fallback to modified dates if creation date was missing
  if (!isZeroDate(params.modifiedGmt)) {
    const iso = tryParseSqlDate(params.modifiedGmt!, true);
    if (iso) return { iso, rawUsed: params.modifiedGmt!.trim() };
  }
  if (!isZeroDate(params.modified)) {
    const iso = tryParseSqlDate(params.modified!, false);
    if (iso) return { iso, rawUsed: params.modified!.trim() };
  }

  return { iso: new Date().toISOString(), rawUsed: '' };
}

/**
 * Converts WordPress block comments, [caption] shortcodes, and classic-editor double newlines
 * into clean HTML before passing through DOMPurify-backed sanitizeArticleHtml().
 */
function normalizeWordPressContentHtml(rawContent: string): string {
  if (!rawContent) return '';
  let content = String(rawContent).replace(/\r\n/g, '\n').trim();
  if (!content) return '';

  // Remove Gutenberg block comments <!-- wp:... --> and <!-- /wp:... -->
  content = content.replace(/<!--\s*\/?wp:[\s\S]*?-->/g, '');

  // Convert WordPress [caption ...]...[/caption] shortcodes into <figure> + <figcaption>
  content = content.replace(
    /\[caption[^\]]*\]([\s\S]*?)\[\/caption\]/gi,
    (_full, inner: string) => {
      const imgMatch = inner.match(/<a\b[^>]*>\s*<img\b[^>]*>\s*<\/a>|<img\b[^>]*>/i);
      if (!imgMatch) return inner.trim();
      const imgPart = imgMatch[0];
      const captionText = inner
        .replace(imgPart, '')
        .replace(/<[^>]+>/g, '')
        .trim();
      return captionText
        ? `<figure>${imgPart}<figcaption>${captionText}</figcaption></figure>`
        : `<figure>${imgPart}</figure>`;
    }
  );

  // Strip common visual builder shortcodes ([vc_row], [et_pb_...], [gallery], etc.) without removing inner text
  content = content.replace(/\[\/?(?:vc_|et_pb_|elementor|fusion_|av_|gallery|embed|audio|video|playlist|su_)[^\]]*\]/gi, '');

  // Classic WordPress posts often omit <p> tags and use blank lines as paragraph breaks
  const hasBlockTags = /<(?:p|div|h[1-6]|ul|ol|blockquote|figure|table|hr)\b/i.test(content);
  if (!hasBlockTags) {
    const paragraphs = content
      .split(/\n{2,}/)
      .map((block) => block.trim())
      .filter(Boolean)
      .map((block) => `<p>${block.replace(/\n/g, '<br />')}</p>`);
    content = paragraphs.join('\n');
  } else {
    // Wrap standalone plain-text lines outside HTML blocks if mixed
    content = content.replace(/\n{3,}/g, '\n\n');
  }

  return sanitizeArticleHtml(content);
}

/**
 * Extracts the first safe image URL inside sanitized HTML as a fallback thumbnail.
 */
function extractFirstImageFromHtml(html: string): string {
  if (!html || typeof DOMParser === 'undefined') return '';
  try {
    const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
    const imgs = doc.querySelectorAll('img');
    for (let i = 0; i < imgs.length; i++) {
      const src = imgs[i].getAttribute('src') || '';
      const resolved = resolveArticleImageUrl(src);
      if (resolved) return resolved;
    }
  } catch {
    // ignore DOM parsing errors
  }
  return '';
}

function mapWordPressStatus(wpStatus: string): ArticleStatus {
  const s = (wpStatus || '').trim().toLowerCase();
  if (s === 'publish' || s === 'published' || s === 'future') return 'published';
  if (s === 'pending') return 'pending_review';
  if (s === 'private') return 'archived';
  return 'draft';
}

function safeDecodeSlug(rawSlug: string): string {
  if (!rawSlug) return '';
  try {
    return decodeURIComponent(rawSlug);
  } catch {
    return rawSlug;
  }
}

/**
 * Parses a WordPress WXR (or standard RSS 2.0) XML export string into sanitized SATU HW articles,
 * preserving each article's original WordPress creation date and detecting existing duplicates.
 */
export function parseWordPressXml(
  xmlText: string,
  existingArticles: Article[] = [],
  defaultAuthor = 'Admin SATU HW'
): WordPressXmlParseResult {
  const trimmed = String(xmlText || '').trim();
  if (!trimmed) {
    throw new Error('File XML kosong.');
  }

  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(trimmed, 'application/xml');
  const parserError = xmlDoc.querySelector('parsererror');
  if (parserError) {
    throw new Error('Format file XML tidak valid atau rusak. Pastikan file berasal dari fitur Export WordPress (.xml).');
  }

  const channel = xmlDoc.querySelector('channel') || xmlDoc.documentElement;
  const siteTitle = channel ? getChildText(channel, 'title') : '';

  // 1. Build author login -> display_name lookup map from <wp:author>
  const authorMap = new Map<string, string>();
  const allElements = Array.from(xmlDoc.getElementsByTagName('*'));
  allElements.forEach((el) => {
    const local = (el.localName || '').toLowerCase();
    const tag = (el.tagName || '').toLowerCase();
    if (local === 'author' || tag === 'wp:author') {
      const login = getChildText(el, 'author_login', 'wp');
      const displayName = getChildText(el, 'author_display_name', 'wp');
      if (login && displayName) {
        authorMap.set(login.toLowerCase(), displayName);
      }
    }
  });

  // Gather all <item> nodes
  const items = Array.from(xmlDoc.getElementsByTagName('item'));
  if (items.length === 0) {
    throw new Error('Tidak ditemukan data <item> berita di dalam file XML ini.');
  }

  // 2. First pass: collect WordPress attachment ID -> URL for featured image resolution
  const attachmentUrlMap = new Map<string, string>();
  items.forEach((item) => {
    const postType = getChildText(item, 'post_type', 'wp').toLowerCase();
    if (postType === 'attachment') {
      const postId = getChildText(item, 'post_id', 'wp');
      const attUrl =
        getChildText(item, 'attachment_url', 'wp') ||
        getChildText(item, 'guid') ||
        getChildText(item, 'link');
      if (postId && isSafeHttpUrl(attUrl)) {
        attachmentUrlMap.set(postId, attUrl.trim());
      }
    }
  });

  // Lookup sets for duplicate detection against existing SATU HW articles
  const existingSlugs = new Set(
    existingArticles.map((a) => String(a.slug || '').trim().toLowerCase()).filter(Boolean)
  );
  const existingTitleDateKeys = new Set(
    existingArticles
      .map((a) => {
        const t = String(a.judul || '').trim().toLowerCase();
        const d = String(a.tanggal_dibuat || a.tanggal_publikasi || '').slice(0, 10);
        return t && d ? `${t}::${d}` : '';
      })
      .filter(Boolean)
  );

  let skippedNonPosts = 0;
  let skippedTrashOrEmpty = 0;
  const parsedArticles: ParsedWordPressArticle[] = [];

  // 3. Second pass: extract posts with exact original creation dates
  items.forEach((item, index) => {
    const postType = getChildText(item, 'post_type', 'wp').toLowerCase();
    // If wp:post_type is present, only import 'post'. (If absent, treat plain RSS item as post.)
    if (postType && postType !== 'post') {
      skippedNonPosts++;
      return;
    }

    const wpStatus = (getChildText(item, 'status', 'wp') || 'publish').toLowerCase();
    if (wpStatus === 'trash' || wpStatus === 'auto-draft' || wpStatus === 'inherit') {
      skippedTrashOrEmpty++;
      return;
    }

    const judul = getChildText(item, 'title');
    if (!judul) {
      skippedTrashOrEmpty++;
      return;
    }

    const rawContent =
      getChildText(item, 'encoded', 'content') ||
      getChildText(item, 'description');
    const rawExcerpt = getChildText(item, 'encoded', 'excerpt');

    const isiArtikel = normalizeWordPressContentHtml(rawContent);
    const cleanExcerpt = rawExcerpt
      ? generateArticleExcerpt(sanitizeArticleHtml(rawExcerpt), 190)
      : generateArticleExcerpt(isiArtikel, 175);

    // Resolve featured image via _thumbnail_id -> media:content / enclosure -> first body image
    let thumbnailUrl = '';
    const postMetas = getDirectChildElements(item, 'postmeta', 'wp');
    for (const meta of postMetas) {
      const key = getChildText(meta, 'meta_key', 'wp');
      if (key === '_thumbnail_id') {
        const thumbId = getChildText(meta, 'meta_value', 'wp');
        const resolvedFromAttachment = attachmentUrlMap.get(thumbId);
        if (resolvedFromAttachment) {
          thumbnailUrl = resolveArticleImageUrl(resolvedFromAttachment);
          break;
        }
      }
    }

    if (!thumbnailUrl) {
      const mediaNodes = getDirectChildElements(item, 'content', 'media');
      for (const mNode of mediaNodes) {
        const urlAttr = mNode.getAttribute('url') || '';
        const resolved = resolveArticleImageUrl(urlAttr);
        if (resolved) {
          thumbnailUrl = resolved;
          break;
        }
      }
    }

    if (!thumbnailUrl) {
      const enclosures = getDirectChildElements(item, 'enclosure');
      for (const enc of enclosures) {
        const typeAttr = (enc.getAttribute('type') || '').toLowerCase();
        const urlAttr = enc.getAttribute('url') || '';
        if (!typeAttr || typeAttr.startsWith('image/')) {
          const resolved = resolveArticleImageUrl(urlAttr);
          if (resolved) {
            thumbnailUrl = resolved;
            break;
          }
        }
      }
    }

    if (!thumbnailUrl) {
      thumbnailUrl = extractFirstImageFromHtml(isiArtikel);
    }

    // Parse exact original creation date from WordPress XML
    const { iso: tanggalDibuat, rawUsed } = parseWordPressDateToIso({
      postDateGmt: getChildText(item, 'post_date_gmt', 'wp'),
      postDate: getChildText(item, 'post_date', 'wp'),
      pubDate: getChildText(item, 'pubDate'),
      modifiedGmt: getChildText(item, 'post_modified_gmt', 'wp'),
      modified: getChildText(item, 'post_modified', 'wp'),
    });

    const rawPostName = safeDecodeSlug(getChildText(item, 'post_name', 'wp'));
    const slug = generateArticleSlug(rawPostName || judul) || `artikel-wp-${index + 1}`;

    const rawCreator = getChildText(item, 'creator', 'dc');
    const resolvedAuthor =
      (rawCreator && authorMap.get(rawCreator.toLowerCase())) ||
      rawCreator ||
      defaultAuthor;

    const categories: string[] = [];
    getDirectChildElements(item, 'category').forEach((catEl) => {
      const domain = (catEl.getAttribute('domain') || '').toLowerCase();
      const catText = (catEl.textContent || '').trim();
      if (catText && (!domain || domain === 'category')) {
        if (!categories.includes(catText)) categories.push(catText);
      }
    });

    const wpPostId = getChildText(item, 'post_id', 'wp') || String(index + 1);
    const dateKey = tanggalDibuat.slice(0, 10);
    const titleDateKey = `${judul.toLowerCase()}::${dateKey}`;

    let isDuplicate = false;
    let duplicateReason: string | undefined;
    if (existingSlugs.has(slug.toLowerCase())) {
      isDuplicate = true;
      duplicateReason = 'Slug sudah terdaftar';
    } else if (existingTitleDateKeys.has(titleDateKey)) {
      isDuplicate = true;
      duplicateReason = 'Judul & tanggal sama sudah ada';
    }

    parsedArticles.push({
      tempId: `wp-${wpPostId}-${index}`,
      wpPostId,
      judul,
      slug,
      isi_artikel: isiArtikel,
      cuplikan: cleanExcerpt,
      thumbnail_url: thumbnailUrl,
      wpStatus,
      mappedStatus: mapWordPressStatus(wpStatus),
      tanggal_dibuat: tanggalDibuat,
      tanggal_dibuat_raw: rawUsed,
      created_by: resolvedAuthor,
      categories,
      isDuplicate,
      duplicateReason,
    });
  });

  // Sort newest original creation date first for preview clarity
  parsedArticles.sort((a, b) => {
    const ta = new Date(a.tanggal_dibuat).getTime() || 0;
    const tb = new Date(b.tanggal_dibuat).getTime() || 0;
    return tb - ta;
  });

  return {
    siteTitle,
    totalItemsInXml: items.length,
    skippedNonPosts,
    skippedTrashOrEmpty,
    articles: parsedArticles,
  };
}
