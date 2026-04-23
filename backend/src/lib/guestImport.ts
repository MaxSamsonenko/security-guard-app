export interface ImportedGuestInput {
  fullName: string;
  company: string;
  note: string;
}

const sanitizeCell = (value: string) => value.trim().replace(/^"|"$/g, "");

export const normalizeGuestName = (value: string) =>
  value.trim().toLocaleLowerCase();

export const parseGuestImport = (source: string): ImportedGuestInput[] => {
  const seen = new Set<string>();

  return source
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const separator = line.includes("\t") ? "\t" : ",";
      const cells = line.split(separator).map(sanitizeCell);

      return {
        fullName: cells[0] ?? "",
        company: cells[1] ?? "",
        note: cells.slice(2).join(", "),
      };
    })
    .filter((guest) => {
      const normalizedName = normalizeGuestName(guest.fullName);

      if (!normalizedName || seen.has(normalizedName)) {
        return false;
      }

      seen.add(normalizedName);
      return true;
    });
};
