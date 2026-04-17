/**
 * OTA protocol updates.
 *
 * Washington County publishes protocol PDFs on a public URL. We ship with
 * bundled copies (date-stamped at build time) and periodically refresh them
 * into the app's documentDirectory. The PDF viewer prefers the refreshed copy.
 *
 * Design:
 *   - No server of our own. We HEAD the county's URLs and compare ETag/Last-Modified.
 *   - Updates happen on-demand (Settings → Check now) and opportunistically on
 *     app launch (once per 24h, non-blocking).
 *   - If the network is down or the URL moves, we silently keep the bundled copy.
 */
import * as FileSystem from 'expo-file-system/legacy';
import { getSetting, setSetting } from './db';
import { categories, type CategoryId } from './topics';

const UA = 'Prep/1.0 (EMS study app)';

const COUNTY_BASE = 'https://www.washingtoncountyor.gov';

const URL_BY_PDF: Record<string, string> = {
  'als-to-bls-handoff-checklist.pdf':         `${COUNTY_BASE}/ems/documents/als-bls-handoff-checklistpdf/download?inline`,
  '2026-ems-consortium-protocols-intro.pdf':  `${COUNTY_BASE}/ems/documents/2026-ems-consortium-protocols-introduction-and-table-contents/download?inline`,
  'scope-of-practice.pdf':                    `${COUNTY_BASE}/ems/documents/scope-practice/download?inline`,
  'treatment.pdf':                            `${COUNTY_BASE}/ems/documents/treatment/download?inline`,
  'medications.pdf':                          `${COUNTY_BASE}/ems/documents/medications/download?inline`,
  'procedures.pdf':                           `${COUNTY_BASE}/ems/documents/procedures/download?inline`,
  'operations.pdf':                           `${COUNTY_BASE}/ems/documents/operations/download?inline`,
  'trauma-systems.pdf':                       `${COUNTY_BASE}/ems/documents/trauma-systems/download?inline`,
  'multi-casualty-incidents.pdf':             `${COUNTY_BASE}/ems/documents/multi-casualty-incidents/download?inline`,
};

const LOCAL_DIR = FileSystem.documentDirectory ? `${FileSystem.documentDirectory}protocols/` : null;

export type UpdateResult = {
  checked: number;
  updated: number;
  details: string[];
};

async function ensureDir() {
  if (!LOCAL_DIR) return;
  const info = await FileSystem.getInfoAsync(LOCAL_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(LOCAL_DIR, { intermediates: true });
  }
}

function etagKey(pdfFile: string) {
  return `pdf_etag_${pdfFile}`;
}

/**
 * Returns the URI the viewer should load for `pdfFile`.
 * Falls through this order:
 *   1. Locally-refreshed copy in documentDirectory/protocols/
 *   2. null — caller should fall back to the bundled asset
 */
export async function getLocalPdfUri(pdfFile: string): Promise<string | null> {
  if (!LOCAL_DIR) return null;
  const path = `${LOCAL_DIR}${pdfFile}`;
  const info = await FileSystem.getInfoAsync(path);
  return info.exists ? path : null;
}

export function getLastUpdateCheck(): string | null {
  return getSetting('protocols_last_check');
}

async function checkOne(pdfFile: string, url: string): Promise<{ updated: boolean; message: string }> {
  const head = await fetch(url, { method: 'HEAD', headers: { 'User-Agent': UA } });
  if (!head.ok) {
    return { updated: false, message: `${pdfFile}: HTTP ${head.status}` };
  }
  const etag = head.headers.get('etag') ?? head.headers.get('last-modified') ?? '';
  const stored = getSetting(etagKey(pdfFile));

  const localPath = LOCAL_DIR ? `${LOCAL_DIR}${pdfFile}` : null;
  const hasLocal = localPath ? (await FileSystem.getInfoAsync(localPath)).exists : false;

  if (etag && stored === etag && hasLocal) {
    return { updated: false, message: `${pdfFile}: unchanged` };
  }

  if (!localPath) return { updated: false, message: 'documentDirectory unavailable' };

  const download = await FileSystem.downloadAsync(url, localPath, {
    headers: { 'User-Agent': UA },
  });
  if (download.status >= 200 && download.status < 300) {
    if (etag) setSetting(etagKey(pdfFile), etag);
    return { updated: true, message: `${pdfFile}: updated` };
  }
  return { updated: false, message: `${pdfFile}: download HTTP ${download.status}` };
}

export async function checkProtocolUpdates(): Promise<UpdateResult> {
  await ensureDir();
  const files = Object.keys(URL_BY_PDF);
  const results: Array<{ updated: boolean; message: string }> = [];
  for (const file of files) {
    try {
      results.push(await checkOne(file, URL_BY_PDF[file]));
    } catch (e: any) {
      results.push({ updated: false, message: `${file}: ${e?.message ?? 'error'}` });
    }
  }
  setSetting('protocols_last_check', new Date().toISOString().slice(0, 10));
  return {
    checked: files.length,
    updated: results.filter((r) => r.updated).length,
    details: results.filter((r) => r.updated).map((r) => r.message),
  };
}

/**
 * Opportunistic background check. Called from the root layout; silently skips
 * if we checked within the last 24 hours or if offline.
 */
export async function maybeCheckOnLaunch(): Promise<void> {
  const last = getLastUpdateCheck();
  if (last) {
    const elapsedMs = Date.now() - new Date(last).getTime();
    if (elapsedMs < 24 * 60 * 60 * 1000) return;
  }
  try {
    await checkProtocolUpdates();
  } catch {
    // silent — network issues are not user-facing on launch
  }
}

export function urlForCategory(catId: CategoryId): string | null {
  const file = categories[catId].pdfFile;
  return URL_BY_PDF[file] ?? null;
}
