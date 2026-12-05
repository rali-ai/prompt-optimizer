import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { PayloadError } from './sanitize.js';

export const XXD_LICENSE = Object.freeze({
  code: 'XXD-COM-008',
  licensor: '小小东 AI',
  licensee: '承洋',
  notice:
    '内容经小小东 AI 商业授权使用（授权编号 XXD-COM-008），仅限高词注册登录会员站内查阅与使用，禁止转售、转授权或冒充官方主体。',
});

export const SAFE_MEDIA_FILENAME_RE = /^[a-zA-Z0-9._-]{3,140}\.(webp|png|jpg|jpeg|gif)$/i;

const VALID_ASPECT_RATIOS = new Set(['portrait', 'landscape', 'square']);
const MAX_SEARCH_TOKENS = 8;
const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 24;
const PROMPT_EXCERPT_LEN = 180;

const SKILL_SORT_CLAUSES = Object.freeze({
  default: 'sort_order ASC, stars DESC, slug ASC',
  featured: 'sort_order ASC, stars DESC, slug ASC',
  recommended: 'sort_order ASC, stars DESC, slug ASC',
  stars: 'stars DESC, sort_order ASC, slug ASC',
  popular: 'stars DESC, sort_order ASC, slug ASC',
  newest: 'imported_at DESC, sort_order ASC, slug ASC',
  latest: 'imported_at DESC, sort_order ASC, slug ASC',
  recent: 'imported_at DESC, sort_order ASC, slug ASC',
  title: 'title COLLATE NOCASE ASC, slug ASC',
  name: 'title COLLATE NOCASE ASC, slug ASC',
});

const PROMPT_SORT_CLAUSES = Object.freeze({
  default: 'sort_score DESC, favorite_count DESC, id ASC',
  recommended: 'sort_score DESC, favorite_count DESC, id ASC',
  featured: 'sort_score DESC, favorite_count DESC, id ASC',
  score: 'sort_score DESC, favorite_count DESC, id ASC',
  popular: 'favorite_count DESC, sort_score DESC, id ASC',
  favorites: 'favorite_count DESC, sort_score DESC, id ASC',
  hot: 'favorite_count DESC, sort_score DESC, id ASC',
  newest: 'imported_at DESC, id ASC',
  latest: 'imported_at DESC, id ASC',
  recent: 'imported_at DESC, id ASC',
  length: 'prompt_length DESC, id ASC',
  longest: 'prompt_length DESC, id ASC',
  title: 'title COLLATE NOCASE ASC, id ASC',
});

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

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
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

function toNonNegInt(value, fallback = 0) {
  return Math.max(0, toSafeInt(value, fallback));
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

function normalizeMediaArray(raw, contextLabel) {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) {
    throw new PayloadError(`${contextLabel} 的 media 字段必须为数组`, 400);
  }
  const out = [];
  for (const item of raw) {
    let filename = '';
    let label = '';
    if (typeof item === 'string') {
      filename = item.trim();
    } else if (isPlainObject(item)) {
      filename = toTrimmedString(item.filename);
      label = toTrimmedString(item.label);
    } else {
      throw new PayloadError(`${contextLabel} 的 media 项格式无效`, 400);
    }
    if (!isSafeMediaFilename(filename)) {
      throw new PayloadError(`${contextLabel} 包含非法媒体文件名：${filename || '(空)'}`, 400);
    }
    out.push({ filename, label });
  }
  return out;
}

function normalizeAspectRatio(raw) {
  const val = toTrimmedString(raw).toLowerCase();
  return VALID_ASPECT_RATIOS.has(val) ? val : '';
}

function normalizeSkillItem(raw, index) {
  if (!isPlainObject(raw)) {
    throw new PayloadError(`skills[${index}] 必须为对象`, 400);
  }
  const slug = toTrimmedString(raw.slug);
  if (!slug || slug.length > 160 || /[/\\\0\s]/.test(slug) || slug.includes('..')) {
    throw new PayloadError(`skills[${index}].slug 无效`, 400);
  }
  const title = toTrimmedString(raw.title);
  if (!title) {
    throw new PayloadError(`skills[${index}] (${slug}) 缺少 title`, 400);
  }
  const rawSkillMd = raw.skillMd !== undefined ? raw.skillMd : raw.skill_md;
  const skillMd = rawSkillMd === undefined || rawSkillMd === null ? '' : String(rawSkillMd);
  const keywords = normalizeStringArray(raw.keywords);
  const media = normalizeMediaArray(raw.media, `skills[${index}] (${slug})`);

  return {
    slug,
    title,
    subtitle: toTrimmedString(raw.subtitle),
    category: toTrimmedString(raw.category),
    summary: toTrimmedString(raw.summary),
    stars: toNonNegInt(raw.stars, 0),
    installCmd: toTrimmedString(raw.installCmd ?? raw.install_cmd),
    githubUrl: toTrimmedString(raw.githubUrl ?? raw.github_url),
    skillMdUrl: toTrimmedString(raw.skillMdUrl ?? raw.skill_md_url),
    skillMd,
    keywordsJson: JSON.stringify(keywords),
    mediaJson: JSON.stringify(media),
    sourceUrl: toTrimmedString(raw.sourceUrl ?? raw.source_url),
    sortOrder: toSafeInt(raw.sortOrder ?? raw.sort_order, 0),
  };
}

function normalizePromptItem(raw, index) {
  if (!isPlainObject(raw)) {
    throw new PayloadError(`prompts[${index}] 必须为对象`, 400);
  }
  const id = toTrimmedString(raw.id);
  if (!id || id.length > 160 || /[/\\\0\s]/.test(id) || id.includes('..')) {
    throw new PayloadError(`prompts[${index}].id 无效`, 400);
  }
  const title = toTrimmedString(raw.title);
  if (!title) {
    throw new PayloadError(`prompts[${index}] (${id}) 缺少 title`, 400);
  }
  const rawPromptText = raw.promptText !== undefined ? raw.promptText : raw.prompt_text;
  const promptText = rawPromptText === undefined || rawPromptText === null ? '' : String(rawPromptText);
  if (!promptText.trim()) {
    throw new PayloadError(`prompts[${index}] (${id}) 缺少 promptText`, 400);
  }
  const tags = normalizeStringArray(raw.tags);
  const colors = normalizeStringArray(raw.colors);
  const media = normalizeMediaArray(raw.media, `prompts[${index}] (${id})`);

  return {
    id,
    title,
    category: toTrimmedString(raw.category),
    tagsJson: JSON.stringify(tags),
    promptText,
    promptLength: promptText.length,
    aspectRatio: normalizeAspectRatio(raw.aspectRatio ?? raw.aspect_ratio),
    colorsJson: JSON.stringify(colors),
    favoriteCount: toNonNegInt(raw.favoriteCount ?? raw.favorite_count, 0),
    ratingLabel: toTrimmedString(raw.ratingLabel ?? raw.rating_label),
    mediaJson: JSON.stringify(media),
    sourceUrl: toTrimmedString(raw.sourceUrl ?? raw.source_url),
    sourceSkillSlug: toTrimmedString(raw.sourceSkillSlug ?? raw.source_skill_slug),
    sortScore: toSafeInt(raw.sortScore ?? raw.sort_score, 0),
  };
}

function safeParseJsonArray(jsonText) {
  if (typeof jsonText !== 'string' || !jsonText) return [];
  try {
    const parsed = JSON.parse(jsonText);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function mapMediaList(mediaJson) {
  const raw = safeParseJsonArray(mediaJson);
  const out = [];
  for (const item of raw) {
    const filename = typeof item === 'string' ? item : item?.filename;
    if (!isSafeMediaFilename(filename)) continue;
    out.push({
      url: `/user-api/xxd/media/${filename}`,
      label: typeof item === 'object' && item ? String(item.label || '') : '',
    });
  }
  return out;
}

function tokenizeSearch(q) {
  if (typeof q !== 'string') return [];
  const trimmed = q.trim();
  if (!trimmed) return [];
  return trimmed.split(/\s+/).filter(Boolean).slice(0, MAX_SEARCH_TOKENS);
}

function toLikePattern(token) {
  const escaped = token.toLowerCase().replace(/[\\%_]/g, '\\$&');
  return `%${escaped}%`;
}

function parsePagination(page, pageSize) {
  const p = Number.parseInt(String(page ?? '1'), 10);
  const ps = Number.parseInt(String(pageSize ?? String(DEFAULT_PAGE_SIZE)), 10);
  return {
    page: Number.isFinite(p) && p > 0 ? p : 1,
    pageSize: Number.isFinite(ps) && ps > 0 ? Math.min(MAX_PAGE_SIZE, ps) : DEFAULT_PAGE_SIZE,
  };
}

function resolveSortClause(sortMap, rawSort) {
  const key = toTrimmedString(rawSort).toLowerCase();
  if (key && Object.prototype.hasOwnProperty.call(sortMap, key)) {
    return sortMap[key];
  }
  return sortMap.default;
}

function serializeSkillListRow(row) {
  return {
    slug: row.slug,
    title: row.title,
    subtitle: row.subtitle,
    category: row.category,
    summary: row.summary,
    stars: Number(row.stars || 0),
    installCmd: row.install_cmd,
    githubUrl: row.github_url,
    skillMdUrl: row.skill_md_url,
    hasSkillMd: Boolean(row.has_skill_md),
    keywords: safeParseJsonArray(row.keywords_json),
    media: mapMediaList(row.media_json),
    sourceUrl: row.source_url,
    sortOrder: Number(row.sort_order || 0),
    importedAt: row.imported_at,
    updatedAt: row.updated_at,
  };
}

function serializeSkillDetailRow(row) {
  if (!row) return null;
  return {
    slug: row.slug,
    title: row.title,
    subtitle: row.subtitle,
    category: row.category,
    summary: row.summary,
    stars: Number(row.stars || 0),
    installCmd: row.install_cmd,
    githubUrl: row.github_url,
    skillMdUrl: row.skill_md_url,
    skillMd: row.skill_md,
    hasSkillMd: Boolean(row.skill_md),
    keywords: safeParseJsonArray(row.keywords_json),
    media: mapMediaList(row.media_json),
    sourceUrl: row.source_url,
    sortOrder: Number(row.sort_order || 0),
    importedAt: row.imported_at,
    updatedAt: row.updated_at,
  };
}

function serializePromptListRow(row) {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    tags: safeParseJsonArray(row.tags_json),
    promptExcerpt: row.prompt_excerpt || '',
    promptLength: Number(row.prompt_length || 0),
    aspectRatio: row.aspect_ratio || '',
    colors: safeParseJsonArray(row.colors_json),
    favoriteCount: Number(row.favorite_count || 0),
    ratingLabel: row.rating_label || '',
    media: mapMediaList(row.media_json),
    sourceUrl: row.source_url || '',
    sourceSkillSlug: row.source_skill_slug || '',
    sortScore: Number(row.sort_score || 0),
    importedAt: row.imported_at,
    updatedAt: row.updated_at,
  };
}

function serializePromptDetailRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    tags: safeParseJsonArray(row.tags_json),
    promptText: row.prompt_text,
    promptLength: Number(row.prompt_length || 0),
    aspectRatio: row.aspect_ratio || '',
    colors: safeParseJsonArray(row.colors_json),
    favoriteCount: Number(row.favorite_count || 0),
    ratingLabel: row.rating_label || '',
    media: mapMediaList(row.media_json),
    sourceUrl: row.source_url || '',
    sourceSkillSlug: row.source_skill_slug || '',
    sortScore: Number(row.sort_score || 0),
    importedAt: row.imported_at,
    updatedAt: row.updated_at,
  };
}

export function openXxdDatabase(xxdDbPath) {
  const dir = path.dirname(xxdDbPath);
  fs.mkdirSync(dir, { recursive: true });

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
  const stmtGetSkillBySlug = db.prepare('SELECT * FROM xxd_skills WHERE slug = ?');
  const stmtGetPromptById = db.prepare('SELECT * FROM xxd_prompts WHERE id = ?');

  function getSkillCategories() {
    return stmtSkillCategories.all().map((row) => ({
      name: row.name,
      count: Number(row.count || 0),
    }));
  }

  function getPromptCategories() {
    return stmtPromptCategories.all().map((row) => ({
      name: row.name,
      count: Number(row.count || 0),
    }));
  }

  return {
    upsertSkills(items, now = Date.now()) {
      if (!Array.isArray(items)) {
        throw new PayloadError('skills 必须为数组', 400);
      }
      if (items.length === 0) return 0;
      const normalized = items.map((item, idx) => normalizeSkillItem(item, idx));
      db.exec('BEGIN IMMEDIATE');
      try {
        for (const item of normalized) {
          stmtUpsertSkill.run(
            item.slug,
            item.title,
            item.subtitle,
            item.category,
            item.summary,
            item.stars,
            item.installCmd,
            item.githubUrl,
            item.skillMdUrl,
            item.skillMd,
            item.keywordsJson,
            item.mediaJson,
            item.sourceUrl,
            item.sortOrder,
            now,
            now,
          );
        }
        db.exec('COMMIT');
        return normalized.length;
      } catch (err) {
        try {
          db.exec('ROLLBACK');
        } catch {
          // ignore rollback error
        }
        throw err;
      }
    },

    upsertPrompts(items, now = Date.now()) {
      if (!Array.isArray(items)) {
        throw new PayloadError('prompts 必须为数组', 400);
      }
      if (items.length === 0) return 0;
      const normalized = items.map((item, idx) => normalizePromptItem(item, idx));
      db.exec('BEGIN IMMEDIATE');
      try {
        for (const item of normalized) {
          stmtUpsertPrompt.run(
            item.id,
            item.title,
            item.category,
            item.tagsJson,
            item.promptText,
            item.promptLength,
            item.aspectRatio,
            item.colorsJson,
            item.favoriteCount,
            item.ratingLabel,
            item.mediaJson,
            item.sourceUrl,
            item.sourceSkillSlug,
            item.sortScore,
            now,
            now,
          );
        }
        db.exec('COMMIT');
        return normalized.length;
      } catch (err) {
        try {
          db.exec('ROLLBACK');
        } catch {
          // ignore rollback error
        }
        throw err;
      }
    },

    upsertBatch({ skills = [], prompts = [] } = {}, now = Date.now()) {
      if (!Array.isArray(skills)) {
        throw new PayloadError('skills 必须为数组', 400);
      }
      if (!Array.isArray(prompts)) {
        throw new PayloadError('prompts 必须为数组', 400);
      }
      const normalizedSkills = skills.map((item, idx) => normalizeSkillItem(item, idx));
      const normalizedPrompts = prompts.map((item, idx) => normalizePromptItem(item, idx));
      if (normalizedSkills.length === 0 && normalizedPrompts.length === 0) {
        return { skillsUpserted: 0, promptsUpserted: 0 };
      }
      db.exec('BEGIN IMMEDIATE');
      try {
        for (const item of normalizedSkills) {
          stmtUpsertSkill.run(
            item.slug,
            item.title,
            item.subtitle,
            item.category,
            item.summary,
            item.stars,
            item.installCmd,
            item.githubUrl,
            item.skillMdUrl,
            item.skillMd,
            item.keywordsJson,
            item.mediaJson,
            item.sourceUrl,
            item.sortOrder,
            now,
            now,
          );
        }
        for (const item of normalizedPrompts) {
          stmtUpsertPrompt.run(
            item.id,
            item.title,
            item.category,
            item.tagsJson,
            item.promptText,
            item.promptLength,
            item.aspectRatio,
            item.colorsJson,
            item.favoriteCount,
            item.ratingLabel,
            item.mediaJson,
            item.sourceUrl,
            item.sourceSkillSlug,
            item.sortScore,
            now,
            now,
          );
        }
        db.exec('COMMIT');
        return {
          skillsUpserted: normalizedSkills.length,
          promptsUpserted: normalizedPrompts.length,
        };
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
        promptCategories: getPromptCategories(),
        skillCategories: getSkillCategories(),
      };
    },

    listSkills({ q, category, sort, page, pageSize } = {}) {
      const pag = parsePagination(page, pageSize);
      const whereParts = [];
      const params = [];

      const cat = toTrimmedString(category);
      if (cat && cat !== 'all') {
        whereParts.push('category = ?');
        params.push(cat);
      }

      const tokens = tokenizeSearch(q);
      for (const token of tokens) {
        const pattern = toLikePattern(token);
        whereParts.push(
          "(LOWER(title) LIKE ? ESCAPE '\\' OR LOWER(subtitle) LIKE ? ESCAPE '\\' OR LOWER(slug) LIKE ? ESCAPE '\\' OR LOWER(summary) LIKE ? ESCAPE '\\' OR LOWER(category) LIKE ? ESCAPE '\\' OR LOWER(keywords_json) LIKE ? ESCAPE '\\')",
        );
        params.push(pattern, pattern, pattern, pattern, pattern, pattern);
      }

      const whereSql = whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : '';
      const orderSql = resolveSortClause(SKILL_SORT_CLAUSES, sort);

      const total = Number(
        db.prepare(`SELECT COUNT(*) AS count FROM xxd_skills ${whereSql}`).get(...params)?.count || 0,
      );
      const offset = (pag.page - 1) * pag.pageSize;
      const rows = db
        .prepare(
          `SELECT
            slug, title, subtitle, category, summary, stars, install_cmd,
            github_url, skill_md_url,
            CASE WHEN skill_md != '' THEN 1 ELSE 0 END AS has_skill_md,
            keywords_json, media_json, source_url, sort_order, imported_at, updated_at
          FROM xxd_skills
          ${whereSql}
          ORDER BY ${orderSql}
          LIMIT ? OFFSET ?`,
        )
        .all(...params, pag.pageSize, offset);

      return {
        items: rows.map(serializeSkillListRow),
        total,
        page: pag.page,
        pageSize: pag.pageSize,
        totalPages: total === 0 ? 0 : Math.ceil(total / pag.pageSize),
        categories: getSkillCategories(),
      };
    },

    getSkillBySlug(slug) {
      if (typeof slug !== 'string' || !slug) return null;
      return serializeSkillDetailRow(stmtGetSkillBySlug.get(slug));
    },

    listPrompts({ q, category, ratio, sort, page, pageSize } = {}) {
      const pag = parsePagination(page, pageSize);
      const whereParts = [];
      const params = [];

      const cat = toTrimmedString(category);
      if (cat && cat !== 'all') {
        whereParts.push('category = ?');
        params.push(cat);
      }

      const ratioNorm = toTrimmedString(ratio).toLowerCase();
      if (ratioNorm && ratioNorm !== 'all') {
        whereParts.push('aspect_ratio = ?');
        params.push(ratioNorm);
      }

      const tokens = tokenizeSearch(q);
      for (const token of tokens) {
        const pattern = toLikePattern(token);
        whereParts.push(
          "(LOWER(title) LIKE ? ESCAPE '\\' OR LOWER(category) LIKE ? ESCAPE '\\' OR LOWER(tags_json) LIKE ? ESCAPE '\\' OR LOWER(prompt_text) LIKE ? ESCAPE '\\')",
        );
        params.push(pattern, pattern, pattern, pattern);
      }

      const whereSql = whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : '';
      const orderSql = resolveSortClause(PROMPT_SORT_CLAUSES, sort);

      const total = Number(
        db.prepare(`SELECT COUNT(*) AS count FROM xxd_prompts ${whereSql}`).get(...params)?.count ||
          0,
      );
      const offset = (pag.page - 1) * pag.pageSize;
      const rows = db
        .prepare(
          `SELECT
            id, title, category, tags_json,
            SUBSTR(prompt_text, 1, ${PROMPT_EXCERPT_LEN}) AS prompt_excerpt,
            prompt_length, aspect_ratio, colors_json, favorite_count,
            rating_label, media_json, source_url, source_skill_slug,
            sort_score, imported_at, updated_at
          FROM xxd_prompts
          ${whereSql}
          ORDER BY ${orderSql}
          LIMIT ? OFFSET ?`,
        )
        .all(...params, pag.pageSize, offset);

      return {
        items: rows.map(serializePromptListRow),
        total,
        page: pag.page,
        pageSize: pag.pageSize,
        totalPages: total === 0 ? 0 : Math.ceil(total / pag.pageSize),
        categories: getPromptCategories(),
      };
    },

    getPromptById(id) {
      if (typeof id !== 'string' || !id) return null;
      return serializePromptDetailRow(stmtGetPromptById.get(id));
    },

    close() {
      db.close();
    },
  };
}
