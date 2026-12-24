// Numbers people type. A phone's number pad offers "," in Brazil and "." elsewhere, and people type either.
/** "3,5", "3.5", "1.500" (pt) and "1,500" (en). A separator counts as thousands only where it stands like one. */
export function readNumber(text: string, portuguese: boolean): number {
  const [thousands, decimal] = portuguese ? [".", ","] : [",", "."], s = text.trim().replace("−", "-"), grouped = new RegExp(`^-?\\d{1,3}(\\${thousands}\\d{3})+(\\${decimal}\\d+)?$`);
  const plain = grouped.test(s) ? s.replaceAll(thousands, "").replace(decimal, ".") : s.replace(",", ".");
  return /^-?(\d+\.?\d*|\.\d+)$/.test(plain) ? Number(plain) : NaN;
}
/** For a field and for a year: no thousands separator. */
export const plainNumber = (n: number, portuguese: boolean) => n.toLocaleString(portuguese ? "pt-BR" : "en", { useGrouping: false, maximumFractionDigits: 10 });
