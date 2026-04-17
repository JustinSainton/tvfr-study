/**
 * Protocol search — loads bundled search-index.json and runs a token-based
 * match. Simple, fast enough for 200 entries. No dependencies.
 */
import index from '@assets/search-index.json';
import type { CategoryId } from './topics';

export type SearchEntry = {
  id: string;
  catId: CategoryId;
  pageNumber: number;
  heading: string;
  snippet: string;
  tokens: string[];
};

export type SearchResult = SearchEntry & { score: number };

const ENTRIES: SearchEntry[] = (index as { entries: SearchEntry[] }).entries;

const STOP = new Set(
  'a an the and or of for to in on at by with is are was were be been being this that it as if but so not no do does did'.split(' '),
);

function tokenize(q: string): string[] {
  return q
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP.has(t));
}

export function search(query: string, limit = 40): SearchResult[] {
  const q = query.trim();
  if (q.length < 2) return [];
  const tokens = tokenize(q);
  if (tokens.length === 0) return [];

  const results: SearchResult[] = [];
  const headingExact = q.toLowerCase();

  for (const e of ENTRIES) {
    let score = 0;

    // Heading exact / substring matches are the strongest signal
    const heading = e.heading.toLowerCase();
    if (heading === headingExact) score += 80;
    else if (heading.includes(headingExact)) score += 40;

    for (const t of tokens) {
      if (heading.includes(t)) score += 8;
      if (e.tokens.includes(t)) score += 4;
      if (e.snippet.toLowerCase().includes(t)) score += 2;
    }

    // Require at least one token match somewhere
    const hasAnyMatch = tokens.some(
      (t) => heading.includes(t) || e.tokens.includes(t) || e.snippet.toLowerCase().includes(t),
    );
    if (!hasAnyMatch) continue;

    results.push({ ...e, score });
  }

  results.sort((a, b) => b.score - a.score);
  return results.slice(0, limit);
}
