/**
 * Build-time: extract text per page from every protocol PDF and write
 * assets/search-index.json. The app loads this at startup and runs a simple
 * tokenized search against it.
 *
 * Output shape:
 *   { entries: Array<{ id, catId, pageNumber, heading, snippet, tokens }> }
 *
 * Heuristic: we split pages into "entries" by looking for ALL-CAPS or
 * title-case lines that appear alone at the start of a block — typical
 * protocol-manual structure.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pExecFile = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PDF_DIR = path.join(ROOT, 'assets', 'pdfs');
const OUT_PATH = path.join(ROOT, 'assets', 'search-index.json');

const PDF_TO_CATEGORY = {
  'als-to-bls-handoff-checklist.pdf':        'handoff',
  '2026-ems-consortium-protocols-intro.pdf': 'intro',
  'scope-of-practice.pdf':                   'scope',
  'treatment.pdf':                           'treatment',
  'medications.pdf':                         'medications',
  'procedures.pdf':                          'procedures',
  'operations.pdf':                          'operations',
  'trauma-systems.pdf':                      'trauma',
  'multi-casualty-incidents.pdf':            'mci',
};

const STOP = new Set(
  'a an the and or of for to in on at by with is are was were be been being this that it as if but so not no do does did'.split(' '),
);

function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !STOP.has(t));
}

async function extractPages(pdfPath) {
  // Get total page count
  const { stdout: info } = await pExecFile('pdfinfo', [pdfPath]);
  const pageMatch = info.match(/Pages:\s+(\d+)/);
  const pageCount = pageMatch ? parseInt(pageMatch[1], 10) : 0;
  const pages = [];
  for (let p = 1; p <= pageCount; p++) {
    try {
      const { stdout } = await pExecFile('pdftotext', ['-layout', '-f', String(p), '-l', String(p), pdfPath, '-']);
      pages.push(stdout);
    } catch {
      pages.push('');
    }
  }
  return pages;
}

/**
 * Given raw page text, extract "headings" and anchor a snippet to each.
 * Headings are ALL-CAPS lines ≥6 chars, or Title Case lines ≥4 chars followed by a blank line.
 */
function splitEntries(pageText, pageNumber) {
  const lines = pageText.split('\n').map((l) => l.trim());
  const entries = [];
  let currentHeading = null;
  let currentBuf = [];

  const flush = () => {
    if (currentHeading && currentBuf.join(' ').trim().length > 20) {
      entries.push({
        heading: currentHeading,
        pageNumber,
        snippet: currentBuf.join(' ').replace(/\s+/g, ' ').slice(0, 220).trim(),
      });
    }
    currentBuf = [];
  };

  for (const line of lines) {
    const isAllCaps = /^[A-Z0-9 ,\/\-&()]{6,}$/.test(line) && /[A-Z]{3,}/.test(line);
    const isHeadingish = isAllCaps || (/^[A-Z][A-Za-z ,\/\-&()]{3,60}$/.test(line) && line.length < 80 && !line.endsWith('.'));
    if (isAllCaps) {
      flush();
      currentHeading = line.replace(/\s+/g, ' ').trim();
    } else if (line.length > 0) {
      if (!currentHeading && isHeadingish) {
        currentHeading = line;
      } else {
        currentBuf.push(line);
      }
    }
  }
  flush();
  return entries;
}

async function main() {
  const entries = [];
  for (const [pdfFile, catId] of Object.entries(PDF_TO_CATEGORY)) {
    const pdfPath = path.join(PDF_DIR, pdfFile);
    if (!existsSync(pdfPath)) {
      console.warn(`⚠ skipping missing ${pdfFile}`);
      continue;
    }
    process.stdout.write(`indexing ${pdfFile} `);
    const pages = await extractPages(pdfPath);
    console.log(`${pages.length} pages`);
    for (let i = 0; i < pages.length; i++) {
      const pageEntries = splitEntries(pages[i], i + 1);
      for (const e of pageEntries) {
        entries.push({
          id: `${catId}-${i + 1}-${entries.length}`,
          catId,
          pageNumber: e.pageNumber,
          heading: e.heading,
          snippet: e.snippet,
          tokens: Array.from(new Set(tokenize(`${e.heading} ${e.snippet}`))),
        });
      }
      // Also emit a plain "page" entry as fallback when no heading parsed
      if (pageEntries.length === 0 && pages[i].trim().length > 40) {
        const plain = pages[i].replace(/\s+/g, ' ').slice(0, 220).trim();
        entries.push({
          id: `${catId}-${i + 1}-page`,
          catId,
          pageNumber: i + 1,
          heading: `Page ${i + 1}`,
          snippet: plain,
          tokens: Array.from(new Set(tokenize(plain))),
        });
      }
    }
  }

  await mkdir(path.dirname(OUT_PATH), { recursive: true });
  await writeFile(OUT_PATH, JSON.stringify({ entries }, null, 0) + '\n');
  const kb = (JSON.stringify({ entries }).length / 1024).toFixed(0);
  console.log(`\nWrote ${entries.length} entries (${kb} KB) → ${path.relative(ROOT, OUT_PATH)}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
