// Small wording helpers that are safe to use anywhere (server or client).

/**
 * Fills the {placeholders} in a piece of wording:
 *   fill("Artwork by {artist}", { artist: "Aethy" })  ->  "Artwork by Aethy"
 * Unknown placeholders are left as they are.
 */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) =>
    key in values ? String(values[key]) : whole
  );
}

/** A date like 2026-08 or 2026-08-15 as "August 2026" / "15 August 2026". */
export function formatDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m) return date;
  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  const month = months[m - 1] ?? "";
  return d ? `${d} ${month} ${y}` : `${month} ${y}`;
}
