/**
 * GEO (Generative Engine Optimization) summaries: 2–3 precise sentences rendered
 * directly in SSR HTML above the calculator on every page type, so AI crawlers
 * (OAI-SearchBot, PerplexityBot, ClaudeBot, GPTBot) get the key facts as text.
 */
import { compute, baseRebateFor, cad, type Province } from './evap-calculator';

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
    msrp: trim.msrp_cad,
    freightPdi: trim.freight_pdi_cad,
    optionsAndFees: 0,
    tradeInValue: 0,
    drivetrain: trim.drivetrain,
    isCanadianBuilt: trim.is_canadian_built,
    ftaEligible: trim.fta_eligible,
    provinceCode: province.code,
    purchaseType: 'cash' as const,
    leaseMonths: 48,
    year,
    includeProvincial: true,
  };
}

export function geoForModel(model: ModelLike, provinces: Province[]): string {
  const trim = model.trims[0];
  const ftv = trim.msrp_cad + trim.freight_pdi_cad;
  const byCode = Object.fromEntries(provinces.map((p) => [p.code, p]));
  const r27 = compute(baseInput(trim, byCode['AB']), byCode['AB']);
  const r27qc = compute(baseInput(trim, byCode['QC']), byCode['QC']);
  const capWord =
    trim.is_canadian_built && ftv > 50000
      ? `exempt from the $50,000 cap because it is Canadian-built`
      : ftv <= 50000
        ? `under the $50,000 cap (${cad(ftv)} final transaction value)`
        : `over the $50,000 cap at ${cad(ftv)}, so the federal rebate is $0`;
  const rebate27 = baseRebateFor(2027, trim.drivetrain);
  const rebate28 = baseRebateFor(2028, trim.drivetrain);
  return (
    `The ${model.title} starts at ${cad(trim.msrp_cad)} MSRP plus ${cad(trim.freight_pdi_cad)} Freight & PDI, ` +
    `is assembled in ${trim.assembly_country}, and ${capWord}. ` +
    `In 2027 the federal EVAP incentive is ${cad(rebate27)} (dropping to ${cad(rebate28)} in 2028), ` +
    `putting the out-the-door price for the base ${trim.trim_name} trim between roughly ${cad(r27.outTheDoorPrice)} in Alberta and ${cad(r27qc.outTheDoorPrice)} in Quebec.`
  );
}

export function geoForCompare(a: ModelLike, b: ModelLike, provinces: Province[]): string {
  const byCode = Object.fromEntries(provinces.map((p) => [p.code, p]));
  const on = byCode['ON'];
  const ta = a.trims[0];
  const tb = b.trims[0];
  const ra = compute(baseInput(ta, on), on);
  const rb = compute(baseInput(tb, on), on);
  const diff = Math.abs(ra.outTheDoorPrice - rb.outTheDoorPrice);
  const cheaper = ra.outTheDoorPrice <= rb.outTheDoorPrice ? a.title : b.title;
  return (
    `The ${a.title} base ${ta.trim_name} trim costs ${cad(ta.msrp_cad)} MSRP plus ${cad(ta.freight_pdi_cad)} Freight & PDI and is assembled in ${ta.assembly_country}. ` +
    `The ${b.title} base ${tb.trim_name} trim costs ${cad(tb.msrp_cad)} MSRP plus ${cad(tb.freight_pdi_cad)} Freight & PDI and is assembled in ${tb.assembly_country}. ` +
    `In Ontario in 2027 the out-the-door prices are ${cad(ra.outTheDoorPrice)} vs ${cad(rb.outTheDoorPrice)} after the federal EVAP rebate and 13% HST, a difference of ${cad(diff)}, so the ${cheaper} is cheaper.`
  );
}

export function geoForProvince(province: Province, popular: ModelLike[]): string {
  const trim = popular[0].trims[0];
  const r = compute(baseInput(trim, province), province);
  const rebate = province.provincial_rebate;
  const rebateWord =
    rebate.status === 'none'
      ? 'no provincial rebate'
      : rebate.status === 'paused'
        ? 'a currently paused provincial rebate'
        : rebate.status === 'ended_2027'
          ? 'the Roulez vert $2,000 rebate (ends December 31, 2026 — $0 from 2027)'
          : `a provincial rebate of up to ${cad(rebate.amount_bev)} for BEVs`;
  return (
    `In ${province.name} the sales tax is ${province.tax_label}, and there is ${rebateWord}. ` +
    `For example, a ${popular[0].title} at ${cad(trim.msrp_cad)} MSRP plus ${cad(trim.freight_pdi_cad)} Freight & PDI comes to about ` +
    `${cad(r.outTheDoorPrice)} out the door in 2027 after the ${cad(r.federalRebate)} federal EVAP incentive. ` +
    `Compare all 13 provinces and territories on this page to see where the same EV costs the least.`
  );
}

export function geoForIndex(): string {
  return (
    `This calculator applies the federal Transport Canada EVAP incentive — $5,000 for BEVs and $2,500 for PHEVs in 2026–2027, ` +
    `stepping down to $3,000/$1,500 in 2028–2029 and $2,000/$1,000 through March 31, 2031 — against the vehicle's final transaction value ` +
    `(MSRP + Freight & PDI + options), which must stay at or under $50,000 unless the vehicle is Canadian-built. ` +
    `Sales tax (GST/HST/PST, including BC's luxury PST tiers above $55,000) is charged before the rebate, and a trade-in reduces the taxable base but not the $50,000 cap test.`
  );
}
