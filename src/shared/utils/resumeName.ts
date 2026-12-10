export function normalizeLegacyResumeName(name: string): string {
  // O formato legado usa um espaço entre letras e dois entre palavras.
  const words = name.trim().normalize("NFC").split(/[ \t]{2,}/);
  const usesSpacedLetters =
    words.length > 1 && words.every((word) => /^\p{L}(?:[ \t]\p{L})*$/u.test(word));

  return usesSpacedLetters ? words.map((word) => word.replace(/[ \t]/g, "")).join(" ") : name;
}

export function resumePdfFilename(fullName: string): string {
  const parts = normalizeLegacyResumeName(fullName)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .map((part) => part.replace(/[^\p{L}\p{N}-]/gu, "").replace(/^-+|-+$/g, ""))
    .filter(Boolean);
  const [firstName] = parts;
  const filename = parts.length > 1 ? `${firstName}.${parts.at(-1)}` : firstName ?? "curriculo";
  return `cv-${filename}.pdf`;
}
