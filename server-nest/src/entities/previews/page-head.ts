/** The size every messenger and social network shows without cutting. */
export const PICTURE = { width: 1200, height: 630 } as const;

/** What a page says about itself to a search engine and to a messenger (S10.78). */
export interface PageHead {
  title: string;
  description: string;
  /** The one address of the page, from the root; none: the page is not to be found or shared. */
  path?: string;
  /** A search engine may show the page. */
  index: boolean;
  type: 'website' | 'article' | 'profile';
  /** From the root too. */
  picture: { path: string; alt: string };
  jsonLd: object[];
}

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** For the text and the attributes of HTML and XML; without the characters XML does not allow. */
export const escapeMarkup = (text: string) =>
  text
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/[&<>"']/g, c => ENTITIES[c]);

/** JSON inside `<script>`: no `</script>` of a name can close it. */
const script = (data: object) =>
  `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;

export function renderHead(head: PageHead, site: string): string {
  const meta = (kind: 'name' | 'property', key: string, value: string) =>
    `<meta ${kind}="${key}" content="${escapeMarkup(value)}" />`;
  const og = (key: string, value: string) => meta('property', key, value);
  const url = head.path === undefined ? undefined : site + head.path;
  return [
    `<title>${escapeMarkup(head.title)}</title>`,
    meta('name', 'description', head.description),
    meta(
      'name',
      'robots',
      head.index ? 'index, follow, max-image-preview:large' : 'noindex, follow',
    ),
    ...(url
      ? [
          `<link rel="canonical" href="${escapeMarkup(url)}" />`,
          og('og:url', url),
        ]
      : []),
    og('og:site_name', 'SFL'),
    og('og:locale', 'en_GB'),
    og('og:type', head.type),
    og('og:title', head.title),
    og('og:description', head.description),
    og('og:image', site + head.picture.path),
    og('og:image:type', 'image/png'),
    og('og:image:width', String(PICTURE.width)),
    og('og:image:height', String(PICTURE.height)),
    og('og:image:alt', head.picture.alt),
    meta('name', 'twitter:card', 'summary_large_image'),
    meta('name', 'twitter:title', head.title),
    meta('name', 'twitter:description', head.description),
    meta('name', 'twitter:image', site + head.picture.path),
    meta('name', 'twitter:image:alt', head.picture.alt),
    ...head.jsonLd.map(script),
  ].join('\n    ');
}

/** The page of the build with this head instead of its own title and description. */
export function withHead(html: string, head: string): string {
  const bare = html.replace(/<meta\s+name="description"[^>]*>\s*/i, '');
  // Functions: a `$&` in a name is not a pattern
  return /<title>/i.test(bare)
    ? bare.replace(/<title>[^<]*<\/title>/i, () => head)
    : bare.replace(/<head[^>]*>/i, tag => tag + head);
}
