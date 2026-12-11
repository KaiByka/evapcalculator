/** Shared site helpers (build-time + SSR). */

export const SITE = 'https://evapcalculator.com';

export function canonical(path: string): string {
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${SITE}${p.endsWith('/') ? p : p + '/'}`;
}

export function formatCad(n: number): string {
  return '$' + Math.round(n).toLocaleString('en-CA');
}

export function escapeJsonLd(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

/** Clamp a meta description into the 135–160 char band (pads with neutral CAD filler, then word-trims). */
export function fitDesc(s: string, min = 135, max = 160): string {
  let d = s.trim().replace(/\s+/g, ' ');
  const fillers = [
    ' All figures in CAD for 2026–2031.',
    ' Includes the $50,000 cap test and BC PST tiers.',
    ' Compare all 13 provinces and territories.',
  ];
  let i = 0;
  while (d.length < min && i < fillers.length) d += fillers[i++];
  if (d.length > max) {
    d = d.slice(0, max);
    const sp = d.lastIndexOf(' ');
    if (sp >= min) d = d.slice(0, sp);
  }
  return d;
}

/** Clamp a <title> into the 40–65 char band. */
export function fitTitle(t: string, min = 40, max = 65): string {
  let d = t.trim().replace(/\s+/g, ' ');
  while (d.length < min) d += ' | Canada';
  if (d.length > max) {
    d = d.slice(0, max);
    const sp = d.lastIndexOf(' ');
    if (sp >= min) d = d.slice(0, sp);
  }
  return d;
}

/** BreadcrumbList JSON-LD helper. */
export function breadcrumb(items: [string, string][]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, item], i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name,
      item,
    })),
  };
}
