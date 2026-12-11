/**
 * evap-calculator.ts — zakonski točna EVAP (Transport Canada iZEV) i
 * Out-the-Door matematika za kanadski savezni poticaj za električna vozila.
 *
 * Pure, dependency-free TS (erasable syntax only) tako da ga Node 26 može
 * direktno importati u audit skripti bez build koraka.
 */

export type Drivetrain = 'BEV' | 'PHEV';
export type PurchaseType = 'cash' | 'lease';
export type TaxType = 'flat' | 'bc_progressive';

export interface BevTier {
  /** MSRP strictly below this → amount (e.g. below 40000 → $3,000). */
  below?: number;
  /** MSRP up to and including this → amount (e.g. upto 50000 → $2,000). */
  upto?: number;
  amount: number;
}

export interface ProvinceRebate {
  amount_bev: number;
  amount_phev: number;
  status: 'none' | 'active' | 'conditional' | 'paused' | 'ended_2027';
  max_msrp: number | null;
  /** Tiered BEV amounts from 2027 (Quebec Roulez vert 2027–2028). */
  bev_tiers?: BevTier[];
  /** Years up to and including this use the legacy flat rules (Quebec through 2026). */
  legacy_until_year?: number | null;
  legacy?: { max_msrp: number; amount_bev: number; amount_phev: number } | null;
  excluded_makes?: string[];
  excluded_countries?: string[];
  valid_until?: string | null;
  note: string;
  note_fr?: string;
}

/** Highest provincial BEV amount (flat or best tier) — for display text. */
export function maxProvBevRebate(r: ProvinceRebate): number {
  return Math.max(r.amount_bev, ...(r.bev_tiers ?? []).map((t) => t.amount));
}

export interface Province {
  code: string;
  name: string;
  tax_rate: number;
  tax_label: string;
  tax_type: TaxType;
  pst_tiers?: [number, number][];
  provincial_rebate: ProvinceRebate;
}

export interface CalcInput {
  msrp: number;
  freightPdi: number;
  optionsAndFees: number;
  tradeInValue: number;
  drivetrain: Drivetrain;
  isCanadianBuilt: boolean;
  ftaEligible: boolean;
  make?: string;
  provinceCode: string;
  purchaseType: PurchaseType;
  leaseMonths: number;
  /** Year the dealer files the claim: 2026..2031 (2030 and 2031 share the final tier). */
  year: number;
  includeProvincial: boolean;
}

export interface CliffAlert {
  overBy: number;
  message: string;
}

export interface CalcResult {
  finalTransactionValue: number;
  passesCap: boolean;
  isEligible: boolean;
  ineligibilityReason: string | null;
  baseRebate: number;
  leaseFactor: number;
  federalRebate: number;
  taxableAmount: number;
  salesTax: number;
  taxLabel: string;
  provincialRebate: number;
  outTheDoorPrice: number;
  cliffAlert: CliffAlert | null;
}

export const CAP = 50000;

/** Base federal EVAP rebate by claim year and drivetrain (post Dec 4, 2026 extension). */
export function baseRebateFor(year: number, drivetrain: Drivetrain): number {
  if (drivetrain === 'PHEV') {
    if (year <= 2027) return 2500;
    if (year <= 2029) return 1500;
    return 1000; // 2030 – March 31, 2031
  }
  if (year <= 2027) return 5000;
  if (year <= 2029) return 3000;
  return 2000; // 2030 – March 31, 2031
}

/** Lease proration: 48 months = 100%, 36 = 75%, 24 = 50%. */
export function leaseFactorFor(purchaseType: PurchaseType, leaseMonths: number): number {
  if (purchaseType !== 'lease') return 1;
  return Math.min(1, leaseMonths / 48);
}

/** BC luxury PST rate on the taxable vehicle price. */
export function bcPstRate(price: number, tiers?: [number, number][]): number {
  const t = tiers ?? [
    [0, 0.07],
    [55000, 0.08],
    [56000, 0.09],
    [57000, 0.10],
    [125000, 0.15],
  ];
  let rate = t[0][1];
  for (const [threshold, r] of t) {
    if (price >= threshold) rate = r;
  }
  return rate;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Sales tax for a province, computed BEFORE the EVAP rebate, on the trade-in-adjusted base. */
export function salesTaxFor(province: Province, taxableAmount: number): number {
  if (province.tax_type === 'bc_progressive') {
    const gst = taxableAmount * 0.05;
    const pst = taxableAmount * bcPstRate(taxableAmount, province.pst_tiers);
    return round2(gst + pst);
  }
  return round2(taxableAmount * province.tax_rate);
}

/** Provincial rebate, only when the user opts in and the vehicle qualifies. */
export function provincialRebateFor(
  province: Province,
  input: Pick<CalcInput, 'msrp' | 'drivetrain' | 'make' | 'year' | 'includeProvincial'> & { assemblyCountry?: string },
): number {
  if (!input.includeProvincial) return 0;
  const r = province.provincial_rebate;
  if (!r || r.status === 'none' || r.status === 'paused') return 0;
  if (r.valid_until && input.year > Number(r.valid_until.slice(0, 4))) return 0;

  // Legacy flat rules (Quebec Roulez vert through December 31, 2026)
  if (r.legacy_until_year != null && input.year <= r.legacy_until_year && r.legacy) {
    if (input.msrp > r.legacy.max_msrp) return 0;
    return input.drivetrain === 'BEV' ? r.legacy.amount_bev : r.legacy.amount_phev;
  }

  if (r.max_msrp != null && input.msrp > r.max_msrp) return 0;
  if (r.excluded_makes && input.make && r.excluded_makes.includes(input.make)) return 0;
  if (r.excluded_countries && input.assemblyCountry && r.excluded_countries.includes(input.assemblyCountry)) return 0;

  // Tiered BEV amounts (Quebec Roulez vert 2027–2028, decision of December 10, 2026)
  if (input.drivetrain === 'BEV' && r.bev_tiers && r.bev_tiers.length > 0) {
    for (const t of r.bev_tiers) {
      if (t.below != null && input.msrp < t.below) return t.amount;
      if (t.upto != null && input.msrp <= t.upto) return t.amount;
    }
    return 0;
  }
  return input.drivetrain === 'BEV' ? r.amount_bev : r.amount_phev;
}

export function compute(input: CalcInput, province: Province): CalcResult {
  const finalTransactionValue = input.msrp + input.freightPdi + input.optionsAndFees;
  const passesCap = input.isCanadianBuilt || finalTransactionValue <= CAP;
  const isEligible = input.ftaEligible && passesCap;

  let ineligibilityReason: string | null = null;
  if (!input.ftaEligible) {
    ineligibilityReason = `Assembled in a non-FTA country — ineligible for the federal EVAP incentive regardless of price.`;
  } else if (!passesCap) {
    ineligibilityReason = `Final transaction value exceeds the $50,000 cap and the vehicle is not Canadian-built.`;
  }

  const baseRebate = baseRebateFor(input.year, input.drivetrain);
  const leaseFactor = leaseFactorFor(input.purchaseType, input.leaseMonths);
  const federalRebate = isEligible ? Math.round(baseRebate * leaseFactor) : 0;

  // Sales tax is charged BEFORE the EVAP rebate; a trade-in reduces the taxable base
  // but never the $50,000 cap test.
  const taxableAmount = Math.max(0, finalTransactionValue - input.tradeInValue);
  const salesTax = salesTaxFor(province, taxableAmount);

  const provincialRebate = provincialRebateFor(province, {
    msrp: input.msrp,
    drivetrain: input.drivetrain,
    make: input.make,
    year: input.year,
    includeProvincial: input.includeProvincial,
  });

  const outTheDoorPrice = finalTransactionValue + salesTax - federalRebate - provincialRebate;

  let cliffAlert: CliffAlert | null = null;
  if (input.ftaEligible && !input.isCanadianBuilt && finalTransactionValue > CAP && finalTransactionValue <= 54000) {
    const overBy = finalTransactionValue - CAP;
    cliffAlert = {
      overBy,
      message: `Over the $50,000 cap by $${overBy.toLocaleString('en-CA')} — removing Freight/options could unlock $${baseRebate.toLocaleString('en-CA')}`,
    };
  }

  return {
    finalTransactionValue,
    passesCap,
    isEligible,
    ineligibilityReason,
    baseRebate,
    leaseFactor,
    federalRebate,
    taxableAmount,
    salesTax,
    taxLabel: province.tax_label,
    provincialRebate,
    outTheDoorPrice: Math.round(outTheDoorPrice * 100) / 100,
    cliffAlert,
  };
}

/** Format a CAD amount the Canadian way: $5,000. */
export function cad(n: number): string {
  return '$' + Math.round(n).toLocaleString('en-CA');
}
