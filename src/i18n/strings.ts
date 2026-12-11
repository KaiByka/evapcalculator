/** UI string dictionaries for the shared components (Calculator, Header, Footer, Base). */
import type { Lang } from '../lib/i18n';

export interface UiStrings {
  skip: string;
  brand: string;
  nav: { calc: string; models: string; comparisons: string; cap: string; methodology: string };
  footer: { tagline: string; provHeading: string; compHeading: string; siteHeading: string; disclaimer: string; privacy: string };
  menuOpen: string;
  // calculator
  calcIntro: string;
  secVehicle: string;
  modeModel: string;
  modeCustom: string;
  makeModel: string;
  trim: string;
  msrp: string;
  msrpFr: string;
  freightPdi: string;
  drivetrain: string;
  assembledIn: string;
  customPrice: string;
  customFreight: string;
  customDrivetrain: string;
  customCountry: string;
  bev: string;
  phev: string;
  secWhere: string;
  province: string;
  purchaseYear: string;
  year2030: string;
  secHow: string;
  purchaseType: string;
  cashFinance: string;
  lease: string;
  leaseTerm: string;
  lease48: string;
  lease36: string;
  lease24: string;
  secAdj: string;
  options: string;
  tradein: string;
  tradeinNote: string;
  inclProv: string;
  outTheDoor: string;
  otdSub: (ftv: string, tax: string, rebate: string) => string;
  otdSubProv: (prov: string) => string;
  ftv: string;
  capTest: string;
  passes: string;
  fails: string;
  fedRebate: string;
  rebateDetail: (base: string, factor: number) => string;
  salesTax: string;
  onAmount: (amount: string) => string;
  provRebate: string;
  reasonNonFta: string;
  reasonCap: string;
  cliffLabel: string;
  cliffMsg: (overBy: string, base: string) => string;
  timelineTitle: (drive: string) => string;
  tlFull: string;
  tlStep: string;
  tlFinal: string;
  tblProv: string;
  tblTax: string;
  tblFed: string;
  tblProv: string;
  tblOtd: string;
  sortedNote: string;
  stickyOtd: string;
  stickyRebate: string;
  recalc: string;
  adLabel: string;
}

const en: UiStrings = {
  skip: 'Skip to main content',
  brand: 'EVAP Calculator',
  nav: { calc: 'Calculator', models: 'Models', comparisons: 'Comparisons', cap: '$50k Cap List', methodology: 'Methodology' },
  footer: {
    tagline: 'The federal EVAP (iZEV) incentive and true out-the-door price calculator for all 13 Canadian provinces and territories, 2026–2031.',
    provHeading: 'Provinces & Territories',
    compHeading: 'Popular comparisons',
    siteHeading: 'Site',
    disclaimer: 'EVAP Calculator is an independent educational tool and is not affiliated with Transport Canada, vehicle manufacturers, or any government. Prices are estimates in CAD.',
    privacy: 'Privacy policy',
  },
  menuOpen: 'Open menu',
  calcIntro: 'Pick a make, model and trim — or run a custom price check — to see the federal EVAP incentive, the $50,000 cap test, sales tax and the final out-the-door price in your province for 2026–2031.',
  secVehicle: '1 · Choose a vehicle',
  modeModel: 'By make, model & trim',
  modeCustom: 'Custom price check',
  makeModel: 'Make & model',
  trim: 'Trim',
  msrp: 'MSRP',
  msrpFr: 'MSRP',
  freightPdi: 'Freight & PDI',
  drivetrain: 'Drivetrain',
  assembledIn: 'Assembled in',
  customPrice: 'Vehicle price (MSRP, CAD)',
  customFreight: 'Freight & PDI (CAD)',
  customDrivetrain: 'Drivetrain',
  customCountry: 'Assembly country',
  bev: 'BEV (battery electric)',
  phev: 'PHEV (plug-in hybrid)',
  secWhere: '2 · Where & when',
  province: 'Province / territory',
  purchaseYear: 'Purchase year',
  year2030: '2030–2031',
  secHow: '3 · How you buy',
  purchaseType: 'Purchase type',
  cashFinance: 'Cash / Finance',
  lease: 'Lease',
  leaseTerm: 'Lease term',
  lease48: '48 months (100% of rebate)',
  lease36: '36 months (75% of rebate)',
  lease24: '24 months (50% of rebate)',
  secAdj: '4 · Adjustments',
  options: 'Options / dealer fees',
  tradein: 'Trade-in value',
  tradeinNote: 'A trade-in lowers the taxable amount, but never the $50,000 cap test.',
  inclProv: 'Include my provincial / territorial rebate (if any)',
  outTheDoor: 'Out-the-door price',
  otdSub: (ftv, tax, rebate) => `final transaction value ${ftv} + tax ${tax} − EVAP ${rebate}`,
  otdSubProv: (prov) => ` − ${prov} provincial`,
  ftv: 'Final transaction value (MSRP + Freight & PDI + options)',
  capTest: '$50,000 cap test',
  passes: 'Passes',
  fails: 'Fails',
  fedRebate: 'Federal EVAP rebate',
  rebateDetail: (base, factor) => `base ${base} · lease factor ${factor}%`,
  salesTax: 'Sales tax',
  onAmount: (amount) => `on ${amount}`,
  provRebate: 'Provincial rebate',
  reasonNonFta: 'Assembled in a non-FTA country — ineligible for the federal EVAP incentive regardless of price.',
  reasonCap: 'Final transaction value exceeds the $50,000 cap and the vehicle is not Canadian-built.',
  cliffLabel: 'Cliff alert:',
  cliffMsg: (overBy, base) => `Over the $50,000 cap by ${overBy} — removing Freight/options could unlock ${base}`,
  timelineTitle: (drive) => `Federal EVAP rebate timeline (${drive})`,
  tlFull: '2026–2027 full rebate',
  tlStep: '2028–2029 step-down',
  tlFinal: '2030–2031 final tier',
  tblProv: 'Province / territory',
  tblTax: 'Sales tax',
  tblFed: 'Federal EVAP',
  tblProv: 'Provincial',
  tblOtd: 'Out-the-door price',
  sortedNote: 'Sorted cheapest first for the current configuration. Cash purchase, no trade-in, provincial rebate excluded.',
  stickyOtd: 'Out-the-door',
  stickyRebate: 'EVAP rebate',
  recalc: 'Recalculate',
  adLabel: 'Advertisement',
};

const fr: UiStrings = {
  skip: 'Aller au contenu principal',
  brand: 'Calculateur VZE',
  nav: { calc: 'Calculateur', models: 'Modèles', comparisons: 'Comparaisons', cap: 'Plafond 50 000 $', methodology: 'Méthodologie' },
  footer: {
    tagline: "Calculateur de la subvention fédérale VZE (EVAP) et du prix clé en main réel pour les 13 provinces et territoires du Canada, 2026–2031.",
    provHeading: 'Provinces et territoires',
    compHeading: 'Comparaisons populaires',
    siteHeading: 'Site',
    disclaimer: "Le Calculateur VZE est un outil éducatif indépendant, non affilié à Transports Canada, aux fabricants ni à aucun gouvernement. Les prix sont des estimations en CAD.",
    privacy: 'Politique de confidentialité',
  },
  menuOpen: 'Ouvrir le menu',
  calcIntro: "Choisissez une marque, un modèle et une version — ou faites un calcul personnalisé — pour voir la subvention fédérale VZE, le test du plafond de 50 000 $, la taxe de vente et le prix clé en main final dans votre province pour 2026–2031.",
  secVehicle: '1 · Choisir un véhicule',
  modeModel: 'Par marque, modèle et version',
  modeCustom: 'Calcul personnalisé',
  makeModel: 'Marque et modèle',
  trim: 'Version',
  msrp: 'PDSF',
  msrpFr: 'PDSF',
  freightPdi: 'Transport et préparation (PDI)',
  drivetrain: 'Motorisation',
  assembledIn: 'Assemblé en',
  customPrice: 'Prix du véhicule (PDSF, CAD)',
  customFreight: 'Transport et préparation, PDI (CAD)',
  customDrivetrain: 'Motorisation',
  customCountry: "Pays d'assemblage",
  bev: 'VZB (100 % électrique)',
  phev: 'VHR (hybride rechargeable)',
  secWhere: '2 · Où et quand',
  province: 'Province / territoire',
  purchaseYear: "Année d'achat",
  year2030: '2030–2031',
  secHow: '3 · Mode d’achat',
  purchaseType: "Type d'achat",
  cashFinance: 'Comptant / Financement',
  lease: 'Location (bail)',
  leaseTerm: 'Durée du bail',
  lease48: '48 mois (100 % du rabais)',
  lease36: '36 mois (75 % du rabais)',
  lease24: '24 mois (50 % du rabais)',
  secAdj: '4 · Ajustements',
  options: 'Options / frais du concessionnaire',
  tradein: "Valeur d'échange",
  tradeinNote: "L'échange réduit le montant imposable, mais jamais le test du plafond de 50 000 $.",
  inclProv: 'Inclure mon rabais provincial / territorial (s’il y en a un)',
  outTheDoor: 'Prix clé en main (tout compris)',
  otdSub: (ftv, tax, rebate) => `valeur transactionnelle finale ${ftv} + taxe ${tax} − VZE ${rebate}`,
  otdSubProv: (prov) => ` − ${prov} provincial`,
  ftv: 'Valeur transactionnelle finale (PDSF + transport/PDI + options)',
  capTest: 'Test du plafond de 50 000 $',
  passes: 'Passe',
  fails: 'Échoue',
  fedRebate: 'Subvention fédérale VZE',
  rebateDetail: (base, factor) => `base ${base} · facteur de bail ${factor} %`,
  salesTax: 'Taxe de vente',
  onAmount: (amount) => `sur ${amount}`,
  provRebate: 'Rabais provincial',
  reasonNonFta: "Assemblé dans un pays non visé par un ALE — non admissible à la subvention fédérale, quel que soit le prix.",
  reasonCap: "La valeur transactionnelle finale dépasse le plafond de 50 000 $ et le véhicule n'est pas assemblé au Canada.",
  cliffLabel: 'Alerte de falaise :',
  cliffMsg: (overBy, base) => `Dépasse le plafond de 50 000 $ de ${overBy} — retirer les frais/options pourrait débloquer ${base}`,
  timelineTitle: (drive) => `Échéancier de la subvention fédérale VZE (${drive})`,
  tlFull: '2026–2027 rabais complet',
  tlStep: '2028–2029 réduction',
  tlFinal: '2030–2031 échelon final',
  tblProv: 'Province / territoire',
  tblTax: 'Taxe de vente',
  tblFed: 'VZE fédéral',
  tblProv: 'Provincial',
  tblOtd: 'Prix clé en main',
  sortedNote: 'Trié du moins cher au plus cher pour la configuration actuelle. Achat comptant, sans échange, rabais provincial exclu.',
  stickyOtd: 'Clé en main',
  stickyRebate: 'Rabais VZE',
  recalc: 'Recalculer',
  adLabel: 'Publicité',
};

export const STR: Record<Lang, UiStrings> = { en, fr };
