const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function belowHundred(n: number): string {
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : "");
}

function belowThousand(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  return [h ? `${ONES[h]} Hundred` : "", rest ? belowHundred(rest) : ""].filter(Boolean).join(" ");
}

/** A whole number in the Indian system: 1,25,00,000 → "One Crore Twenty-Five Lakh". */
function indianWords(n: number): string {
  if (n === 0) return "Zero";
  const crore = Math.floor(n / 1_00_00_000);
  const lakh = Math.floor((n % 1_00_00_000) / 1_00_000);
  const thousand = Math.floor((n % 1_00_000) / 1000);
  const rest = n % 1000;
  return [
    crore ? `${indianWords(crore)} Crore` : "", // 100+ crore reads "One Hundred Crore"
    lakh ? `${belowHundred(lakh)} Lakh` : "",
    thousand ? `${belowHundred(thousand)} Thousand` : "",
    rest ? belowThousand(rest) : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** A rupee amount in words, rounded to the rupee: 4300 → "Four Thousand Three Hundred Rupees". Empty for 0 or less. */
export function amountInWords(amount: number): string {
  const n = Math.round(amount);
  if (!Number.isFinite(n) || n <= 0) return "";
  return `${indianWords(n)} ${n === 1 ? "Rupee" : "Rupees"}`;
}

/** A short rupee figure for tight spaces: ₹1.35 Cr, ₹45.5 L, ₹12.4 K, ₹850. */
export function shortInr(amount: number): string {
  const n = Math.round(amount);
  const fmt = (x: number) => String(Math.round(x * 100) / 100);
  if (n >= 1_00_00_000) return `₹${fmt(n / 1_00_00_000)} Cr`;
  if (n >= 1_00_000) return `₹${fmt(n / 1_00_000)} L`;
  if (n >= 1000) return `₹${fmt(n / 1000)} K`;
  return `₹${n}`;
}
