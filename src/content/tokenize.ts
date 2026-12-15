export function tokenizeWords(text: string): string[] {
  return text
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => /[A-Za-z0-9]/.test(token));
}

export function countWords(text: string): number {
  return tokenizeWords(text).length;
}

export function tokenizeParagraphs(paragraphs: readonly string[]): string[] {
  return paragraphs.flatMap((paragraph) => tokenizeWords(paragraph));
}

export function normalizeForComparison(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function slugify(text: string, maxLength = 48): string {
  return text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/g, '');
}
