import { describe, expect, it } from 'vitest';

import { renderHead, withHead, type PageHead } from './page-head';

const EVIL = `"><script>alert('$&')</script>`;
const head = (more: Partial<PageHead> = {}): PageHead => ({
  title: 'Games · SFL',
  description: 'All games',
  path: '/games',
  index: true,
  type: 'website',
  picture: { path: '/p', alt: 'SFL' },
  jsonLd: [],
  ...more,
});
const HTML =
  '<html><head><title>SFL</title><meta name="description" content="old" /></head><body></body></html>';

describe('the head of a page (S10.78)', () => {
  it('has everything a messenger and a search engine ask for, with whole addresses', () => {
    const out = renderHead(head(), 'https://sfl.test');
    expect(out).toContain('<title>Games · SFL</title>');
    expect(out).toContain(
      '<link rel="canonical" href="https://sfl.test/games" />',
    );
    expect(out).toContain('content="index, follow, max-image-preview:large"');
    for (const [key, value] of Object.entries({
      'og:url': 'https://sfl.test/games',
      'og:type': 'website',
      'og:title': 'Games · SFL',
      'og:description': 'All games',
      'og:locale': 'en_GB',
      'og:image': 'https://sfl.test/p',
      'og:image:width': '1200',
      'og:image:height': '630',
      'og:image:alt': 'SFL',
    }))
      expect(out).toContain(`<meta property="${key}" content="${value}" />`);
    expect(out).toContain('name="twitter:card" content="summary_large_image"');
  });

  it('a page that is not to be found has no address of its own', () => {
    const out = renderHead(
      head({ path: undefined, index: false }),
      'https://sfl.test',
    );
    expect(out).toContain('content="noindex, follow"');
    expect(out).not.toMatch(/canonical|og:url/);
  });

  it('a name cannot leave a tag, an attribute or the data', () => {
    const out = withHead(
      HTML,
      renderHead(
        head({
          title: EVIL,
          description: EVIL,
          picture: { path: '/p', alt: EVIL },
          jsonLd: [{ name: EVIL }],
        }),
        'https://sfl.test',
      ),
    );
    expect(out).not.toContain('<script>alert');
    // The only script is the data, and it reads back as it was
    const data = [...out.matchAll(/<script[^>]*>(.*?)<\/script>/g)];
    expect(data).toHaveLength(1);
    expect(JSON.parse(data[0][1])).toEqual({ name: EVIL });
    // `$&` of a name is not a pattern of the replacement
    expect(out).toContain('$&amp;');
  });

  it('takes the place of the title and the description of the build, once', () => {
    const out = withHead(HTML, renderHead(head(), 'https://sfl.test'));
    expect(out.match(/<title>/g)).toHaveLength(1);
    expect(out.match(/name="description"/g)).toHaveLength(1);
    expect(withHead('<html><head></head></html>', '<x>')).toBe(
      '<html><head><x></head></html>',
    );
  });
});
