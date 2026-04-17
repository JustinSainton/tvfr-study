/**
 * Regenerate baseline flashcards from the bundled PDFs using the Anthropic API.
 *
 * Usage:
 *   ANTHROPIC_API_KEY=sk-ant-... node scripts/generate-flashcards.mjs [topicId]
 *   ANTHROPIC_API_KEY=sk-ant-... node scripts/generate-flashcards.mjs --distractors-only [topicId]
 *
 * Modes:
 *   default            — regenerate q/a/distractors for each target topic
 *   --distractors-only — preserve existing q/a, only fill in missing distractors[]
 *
 * If `topicId` is omitted, applies to all topics.
 *
 * Requirements:
 *   • Node 18+ (for global fetch)
 *   • `pdftotext` on PATH (install: `brew install poppler`)
 *   • PDFs present in assets/pdfs/ (run `npm run download-pdfs` first)
 *
 * Output:
 *   Merges generated decks into assets/flashcards/seed-cards.json,
 *   preserving the `_meta` key and any topics the caller didn't regenerate.
 *
 * Each card shape:
 *   { q: string, a: string, distractors?: string[] }  // up to 12 distractors
 *
 * The distractors feed the MC mode's per-card fallback when Apple Intelligence
 * can't generate at runtime. See app/quiz/[id].tsx → resolveDistractors().
 */
import { readFile, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pExecFile = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PDF_DIR = path.join(ROOT, 'assets', 'pdfs');
const CARDS_FILE = path.join(ROOT, 'assets', 'flashcards', 'seed-cards.json');

const API_URL = 'https://api.anthropic.com/v1/messages';
const MODEL = 'claude-sonnet-4-6';
const CARDS_PER_TOPIC = 10;
const DISTRACTORS_PER_CARD = 12;
const MAX_CONTEXT_CHARS = 12000; // per topic prompt; trimmed from PDF text

// topic → pdf mapping (mirrors src/lib/topics.ts)
const TOPIC_PDF = {
  tx: 'treatment.pdf',
  med: 'medications.pdf',
  proc: 'procedures.pdf',
  tr: 'trauma-systems.pdf',
  mci: 'multi-casualty-incidents.pdf',
  op: 'operations.pdf',
  sp: 'scope-of-practice.pdf',
  ho: 'als-to-bls-handoff-checklist.pdf',
};

// Extracted from src/lib/topics.ts — keep in sync when adding topics.
const TOPICS = [
  ['tx-cardiac-arrest', 'Cardiac Arrest'],
  ['tx-chest-pain', 'Chest Pain / ACS'],
  ['tx-dysrhythmia', 'Dysrhythmias'],
  ['tx-stroke', 'Stroke / CVA'],
  ['tx-seizure', 'Seizure'],
  ['tx-altered', 'Altered Mental Status'],
  ['tx-syncope', 'Syncope'],
  ['tx-respiratory', 'Respiratory Distress'],
  ['tx-anaphylaxis', 'Anaphylaxis'],
  ['tx-overdose', 'Overdose / Poisoning'],
  ['tx-hypoglycemia', 'Hypoglycemia'],
  ['tx-sepsis', 'Sepsis'],
  ['tx-abd-pain', 'Abdominal Pain'],
  ['tx-ob-emergency', 'OB Emergency / Delivery'],
  ['tx-peds-airway', 'Pediatric Airway'],
  ['tx-peds-arrest', 'Pediatric Arrest'],
  ['tx-burns', 'Burns'],
  ['tx-behavioral', 'Behavioral / Psych'],
  ['tx-heatstroke', 'Heat & Cold Emergencies'],
  ['tx-pain-mgmt', 'Pain Management'],
  ['med-epinephrine', 'Epinephrine'],
  ['med-amiodarone', 'Amiodarone'],
  ['med-midazolam', 'Midazolam'],
  ['med-fentanyl', 'Fentanyl'],
  ['med-ketamine', 'Ketamine'],
  ['med-naloxone', 'Naloxone'],
  ['med-nitroglycerin', 'Nitroglycerin'],
  ['med-aspirin', 'Aspirin'],
  ['med-dextrose', 'Dextrose'],
  ['med-adenosine', 'Adenosine'],
  ['med-atropine', 'Atropine'],
  ['med-zofran', 'Ondansetron (Zofran)'],
  ['med-tranexamic', 'Tranexamic Acid'],
  ['med-albuterol', 'Albuterol'],
  ['med-diphenhydramine', 'Diphenhydramine'],
  ['proc-igel', 'i-gel / Supraglottic'],
  ['proc-et', 'Endotracheal Intubation'],
  ['proc-needle-d', 'Needle Decompression'],
  ['proc-io', 'IO Access'],
  ['proc-12-lead', '12-Lead ECG Acquisition'],
  ['proc-cpap', 'CPAP'],
  ['proc-defib', 'Defibrillation / Cardioversion'],
  ['proc-pace', 'Transcutaneous Pacing'],
  ['proc-tourniquet', 'Tourniquet Application'],
  ['proc-splint', 'Splinting'],
  ['tr-triage', 'Trauma Triage Criteria'],
  ['tr-tbi', 'Traumatic Brain Injury'],
  ['tr-spine', 'Spinal Motion Restriction'],
  ['tr-hemorrhage', 'Hemorrhage Control'],
  ['tr-chest', 'Chest Trauma'],
  ['mci-start', 'START Triage'],
  ['mci-roles', 'MCI Roles & Command'],
  ['mci-comms', 'MCI Communications'],
  ['op-radio', 'Radio Reports'],
  ['op-refusal', 'Patient Refusal'],
  ['op-documentation', 'Documentation Standards'],
  ['op-transport', 'Transport Destination Choice'],
  ['sp-bls', 'BLS Scope'],
  ['sp-ils', 'ILS Scope'],
  ['sp-als', 'ALS / Paramedic Scope'],
  ['ho-checklist', 'ALS→BLS Handoff'],
];

function pdfFor(topicId) {
  const prefix = topicId.split('-')[0];
  const file = TOPIC_PDF[prefix];
  if (!file) throw new Error(`No PDF mapping for topic prefix: ${prefix}`);
  return path.join(PDF_DIR, file);
}

async function extractText(pdfPath) {
  try {
    const { stdout } = await pExecFile('pdftotext', ['-layout', pdfPath, '-']);
    return stdout;
  } catch (err) {
    throw new Error(`pdftotext failed for ${pdfPath}: ${err.message}. Install with: brew install poppler`);
  }
}

/**
 * Heuristic slice: find the window of text most relevant to `title`.
 * Splits the PDF into ~1000-char chunks, scores each by keyword overlap,
 * keeps the top-scoring contiguous window up to MAX_CONTEXT_CHARS.
 */
function relevantSlice(fullText, title) {
  if (fullText.length <= MAX_CONTEXT_CHARS) return fullText;
  const keywords = title.toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2);
  const CHUNK = 1000;
  const scores = [];
  for (let i = 0; i < fullText.length; i += CHUNK) {
    const chunk = fullText.slice(i, i + CHUNK).toLowerCase();
    let score = 0;
    for (const k of keywords) {
      const occ = chunk.split(k).length - 1;
      score += occ;
    }
    scores.push({ offset: i, score });
  }
  scores.sort((a, b) => b.score - a.score);
  const center = scores[0]?.offset ?? 0;
  const start = Math.max(0, center - Math.floor(MAX_CONTEXT_CHARS / 2));
  return fullText.slice(start, start + MAX_CONTEXT_CHARS);
}

async function callClaude(apiKey, topicTitle, contextText) {
  const system = `You author concise, accurate EMS drill flashcards with high-quality multiple-choice distractors.

Return a JSON array only. No markdown fencing. No preamble. Each item:
{ "q": "...", "a": "...", "distractors": ["d1", "d2", ..., "d${DISTRACTORS_PER_CARD}"] }

Rules:
- Questions ≤20 words.
- Answers ≤40 words, specific and actionable (actual doses, numbers, criteria).
- No hedging phrases like "consult your protocol." Only facts supported by the provided source text or common EMS practice.
- Generate ${DISTRACTORS_PER_CARD} distractors per card. Each distractor must:
  * Be definitively WRONG for THIS specific question.
  * Match the structural shape of the correct answer (dose → dose, criterion → criterion, number → number).
  * Be medically plausible to a student — no obvious gags or wrong-topic answers.
  * Differ from the correct answer in exactly one key fact (dose magnitude, route, threshold, etc.).
  * Be unique within the list (no duplicates).
- No distractor may be a restatement of the correct answer.`;

  const user = `Generate ${CARDS_PER_TOPIC} distinct drill flashcards for the EMS topic: "${topicTitle}". Ground every answer in this source. Each card must include exactly ${DISTRACTORS_PER_CARD} distractors.\n\n${contextText}`;

  const res = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 8000,
      system,
      messages: [{ role: 'user', content: user }],
    }),
  });
  if (!res.ok) {
    throw new Error(`Anthropic API ${res.status}: ${await res.text()}`);
  }
  const data = await res.json();
  const text = data.content?.[0]?.text ?? '';
  const match = text.match(/\[[\s\S]*\]/);
  if (!match) throw new Error(`No JSON array found in response:\n${text.slice(0, 300)}`);
  return JSON.parse(match[0]);
}

/**
 * Backfill mode: ask Claude to produce distractors for cards that already have q/a.
 * Preserves existing content; only fills missing `distractors` arrays.
 */
async function callClaudeForDistractors(apiKey, topicTitle, cards) {
  const payload = cards.map((c, i) => ({ i, q: c.q, a: c.a }));
  const system = `You generate high-quality multiple-choice distractors for EMS flashcards.

Return JSON only. No markdown. Format:
[{ "i": 0, "distractors": ["d1", "d2", ..., "d${DISTRACTORS_PER_CARD}"] }, ...]

Rules per distractor:
- Definitively WRONG for that card's question.
- Matches the structural shape of the correct answer (dose → dose, criterion → criterion, number → number).
- Medically plausible to a student. No gags. No wrong-topic answers.
- Differs from the correct answer by one key fact.
- Unique within the list.
- Exactly ${DISTRACTORS_PER_CARD} per card.

Preserve the "i" index exactly as provided.`;

  const user = `EMS topic: "${topicTitle}". Generate ${DISTRACTORS_PER_CARD} distractors for each of these cards:\n\n${JSON.stringify(payload, null, 2)}`;

  const res = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 8000,
      system,
      messages: [{ role: 'user', content: user }],
    }),
  });
  if (!res.ok) {
    throw new Error(`Anthropic API ${res.status}: ${await res.text()}`);
  }
  const data = await res.json();
  const text = data.content?.[0]?.text ?? '';
  const match = text.match(/\[[\s\S]*\]/);
  if (!match) throw new Error(`No JSON array found in response:\n${text.slice(0, 300)}`);
  return JSON.parse(match[0]);
}

async function main() {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.error('ANTHROPIC_API_KEY not set. Export it and re-run.');
    process.exit(1);
  }

  const args = process.argv.slice(2);
  const distractorsOnly = args.includes('--distractors-only');
  const targetId = args.find((a) => !a.startsWith('--'));

  const targets = targetId
    ? TOPICS.filter(([id]) => id === targetId)
    : TOPICS;

  if (targets.length === 0) {
    console.error(`No topics match: ${targetId}`);
    process.exit(1);
  }

  const current = existsSync(CARDS_FILE)
    ? JSON.parse(await readFile(CARDS_FILE, 'utf8'))
    : {};
  const meta = current._meta ?? {
    note: 'Seed flashcards generated from protocol PDFs.',
  };

  if (distractorsOnly) {
    await runDistractorsOnly({ apiKey, targets, current });
  } else {
    await runFullGeneration({ apiKey, targets, current });
  }

  current._meta = {
    ...meta,
    lastGenerated: new Date().toISOString(),
    lastMode: distractorsOnly ? 'distractors-only' : 'full',
    model: MODEL,
  };

  await writeFile(CARDS_FILE, JSON.stringify(current, null, 2) + '\n');
  console.log(`\nWrote ${CARDS_FILE}`);
}

async function runFullGeneration({ apiKey, targets, current }) {
  const pdfCache = new Map();
  for (const [topicId, topicTitle] of targets) {
    const pdfPath = pdfFor(topicId);
    if (!existsSync(pdfPath)) {
      console.warn(`⚠ ${topicId}: PDF missing (${pdfPath}) — skipping`);
      continue;
    }
    let text = pdfCache.get(pdfPath);
    if (!text) {
      process.stdout.write(`extracting ${path.basename(pdfPath)}… `);
      text = await extractText(pdfPath);
      pdfCache.set(pdfPath, text);
      console.log(`${text.length} chars`);
    }
    const slice = relevantSlice(text, topicTitle);
    process.stdout.write(`→ ${topicId} `);
    try {
      const cards = await callClaude(apiKey, topicTitle, slice);
      if (!Array.isArray(cards) || cards.length === 0) {
        console.warn('no cards returned');
        continue;
      }
      // Defensive: trim distractors to DISTRACTORS_PER_CARD if model overshoots.
      for (const c of cards) {
        if (Array.isArray(c.distractors)) {
          c.distractors = c.distractors.slice(0, DISTRACTORS_PER_CARD);
        }
      }
      current[topicId] = cards;
      const dCount = cards.filter((c) => Array.isArray(c.distractors) && c.distractors.length >= 3).length;
      console.log(`${cards.length} cards (${dCount} with distractors)`);
    } catch (err) {
      console.error(`failed: ${err.message}`);
    }
    await new Promise((r) => setTimeout(r, 400));
  }
}

async function runDistractorsOnly({ apiKey, targets, current }) {
  for (const [topicId, topicTitle] of targets) {
    const cards = current[topicId];
    if (!Array.isArray(cards) || cards.length === 0) {
      console.warn(`⚠ ${topicId}: no existing cards — skipping (run full generation first)`);
      continue;
    }
    const missingIdx = cards
      .map((c, i) => (!Array.isArray(c.distractors) || c.distractors.length < 3 ? i : -1))
      .filter((i) => i >= 0);
    if (missingIdx.length === 0) {
      console.log(`✓ ${topicId}: all ${cards.length} cards already have distractors`);
      continue;
    }

    process.stdout.write(`→ ${topicId} (${missingIdx.length}/${cards.length} missing) `);
    try {
      const subset = missingIdx.map((i) => cards[i]);
      const result = await callClaudeForDistractors(apiKey, topicTitle, subset);
      if (!Array.isArray(result)) {
        console.warn('bad response shape');
        continue;
      }
      let filled = 0;
      for (const entry of result) {
        if (typeof entry?.i !== 'number') continue;
        const originalIdx = missingIdx[entry.i];
        if (originalIdx === undefined) continue;
        if (Array.isArray(entry.distractors) && entry.distractors.length > 0) {
          cards[originalIdx].distractors = entry.distractors.slice(0, DISTRACTORS_PER_CARD);
          filled++;
        }
      }
      console.log(`filled ${filled}`);
    } catch (err) {
      console.error(`failed: ${err.message}`);
    }
    await new Promise((r) => setTimeout(r, 400));
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
