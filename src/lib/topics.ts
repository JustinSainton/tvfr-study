/**
 * Topic manifest — the studyable surface area.
 *
 * Generated initially from the 2026 EMS Consortium Protocols TOC.
 * Grouped by the 9 top-level PDFs (the "categories"), then flattened
 * into individual study topics that match how an EMT actually drills.
 *
 * Page numbers are inside each PDF. `pdfId` links back to the bundled PDF file.
 */

export type CategoryId =
  | 'handoff' | 'intro' | 'scope' | 'treatment' | 'medications'
  | 'procedures' | 'operations' | 'trauma' | 'mci';

export type Topic = {
  id: string;
  title: string;
  category: CategoryId;
  pdfId: CategoryId;
  pdfPage?: number; // best-effort jump-to-page
  keywords?: string[]; // for search + flashcard retrieval
};

export type Category = {
  id: CategoryId;
  title: string;
  blurb: string;
  pdfFile: string;
  symbol: string;   // SF Symbol name
  accent: string;   // subtle per-category tint (hex)
};

// Accent hues picked from the base palette, intentionally *close* to each other
// so categories feel like a family — not a rainbow. Each shifts 10-20° in hue
// and 5-10% in chroma from a warm near-neutral baseline.
export const categories: Record<CategoryId, Category> = {
  handoff:     { id: 'handoff',     title: 'ALS → BLS Handoff',     blurb: 'Transfer-of-care checklist',          pdfFile: 'als-to-bls-handoff-checklist.pdf',       symbol: 'arrow.triangle.2.circlepath', accent: '#8c9a8f' },
  intro:       { id: 'intro',       title: 'Intro & Contents',      blurb: 'Protocol overview, definitions',       pdfFile: '2026-ems-consortium-protocols-intro.pdf', symbol: 'book.closed',                 accent: '#9a8f7a' },
  scope:       { id: 'scope',       title: 'Scope of Practice',     blurb: 'What each level can and cannot do',    pdfFile: 'scope-of-practice.pdf',                   symbol: 'person.text.rectangle',       accent: '#a89074' },
  treatment:   { id: 'treatment',   title: 'Treatment',             blurb: 'Clinical protocols by complaint',      pdfFile: 'treatment.pdf',                           symbol: 'heart.text.square',           accent: '#c06c5e' },
  medications: { id: 'medications', title: 'Medications',           blurb: 'Drug reference, doses, indications',   pdfFile: 'medications.pdf',                         symbol: 'pills',                       accent: '#b58545' },
  procedures:  { id: 'procedures',  title: 'Procedures',            blurb: 'Technical skills and manual steps',    pdfFile: 'procedures.pdf',                          symbol: 'wrench.adjustable',           accent: '#8aa089' },
  operations:  { id: 'operations',  title: 'Operations',            blurb: 'Radio, transport, documentation',      pdfFile: 'operations.pdf',                          symbol: 'antenna.radiowaves.left.and.right', accent: '#7e8fa0' },
  trauma:      { id: 'trauma',      title: 'Trauma Systems',        blurb: 'Triage, trauma center criteria',       pdfFile: 'trauma-systems.pdf',                      symbol: 'bandage',                     accent: '#b55a4a' },
  mci:         { id: 'mci',         title: 'Multi-Casualty',        blurb: 'MCI structure, START triage',          pdfFile: 'multi-casualty-incidents.pdf',            symbol: 'exclamationmark.triangle',    accent: '#c69548' },
};

/**
 * Working topic set.
 * Initial list is a reasonable curated starting point; the `parse-toc.mjs`
 * script can expand/replace this from the actual TOC PDF.
 */
export const topics: Topic[] = [
  // Treatment — clinical presentations (the bulk of drill content)
  { id: 'tx-cardiac-arrest',       title: 'Cardiac Arrest',          category: 'treatment', pdfId: 'treatment' },
  { id: 'tx-chest-pain',           title: 'Chest Pain / ACS',        category: 'treatment', pdfId: 'treatment' },
  { id: 'tx-dysrhythmia',          title: 'Dysrhythmias',            category: 'treatment', pdfId: 'treatment' },
  { id: 'tx-stroke',               title: 'Stroke / CVA',            category: 'treatment', pdfId: 'treatment' },
  { id: 'tx-seizure',              title: 'Seizure',                 category: 'treatment', pdfId: 'treatment' },
  { id: 'tx-altered',              title: 'Altered Mental Status',   category: 'treatment', pdfId: 'treatment' },
  { id: 'tx-syncope',              title: 'Syncope',                 category: 'treatment', pdfId: 'treatment' },
  { id: 'tx-respiratory',          title: 'Respiratory Distress',    category: 'treatment', pdfId: 'treatment' },
  { id: 'tx-anaphylaxis',          title: 'Anaphylaxis',             category: 'treatment', pdfId: 'treatment' },
  { id: 'tx-overdose',             title: 'Overdose / Poisoning',    category: 'treatment', pdfId: 'treatment' },
  { id: 'tx-hypoglycemia',         title: 'Hypoglycemia',            category: 'treatment', pdfId: 'treatment' },
  { id: 'tx-sepsis',               title: 'Sepsis',                  category: 'treatment', pdfId: 'treatment' },
  { id: 'tx-abd-pain',             title: 'Abdominal Pain',          category: 'treatment', pdfId: 'treatment' },
  { id: 'tx-ob-emergency',         title: 'OB Emergency / Delivery', category: 'treatment', pdfId: 'treatment' },
  { id: 'tx-peds-airway',          title: 'Pediatric Airway',        category: 'treatment', pdfId: 'treatment' },
  { id: 'tx-peds-arrest',          title: 'Pediatric Arrest',        category: 'treatment', pdfId: 'treatment' },
  { id: 'tx-burns',                title: 'Burns',                   category: 'treatment', pdfId: 'treatment' },
  { id: 'tx-behavioral',           title: 'Behavioral / Psych',      category: 'treatment', pdfId: 'treatment' },
  { id: 'tx-heatstroke',           title: 'Heat & Cold Emergencies', category: 'treatment', pdfId: 'treatment' },
  { id: 'tx-pain-mgmt',            title: 'Pain Management',         category: 'treatment', pdfId: 'treatment' },

  // Medications — drug cards
  { id: 'med-epinephrine',         title: 'Epinephrine',             category: 'medications', pdfId: 'medications' },
  { id: 'med-amiodarone',          title: 'Amiodarone',              category: 'medications', pdfId: 'medications' },
  { id: 'med-midazolam',           title: 'Midazolam',               category: 'medications', pdfId: 'medications' },
  { id: 'med-fentanyl',            title: 'Fentanyl',                category: 'medications', pdfId: 'medications' },
  { id: 'med-ketamine',            title: 'Ketamine',                category: 'medications', pdfId: 'medications' },
  { id: 'med-naloxone',            title: 'Naloxone',                category: 'medications', pdfId: 'medications' },
  { id: 'med-nitroglycerin',       title: 'Nitroglycerin',           category: 'medications', pdfId: 'medications' },
  { id: 'med-aspirin',             title: 'Aspirin',                 category: 'medications', pdfId: 'medications' },
  { id: 'med-dextrose',            title: 'Dextrose',                category: 'medications', pdfId: 'medications' },
  { id: 'med-adenosine',           title: 'Adenosine',               category: 'medications', pdfId: 'medications' },
  { id: 'med-atropine',            title: 'Atropine',                category: 'medications', pdfId: 'medications' },
  { id: 'med-zofran',              title: 'Ondansetron (Zofran)',    category: 'medications', pdfId: 'medications' },
  { id: 'med-tranexamic',          title: 'Tranexamic Acid',         category: 'medications', pdfId: 'medications' },
  { id: 'med-albuterol',           title: 'Albuterol',               category: 'medications', pdfId: 'medications' },
  { id: 'med-diphenhydramine',     title: 'Diphenhydramine',         category: 'medications', pdfId: 'medications' },

  // Procedures — skills
  { id: 'proc-igel',               title: 'i-gel / Supraglottic',    category: 'procedures', pdfId: 'procedures' },
  { id: 'proc-et',                 title: 'Endotracheal Intubation', category: 'procedures', pdfId: 'procedures' },
  { id: 'proc-needle-d',           title: 'Needle Decompression',    category: 'procedures', pdfId: 'procedures' },
  { id: 'proc-io',                 title: 'IO Access',               category: 'procedures', pdfId: 'procedures' },
  { id: 'proc-12-lead',            title: '12-Lead ECG Acquisition', category: 'procedures', pdfId: 'procedures' },
  { id: 'proc-cpap',               title: 'CPAP',                    category: 'procedures', pdfId: 'procedures' },
  { id: 'proc-defib',              title: 'Defibrillation / Cardioversion', category: 'procedures', pdfId: 'procedures' },
  { id: 'proc-pace',               title: 'Transcutaneous Pacing',   category: 'procedures', pdfId: 'procedures' },
  { id: 'proc-tourniquet',         title: 'Tourniquet Application',  category: 'procedures', pdfId: 'procedures' },
  { id: 'proc-splint',             title: 'Splinting',               category: 'procedures', pdfId: 'procedures' },

  // Trauma
  { id: 'tr-triage',               title: 'Trauma Triage Criteria',  category: 'trauma', pdfId: 'trauma' },
  { id: 'tr-tbi',                  title: 'Traumatic Brain Injury',  category: 'trauma', pdfId: 'trauma' },
  { id: 'tr-spine',                title: 'Spinal Motion Restriction', category: 'trauma', pdfId: 'trauma' },
  { id: 'tr-hemorrhage',           title: 'Hemorrhage Control',      category: 'trauma', pdfId: 'trauma' },
  { id: 'tr-chest',                title: 'Chest Trauma',            category: 'trauma', pdfId: 'trauma' },

  // MCI
  { id: 'mci-start',               title: 'START Triage',            category: 'mci', pdfId: 'mci' },
  { id: 'mci-roles',               title: 'MCI Roles & Command',     category: 'mci', pdfId: 'mci' },
  { id: 'mci-comms',               title: 'MCI Communications',      category: 'mci', pdfId: 'mci' },

  // Operations
  { id: 'op-radio',                title: 'Radio Reports',           category: 'operations', pdfId: 'operations' },
  { id: 'op-refusal',              title: 'Patient Refusal',         category: 'operations', pdfId: 'operations' },
  { id: 'op-documentation',        title: 'Documentation Standards', category: 'operations', pdfId: 'operations' },
  { id: 'op-transport',            title: 'Transport Destination Choice', category: 'operations', pdfId: 'operations' },

  // Scope of Practice
  { id: 'sp-bls',                  title: 'BLS Scope',               category: 'scope', pdfId: 'scope' },
  { id: 'sp-ils',                  title: 'ILS Scope',               category: 'scope', pdfId: 'scope' },
  { id: 'sp-als',                  title: 'ALS / Paramedic Scope',   category: 'scope', pdfId: 'scope' },

  // Handoff
  { id: 'ho-checklist',            title: 'ALS→BLS Handoff',         category: 'handoff', pdfId: 'handoff' },
];

export function topicById(id: string): Topic | undefined {
  return topics.find((t) => t.id === id);
}

export function topicsByCategory(cat: CategoryId): Topic[] {
  return topics.filter((t) => t.category === cat);
}
