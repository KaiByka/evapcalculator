/** FAQ content shared 1:1 between visible HTML and FAQPage JSON-LD. */

export interface FaqItem {
  q: string;
  a: string;
}

export const INDEX_FAQ: FaqItem[] = [
  {
    q: 'How much is the federal EVAP rebate in 2027?',
    a: 'In 2027 the federal EVAP incentive is $5,000 for battery electric vehicles (BEVs) and $2,500 for plug-in hybrids (PHEVs), as long as the final transaction value is $50,000 or less and the vehicle is assembled in an FTA country.',
  },
  {
    q: 'Does Freight & PDI count toward the $50,000 cap?',
    a: 'Yes. The cap test uses the final transaction value — MSRP plus Freight & PDI plus options and dealer fees — so a $48,499 car with $2,100 of Freight & PDI lands at $50,599 and loses the entire rebate unless it is Canadian-built.',
  },
  {
    q: 'Does a trade-in reduce the $50,000 cap?',
    a: 'No. A trade-in reduces the taxable amount for sales tax, but the $50,000 cap is always tested on the full final transaction value before the trade-in.',
  },
  {
    q: 'How does leasing change the EVAP rebate?',
    a: 'The rebate is prorated by the lease term: a 48-month lease receives 100% of the rebate, a 36-month lease 75%, and a 24-month lease 50%.',
  },
  {
    q: 'Is sales tax charged before or after the EVAP rebate?',
    a: 'Sales tax is charged before the federal rebate is deducted, on the price after any trade-in. In British Columbia that means the 5% GST plus the progressive luxury PST of 7% to 15% on vehicles priced above $55,000.',
  },
];

export function modelFaq(title: string, trimName: string, msrp: number, freight: number): FaqItem[] {
  const ftv = msrp + freight;
  return [
    {
      q: `Does the ${title} qualify for the federal EVAP rebate in 2027?`,
      a: `The base ${trimName} trim has a final transaction value of $${ftv.toLocaleString('en-CA')} (MSRP $${msrp.toLocaleString('en-CA')} plus Freight & PDI $${freight.toLocaleString('en-CA')}), which is ${ftv <= 50000 ? 'at or under' : 'above'} the $50,000 cap, so the 2027 federal rebate is ${ftv <= 50000 ? '$5,000 for the BEV / $2,500 for the PHEV' : '$0'} unless the vehicle is Canadian-built.`,
    },
    {
      q: `How much will the EVAP rebate be in 2028 for the ${title}?`,
      a: 'Under the extension confirmed on December 4, 2026, the federal EVAP incentive steps down to $3,000 for BEVs and $1,500 for PHEVs in 2028 and 2029, and to $2,000 / $1,000 from 2030 through March 31, 2031.',
    },
    {
      q: `Is the ${title} subject to the $50,000 cap?`,
      a: 'Only vehicles assembled in Canada are exempt from the $50,000 cap. All other eligible vehicles must keep the final transaction value — MSRP plus Freight & PDI plus options — at $50,000 or less, and vehicles assembled in non-FTA countries such as China never qualify.',
    },
  ];
}

export function compareFaq(a: string, b: string): FaqItem[] {
  return [
    {
      q: `Which is cheaper after the EVAP rebate and tax: ${a} or ${b}?`,
      a: `Both are compared below on the same basis — final transaction value, the $50,000 cap test, the 2027 federal EVAP rebate, and 13% HST in Ontario — so the out-the-door prices in the table show exactly which one costs less.`,
    },
    {
      q: 'Do both vehicles qualify for the $5,000 federal rebate in 2027?',
      a: 'A vehicle qualifies only if it is assembled in an FTA country and its final transaction value (MSRP + Freight & PDI + options) is $50,000 or less — unless it is Canadian-built, which is exempt from the cap. The cap column in the table shows which side passes.',
    },
    {
      q: 'How is the break-even price calculated?',
      a: 'The break-even is the difference between the two out-the-door prices: final transaction value plus sales tax (charged before the rebate) minus the federal EVAP rebate. A positive difference means the first vehicle costs more.',
    },
  ];
}

export const PROVINCE_FAQ: FaqItem[] = [
  {
    q: 'Which Canadian province has the cheapest out-the-door price for an EV?',
    a: 'Alberta and Yukon are usually the cheapest because they charge only the 5% GST and Yukon adds a $5,000 territorial rebate, while the Atlantic provinces and Quebec are the most expensive because of the 14% to 15% HST and 14.975% GST+QST.',
  },
  {
    q: 'Does British Columbia still have a provincial EV rebate?',
    a: 'No — the provincial CleanBC rebate program is currently paused, so in BC only the federal EVAP incentive applies, and buyers pay the 5% GST plus the progressive luxury PST of 7% to 15% on vehicles above $55,000.',
  },
  {
    q: 'When does the Quebec Roulez vert rebate end?',
    a: 'The $2,000 Roulez vert rebate ends on December 31, 2026, so from January 1, 2027 Quebec buyers receive $0 provincially; Tesla also removes its $2,000 Quebec discount on the same date.',
  },
];
