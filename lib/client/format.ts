/** Money and text formatting for the UI. Fixed en-US locale: the app is US-only. */

export function usd(n: number): string {
  const rounded = Math.round(Math.abs(n));
  const sign = n < 0 && rounded !== 0 ? "-" : "";
  return `${sign}$${rounded.toLocaleString("en-US")}`;
}

/** "+$155,042" / "-$300". Zero reads "$0". */
export function usdSigned(n: number): string {
  const rounded = Math.round(n);
  if (rounded === 0) return "$0";
  return `${rounded > 0 ? "+" : "-"}${usd(Math.abs(rounded))}`;
}

export function usdPerMonth(n: number): string {
  return `${usd(n)}/mo`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** "Whitmore University" -> "whitmoreuniversity", for matching names loosely. */
export function normalizeName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}
