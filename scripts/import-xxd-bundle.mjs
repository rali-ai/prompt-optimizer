#!/usr/bin/env node
/**
 * Direct SQLite + Media Batch Importer CLI for Xiaoxiaodong (XXD) Library
 *
 * Usage:
 *   node scripts/import-xxd-bundle.mjs --bundle <dir> [--db /data/user-sync/xxd-library.db] [--media-dir /data/xxd-media]
 *   node scripts/import-xxd-bundle.mjs --json <file> [--json <file2> ...] [--db ...] [--media-dir ...]
 *
 * Supports:
 *   - Directory bundle produced by scripts/sync-xxd-github.mjs (skills.json, prompts.json, media/)
 *   - Batch JSON chunk(s) produced by scripts/xxd-browser-exporter.js ({ prompts, skills, media })
 *   - Shared schema with packages/user-sync-api/src/xxd-db.js (dynamically imported when available,
 *     with an identical standalone node:sqlite fallback when run standalone on a VPS)
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DEFAULT_DB_PATH = '/data/user-sync/xxd-library.db';
const DEFAULT_MEDIA_DIR = '/data/xxd-media';
const MAX_MEDIA_BYTES = 5 * 1024 * 1024;
const SAFE_MEDIA_FILENAME_RE = /^[a-zA-Z0-9._-]{3,140}\.(webp|png|jpg|jpeg|gif)$/i;
const VALID_ASPECT_RATIOS = new Set(['portrait', 'landscape', 'square']);
const ALLOWED_DECLARED_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);
const BASE64_WHITESPACE_RE = /\s+/g;
const BASE64_CANONICAL_RE = /^[A-Za-z0-9+/]+={0,2}$/;

// ---------------------------------------------------------------------------
// CLI argument parsing
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const args = {
    bundles: [],
    jsonFiles: [],
    db: DEFAULT_DB_PATH,
    mediaDir: DEFAULT_MEDIA_DIR,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--help' || token === '-h') {
      args.help = true;
    } else if (token === '--bundle' || token === '-b') {
      const val = argv[++i];
      if (!val) throw new Error('Missing value for --bundle');
      args.bundles.push(path.resolve(val));
    } else if (token.startsWith('--bundle=')) {
      args.bundles.push(path.resolve(token.slice('--bundle='.length)));
    } else if (token === '--json' || token === '-j') {
      const val = argv[++i];
      if (!val) throw new Error('Missing value for --json');
      args.jsonFiles.push(path.resolve(val));
    } else if (token.startsWith('--json=')) {
      args.jsonFiles.push(path.resolve(token.slice('--json='.length)));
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
  console.log(`Usage: node scripts/import-xxd-bundle.mjs [options]

Options:
  --bundle <dir>       Bundle directory containing skills.json, prompts.json, and optional media/
                       (may be passed multiple times)
  --json <file>        Batch JSON file exported by xxd-browser-exporter.js ({ prompts, skills, media })
                       (may be passed multiple times)
  --db <path>          Path to xxd-library.db (default: ${DEFAULT_DB_PATH})
  --media-dir <dir>    Path to media storage directory (default: ${DEFAULT_MEDIA_DIR})
  --help, -h           Show this help
`);
}

// ---------------------------------------------------------------------------
// Media validation & atomic persistence
// ---------------------------------------------------------------------------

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

function resolveSafeMediaPath(mediaDir, filename) {
  if (!isSafeMediaFilename(filename)) return null;
  const rootDir = path.resolve(mediaDir);
  const resolved = path.resolve(rootDir, filename);
  if (!resolved.startsWith(rootDir + path.sep)) return null;
  return resolved;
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

function writeFileAtomicSync(targetPath, buffer) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmpPath = `${targetPath}.tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
  try {
    fs.writeFileSync(tmpPath, buffer);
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

function decodeBase64MediaEntry(filename, rawValue, mediaDir, label) {
  const targetPath = resolveSafeMediaPath(mediaDir, filename);
  if (!targetPath) {
    throw new Error(`${label}: invalid media filename "${filename}"`);
  }

  let rawBase64 = '';
  if (typeof rawValue === 'string') {
    const trimmed = rawValue.trim();
    if (trimmed.startsWith('data:')) {
      const commaIdx = trimmed.indexOf(',');
      if (commaIdx <= 0 || commaIdx > 128) {
        throw new Error(`${label} (${filename}): invalid dataUrl format`);
      }
      const headerMatch = trimmed.slice(0, commaIdx).match(/^data:([^;,]+);base64$/i);
      if (!headerMatch) {
        throw new Error(`${label} (${filename}): dataUrl must be base64-encoded image`);
      }
      const declaredMime = headerMatch[1].trim().toLowerCase();
      if (!ALLOWED_DECLARED_MIMES.has(declaredMime)) {
        throw new Error(`${label} (${filename}): unsupported MIME "${declaredMime}"`);
      }
      rawBase64 = trimmed.slice(commaIdx + 1);
    } else {
      rawBase64 = trimmed;
    }
  } else {
    throw new Error(`${label} (${filename}): missing dataUrl or base64 string`);
  }

  const compact = rawBase64.replace(BASE64_WHITESPACE_RE, '');
  if (!compact || compact.length % 4 !== 0 || !BASE64_CANONICAL_RE.test(compact)) {
    throw new Error(`${label} (${filename}): invalid base64 payload`);
  }

  const maxBase64Len = Math.ceil(MAX_MEDIA_BYTES / 3) * 4 + 4;
  if (compact.length > maxBase64Len) {
    throw new Error(`${label} (${filename}): exceeds 5 MB limit`);
  }

  const buffer = Buffer.from(compact, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_MEDIA_BYTES) {
    throw new Error(`${label} (${filename}): empty or exceeds 5 MB limit`);
  }

  const detectedMime = detectImageMimeByMagic(buffer);
  if (!detectedMime) {
    throw new Error(`${label} (${filename}): magic byte validation failed (PNG/JPEG/WebP/GIF only)`);
  }

  return { filename, targetPath, buffer };
}

function parseMediaCollection(rawMedia, mediaDir, sourceLabel) {
  const decoded = [];
  if (!rawMedia) return decoded;

  if (Array.isArray(rawMedia)) {
    for (let i = 0; i < rawMedia.length; i++) {
      const entry = rawMedia[i];
      if (!entry || typeof entry !== 'object') {
        throw new Error(`${sourceLabel} media[${i}] must be an object`);
      }
      const filename = typeof entry.filename === 'string' ? entry.filename.trim() : '';
      const rawVal = entry.dataUrl ?? entry.base64 ?? '';
      decoded.push(decodeBase64MediaEntry(filename, rawVal, mediaDir, `${sourceLabel} media[${i}]`));
    }
    return decoded;
  }

  if (typeof rawMedia === 'object') {
    for (const [filename, rawVal] of Object.entries(rawMedia)) {
      decoded.push(decodeBase64MediaEntry(filename.trim(), rawVal, mediaDir, `${sourceLabel} media`));
    }
    return decoded;
  }

  throw new Error(`${sourceLabel}: media must be an array or object map`);
}

// ---------------------------------------------------------------------------
// Database loader (prefers packages/user-sync-api/src/xxd-db.js, standalone fallback)
// ---------------------------------------------------------------------------

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function toTrimmedString(value, fallback = '') {
  if (value === undefined || value === null) return fallback;
  return String(value).trim();
}

function toSafeInt(value, fallback = 0) {
  if (value === undefined || value === null || value === '') return fallback;
  const num = Number(value);
  return Number.isFinite(num) ? Math.trunc(num) : fallback;
}

function normalizeStringArray(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const entry of raw) {
    if (entry === undefined || entry === null) continue;
    const text = String(entry).trim();
    if (!text || seen.has(text)) continue;
    seen.add(text);
    out.push(text);
  }
  return out;
}

function normalizeMediaRefs(raw, label) {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) throw new Error(`${label}.media must be an array`);
  const out = [];
  for (const item of raw) {
    let filename = '';
    let itemLabel = '';
    if (typeof item === 'string') {
      filename = item.trim();
    } else if (isPlainObject(item)) {
      filename = toTrimmedString(item.filename);
      itemLabel = toTrimmedString(item.label);
    } else {
      throw new Error(`${label}.media entry invalid`);
    }
    if (!isSafeMediaFilename(filename)) {
      throw new Error(`${label} has unsafe media filename "${filename}"`);
    }
    out.push({ filename, label: itemLabel });
  }
  return out;
}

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

    CREATE INDEX IF NOT EXISTS idx_xxd_skills_cat_sort
      ON xxd_skills(category, sort_order ASC, stars DESC, slug);

    CREATE INDEX IF NOT EXISTS idx_xxd_prompts_cat_score
      ON xxd_prompts(category, sort_score DESC, id);

    CREATE INDEX IF NOT EXISTS idx_xxd_prompts_fav
      ON xxd_prompts(favorite_count DESC, id);

    CREATE INDEX IF NOT EXISTS idx_xxd_prompts_imported
      ON xxd_prompts(imported_at DESC, id);
  `);

  const stmtUpsertSkill = db.prepare(`
    INSERT INTO xxd_skills (
      slug, title, subtitle, category, summary, stars, install_cmd,
      github_url, skill_md_url, skill_md, keywords_json, media_json,
      source_url, sort_order, imported_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(slug) DO UPDATE SET
      title = excluded.title,
      subtitle = excluded.subtitle,
      category = excluded.category,
      summary = excluded.summary,
      stars = excluded.stars,
      install_cmd = excluded.install_cmd,
      github_url = excluded.github_url,
      skill_md_url = excluded.skill_md_url,
      skill_md = excluded.skill_md,
      keywords_json = excluded.keywords_json,
      media_json = excluded.media_json,
      source_url = excluded.source_url,
      sort_order = excluded.sort_order,
      updated_at = excluded.updated_at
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
  const stmtSkillCategories = db.prepare(`
    SELECT category AS name, COUNT(*) AS count
    FROM xxd_skills
    WHERE category != ''
    GROUP BY category
    ORDER BY count DESC, name ASC
  `);
  const stmtPromptCategories = db.prepare(`
    SELECT category AS name, COUNT(*) AS count
    FROM xxd_prompts
    WHERE category != ''
    GROUP BY category
    ORDER BY count DESC, name ASC
  `);

  return {
    upsertBatch({ skills = [], prompts = [] } = {}, now = Date.now()) {
      const normSkills = skills.map((raw, i) => {
        if (!isPlainObject(raw)) throw new Error(`skills[${i}] must be an object`);
        const slug = toTrimmedString(raw.slug);
        if (!slug || slug.length > 160 || /[/\\\0\s]/.test(slug) || slug.includes('..')) {
          throw new Error(`skills[${i}].slug invalid`);
        }
        const title = toTrimmedString(raw.title);
        if (!title) throw new Error(`skills[${i}] (${slug}) missing title`);
        const rawMd = raw.skillMd !== undefined ? raw.skillMd : raw.skill_md;
        return {
          slug,
          title,
          subtitle: toTrimmedString(raw.subtitle),
          category: toTrimmedString(raw.category),
          summary: toTrimmedString(raw.summary),
          stars: Math.max(0, toSafeInt(raw.stars, 0)),
          installCmd: toTrimmedString(raw.installCmd ?? raw.install_cmd),
          githubUrl: toTrimmedString(raw.githubUrl ?? raw.github_url),
          skillMdUrl: toTrimmedString(raw.skillMdUrl ?? raw.skill_md_url),
          skillMd: rawMd === undefined || rawMd === null ? '' : String(rawMd),
          keywordsJson: JSON.stringify(normalizeStringArray(raw.keywords)),
          mediaJson: JSON.stringify(normalizeMediaRefs(raw.media, `skills[${i}] (${slug})`)),
          sourceUrl: toTrimmedString(raw.sourceUrl ?? raw.source_url),
          sortOrder: toSafeInt(raw.sortOrder ?? raw.sort_order, 0),
        };
      });

      const normPrompts = prompts.map((raw, i) => {
        if (!isPlainObject(raw)) throw new Error(`prompts[${i}] must be an object`);
        const id = toTrimmedString(raw.id);
        if (!id || id.length > 160 || /[/\\\0\s]/.test(id) || id.includes('..')) {
          throw new Error(`prompts[${i}].id invalid`);
        }
        const title = toTrimmedString(raw.title);
        if (!title) throw new Error(`prompts[${i}] (${id}) missing title`);
        const rawText = raw.promptText !== undefined ? raw.promptText : raw.prompt_text;
        const promptText = rawText === undefined || rawText === null ? '' : String(rawText);
        if (!promptText.trim()) throw new Error(`prompts[${i}] (${id}) missing promptText`);
        const ratio = toTrimmedString(raw.aspectRatio ?? raw.aspect_ratio).toLowerCase();
        return {
          id,
          title,
          category: toTrimmedString(raw.category),
          tagsJson: JSON.stringify(normalizeStringArray(raw.tags)),
          promptText,
          promptLength: promptText.length,
          aspectRatio: VALID_ASPECT_RATIOS.has(ratio) ? ratio : '',
          colorsJson: JSON.stringify(normalizeStringArray(raw.colors)),
          favoriteCount: Math.max(0, toSafeInt(raw.favoriteCount ?? raw.favorite_count, 0)),
          ratingLabel: toTrimmedString(raw.ratingLabel ?? raw.rating_label),
          mediaJson: JSON.stringify(normalizeMediaRefs(raw.media, `prompts[${i}] (${id})`)),
          sourceUrl: toTrimmedString(raw.sourceUrl ?? raw.source_url),
          sourceSkillSlug: toTrimmedString(raw.sourceSkillSlug ?? raw.source_skill_slug),
          sortScore: toSafeInt(raw.sortScore ?? raw.sort_score, 0),
        };
      });

      if (normSkills.length === 0 && normPrompts.length === 0) {
        return { skillsUpserted: 0, promptsUpserted: 0 };
      }

      db.exec('BEGIN IMMEDIATE');
      try {
        for (const s of normSkills) {
          stmtUpsertSkill.run(
            s.slug, s.title, s.subtitle, s.category, s.summary, s.stars,
            s.installCmd, s.githubUrl, s.skillMdUrl, s.skillMd,
            s.keywordsJson, s.mediaJson, s.sourceUrl, s.sortOrder, now, now,
          );
        }
        for (const p of normPrompts) {
          stmtUpsertPrompt.run(
            p.id, p.title, p.category, p.tagsJson, p.promptText, p.promptLength,
            p.aspectRatio, p.colorsJson, p.favoriteCount, p.ratingLabel,
            p.mediaJson, p.sourceUrl, p.sourceSkillSlug, p.sortScore, now, now,
          );
        }
        db.exec('COMMIT');
        return { skillsUpserted: normSkills.length, promptsUpserted: normPrompts.length };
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
        promptCount: Number(stmtCountPrompts.get()?.count || 0),
        skillCount: Number(stmtCountSkills.get()?.count || 0),
        promptCategories: stmtPromptCategories.all().map((r) => ({ name: r.name, count: Number(r.count || 0) })),
        skillCategories: stmtSkillCategories.all().map((r) => ({ name: r.name, count: Number(r.count || 0) })),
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
      // fall through to next candidate or standalone
    }
  }

  return { openXxdDatabase: openStandaloneXxdDatabase, source: 'standalone' };
}

// ---------------------------------------------------------------------------
// Input loaders
// ---------------------------------------------------------------------------

function readJsonFile(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw);
}

function importBundleDirectory(bundleDir, xxdDb, mediaDir) {
  if (!fs.existsSync(bundleDir) || !fs.statSync(bundleDir).isDirectory()) {
    throw new Error(`Bundle directory not found: ${bundleDir}`);
  }

  let skills = [];
  let prompts = [];
  const skillsPath = path.join(bundleDir, 'skills.json');
  const promptsPath = path.join(bundleDir, 'prompts.json');

  if (fs.existsSync(skillsPath)) {
    const parsed = readJsonFile(skillsPath);
    skills = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.skills) ? parsed.skills : [];
  }
  if (fs.existsSync(promptsPath)) {
    const parsed = readJsonFile(promptsPath);
    prompts = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.prompts) ? parsed.prompts : [];
  }

  // Validate and stage media files from <bundle>/media/
  const srcMediaDir = path.join(bundleDir, 'media');
  let mediaWritten = 0;
  let mediaUnchanged = 0;
  let mediaRejected = 0;

  if (fs.existsSync(srcMediaDir) && fs.statSync(srcMediaDir).isDirectory()) {
    fs.mkdirSync(mediaDir, { recursive: true });
    const entries = fs.readdirSync(srcMediaDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      if (entry.name.endsWith('.tmp')) continue;
      const targetPath = resolveSafeMediaPath(mediaDir, entry.name);
      if (!targetPath) {
        console.warn(`[import-xxd] Skipping unsafe filename: ${entry.name}`);
        mediaRejected++;
        continue;
      }
      const srcPath = path.join(srcMediaDir, entry.name);
      const buf = fs.readFileSync(srcPath);
      if (buf.length === 0 || buf.length > MAX_MEDIA_BYTES || !detectImageMimeByMagic(buf)) {
        console.warn(`[import-xxd] Skipping invalid image file: ${entry.name} (${buf.length} bytes)`);
        mediaRejected++;
        continue;
      }
      const status = persistMediaBufferIfChanged(targetPath, buf);
      if (status === 'written') mediaWritten++;
      else mediaUnchanged++;
    }
  }

  const { skillsUpserted, promptsUpserted } = xxdDb.upsertBatch({ skills, prompts });
  return { skillsUpserted, promptsUpserted, mediaWritten, mediaUnchanged, mediaRejected };
}

function importBatchJsonFile(jsonPath, xxdDb, mediaDir) {
  if (!fs.existsSync(jsonPath) || !fs.statSync(jsonPath).isFile()) {
    throw new Error(`Batch JSON file not found: ${jsonPath}`);
  }

  const parsed = readJsonFile(jsonPath);
  if (!isPlainObject(parsed)) {
    throw new Error(`Batch JSON root must be an object ({ prompts, skills, media }): ${jsonPath}`);
  }

  const skills = Array.isArray(parsed.skills) ? parsed.skills : [];
  const prompts = Array.isArray(parsed.prompts) ? parsed.prompts : [];
  const decodedMedia = parseMediaCollection(parsed.media, mediaDir, path.basename(jsonPath));

  // Also extract any inline item.media[].dataUrl if present
  for (const list of [skills, prompts]) {
    for (const item of list) {
      if (!Array.isArray(item?.media)) continue;
      for (const m of item.media) {
        if (m && typeof m === 'object' && m.filename && (m.dataUrl || m.base64)) {
          decodedMedia.push(
            decodeBase64MediaEntry(m.filename.trim(), m.dataUrl ?? m.base64, mediaDir, `inline ${m.filename}`),
          );
        }
      }
    }
  }

  // Upsert DB first (atomic transaction); then persist validated media atomically
  const { skillsUpserted, promptsUpserted } = xxdDb.upsertBatch({ skills, prompts });

  let mediaWritten = 0;
  let mediaUnchanged = 0;
  if (decodedMedia.length > 0) {
    fs.mkdirSync(mediaDir, { recursive: true });
    for (const item of decodedMedia) {
      const status = persistMediaBufferIfChanged(item.targetPath, item.buffer);
      if (status === 'written') mediaWritten++;
      else mediaUnchanged++;
    }
  }

  return { skillsUpserted, promptsUpserted, mediaWritten, mediaUnchanged, mediaRejected: 0 };
}

function countValidMediaFiles(mediaDir) {
  if (!fs.existsSync(mediaDir)) return 0;
  let count = 0;
  for (const entry of fs.readdirSync(mediaDir, { withFileTypes: true })) {
    if (entry.isFile() && isSafeMediaFilename(entry.name)) count++;
  }
  return count;
}

// ---------------------------------------------------------------------------
// Main CLI entry
// ---------------------------------------------------------------------------

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }
  if (args.bundles.length === 0 && args.jsonFiles.length === 0) {
    printHelp();
    throw new Error('Must provide at least one --bundle <dir> or --json <file>');
  }

  const { openXxdDatabase, source } = await loadXxdDatabaseOpener();
  console.log(`[import-xxd] DB: ${args.db} (driver: ${source === 'standalone' ? 'standalone' : path.basename(source)})`);
  console.log(`[import-xxd] Media dir: ${args.mediaDir}`);

  const xxdDb = openXxdDatabase(args.db);
  const totals = {
    skillsUpserted: 0,
    promptsUpserted: 0,
    mediaWritten: 0,
    mediaUnchanged: 0,
    mediaRejected: 0,
  };

  try {
    for (const bundleDir of args.bundles) {
      console.log(`[import-xxd] Importing bundle dir: ${bundleDir}`);
      const r = importBundleDirectory(bundleDir, xxdDb, args.mediaDir);
      totals.skillsUpserted += r.skillsUpserted;
      totals.promptsUpserted += r.promptsUpserted;
      totals.mediaWritten += r.mediaWritten;
      totals.mediaUnchanged += r.mediaUnchanged;
      totals.mediaRejected += r.mediaRejected;
    }

    for (const jsonPath of args.jsonFiles) {
      console.log(`[import-xxd] Importing batch JSON: ${jsonPath}`);
      const r = importBatchJsonFile(jsonPath, xxdDb, args.mediaDir);
      totals.skillsUpserted += r.skillsUpserted;
      totals.promptsUpserted += r.promptsUpserted;
      totals.mediaWritten += r.mediaWritten;
      totals.mediaUnchanged += r.mediaUnchanged;
      totals.mediaRejected += r.mediaRejected;
    }

    const stats = xxdDb.getStats();
    const mediaFilesOnDisk = countValidMediaFiles(args.mediaDir);
    console.log('[import-xxd] Import complete:', JSON.stringify({
      batch: totals,
      dbTotals: {
        skillCount: stats.skillCount,
        promptCount: stats.promptCount,
        mediaFilesOnDisk,
        skillCategories: stats.skillCategories,
        promptCategories: stats.promptCategories,
      },
    }, null, 2));
  } finally {
    xxdDb.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('[import-xxd] Fatal error:', err?.message || err);
    process.exit(1);
  });
}
