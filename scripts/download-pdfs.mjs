import { writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '..', 'assets', 'pdfs');

const BASE = 'https://www.washingtoncountyor.gov';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15';

const PDFS = [
  { id: 'handoff',     file: 'als-to-bls-handoff-checklist.pdf',        match: 'ALS to BLS Handoff Checklist' },
  { id: 'intro',       file: '2026-ems-consortium-protocols-intro.pdf', match: '2026 EMS Consortium Protocols Introduction and Table of Contents' },
  { id: 'scope',       file: 'scope-of-practice.pdf',                   match: 'Scope of Practice' },
  { id: 'treatment',   file: 'treatment.pdf',                           match: 'Treatment' },
  { id: 'medications', file: 'medications.pdf',                         match: 'Medications' },
  { id: 'procedures',  file: 'procedures.pdf',                          match: 'Procedures' },
  { id: 'operations',  file: 'operations.pdf',                          match: 'Operations' },
  { id: 'trauma',      file: 'trauma-systems.pdf',                      match: 'Trauma Systems' },
  { id: 'mci',         file: 'multi-casualty-incidents.pdf',            match: 'Multi-Casualty Incidents' },
];

function extractLinks(html) {
  const re = /<a\s+href="(\/ems\/documents\/[^"]+\/download\?inline)"[^>]*>[^<]*<i[^>]*><\/i>([^<]+)<span/gi;
  const out = [];
  let m;
  while ((m = re.exec(html))) out.push({ url: BASE + m[1], title: m[2].trim() });
  return out;
}

async function main() {
  if (!existsSync(OUT_DIR)) await mkdir(OUT_DIR, { recursive: true });
  const page = await fetch(`${BASE}/ems/responder-resources`, { headers: { 'User-Agent': UA } });
  const links = extractLinks(await page.text());
  console.log(`Found ${links.length} PDF links on page`);

  for (const pdf of PDFS) {
    const dest = path.join(OUT_DIR, pdf.file);
    if (existsSync(dest)) {
      console.log(`✓ ${pdf.file} (cached)`);
      continue;
    }
    const needle = pdf.match.toLowerCase();
    const link = links.find((l) => l.title.toLowerCase() === needle)
              ?? links.find((l) => l.title.toLowerCase().includes(needle));
    if (!link) {
      console.warn(`✗ ${pdf.match} — no matching link`);
      continue;
    }
    process.stdout.write(`↓ ${pdf.file} `);
    const res = await fetch(link.url, { headers: { 'User-Agent': UA } });
    if (!res.ok) {
      console.error(`HTTP ${res.status}`);
      continue;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    await writeFile(dest, buf);
    console.log(`${(buf.length / 1024).toFixed(0)}kb`);
  }
  console.log('\nAll PDFs ready in assets/pdfs/');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
