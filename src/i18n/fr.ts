/** Kanadsko-francuski (québečki) sadržaj: FAQ i GEO sažeci — 1:1 s vidljivim tekstom na /fr/ stranicama. */
import { compute, baseRebateFor, type Province } from '../lib/evap-calculator';
import { cadLang } from '../lib/i18n';

export interface FaqItem {
  q: string;
  a: string;
}

export const INDEX_FAQ_FR: FaqItem[] = [
  {
    q: 'Quel est le montant de la subvention fédérale VZE (EVAP) en 2027?',
    a: "En 2027, la subvention fédérale VZE s'élève à 5 000 $ pour les véhicules 100 % électriques (VZB) et à 2 500 $ pour les hybrides rechargeables (VHR), pourvu que la valeur transactionnelle finale soit de 50 000 $ ou moins et que le véhicule soit assemblé dans un pays visé par un accord de libre-échange.",
  },
  {
    q: 'Les frais de transport et préparation (PDI) comptent-ils dans le plafond de 50 000 $?',
    a: 'Oui. Le test du plafond utilise la valeur transactionnelle finale — PDSF plus transport et PDI plus options et frais — donc une voiture affichée à 48 499 $ avec 2 100 $ de transport et PDI atteint 50 599 $ et perd la totalité du rabais, sauf si elle est assemblée au Canada.',
  },
  {
    q: "Une valeur d'échange réduit-elle le plafond de 50 000 $?",
    a: "Non. L'échange réduit le montant imposable pour la taxe de vente, mais le plafond de 50 000 $ est toujours testé sur la valeur transactionnelle finale complète avant l'échange.",
  },
  {
    q: 'Comment la location (bail) modifie-t-elle la subvention VZE?',
    a: 'Le rabais est au prorata de la durée du bail : un bail de 48 mois reçoit 100 % du rabais, 36 mois reçoit 75 %, et 24 mois reçoit 50 %.',
  },
  {
    q: 'La taxe de vente est-elle calculée avant ou après la subvention VZE?',
    a: "La taxe est calculée avant que la subvention fédérale soit déduite, sur le prix après l'échange. En Colombie-Britannique, cela comprend la TPS de 5 % plus la TVP de luxe progressive de 7 % à 15 % sur les véhicules de plus de 55 000 $.",
  },
];

export function modelFaqFr(title: string, trimName: string, msrp: number, freight: number): FaqItem[] {
  const ftv = msrp + freight;
  const f = (n: number) => cadLang('fr', n);
  return [
    {
      q: `La ${title} est-elle admissible à la subvention fédérale VZE en 2027?`,
      a: `La version de base ${trimName} a une valeur transactionnelle finale de ${f(ftv)} (PDSF ${f(msrp)} plus transport et PDI ${f(freight)}), ce qui est ${ftv <= 50000 ? 'à la limite ou sous' : 'au-dessus'} du plafond de 50 000 $, donc le rabais fédéral de 2027 est ${ftv <= 50000 ? 'de 5 000 $ pour un VZB / 2 500 $ pour un VHR' : 'de 0 $'} à moins que le véhicule soit assemblé au Canada.`,
    },
    {
      q: `Quel sera le rabais VZE en 2028 pour la ${title}?`,
      a: "Selon la prolongation confirmée le 4 décembre 2026, la subvention fédérale VZE passe à 3 000 $ pour les VZB et à 1 500 $ pour les VHR en 2028 et 2029, puis à 2 000 $ / 1 000 $ de 2030 jusqu'au 31 mars 2031.",
    },
    {
      q: `La ${title} est-elle soumise au plafond de 50 000 $?`,
      a: "Seuls les véhicules assemblés au Canada sont exemptés du plafond de 50 000 $. Tous les autres véhicules admissibles doivent garder la valeur transactionnelle finale — PDSF + transport et PDI + options — à 50 000 $ ou moins, et les véhicules assemblés dans des pays non visés comme la Chine ne sont jamais admissibles.",
    },
  ];
}

export function compareFaqFr(a: string, b: string): FaqItem[] {
  return [
    {
      q: `Après la subvention VZE et la taxe, laquelle coûte moins cher : ${a} ou ${b}?`,
      a: `Les deux sont comparées ci-dessous sur la même base — valeur transactionnelle finale, test du plafond de 50 000 $, rabais fédéral VZE de 2027 et TVH de 13 % en Ontario — afin que les prix clé en main indiquent exactement laquelle coûte moins cher.`,
    },
    {
      q: 'Les deux véhicules sont-ils admissibles au rabais fédéral de 5 000 $ en 2027?',
      a: "Un véhicule est admissible seulement s'il est assemblé dans un pays visé par un ALE et que sa valeur transactionnelle finale (PDSF + transport et PDI + options) est de 50 000 $ ou moins — sauf s'il est assemblé au Canada, ce qui l'exempte du plafond. La colonne du plafond indique lesquels passent le test.",
    },
    {
      q: 'Comment le prix d’équilibre (break-even) est-il calculé?',
      a: "L'écart d'équilibre est la différence entre les deux prix clé en main : valeur transactionnelle finale plus taxe de vente (calculée avant le rabais) moins la subvention fédérale VZE. Un écart positif signifie que le premier véhicule coûte plus cher.",
    },
  ];
}

export const PROVINCE_FAQ_FR: FaqItem[] = [
  {
    q: 'Quelle province canadienne offre le prix clé en main le plus bas pour un véhicule électrique?',
    a: "L'Alberta et le Yukon sont habituellement les moins chers, car ils ne facturent que la TPS de 5 % et le Yukon ajoute un rabais territorial de 5 000 $, tandis que les provinces de l'Atlantique et le Québec sont les plus chères en raison de la TVH de 14 % à 15 % et de la TPS+TVQ de 14,975 % au Québec.",
  },
  {
    q: 'La Colombie-Britannique a-t-elle encore un rabais provincial pour les VÉ?',
    a: "Non — le programme provincial de rabais CleanBC est présentement suspendu. En C.-B., seuls s'appliquent la subvention fédérale VZE, la TPS de 5 % et la TVP de luxe progressive de 7 % à 15 % sur les véhicules de plus de 55 000 $.",
  },
  {
    q: 'Le rabais Roulez vert du Québec est-il encore disponible en 2027?',
    a: "Oui. Selon la décision du gouvernement du Québec du 10 décembre 2026 (énoncé économique), Roulez vert est prolongé pour 2027–2028 à compter du 1er janvier 2027, avec le plafond du PDSF abaissé de 65 000 $ à 50 000 $ et sans exemption pour les véhicules assemblés au Canada : VZB sous 40 000 $ de PDSF → 3 000 $ (jusqu'à 8 000 $ avec la VZE fédérale), VZB de 40 000 $ à 50 000 $ → 2 000 $ (jusqu'à 7 000 $), VHR neuf ou VÉ d'occasion → 1 000 $ (jusqu'à 3 500 $ pour un VHR neuf), au-dessus de 50 000 $ → 0 $. L'ancien rabais forfaitaire de 2 000 $ s'appliquait jusqu'au 31 décembre 2026. Tesla retire aussi son rabais québécois de 2 000 $ le 1er janvier 2027.",
  },
];

/** FAQ spécifique au Québec, affichée seulement sur /fr/province/qc/ (1:1 avec le JSON-LD FAQPage). */
export const QC_FAQ_FR: FaqItem[] = [
  {
    q: 'Quel est le montant du rabais Roulez vert au Québec en 2027?',
    a: "À compter du 1er janvier 2027 (décision du 10 décembre 2026) : VZB avec PDSF sous 40 000 $ → 3 000 $ au provincial (jusqu'à 8 000 $ avec la VZE fédérale de 5 000 $) ; VZB de 40 000 $ à 50 000 $ → 2 000 $ (jusqu'à 7 000 $ combinés) ; VHR neuf ou VÉ d'occasion → 1 000 $ (jusqu'à 3 500 $ pour un VHR neuf avec la VZE fédérale de 2 500 $) ; PDSF au-dessus de 50 000 $ → 0 $. Les règles 2027–2028 s'appliquent jusqu'en 2028.",
  },
  {
    q: 'Les véhicules assemblés au Canada sont-ils exemptés du plafond québécois de 50 000 $?',
    a: "Non. Contrairement au plafond fédéral VZE, les règles Roulez vert 2027–2028 appliquent un plafond strict de 50 000 $ au PDSF, sans exemption pour les véhicules assemblés au Canada — un VÉ assemblé au Canada au-dessus de 50 000 $ de PDSF reçoit 0 $ au provincial.",
  },
];

// ---------------------------------------------------------------------------
// GEO sažeci na francuskom
// ---------------------------------------------------------------------------

interface TrimLike {
  trim_name: string;
  msrp_cad: number;
  freight_pdi_cad: number;
  drivetrain: 'BEV' | 'PHEV';
  assembly_country: string;
  is_canadian_built: boolean;
  fta_eligible: boolean;
}
interface ModelLike {
  title: string;
  slug: string;
  trims: TrimLike[];
}

function baseInput(trim: TrimLike, province: Province, year = 2027) {
  return {
    msrp: trim.msrp_cad, freightPdi: trim.freight_pdi_cad, optionsAndFees: 0, tradeInValue: 0,
    drivetrain: trim.drivetrain, isCanadianBuilt: trim.is_canadian_built, ftaEligible: trim.fta_eligible,
    provinceCode: province.code, purchaseType: 'cash' as const, leaseMonths: 48, year, includeProvincial: true,
  };
}

const f = (n: number) => cadLang('fr', n);

export function geoForModelFr(model: ModelLike, provinces: Province[]): string {
  const trim = model.trims[0];
  const ftv = trim.msrp_cad + trim.freight_pdi_cad;
  const byCode = Object.fromEntries(provinces.map((p) => [p.code, p]));
  const rAb = compute(baseInput(trim, byCode['AB']), byCode['AB']);
  const rQc = compute(baseInput(trim, byCode['QC']), byCode['QC']);
  const capWord =
    trim.is_canadian_built && ftv > 50000
      ? "exempte du plafond de 50 000 $ parce qu'elle est assemblée au Canada"
      : ftv <= 50000
        ? `sous le plafond de 50 000 $ (valeur transactionnelle finale de ${f(ftv)})`
        : `au-dessus du plafond de 50 000 $ à ${f(ftv)}, donc le rabais fédéral est de 0 $`;
  const r27 = baseRebateFor(2027, trim.drivetrain);
  const r28 = baseRebateFor(2028, trim.drivetrain);
  return (
    `La ${model.title} débute à ${f(trim.msrp_cad)} de PDSF plus ${f(trim.freight_pdi_cad)} de transport et PDI, ` +
    `est assemblée en ${trim.assembly_country}, et ${capWord}. ` +
    `En 2027, la subvention fédérale VZE est de ${f(r27)} (elle passe à ${f(r28)} en 2028), ` +
    `ce qui place le prix clé en main de la version de base ${trim.trim_name} entre environ ${f(rAb.outTheDoorPrice)} en Alberta et ${f(rQc.outTheDoorPrice)} au Québec.`
  );
}

export function geoForCompareFr(a: ModelLike, b: ModelLike, provinces: Province[]): string {
  const byCode = Object.fromEntries(provinces.map((p) => [p.code, p]));
  const on = byCode['ON'];
  const ta = a.trims[0];
  const tb = b.trims[0];
  const ra = compute(baseInput(ta, on), on);
  const rb = compute(baseInput(tb, on), on);
  const diff = Math.abs(ra.outTheDoorPrice - rb.outTheDoorPrice);
  const cheaper = ra.outTheDoorPrice <= rb.outTheDoorPrice ? a.title : b.title;
  return (
    `La version de base de la ${a.title} (${f(ta.msrp_cad)} de PDSF, ${f(ta.freight_pdi_cad)} de transport et PDI, assemblée en ${ta.assembly_country}) ` +
    `est comparée à celle de la ${b.title} (${f(tb.msrp_cad)} de PDSF, ${f(tb.freight_pdi_cad)} de transport et PDI, assemblée en ${tb.assembly_country}). ` +
    `En Ontario en 2027, les prix clé en main sont de ${f(ra.outTheDoorPrice)} contre ${f(rb.outTheDoorPrice)} après la subvention fédérale VZE et la TVH de 13 %, un écart de ${f(diff)}, et c'est la ${cheaper} qui coûte moins cher.`
  );
}

export function geoForProvinceFr(province: Province, popular: ModelLike[]): string {
  const trim = popular[0].trims[0];
  const r = compute(baseInput(trim, province), province);
  const rebate = province.provincial_rebate;
  const label = province.tax_label_fr ?? province.tax_label;
  const rebateWord =
    rebate.status === 'none'
      ? 'aucun rabais provincial'
      : rebate.status === 'paused'
        ? 'un rabais provincial présentement suspendu'
        : `un rabais provincial allant jusqu'à ${f(Math.max(rebate.amount_bev, ...(rebate.bev_tiers ?? []).map((t) => t.amount)))} pour les VZB`;
  const nameFr = province.name_fr ?? province.name;
  return (
    `Au ${nameFr === 'Québec' ? 'Québec' : 'en ' + nameFr}, la taxe de vente est : ${label}, et il y a ${rebateWord}. ` +
    `Par exemple, une ${popular[0].title} à ${f(trim.msrp_cad)} de PDSF plus ${f(trim.freight_pdi_cad)} de transport et PDI revient à environ ` +
    `${f(r.outTheDoorPrice)} clé en main en 2027 après la subvention fédérale VZE de ${f(r.federalRebate)}. ` +
    `Comparez les 13 provinces et territoires sur cette page pour voir où le même véhicule coûte le moins cher.`
  );
}

export function geoForIndexFr(): string {
  return (
    "Ce calculateur applique la subvention fédérale de Transports Canada pour les véhicules zéro émission — 5 000 $ pour les VZB et 2 500 $ pour les VHR en 2026–2027, " +
    "réduite à 3 000 $/1 500 $ en 2028–2029, puis à 2 000 $/1 000 $ jusqu'au 31 mars 2031 — calculée sur la valeur transactionnelle finale du véhicule " +
    "(PDSF + transport et PDI + options), qui doit rester à 50 000 $ ou moins sauf si le véhicule est assemblé au Canada. " +
    "La taxe de vente (TPS/TVH/TVP, incluant les tranches de luxe de la TVP en C.-B. au-dessus de 55 000 $) est perçue avant le rabais, et l'échange réduit le montant imposable, mais pas le test du plafond de 50 000 $."
  );
}
