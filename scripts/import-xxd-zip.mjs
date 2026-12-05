#!/usr/bin/env node
/**
 * Batch Parser & Importer for vip.xiaoxiaodong.ai Downloaded Style ZIPs
 *
 * Usage:
 *   node scripts/import-xxd-zip.mjs --dir <downloadsDir> --out-bundle <dir>
 *   node scripts/import-xxd-zip.mjs --dir <downloadsDir> --db <xxdDbPath> --media-dir <dir>
 *   node scripts/import-xxd-zip.mjs --dir <downloadsDir> --out-bundle <dir> --db <xxdDbPath> --media-dir <dir>
 *
 * Features:
 *   - Detects ZIP files by 4-byte magic (50 4B 03 04), handling extensionless Chrome downloads (zip, zip_1, zip (1))
 *   - Unzips via fflate (from packages/ui)
 *   - Strips zero-width watermark/invisible chars from prompts.md before parsing
 *   - Produces deterministic IDs and safe ASCII media filenames (100% idempotent)
 *   - Emits a bundle compatible with scripts/import-xxd-bundle.mjs and/or imports directly into SQLite xxd-library.db
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { scrubPromptRecord } from './lib/scrub-brand.mjs';

const MAX_MEDIA_BYTES = 5 * 1024 * 1024;
const MAX_SAMPLES_PER_STYLE = 4;
const SAFE_MEDIA_FILENAME_RE = /^[a-zA-Z0-9._-]{3,140}\.(webp|png|jpg|jpeg|gif)$/i;
const IMAGE_EXT_RE = /\.(webp|png|jpe?g|gif)$/i;
const ZERO_WIDTH_RE = /[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g;
const VALID_ASPECT_RATIOS = new Set(['portrait', 'landscape', 'square']);
const MIME_TO_EXT = Object.freeze({
  'image/webp': 'webp',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
});

// ---------------------------------------------------------------------------
// CLI argument parsing
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const args = {
    dirs: [],
    outBundle: '',
    db: '',
    mediaDir: '',
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--help' || token === '-h') {
      args.help = true;
    } else if (token === '--dir' || token === '-d') {
      const val = argv[++i];
      if (!val) throw new Error('Missing value for --dir');
      args.dirs.push(path.resolve(val));
    } else if (token.startsWith('--dir=')) {
      args.dirs.push(path.resolve(token.slice('--dir='.length)));
    } else if (token === '--out-bundle' || token === '-o') {
      const val = argv[++i];
      if (!val) throw new Error('Missing value for --out-bundle');
      args.outBundle = path.resolve(val);
    } else if (token.startsWith('--out-bundle=')) {
      args.outBundle = path.resolve(token.slice('--out-bundle='.length));
    } else if (token === '--db') {
      const val = argv[++i];
      if (!val) throw new Error('Missing value for --db');
      args.db = path.resolve(val);
    } else if (token.startsWith('--db=')) {
      args.db = path.resolve(token.slice('--db='.length));
    } else if (token === '--media-dir' || token === '--media') {
      const val = argv[++i];
      if (!val) throw new Error(`Missing value for ${token}`);
      args.mediaDir = path.resolve(val);
    } else if (token.startsWith('--media-dir=')) {
      args.mediaDir = path.resolve(token.slice('--media-dir='.length));
    } else {
      throw new Error(`Unknown option: ${token}`);
    }
  }

  return args;
}

function printHelp() {
  console.log(`Usage: node scripts/import-xxd-zip.mjs --dir <downloadsDir> [output options]

Options:
  --dir <dir>          Directory containing downloaded style ZIP files (may be passed multiple times)
  --out-bundle <dir>   Write compatible bundle (<dir>/prompts.json, skills.json, media/*)
  --db <path>          Import directly into SQLite xxd-library.db (requires --media-dir)
  --media-dir <dir>    Media directory paired with --db
  --help, -h           Show this help
`);
}

// ---------------------------------------------------------------------------
// Pure helpers & boundary validators
// ---------------------------------------------------------------------------

export function stripZeroWidth(text) {
  return String(text ?? '').replace(ZERO_WIDTH_RE, '');
}

export function isSafeMediaFilename(filename) {
  if (typeof filename !== 'string') return false;
  if (
    filename.includes('..') ||
    filename.includes('/') ||
    filename.includes('\\') ||
    filename.includes('\0')
  ) {
    return false;
  }
  return SAFE_MEDIA_FILENAME_RE.test(filename);
}

export function detectImageMimeByMagic(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  const head6 = buf.subarray(0, 6).toString('ascii');
  if (head6 === 'GIF87a' || head6 === 'GIF89a') {
    return 'image/gif';
  }
  return null;
}

export function isZipFileByMagic(filePath) {
  let fd;
  try {
    fd = fs.openSync(filePath, 'r');
    const header = Buffer.alloc(4);
    const bytesRead = fs.readSync(fd, header, 0, 4, 0);
    return (
      bytesRead === 4 &&
      header[0] === 0x50 &&
      header[1] === 0x4b &&
      header[2] === 0x03 &&
      header[3] === 0x04
    );
  } catch {
    return false;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

function dedupeStrings(list) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const s = stripZeroWidth(item).trim();
    if (!s || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
  }
  return out;
}

function detectAspectRatioFromText(primaryText, fallbackText = '') {
  const check = (text) => {
    const s = String(text || '');
    if (/(?:横版|横屏|landscape|16\s*[:：/x×]\s*9|3\s*[:：/x×]\s*2|4\s*[:：/x×]\s*3)/i.test(s)) {
      return 'landscape';
    }
    if (/(?:正方形|方形构图|square|1\s*[:：/x×]\s*1)/i.test(s)) {
      return 'square';
    }
    if (/(?:竖版|竖屏|portrait|9\s*[:：/x×]\s*16|3\s*[:：/x×]\s*4|2\s*[:：/x×]\s*3|4\s*[:：/x×]\s*5)/i.test(s)) {
      return 'portrait';
    }
    return '';
  };
  return check(primaryText) || check(fallbackText) || 'portrait';
}

function cleanVariantName(rawName) {
  let s = stripZeroWidth(rawName).trim();
  s = s.replace(/^\d+[\.、)\s]+/, '').trim();
  s = s.replace(/^变种[-_\s]*\d+[-_\s]+/, '').trim();
  return s;
}

function deriveSampleLabel(entryPath, index) {
  const base = path.posix.basename(entryPath).replace(IMAGE_EXT_RE, '');
  let cleaned = stripZeroWidth(base).trim();
  cleaned = cleaned.replace(/^\d+[-_\s]+/, '').trim();
  cleaned = cleaned.replace(/^变种[-_\s]*\d+[-_\s]+/, '').trim();
  return cleaned || `效果示例 ${index + 1}`;
}

function extractFirstFencedBlock(sectionText) {
  const match = String(sectionText || '').match(/```[^\n]*\n([\s\S]*?)\n```/);
  if (!match) return '';
  return match[1].trim();
}

export function parsePromptsMarkdown(rawMarkdown, fallbackTitle = '') {
  const cleanedMd = stripZeroWidth(rawMarkdown).replace(/\r\n?/g, '\n');

  const h1Match = cleanedMd.match(/^#\s+(.+)$/m);
  const title = stripZeroWidth(h1Match?.[1] || fallbackTitle || '').trim();
  if (!title) {
    throw new Error('Missing # <title> heading in prompts.md');
  }

  const catMatch = cleanedMd.match(/^分类\s*[：:]\s*(.+)$/m);
  const category = stripZeroWidth(catMatch?.[1] || '').trim() || '精选风格';

  // Extract ## 原始提示词 section fenced block; fall back to first fenced block in file
  let promptText = '';
  const origHeaderMatch = cleanedMd.match(/^##\s+原始提示词\s*$/m);
  if (origHeaderMatch && origHeaderMatch.index !== undefined) {
    const afterHeader = cleanedMd.slice(origHeaderMatch.index + origHeaderMatch[0].length);
    const nextH2Idx = afterHeader.search(/\n##\s+/);
    const origSection = nextH2Idx >= 0 ? afterHeader.slice(0, nextH2Idx) : afterHeader;
    promptText = extractFirstFencedBlock(origSection);
  }
  if (!promptText) {
    promptText = extractFirstFencedBlock(cleanedMd);
  }
  promptText = stripZeroWidth(promptText).trim();
  if (!promptText) {
    throw new Error(`No fenced prompt block found in prompts.md for "${title}"`);
  }

  const variantTags = [];
  for (const m of cleanedMd.matchAll(/^###\s+(.+)$/gm)) {
    const tag = cleanVariantName(m[1]);
    if (tag) variantTags.push(tag);
  }

  const tags = dedupeStrings([category, '站内精选', ...variantTags]).slice(0, 12);
  const aspectRatio = detectAspectRatioFromText(promptText, cleanedMd);

  const fullHash = crypto
    .createHash('sha256')
    .update(`${title}\n${promptText.slice(0, 160)}`, 'utf8')
    .digest('hex');

  return {
    id: `xxd-vip-${fullHash.slice(0, 16)}`,
    hash12: fullHash.slice(0, 12),
    title,
    category,
    tags,
    promptText,
    aspectRatio,
  };
}

// ---------------------------------------------------------------------------
// ZIP extraction & atomic file persistence
// ---------------------------------------------------------------------------

function loadUnzipSync() {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(scriptDir, '..');
  const uiPkgPath = path.join(repoRoot, 'packages/ui/package.json');
  const req = createRequire(uiPkgPath);
  const fflate = req('fflate');
  if (typeof fflate?.unzipSync !== 'function') {
    throw new Error(`fflate.unzipSync not available via ${uiPkgPath}`);
  }
  return fflate.unzipSync;
}

function normalizeZipPath(entryName) {
  return String(entryName || '').replace(/\\/g, '/').replace(/^\.\//, '');
}

function isIgnoredZipEntry(normPath) {
  if (!normPath || normPath.endsWith('/')) return true;
  if (normPath.startsWith('__MACOSX/') || normPath.includes('/__MACOSX/')) return true;
  const base = path.posix.basename(normPath);
  if (base.startsWith('._')) return true;
  return false;
}

export function extractStyleFromZipBuffer(zipBuffer, sourceName, unzipSync) {
  const rawEntries = unzipSync(new Uint8Array(zipBuffer));
  const entries = [];

  for (const [rawKey, bytes] of Object.entries(rawEntries)) {
    const normPath = normalizeZipPath(rawKey);
    if (isIgnoredZipEntry(normPath)) continue;
    entries.push({ path: normPath, bytes });
  }

  // Locate prompts.md (prefer shallowest prompts.md, fallback to any .md)
  const mdEntries = entries
    .filter((e) => /\.md$/i.test(e.path))
    .sort((a, b) => {
      const aPrompt = path.posix.basename(a.path).toLowerCase() === 'prompts.md' ? 0 : 1;
      const bPrompt = path.posix.basename(b.path).toLowerCase() === 'prompts.md' ? 0 : 1;
      if (aPrompt !== bPrompt) return aPrompt - bPrompt;
      return a.path.split('/').length - b.path.split('/').length || a.path.localeCompare(b.path);
    });

  if (mdEntries.length === 0) {
    throw new Error(`No prompts.md found inside ZIP "${sourceName}"`);
  }

  const mdText = Buffer.from(mdEntries[0].bytes).toString('utf8');
  const genericZipName = /^zip(?:[\s_(-]*\d+[)]*)?(?:\.zip)?$/i.test(sourceName);
  const fallbackTitle = genericZipName ? '' : sourceName.replace(/\.zip$/i, '');
  const parsed = parsePromptsMarkdown(mdText, fallbackTitle);

  // Collect image entries: samples/ first, then any other image anywhere in ZIP
  const imageEntries = entries
    .filter((e) => IMAGE_EXT_RE.test(e.path))
    .sort((a, b) => {
      const aInSamples = /(?:^|\/)samples\//i.test(a.path) ? 0 : 1;
      const bInSamples = /(?:^|\/)samples\//i.test(b.path) ? 0 : 1;
      if (aInSamples !== bInSamples) return aInSamples - bInSamples;
      return a.path.localeCompare(b.path, 'zh-CN', { numeric: true });
    });

  const mediaRefs = [];
  const mediaBuffers = [];

  for (const img of imageEntries) {
    if (mediaRefs.length >= MAX_SAMPLES_PER_STYLE) break;
    const buf = Buffer.from(img.bytes);
    if (buf.length < 12 || buf.length > MAX_MEDIA_BYTES) {
      console.warn(`[import-xxd-zip] Skipping invalid-size image "${img.path}" in ${sourceName} (${buf.length} bytes)`);
      continue;
    }
    const detectedMime = detectImageMimeByMagic(buf);
    const ext = detectedMime ? MIME_TO_EXT[detectedMime] : null;
    if (!ext) {
      console.warn(`[import-xxd-zip] Skipping image failing magic check "${img.path}" in ${sourceName}`);
      continue;
    }

    const idx = mediaRefs.length;
    const filename = `vip-${parsed.hash12}-${String(idx + 1).padStart(2, '0')}.${ext}`;
    if (!isSafeMediaFilename(filename)) {
      throw new Error(`Generated unsafe media filename: ${filename}`);
    }
    mediaRefs.push({
      filename,
      label: deriveSampleLabel(img.path, idx),
    });
    mediaBuffers.push({ filename, buffer: buf });
  }

  const prompt = scrubPromptRecord({
    id: parsed.id,
    title: parsed.title,
    category: parsed.category,
    tags: parsed.tags,
    promptText: parsed.promptText,
    aspectRatio: parsed.aspectRatio,
    favoriteCount: 0,
    ratingLabel: '站内精选',
    media: mediaRefs,
    sourceUrl: '',
    sourceSkillSlug: '',
    sortScore: 2500,
  });

  return { prompt, mediaBuffers, sourceName };
}

function writeFileAtomicSync(targetPath, data) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmpPath = `${targetPath}.tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
  try {
    fs.writeFileSync(tmpPath, data);
    fs.renameSync(tmpPath, targetPath);
  } catch (err) {
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

function persistMediaBufferIfChanged(targetPath, buffer) {
  if (fs.existsSync(targetPath)) {
    try {
      const existing = fs.readFileSync(targetPath);
      if (existing.length === buffer.length && existing.equals(buffer)) {
        return 'unchanged';
      }
    } catch {
      // overwrite cleanly if unreadable
    }
  }
  writeFileAtomicSync(targetPath, buffer);
  return 'written';
}

function writeMediaFiles(mediaDir, mediaBuffers) {
  fs.mkdirSync(mediaDir, { recursive: true });
  let written = 0;
  let unchanged = 0;
  const rootDir = path.resolve(mediaDir);

  for (const { filename, buffer } of mediaBuffers) {
    if (!isSafeMediaFilename(filename)) {
      throw new Error(`Unsafe media filename refused: ${filename}`);
    }
    const targetPath = path.resolve(rootDir, filename);
    if (!targetPath.startsWith(rootDir + path.sep)) {
      throw new Error(`Path traversal refused: ${filename}`);
    }
    const status = persistMediaBufferIfChanged(targetPath, buffer);
    if (status === 'written') written++;
    else unchanged++;
  }
  return { written, unchanged };
}

// ---------------------------------------------------------------------------
// Database loader (prefers packages/user-sync-api/src/xxd-db.js, standalone fallback)
// ---------------------------------------------------------------------------

function openStandaloneXxdDatabase(xxdDbPath) {
  fs.mkdirSync(path.dirname(xxdDbPath), { recursive: true });
  const db = new DatabaseSync(xxdDbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS xxd_skills (
      slug TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL DEFAULT '',
      stars INTEGER NOT NULL DEFAULT 0,
      install_cmd TEXT NOT NULL DEFAULT '',
      github_url TEXT NOT NULL DEFAULT '',
      skill_md_url TEXT NOT NULL DEFAULT '',
      skill_md TEXT NOT NULL DEFAULT '',
      keywords_json TEXT NOT NULL DEFAULT '[]',
      media_json TEXT NOT NULL DEFAULT '[]',
      source_url TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      imported_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS xxd_prompts (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT '',
      tags_json TEXT NOT NULL DEFAULT '[]',
      prompt_text TEXT NOT NULL,
      prompt_length INTEGER NOT NULL DEFAULT 0,
      aspect_ratio TEXT NOT NULL DEFAULT '',
      colors_json TEXT NOT NULL DEFAULT '[]',
      favorite_count INTEGER NOT NULL DEFAULT 0,
      rating_label TEXT NOT NULL DEFAULT '',
      media_json TEXT NOT NULL DEFAULT '[]',
      source_url TEXT NOT NULL DEFAULT '',
      source_skill_slug TEXT NOT NULL DEFAULT '',
      sort_score INTEGER NOT NULL DEFAULT 0,
      imported_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_xxd_prompts_cat_score
      ON xxd_prompts(category, sort_score DESC, id);
    CREATE INDEX IF NOT EXISTS idx_xxd_prompts_fav
      ON xxd_prompts(favorite_count DESC, id);
    CREATE INDEX IF NOT EXISTS idx_xxd_prompts_imported
      ON xxd_prompts(imported_at DESC, id);
  `);

  const stmtUpsertPrompt = db.prepare(`
    INSERT INTO xxd_prompts (
      id, title, category, tags_json, prompt_text, prompt_length,
      aspect_ratio, colors_json, favorite_count, rating_label,
      media_json, source_url, source_skill_slug, sort_score,
      imported_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      category = excluded.category,
      tags_json = excluded.tags_json,
      prompt_text = excluded.prompt_text,
      prompt_length = excluded.prompt_length,
      aspect_ratio = excluded.aspect_ratio,
      colors_json = excluded.colors_json,
      favorite_count = excluded.favorite_count,
      rating_label = excluded.rating_label,
      media_json = excluded.media_json,
      source_url = excluded.source_url,
      source_skill_slug = excluded.source_skill_slug,
      sort_score = excluded.sort_score,
      updated_at = excluded.updated_at
  `);
  const stmtCountSkills = db.prepare('SELECT COUNT(*) AS count FROM xxd_skills');
  const stmtCountPrompts = db.prepare('SELECT COUNT(*) AS count FROM xxd_prompts');

  return {
    upsertBatch({ prompts = [] } = {}, now = Date.now()) {
      if (prompts.length === 0) return { skillsUpserted: 0, promptsUpserted: 0 };
      db.exec('BEGIN IMMEDIATE');
      try {
        for (const p of prompts) {
          const ratio = VALID_ASPECT_RATIOS.has(p.aspectRatio) ? p.aspectRatio : '';
          stmtUpsertPrompt.run(
            p.id,
            p.title,
            p.category || '',
            JSON.stringify(p.tags || []),
            p.promptText,
            p.promptText.length,
            ratio,
            JSON.stringify(p.colors || []),
            Math.max(0, Number(p.favoriteCount || 0)),
            p.ratingLabel || '',
            JSON.stringify(p.media || []),
            p.sourceUrl || '',
            p.sourceSkillSlug || '',
            Math.trunc(Number(p.sortScore || 0)),
            now,
            now,
          );
        }
        db.exec('COMMIT');
        return { skillsUpserted: 0, promptsUpserted: prompts.length };
      } catch (err) {
        try {
          db.exec('ROLLBACK');
        } catch {
          // ignore rollback error
        }
        throw err;
      }
    },
    getStats() {
      return {
        skillCount: Number(stmtCountSkills.get()?.count || 0),
        promptCount: Number(stmtCountPrompts.get()?.count || 0),
      };
    },
    close() {
      db.close();
    },
  };
}

async function loadXxdDatabaseOpener() {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(scriptDir, '../packages/user-sync-api/src/xxd-db.js'),
    path.resolve(scriptDir, '../user-sync-api/src/xxd-db.js'),
    '/app/user-sync-api/src/xxd-db.js',
  ];

  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue;
    try {
      const mod = await import(pathToFileURL(candidate).href);
      if (typeof mod.openXxdDatabase === 'function') {
        return { openXxdDatabase: mod.openXxdDatabase, source: candidate };
      }
    } catch {
      // fall through
    }
  }
  return { openXxdDatabase: openStandaloneXxdDatabase, source: 'standalone' };
}

// ---------------------------------------------------------------------------
// Directory scan & CLI entry
// ---------------------------------------------------------------------------

function collectZipFiles(dirs) {
  const zipPaths = [];
  let nonZipSkipped = 0;

  for (const dir of dirs) {
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
      throw new Error(`Input directory not found: ${dir}`);
    }
    const entries = fs
      .readdirSync(dir, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));

    for (const entry of entries) {
      if (!entry.isFile()) continue;
      if (entry.name.endsWith('.tmp') || entry.name.endsWith('.crdownload')) {
        nonZipSkipped++;
        continue;
      }
      const fullPath = path.join(dir, entry.name);
      if (isZipFileByMagic(fullPath)) {
        zipPaths.push(fullPath);
      } else {
        nonZipSkipped++;
      }
    }
  }

  return { zipPaths, nonZipSkipped };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }
  if (args.dirs.length === 0) {
    printHelp();
    throw new Error('Must provide at least one --dir <downloadsDir>');
  }
  if (!args.outBundle && !args.db) {
    printHelp();
    throw new Error('Must provide --out-bundle <dir> and/or --db <path> --media-dir <dir>');
  }
  if ((args.db && !args.mediaDir) || (!args.db && args.mediaDir)) {
    throw new Error('--db and --media-dir must be provided together');
  }

  const unzipSync = loadUnzipSync();
  const { zipPaths, nonZipSkipped } = collectZipFiles(args.dirs);
  console.log(`[import-xxd-zip] Found ${zipPaths.length} ZIP file(s) (${nonZipSkipped} non-ZIP file(s) ignored)`);

  const byId = new Map();
  const errors = [];

  for (const zipPath of zipPaths) {
    const sourceName = path.basename(zipPath);
    try {
      const buf = fs.readFileSync(zipPath);
      const extracted = extractStyleFromZipBuffer(buf, sourceName, unzipSync);
      const existing = byId.get(extracted.prompt.id);
      if (!existing || extracted.mediaBuffers.length > existing.mediaBuffers.length) {
        byId.set(extracted.prompt.id, extracted);
      }
    } catch (err) {
      console.warn(`[import-xxd-zip] Failed to process "${sourceName}": ${err.message}`);
      errors.push({ file: sourceName, error: err.message });
    }
  }

  const items = [...byId.values()];
  const prompts = items.map((it) => it.prompt);
  const allMediaBuffers = items.flatMap((it) => it.mediaBuffers);

  const report = {
    zipsScanned: zipPaths.length,
    nonZipSkipped,
    stylesExtracted: prompts.length,
    mediaExtracted: allMediaBuffers.length,
    errors: errors.length,
  };

  if (args.outBundle) {
    fs.mkdirSync(args.outBundle, { recursive: true });
    const bundleMediaDir = path.join(args.outBundle, 'media');
    const mediaStats = writeMediaFiles(bundleMediaDir, allMediaBuffers);
    writeFileAtomicSync(path.join(args.outBundle, 'prompts.json'), `${JSON.stringify(prompts, null, 2)}\n`);
    writeFileAtomicSync(path.join(args.outBundle, 'skills.json'), '[]\n');
    writeFileAtomicSync(
      path.join(args.outBundle, 'summary.json'),
      `${JSON.stringify({
        format: 'goprmpt-vault-bundle-v1',
        generatedAt: new Date().toISOString(),
        counts: {
          ...report,
          mediaWritten: mediaStats.written,
          mediaUnchanged: mediaStats.unchanged,
        },
        errors,
      }, null, 2)}\n`,
    );
    report.bundleDir = args.outBundle;
    report.bundleMedia = mediaStats;
    console.log(`[import-xxd-zip] Wrote bundle to ${args.outBundle} (${prompts.length} prompts, ${allMediaBuffers.length} media)`);
  }

  if (args.db) {
    const { openXxdDatabase, source } = await loadXxdDatabaseOpener();
    const mediaStats = writeMediaFiles(args.mediaDir, allMediaBuffers);
    const xxdDb = openXxdDatabase(args.db);
    try {
      const { promptsUpserted } = xxdDb.upsertBatch({ skills: [], prompts });
      const stats = xxdDb.getStats();
      report.db = {
        path: args.db,
        driver: source === 'standalone' ? 'standalone' : path.basename(source),
        promptsUpserted,
        mediaWritten: mediaStats.written,
        mediaUnchanged: mediaStats.unchanged,
        dbPromptTotal: stats.promptCount,
        dbSkillTotal: stats.skillCount,
      };
      console.log(`[import-xxd-zip] Imported ${promptsUpserted} prompt(s) into ${args.db}`);
    } finally {
      xxdDb.close();
    }
  }

  console.log('[import-xxd-zip] Done:', JSON.stringify(report, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('[import-xxd-zip] Fatal error:', err?.message || err);
    process.exit(1);
  });
}
