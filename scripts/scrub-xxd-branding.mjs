#!/usr/bin/env node
/**
 * Idempotent SQLite scrubber for /data/user-sync/xxd-library.db
 *
 * Removes all upstream brand tokens (小小东, XXD, xiaoxiaodong, nevertoday, 商业授权)
 * from xxd_skills and xxd_prompts, normalizes slugs/IDs/source_skill_slug, clears
 * external upstream links/install commands, and verifies zero residual matches.
 *
 * Usage:
 *   node scripts/scrub-xxd-branding.mjs --db /data/user-sync/xxd-library.db [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import {
  cleanBrandKeywords,
  cleanBrandSlug,
  cleanPromptTitle,
  cleanSkillTitle,
  hasBrandResidual,
  scrubBrandText,
} from './lib/scrub-brand.mjs';

function parseArgs(argv) {
  const args = { db: '', dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--db') {
      args.db = argv[++i] || '';
    } else if (token === '--dry-run') {
      args.dryRun = true;
    } else if (token === '--help' || token === '-h') {
      console.log('Usage: node scripts/scrub-xxd-branding.mjs --db <path-to-xxd-library.db> [--dry-run]');
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${token}`);
    }
  }
  if (!args.db) {
    throw new Error('Missing required --db <path>');
  }
  return args;
}

function safeParseArray(jsonText) {
  try {
    const parsed = JSON.parse(jsonText || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function scrubDatabase(dbPath, { dryRun = false } = {}) {
  const resolved = path.resolve(dbPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Database not found: ${resolved}`);
  }

  const db = new DatabaseSync(resolved);
  db.exec('PRAGMA busy_timeout = 5000;');

  try {
    const skillRows = db.prepare('SELECT * FROM xxd_skills ORDER BY slug ASC').all();
    const promptRows = db.prepare('SELECT * FROM xxd_prompts ORDER BY id ASC').all();

    const cleanedSkills = [];
    const seenSlugs = new Set();
    for (const row of skillRows) {
      const nextSlug = cleanBrandSlug(row.slug);
      if (seenSlugs.has(nextSlug)) {
        throw new Error(`Slug collision after scrub: ${row.slug} -> ${nextSlug}`);
      }
      seenSlugs.add(nextSlug);

      const nextTitle = cleanSkillTitle(row.title, nextSlug);
      let nextSubtitle = scrubBrandText(row.subtitle || '');
      if (
        (nextSlug === 'ui-kit' && (!nextSubtitle || nextSubtitle.startsWith('<picture'))) ||
        (nextSlug === 'pstack-guide' && nextSubtitle.startsWith('English · 中文'))
      ) {
        nextSubtitle =
          nextSlug === 'ui-kit'
            ? '开源界面设计组件库与设计规范参考。'
            : 'AI 编程工作流与多技能协作实战指南。';
      }
      let nextSummary = scrubBrandText(row.summary || '');
      if (!nextSummary && nextSubtitle) nextSummary = nextSubtitle;
      const nextSkillMd = scrubBrandText(row.skill_md || '');
      const nextKeywords = cleanBrandKeywords(safeParseArray(row.keywords_json), {
        dropSlugs: [row.slug, nextSlug],
      });

      cleanedSkills.push({
        oldSlug: row.slug,
        slug: nextSlug,
        title: nextTitle,
        subtitle: nextSubtitle,
        category: scrubBrandText(row.category || ''),
        summary: nextSummary,
        stars: row.stars,
        install_cmd: '',
        github_url: '',
        skill_md_url: '',
        skill_md: nextSkillMd,
        keywords_json: JSON.stringify(nextKeywords),
        media_json: row.media_json,
        source_url: '',
        sort_order: row.sort_order,
        imported_at: row.imported_at,
        updated_at: Date.now(),
      });
    }

    const cleanedPrompts = [];
    const seenIds = new Set();
    for (const row of promptRows) {
      const nextId = cleanBrandSlug(row.id);
      if (seenIds.has(nextId)) {
        throw new Error(`Prompt ID collision after scrub: ${row.id} -> ${nextId}`);
      }
      seenIds.add(nextId);

      const nextTitle = cleanPromptTitle(row.title, nextId);
      const nextPromptText = scrubBrandText(row.prompt_text || '');
      if (!nextPromptText) {
        throw new Error(`Prompt text became empty after scrub: ${row.id}`);
      }
      const nextTags = cleanBrandKeywords(safeParseArray(row.tags_json), {
        dropSlugs: [row.id, nextId],
      });
      const nextSourceSkillSlug = cleanBrandSlug(row.source_skill_slug || '');

      cleanedPrompts.push({
        oldId: row.id,
        id: nextId,
        title: nextTitle,
        category: scrubBrandText(row.category || ''),
        tags_json: JSON.stringify(nextTags),
        prompt_text: nextPromptText,
        prompt_length: nextPromptText.length,
        aspect_ratio: row.aspect_ratio,
        colors_json: row.colors_json,
        favorite_count: row.favorite_count,
        rating_label: scrubBrandText(row.rating_label || ''),
        media_json: row.media_json,
        source_url: '',
        source_skill_slug: nextSourceSkillSlug,
        sort_score: row.sort_score,
        imported_at: row.imported_at,
        updated_at: Date.now(),
      });
    }

    // Audit cleaned records BEFORE committing
    const residuals = [];
    for (const s of cleanedSkills) {
      for (const field of [
        'slug',
        'title',
        'subtitle',
        'category',
        'summary',
        'install_cmd',
        'github_url',
        'skill_md_url',
        'skill_md',
        'keywords_json',
        'source_url',
      ]) {
        if (hasBrandResidual(s[field])) {
          residuals.push({ table: 'xxd_skills', key: s.slug, field, sample: String(s[field]).slice(0, 120) });
        }
      }
    }
    for (const p of cleanedPrompts) {
      for (const field of [
        'id',
        'title',
        'category',
        'tags_json',
        'prompt_text',
        'rating_label',
        'source_url',
        'source_skill_slug',
      ]) {
        if (hasBrandResidual(p[field])) {
          residuals.push({ table: 'xxd_prompts', key: p.id, field, sample: String(p[field]).slice(0, 120) });
        }
      }
    }

    if (residuals.length > 0) {
      throw new Error(
        `Brand residuals remain (${residuals.length}):\n${residuals
          .slice(0, 20)
          .map((r) => `  - ${r.table}.${r.field} [${r.key}]: ${r.sample}`)
          .join('\n')}`,
      );
    }

    if (!dryRun) {
      const insertSkill = db.prepare(`
        INSERT INTO xxd_skills (
          slug, title, subtitle, category, summary, stars,
          install_cmd, github_url, skill_md_url, skill_md,
          keywords_json, media_json, source_url, sort_order,
          imported_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const insertPrompt = db.prepare(`
        INSERT INTO xxd_prompts (
          id, title, category, tags_json, prompt_text, prompt_length,
          aspect_ratio, colors_json, favorite_count, rating_label,
          media_json, source_url, source_skill_slug, sort_score,
          imported_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      db.exec('BEGIN IMMEDIATE');
      try {
        db.exec('DELETE FROM xxd_skills');
        for (const s of cleanedSkills) {
          insertSkill.run(
            s.slug,
            s.title,
            s.subtitle,
            s.category,
            s.summary,
            s.stars,
            s.install_cmd,
            s.github_url,
            s.skill_md_url,
            s.skill_md,
            s.keywords_json,
            s.media_json,
            s.source_url,
            s.sort_order,
            s.imported_at,
            s.updated_at,
          );
        }

        db.exec('DELETE FROM xxd_prompts');
        for (const p of cleanedPrompts) {
          insertPrompt.run(
            p.id,
            p.title,
            p.category,
            p.tags_json,
            p.prompt_text,
            p.prompt_length,
            p.aspect_ratio,
            p.colors_json,
            p.favorite_count,
            p.rating_label,
            p.media_json,
            p.source_url,
            p.source_skill_slug,
            p.sort_score,
            p.imported_at,
            p.updated_at,
          );
        }

        db.exec('COMMIT');
      } catch (err) {
        try {
          db.exec('ROLLBACK');
        } catch {
          // ignore rollback error
        }
        throw err;
      }
    }

    const slugsRenamed = cleanedSkills.filter((s) => s.oldSlug !== s.slug).length;
    const idsRenamed = cleanedPrompts.filter((p) => p.oldId !== p.id).length;

    return {
      dryRun,
      skillCount: cleanedSkills.length,
      promptCount: cleanedPrompts.length,
      slugsRenamed,
      idsRenamed,
      residuals: 0,
    };
  } finally {
    db.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const args = parseArgs(process.argv.slice(2));
    const result = scrubDatabase(args.db, { dryRun: args.dryRun });
    console.log('[scrub-xxd-branding] Success:', JSON.stringify(result));
  } catch (err) {
    console.error('[scrub-xxd-branding] Error:', err?.message || err);
    process.exit(1);
  }
}
