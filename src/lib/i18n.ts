/** i18n helpers: language detection, localized paths, CAD formatting per locale. */

export type Lang = 'en' | 'fr';

export function langFromPath(pathname: string): Lang {
  return pathname === '/fr/' || pathname.startsWith('/fr/') ? 'fr' : 'en';
}

/**
 * Map any page path to its equivalent in the target language.
 * '/model/x/y/' <-> '/fr/model/x/y/' ; '/' <-> '/fr/'
 */
export function getLocalizedPath(pathname: string, targetLang: Lang): string {
  const en = pathname === '/fr/' || pathname.startsWith('/fr/') ? pathname.slice(3) || '/' : pathname;
  const normalized = en === '' ? '/' : en;
  if (targetLang === 'fr') return normalized === '/' ? '/fr/' : `/fr${normalized}`;
  return normalized;
}

/** CAD formatting: EN '$5,000' · FR '5 000 $' (razmak prije znaka dolara i za tisućice). */
export function cadLang(lang: Lang, n: number): string {
  const v = Math.round(n);
  if (lang === 'fr') {
    return v.toLocaleString('en-CA').replace(/,/g, ' ') + ' $';
  }
  return '$' + v.toLocaleString('en-CA');
}

/** Province display name / tax label per language. */
export function provName(p: { name: string; name_fr?: string }, lang: Lang): string {
  return lang === 'fr' && p.name_fr ? p.name_fr : p.name;
}
export function provTaxLabel(p: { tax_label: string; tax_label_fr?: string }, lang: Lang): string {
  return lang === 'fr' && p.tax_label_fr ? p.tax_label_fr : p.tax_label;
}
export function provNote(p: { provincial_rebate: { note: string; note_fr?: string } }, lang: Lang): string {
  const r = p.provincial_rebate;
  return lang === 'fr' && r.note_fr ? r.note_fr : r.note;
}
