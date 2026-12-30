import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  cleanBrandSlug,
  cleanPromptTitle,
  cleanSkillTitle,
  hasBrandResidual,
  scrubBrandText,
  scrubPromptRecord,
  scrubSkillRecord,
} from './scrub-brand.mjs';
import { scrubDatabase } from '../scrub-xxd-branding.mjs';

test('cleanBrandSlug normalizes panel, shop, color, and named slugs cleanly', () => {
  assert.equal(cleanBrandSlug('xxd-panel-001'), 'panel-001');
  assert.equal(cleanBrandSlug('xxd-panel-all'), 'panel-router');
  assert.equal(cleanBrandSlug('xxd-chrome-publish'), 'chrome-publish');
  assert.equal(cleanBrandSlug('xxd-image-link-sorter'), 'image-link-sorter');
  assert.equal(cleanBrandSlug('xxd-shop-010'), 'shop-010');
  assert.equal(cleanBrandSlug('xiaoxiaodong-vps'), 'vps-deploy-guide');
  assert.equal(cleanBrandSlug('xxd-notify'), 'bark-notify');
  assert.equal(cleanBrandSlug('xxd-ui-token'), 'ui-token');
  assert.equal(cleanBrandSlug('350-layout-compositions'), '350-layout-compositions');
});

test('scrubSkillRecord and scrubPromptRecord strip all upstream branding cleanly', () => {
  const skill = scrubSkillRecord({
    slug: 'xxd-panel-060',
    title: 'XXD Panel 060｜禅意极简诗',
    subtitle: '极简东方美学双联海报',
    category: '视觉面板',
    summary: '东方美学海报',
    stars: 42,
    installCmd: 'npx skills add nevertoday/xxd-panel-060',
    githubUrl: 'https://github.com/nevertoday/xxd-panel-060',
    skillMdUrl: 'https://raw.githubusercontent.com/nevertoday/xxd-panel-060/main/SKILL.md',
    sourceUrl: 'https://vip.xiaoxiaodong.ai/skills/xxd-panel-060',
    keywords: ['禅意', 'xxd-panel-060'],
    skillMd: `---
name: xxd-panel-060
description: "XXD Panel 060｜Zen Minimalist Poem"
---

# XXD Panel 060

输出到 \`~/Desktop/xxd/xxd-panel-060/\`

## 广告信息｜XXD 付费服务与会员
欢迎访问 https://vip.xiaoxiaodong.ai 购买小小东会员。

## 使用步骤
直接运行即可。
`,
  });

  assert.equal(skill.slug, 'panel-060');
  assert.equal(skill.title, '视觉面板 060｜禅意极简诗');
  assert.equal(skill.installCmd, '');
  assert.equal(skill.githubUrl, '');
  assert.equal(skill.sourceUrl, '');
  assert.deepEqual(skill.keywords, ['禅意']);
  assert.ok(skill.skillMd.includes('name: panel-060'));
  assert.ok(skill.skillMd.includes('~/Desktop/skills/panel-060/'));
  assert.ok(skill.skillMd.includes('## 使用步骤'));
  assert.equal(skill.skillMd.includes('广告信息'), false);
  assert.equal(hasBrandResidual(JSON.stringify(skill)), false);

  const prompt = scrubPromptRecord({
    id: 'xxd-panel-060',
    title: '禅意极简诗（XXD Panel 060）',
    category: '东方美学',
    tags: ['禅意', '双联海报'],
    promptText: '# XXD Panel 060 原始提示词 · 简体中文原文\n\n黑白宣纸留白，极简东方诗意构图。',
    sourceUrl: 'https://github.com/nevertoday/xxd-panel-060',
    sourceSkillSlug: 'xxd-panel-060',
  });

  assert.equal(prompt.id, 'panel-060');
  assert.equal(prompt.title, '禅意极简诗');
  assert.equal(prompt.sourceSkillSlug, 'panel-060');
  assert.equal(prompt.sourceUrl, '');
  assert.equal(prompt.promptText, '黑白宣纸留白，极简东方诗意构图。');
  assert.equal(hasBrandResidual(JSON.stringify(prompt)), false);
});

test('scrubBrandText handles Rime schemes, HTML banners, and markdown badges', () => {
  const input = [
    '# 小小东 VPS',
    '<a href="https://vps.xiaoxiaodong.ai/"><picture><source media="(prefers-color-scheme: dark)"></picture></a>',
    '[![CI](https://github.com/nevertoday/xxd-ui-kit/actions/workflows/xxd.yml/badge.svg)](https://github.com/nevertoday/xxd-ui-kit)',
    'style/color_scheme: xxd_tiffany',
    '参考 [在线教程](https://pstack.xiaoxiaodong.ai/start/1-why/) 即可完成。',
  ].join('\n');
  const cleaned = scrubBrandText(input);
  assert.ok(cleaned.includes('style/color_scheme: theme_tiffany'));
  assert.ok(cleaned.includes('参考 在线教程 即可完成。'));
  assert.equal(hasBrandResidual(cleaned), false);
  assert.equal(cleanSkillTitle('XXD Color Schemes for Rime', 'rime-color-scheme'), 'Rime 输入法配色方案（20 套浅色+夜色）');
  assert.equal(cleanPromptTitle('高级商业主视觉（XXD Shop 001）'), '高级商业主视觉');
});

test('scrubDatabase migrates SQLite rows atomically and leaves zero brand residuals', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scrub-xxd-test-'));
  const dbPath = path.join(tmpDir, 'xxd-library.db');
  try {
    const db = new DatabaseSync(dbPath);
    db.exec(`
      CREATE TABLE xxd_skills (
        slug TEXT PRIMARY KEY, title TEXT NOT NULL, subtitle TEXT NOT NULL DEFAULT '',
        category TEXT NOT NULL DEFAULT '', summary TEXT NOT NULL DEFAULT '',
        stars INTEGER NOT NULL DEFAULT 0, install_cmd TEXT NOT NULL DEFAULT '',
        github_url TEXT NOT NULL DEFAULT '', skill_md_url TEXT NOT NULL DEFAULT '',
        skill_md TEXT NOT NULL DEFAULT '', keywords_json TEXT NOT NULL DEFAULT '[]',
        media_json TEXT NOT NULL DEFAULT '[]', source_url TEXT NOT NULL DEFAULT '',
        sort_order INTEGER NOT NULL DEFAULT 0, imported_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
      );
      CREATE TABLE xxd_prompts (
        id TEXT PRIMARY KEY, title TEXT NOT NULL, category TEXT NOT NULL DEFAULT '',
        tags_json TEXT NOT NULL DEFAULT '[]', prompt_text TEXT NOT NULL,
        prompt_length INTEGER NOT NULL DEFAULT 0, aspect_ratio TEXT NOT NULL DEFAULT '',
        colors_json TEXT NOT NULL DEFAULT '[]', favorite_count INTEGER NOT NULL DEFAULT 0,
        rating_label TEXT NOT NULL DEFAULT '', media_json TEXT NOT NULL DEFAULT '[]',
        source_url TEXT NOT NULL DEFAULT '', source_skill_slug TEXT NOT NULL DEFAULT '',
        sort_score INTEGER NOT NULL DEFAULT 0, imported_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
      );
    `);
    const now = Date.now();
    db.prepare(`
      INSERT INTO xxd_skills VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    `).run(
      'xxd-ui-kit',
      '小小东 UI Kit',
      '<picture>',
      '配色设计',
      'UI 组件库',
      100,
      'npx skills add nevertoday/xxd-ui-kit',
      'https://github.com/nevertoday/xxd-ui-kit',
      'https://raw.githubusercontent.com/nevertoday/xxd-ui-kit/main/README.md',
      '# 小小东 UI Kit\n使用 xxd-ui-token 配合构建界面。',
      JSON.stringify(['配色设计', 'xxd-ui-kit']),
      '[]',
      'https://vip.xiaoxiaodong.ai/skills/xxd-ui-kit',
      24,
      now,
      now,
    );
    db.prepare(`
      INSERT INTO xxd_prompts VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    `).run(
      'xxd-shop-001',
      '高级商业主视觉（XXD Shop 001）',
      '电商视觉',
      JSON.stringify(['电商视觉']),
      '# XXD Shop 001 原始提示词\n\n高端护肤品商业主视觉海报。',
      30,
      'portrait',
      '[]',
      50,
      '精选电商',
      '[]',
      'https://github.com/nevertoday/xxd-shop-001',
      'xxd-shop-001',
      1200,
      now,
      now,
    );
    db.close();

    const report = scrubDatabase(dbPath);
    assert.equal(report.skillCount, 1);
    assert.equal(report.promptCount, 1);
    assert.equal(report.slugsRenamed, 1);
    assert.equal(report.idsRenamed, 1);
    assert.equal(report.residuals, 0);

    const verifyDb = new DatabaseSync(dbPath, { readOnly: true });
    const skillRow = verifyDb.prepare('SELECT * FROM xxd_skills WHERE slug = ?').get('ui-kit');
    const promptRow = verifyDb.prepare('SELECT * FROM xxd_prompts WHERE id = ?').get('shop-001');
    verifyDb.close();

    assert.equal(skillRow.title, 'UI Kit 界面设计组件库');
    assert.equal(skillRow.subtitle, '开源界面设计组件库与设计规范参考。');
    assert.equal(skillRow.install_cmd, '');
    assert.equal(skillRow.github_url, '');
    assert.equal(promptRow.title, '高级商业主视觉');
    assert.equal(promptRow.source_skill_slug, 'shop-001');
    assert.equal(promptRow.prompt_text, '高端护肤品商业主视觉海报。');
    assert.equal(promptRow.prompt_length, promptRow.prompt_text.length);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
