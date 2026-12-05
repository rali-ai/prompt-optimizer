import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../src/config.js';
import { createApp } from '../src/server.js';
import { XXD_LICENSE } from '../src/xxd-db.js';

// Minimal valid raster image byte fixtures (real magic headers)
const SAMPLE_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41,
  0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
  0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

const SAMPLE_WEBP_BYTES = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x14, 0x00, 0x00, 0x00,
  0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
  0x08, 0x00, 0x00, 0x00, 0x30, 0x01, 0x00, 0x9d,
  0x01, 0x2a, 0x01, 0x00,
]);

const SAMPLE_JPEG_BYTES = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
  0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01,
  0x00, 0x01, 0x00, 0x00, 0xff, 0xd9,
]);

const SAMPLE_GIF_BYTES = Buffer.from([
  0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00,
  0x01, 0x00, 0x80, 0x00, 0x00, 0x00, 0x00, 0x00,
  0xff, 0xff, 0xff, 0x2c, 0x00, 0x00, 0x00, 0x00,
  0x01, 0x00, 0x01, 0x00, 0x00, 0x02, 0x02, 0x44,
  0x01, 0x00, 0x3b,
]);

const SAMPLE_SKILL_MD = `---
name: pptx-pro
description: Generate polished consulting decks with XML layouts
version: "1.2.0"
---

# PPTX Pro Skill

Use this skill to craft structured executive presentations.
`;

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'user-sync-api-xxd-test-'));
}

function extractCookieHeader(res) {
  const setCookie = res.headers.get('set-cookie');
  if (!setCookie) return '';
  return setCookie.split(';')[0];
}

async function startTestApp(envOverrides = {}, existingTmpDir = null) {
  const tmpDir = existingTmpDir || makeTempDir();
  const dbPath = path.join(tmpDir, 'nested', 'users.db');
  const config = loadConfig({
    USER_SYNC_HOST: '127.0.0.1',
    USER_SYNC_PORT: '0',
    USER_SYNC_DB_PATH: dbPath,
    ADMIN_USERNAME: 'root_admin',
    ADMIN_PASSWORD: 'AdminPassword123!',
    RATE_LIMIT_MAX: '100',
    RATE_LIMIT_WINDOW_MS: '60000',
    ADMIN_RATE_LIMIT_MAX: '100',
    ...envOverrides,
  });
  const app = createApp(config);
  const { host, port } = await app.listen();
  const baseUrl = `http://${host}:${port}`;

  return {
    app,
    config,
    tmpDir,
    dbPath,
    baseUrl,
    async closeOnly() {
      await app.close();
    },
    async cleanup() {
      await app.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    },
  };
}

async function loginAs(baseUrl, username, password) {
  const res = await fetch(`${baseUrl}/user-api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  assert.equal(res.status, 200);
  const cookie = extractCookieHeader(res);
  const body = await res.json();
  return { cookie, user: body.user };
}

async function registerUser(baseUrl, username, password) {
  const res = await fetch(`${baseUrl}/user-api/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  assert.equal(res.status, 201);
  const cookie = extractCookieHeader(res);
  const body = await res.json();
  return { cookie, user: body.user };
}

function makeLongPrompt(prefix) {
  return (
    prefix +
    ' ' +
    'Ultra-detailed cinematic studio photography with volumetric rim lighting, sharp micro-textures, balanced color grading, editorial composition, 85mm lens, shallow depth of field, rich atmospheric reflections and crisp foreground detail. '.repeat(
      2,
    )
  );
}

test('unauthenticated meta leaks zero content and all member/media routes return 401', async () => {
  const ctx = await startTestApp();
  try {
    const admin = await loginAs(ctx.baseUrl, 'root_admin', 'AdminPassword123!');

    // Import seed data via admin endpoint
    const importRes = await fetch(`${ctx.baseUrl}/user-api/admin/xxd/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        skills: [
          {
            slug: 'pptx-pro',
            title: '秘密商业PPT技能',
            subtitle: 'Executive deck automation',
            category: '办公效率',
            summary: '自动排版汇报演示文稿',
            stars: 980,
            skillMd: SAMPLE_SKILL_MD,
            keywords: ['PPT', 'automation'],
            media: [{ filename: 'skill-cover.png', label: '封面图' }],
          },
        ],
        prompts: [
          {
            id: 'prompt-secret-1',
            title: '绝密赛博朋克海报',
            category: '视觉设计',
            tags: ['赛博', 'neon'],
            promptText: 'SECRET_PROMPT_PAYLOAD_DO_NOT_LEAK neon cyberpunk city',
            aspectRatio: 'portrait',
            media: [{ filename: 'prompt-sample.webp', label: '竖版样张' }],
          },
        ],
        media: [
          {
            filename: 'skill-cover.png',
            dataUrl: `data:image/png;base64,${SAMPLE_PNG_BYTES.toString('base64')}`,
          },
          {
            filename: 'prompt-sample.webp',
            base64: SAMPLE_WEBP_BYTES.toString('base64'),
          },
        ],
      }),
    });
    assert.equal(importRes.status, 200);
    const importBody = await importRes.json();
    assert.deepEqual(importBody, {
      ok: true,
      promptsUpserted: 1,
      skillsUpserted: 1,
      mediaSaved: 2,
      totalPrompts: 1,
      totalSkills: 1,
    });

    // Separate SQLite DB exists alongside users.db
    assert.equal(fs.existsSync(ctx.config.xxdDbPath), true);
    assert.notEqual(path.resolve(ctx.config.xxdDbPath), path.resolve(ctx.config.dbPath));

    // Public /meta returns ONLY counts, license, access metadata - zero content leak
    const metaRes = await fetch(`${ctx.baseUrl}/user-api/xxd/meta`);
    assert.equal(metaRes.status, 200);
    const metaText = await metaRes.text();
    assert.equal(metaText.includes('SECRET_PROMPT_PAYLOAD_DO_NOT_LEAK'), false);
    assert.equal(metaText.includes('秘密商业PPT技能'), false);
    assert.equal(metaText.includes('pptx-pro'), false);
    assert.equal(metaText.includes('skill-cover.png'), false);
    assert.equal(metaText.includes('prompt-sample.webp'), false);
    assert.equal(/小小东|XXD-COM|商业授权/i.test(metaText), false);

    const meta = JSON.parse(metaText);
    assert.deepEqual(Object.keys(meta).sort(), [
      'authenticated',
      'hasAccess',
      'license',
      'mediaCount',
      'minTier',
      'promptCategoryCount',
      'promptCount',
      'skillCategoryCount',
      'skillCount',
      'user',
    ]);
    assert.deepEqual(meta.license, XXD_LICENSE);
    assert.equal(meta.promptCount, 1);
    assert.equal(meta.skillCount, 1);
    assert.equal(meta.promptCategoryCount, 1);
    assert.equal(meta.skillCategoryCount, 1);
    assert.equal(meta.mediaCount, 2);
    assert.equal(metaRes.headers.get('cache-control'), 'no-store');
    assert.equal(meta.minTier, 'free');
    assert.equal(meta.authenticated, false);
    assert.equal(meta.hasAccess, false);
    assert.equal(meta.user, null);

    // Every member-only content & media route must return 401 auth_required unauthenticated
    const protectedUrls = [
      '/user-api/xxd/skills',
      '/user-api/xxd/skills/pptx-pro',
      '/user-api/xxd/skills/pptx-pro/download',
      '/user-api/xxd/prompts',
      '/user-api/xxd/prompts/prompt-secret-1',
      '/user-api/xxd/media/skill-cover.png',
      '/user-api/xxd/media/prompt-sample.webp',
    ];
    for (const u of protectedUrls) {
      const r = await fetch(`${ctx.baseUrl}${u}`);
      assert.equal(r.status, 401, `expected 401 for ${u}`);
      const body = await r.json();
      assert.equal(body.code, 'auth_required', `expected auth_required for ${u}`);
    }

    // HEAD on media also returns 401 unauthenticated
    const headUnauth = await fetch(`${ctx.baseUrl}/user-api/xxd/media/skill-cover.png`, {
      method: 'HEAD',
    });
    assert.equal(headUnauth.status, 401);

    // Admin XXD endpoints reject unauthenticated with 401
    const unauthStats = await fetch(`${ctx.baseUrl}/user-api/admin/xxd/stats`);
    assert.equal(unauthStats.status, 401);
    const unauthImport = await fetch(`${ctx.baseUrl}/user-api/admin/xxd/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ skills: [] }),
    });
    assert.equal(unauthImport.status, 401);
  } finally {
    await ctx.cleanup();
  }
});

test('member tier gating (free vs standard), admin override, disabled account, and persistence across restart', async () => {
  const ctx = await startTestApp();
  let restarted = null;
  try {
    const admin = await loginAs(ctx.baseUrl, 'root_admin', 'AdminPassword123!');
    const freeUser = await registerUser(ctx.baseUrl, 'free_member', 'Password123!');
    const stdUser = await registerUser(ctx.baseUrl, 'std_member', 'Password123!');
    const disabledUser = await registerUser(ctx.baseUrl, 'banned_user', 'Password123!');

    // Upgrade std_member to standard, disable banned_user
    const upgradeRes = await fetch(`${ctx.baseUrl}/user-api/admin/users/${stdUser.user.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ tier: 'standard', tierExpiresAt: null }),
    });
    assert.equal(upgradeRes.status, 200);

    const disableRes = await fetch(`${ctx.baseUrl}/user-api/admin/users/${disabledUser.user.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ disabled: true }),
    });
    assert.equal(disableRes.status, 200);

    // Non-admin cannot access admin XXD routes
    const nonAdminStats = await fetch(`${ctx.baseUrl}/user-api/admin/xxd/stats`, {
      headers: { Cookie: freeUser.cookie },
    });
    assert.equal(nonAdminStats.status, 403);
    const nonAdminImport = await fetch(`${ctx.baseUrl}/user-api/admin/xxd/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freeUser.cookie },
      body: JSON.stringify({ prompts: [] }),
    });
    assert.equal(nonAdminImport.status, 403);

    // Seed content
    const importRes = await fetch(`${ctx.baseUrl}/user-api/admin/xxd/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        skills: [{ slug: 'alpha-skill', title: 'Alpha Skill', skillMd: SAMPLE_SKILL_MD }],
        prompts: [{ id: 'p-1', title: 'Alpha Prompt', promptText: 'Clean minimal architectural poster' }],
        media: [{ filename: 'gate-img.jpg', base64: SAMPLE_JPEG_BYTES.toString('base64') }],
      }),
    });
    assert.equal(importRes.status, 200);

    // Default xxdMinTier === 'free': free_member gets 200 everywhere
    const freeMeta1 = await (
      await fetch(`${ctx.baseUrl}/user-api/xxd/meta`, { headers: { Cookie: freeUser.cookie } })
    ).json();
    assert.equal(freeMeta1.authenticated, true);
    assert.equal(freeMeta1.hasAccess, true);
    assert.equal(freeMeta1.minTier, 'free');

    for (const u of [
      '/user-api/xxd/skills',
      '/user-api/xxd/skills/alpha-skill',
      '/user-api/xxd/skills/alpha-skill/download',
      '/user-api/xxd/prompts',
      '/user-api/xxd/prompts/p-1',
      '/user-api/xxd/media/gate-img.jpg',
    ]) {
      const r = await fetch(`${ctx.baseUrl}${u}`, { headers: { Cookie: freeUser.cookie } });
      assert.equal(r.status, 200, `free user expected 200 for ${u}`);
    }

    // Disabled user token was revoked by token_version bump -> 401; meta shows unauthenticated
    const disMeta = await (
      await fetch(`${ctx.baseUrl}/user-api/xxd/meta`, { headers: { Cookie: disabledUser.cookie } })
    ).json();
    assert.equal(disMeta.authenticated, false);
    assert.equal(disMeta.hasAccess, false);

    // Admin validates invalid xxdMinTier -> 400
    const badTierRes = await fetch(`${ctx.baseUrl}/user-api/admin/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ xxdMinTier: 'super_vip' }),
    });
    assert.equal(badTierRes.status, 400);

    // Admin raises xxdMinTier to 'standard'
    const patchSettings = await fetch(`${ctx.baseUrl}/user-api/admin/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ xxdMinTier: 'standard' }),
    });
    assert.equal(patchSettings.status, 200);
    const settingsBody = await patchSettings.json();
    assert.equal(settingsBody.xxdMinTier, 'standard');

    // free_member now gets hasAccess=false on /meta and 403 tier_required on all content/media routes
    const freeMeta2 = await (
      await fetch(`${ctx.baseUrl}/user-api/xxd/meta`, { headers: { Cookie: freeUser.cookie } })
    ).json();
    assert.equal(freeMeta2.authenticated, true);
    assert.equal(freeMeta2.hasAccess, false);
    assert.equal(freeMeta2.minTier, 'standard');

    for (const u of [
      '/user-api/xxd/skills',
      '/user-api/xxd/skills/alpha-skill',
      '/user-api/xxd/skills/alpha-skill/download',
      '/user-api/xxd/prompts',
      '/user-api/xxd/prompts/p-1',
      '/user-api/xxd/media/gate-img.jpg',
    ]) {
      const r = await fetch(`${ctx.baseUrl}${u}`, { headers: { Cookie: freeUser.cookie } });
      assert.equal(r.status, 403, `free user expected 403 for ${u}`);
      const errBody = await r.json();
      assert.equal(errBody.code, 'tier_required');
      assert.equal(errBody.requiredTier, 'standard');
      assert.equal(errBody.effectiveTier, 'free');
    }

    // standard member gets 200 on all content & media routes
    const stdMeta = await (
      await fetch(`${ctx.baseUrl}/user-api/xxd/meta`, { headers: { Cookie: stdUser.cookie } })
    ).json();
    assert.equal(stdMeta.authenticated, true);
    assert.equal(stdMeta.hasAccess, true);

    for (const u of [
      '/user-api/xxd/skills',
      '/user-api/xxd/skills/alpha-skill',
      '/user-api/xxd/skills/alpha-skill/download',
      '/user-api/xxd/prompts',
      '/user-api/xxd/prompts/p-1',
      '/user-api/xxd/media/gate-img.jpg',
    ]) {
      const r = await fetch(`${ctx.baseUrl}${u}`, { headers: { Cookie: stdUser.cookie } });
      assert.equal(r.status, 200, `standard user expected 200 for ${u}`);
    }

    // Raise to 'internal': admin still gets 200 while standard gets 403
    const patchInternal = await fetch(`${ctx.baseUrl}/user-api/admin/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ xxdMinTier: 'internal' }),
    });
    assert.equal(patchInternal.status, 200);
    const stdBlocked = await fetch(`${ctx.baseUrl}/user-api/xxd/skills`, {
      headers: { Cookie: stdUser.cookie },
    });
    assert.equal(stdBlocked.status, 403);
    const adminAllowed = await fetch(`${ctx.baseUrl}/user-api/xxd/skills`, {
      headers: { Cookie: admin.cookie },
    });
    assert.equal(adminAllowed.status, 200);

    // Restart server against same tmpDir and verify xxdMinTier + imported records persist
    await ctx.closeOnly();
    restarted = await startTestApp({}, ctx.tmpDir);
    const persistedMeta = await (await fetch(`${restarted.baseUrl}/user-api/xxd/meta`)).json();
    assert.equal(persistedMeta.minTier, 'internal');
    assert.equal(persistedMeta.skillCount, 1);
    assert.equal(persistedMeta.promptCount, 1);
  } finally {
    if (restarted) {
      await restarted.cleanup();
    } else {
      await ctx.cleanup();
    }
  }
});

test('admin batch import validates media magic bytes, rejects SVG/non-image/traversal, and upserts idempotently', async () => {
  const ctx = await startTestApp();
  try {
    const admin = await loginAs(ctx.baseUrl, 'root_admin', 'AdminPassword123!');
    const postImport = (payload) =>
      fetch(`${ctx.baseUrl}/user-api/admin/xxd/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
        body: JSON.stringify(payload),
      });

    // Reject empty object
    assert.equal((await postImport({})).status, 400);

    // Reject SVG filename and SVG dataUrl
    const svgBase64 = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').toString('base64');
    assert.equal(
      (await postImport({ media: [{ filename: 'attack.svg', dataUrl: `data:image/svg+xml;base64,${svgBase64}` }] })).status,
      400,
    );

    // Reject disguised SVG / text with .png extension (fails magic byte inspection)
    assert.equal(
      (await postImport({ media: [{ filename: 'fake-image.png', base64: svgBase64 }] })).status,
      400,
    );
    assert.equal(
      (await postImport({ media: [{ filename: 'plain.jpg', base64: Buffer.from('not an image').toString('base64') }] })).status,
      400,
    );

    // Reject path traversal filenames in media uploads
    const pngB64 = SAMPLE_PNG_BYTES.toString('base64');
    for (const badName of ['../escape.png', '..\\escape.png', 'sub/nested.png', '..dot.png', 'a.png']) {
      const r = await postImport({ media: [{ filename: badName, base64: pngB64 }] });
      assert.equal(r.status, 400, `expected 400 for bad media filename ${badName}`);
    }

    // Reject unsafe media reference inside skill/prompt metadata
    assert.equal(
      (
        await postImport({
          skills: [{ slug: 'bad-ref', title: 'Bad Ref', media: [{ filename: '../users.db', label: 'bad' }] }],
        })
      ).status,
      400,
    );

    // Reject > 200 media items per batch
    const tooManyMedia = Array.from({ length: 201 }, (_, i) => ({
      filename: `img-${String(i).padStart(3, '0')}.png`,
      base64: pngB64,
    }));
    assert.equal((await postImport({ media: tooManyMedia })).status, 400);

    // Reject single media > 5 MB
    const oversizedBuf = Buffer.concat([SAMPLE_PNG_BYTES, Buffer.alloc(5 * 1024 * 1024 + 16, 0x41)]);
    assert.equal(
      (await postImport({ media: [{ filename: 'too-big.png', base64: oversizedBuf.toString('base64') }] })).status,
      400,
    );

    // Verify none of the rejected uploads wrote any DB rows or files
    const statsBefore = await (
      await fetch(`${ctx.baseUrl}/user-api/admin/xxd/stats`, { headers: { Cookie: admin.cookie } })
    ).json();
    assert.equal(statsBefore.skillCount, 0);
    assert.equal(statsBefore.promptCount, 0);
    assert.equal(statsBefore.mediaCount, 0);

    // Valid import with PNG, WebP, JPEG, GIF + skills + prompts
    const okRes1 = await postImport({
      skills: [
        { slug: 'demo-skill', title: '初版标题', category: '开发工具', stars: 10, skillMd: '# v1\n' },
      ],
      prompts: [
        { id: 'demo-p1', title: '初版提示词', category: '电商海报', promptText: 'Initial prompt body', favoriteCount: 5 },
      ],
      media: [
        { filename: 'valid-1.png', dataUrl: `data:image/png;base64,${SAMPLE_PNG_BYTES.toString('base64')}` },
        { filename: 'valid-2.webp', base64: SAMPLE_WEBP_BYTES.toString('base64') },
        { filename: 'valid-3.jpeg', base64: SAMPLE_JPEG_BYTES.toString('base64') },
        { filename: 'valid-4.gif', dataUrl: `data:image/gif;base64,${SAMPLE_GIF_BYTES.toString('base64')}` },
      ],
    });
    assert.equal(okRes1.status, 200);
    const okBody1 = await okRes1.json();
    assert.equal(okBody1.mediaSaved, 4);
    assert.equal(okBody1.skillsUpserted, 1);
    assert.equal(okBody1.promptsUpserted, 1);

    // Idempotent upsert: re-import same slug/id with updated values
    const okRes2 = await postImport({
      skills: [
        { slug: 'demo-skill', title: '更新后标题', category: '开发工具', stars: 99, skillMd: '# v2\n' },
      ],
      prompts: [
        { id: 'demo-p1', title: '更新后提示词', category: '电商海报', promptText: 'Updated prompt body', favoriteCount: 42 },
      ],
    });
    assert.equal(okRes2.status, 200);
    const okBody2 = await okRes2.json();
    assert.equal(okBody2.totalSkills, 1);
    assert.equal(okBody2.totalPrompts, 1);

    // Confirm updated values and exact admin stats
    const skillDetail = await (
      await fetch(`${ctx.baseUrl}/user-api/xxd/skills/demo-skill`, { headers: { Cookie: admin.cookie } })
    ).json();
    assert.equal(skillDetail.skill.title, '更新后标题');
    assert.equal(skillDetail.skill.stars, 99);
    assert.equal(skillDetail.skill.skillMd, '# v2\n');

    const promptDetail = await (
      await fetch(`${ctx.baseUrl}/user-api/xxd/prompts/demo-p1`, { headers: { Cookie: admin.cookie } })
    ).json();
    assert.equal(promptDetail.prompt.title, '更新后提示词');
    assert.equal(promptDetail.prompt.favoriteCount, 42);
    assert.equal(promptDetail.prompt.promptText, 'Updated prompt body');

    const statsAfter = await (
      await fetch(`${ctx.baseUrl}/user-api/admin/xxd/stats`, { headers: { Cookie: admin.cookie } })
    ).json();
    assert.equal(statsAfter.skillCount, 1);
    assert.equal(statsAfter.promptCount, 1);
    assert.equal(statsAfter.mediaCount, 4);
    assert.deepEqual(statsAfter.skillCategories, [{ name: '开发工具', count: 1 }]);
    assert.deepEqual(statsAfter.promptCategories, [{ name: '电商海报', count: 1 }]);
  } finally {
    await ctx.cleanup();
  }
});

test('search, filters, sorting, pagination, SKILL.md frontmatter download, media headers, traversal defense, and admin UI card', async () => {
  const ctx = await startTestApp();
  try {
    const admin = await loginAs(ctx.baseUrl, 'root_admin', 'AdminPassword123!');
    const member = await registerUser(ctx.baseUrl, 'reader_user', 'Password123!');

    const longPortraitPrompt = makeLongPrompt('赛博霓虹人像摄影 neon portrait');
    assert.ok(longPortraitPrompt.length > 250);

    const importRes = await fetch(`${ctx.baseUrl}/user-api/admin/xxd/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        skills: [
          {
            slug: 'pptx-pro',
            title: '商业PPT自动生成',
            subtitle: 'Executive deck automation',
            category: '办公效率',
            summary: '支持大纲生成与版式排布',
            stars: 420,
            installCmd: 'npx skills add pptx-pro',
            githubUrl: 'https://github.com/example/pptx-pro',
            skillMd: SAMPLE_SKILL_MD,
            keywords: ['PPT', 'Slides', '100%'],
            media: [{ filename: 'pptx-preview.png', label: '首页预览' }],
            sortOrder: 2,
          },
          {
            slug: 'ui-ux-pro-max',
            title: 'UI/UX 设计系统专家',
            subtitle: 'Design tokens & component craft',
            category: '视觉设计',
            summary: '面向产品经理与前端的界面审查与组件库规范',
            stars: 1500,
            skillMd: '',
            keywords: ['UI', 'Design', 'Figma'],
            sortOrder: 1,
          },
          {
            slug: 'excel-analyst',
            title: '表格数据清洗与透视',
            subtitle: 'Spreadsheet automation',
            category: '办公效率',
            summary: '批量公式校验与图表生成',
            stars: 260,
            skillMd: '---\nname: excel-analyst\n---\n\n# Excel Analyst\n',
            keywords: ['Excel', 'automation'],
            sortOrder: 3,
          },
        ],
        prompts: [
          {
            id: 'pr-portrait',
            title: '赛博霓虹女战士',
            category: '人像摄影',
            tags: ['赛博', 'neon', '人像'],
            promptText: longPortraitPrompt,
            aspectRatio: 'portrait',
            colors: ['#0F766E', '#D96B43'],
            favoriteCount: 310,
            ratingLabel: 'S+',
            media: [{ filename: 'cyber-portrait.webp', label: '竖版成图' }],
            sortScore: 80,
          },
          {
            id: 'pr-landscape',
            title: '极简建筑光影大片',
            category: '建筑空间',
            tags: ['极简', 'architecture'],
            promptText: 'Minimalist concrete museum pavilion in golden hour sunlight, wide angle.',
            aspectRatio: 'landscape',
            favoriteCount: 520,
            sortScore: 95,
          },
          {
            id: 'pr-square',
            title: '国潮茶饮包装渲染',
            category: '电商视觉',
            tags: ['国潮', '包装', 'neon'],
            promptText: 'Chinese modern tea bottle studio 3D render with jade tones and soft rim light.',
            aspectRatio: 'square',
            favoriteCount: 120,
            sortScore: 60,
          },
        ],
        media: [
          { filename: 'pptx-preview.png', base64: SAMPLE_PNG_BYTES.toString('base64') },
          { filename: 'cyber-portrait.webp', base64: SAMPLE_WEBP_BYTES.toString('base64') },
        ],
      }),
    });
    assert.equal(importRes.status, 200);

    // 1. Skills paginated list, sorting, slim payload (no skillMd), and multi-word Chinese+English search
    const skillsPage1 = await (
      await fetch(`${ctx.baseUrl}/user-api/xxd/skills?sort=stars&page=1&pageSize=2`, {
        headers: { Cookie: member.cookie },
      })
    ).json();
    assert.equal(skillsPage1.total, 3);
    assert.equal(skillsPage1.page, 1);
    assert.equal(skillsPage1.pageSize, 2);
    assert.equal(skillsPage1.totalPages, 2);
    assert.deepEqual(
      skillsPage1.items.map((s) => s.slug),
      ['ui-ux-pro-max', 'pptx-pro'],
    );
    assert.equal('skillMd' in skillsPage1.items[0], false);
    assert.equal(skillsPage1.items[0].hasSkillMd, false);
    assert.equal(skillsPage1.items[1].hasSkillMd, true);
    assert.deepEqual(skillsPage1.items[1].media, [
      { url: '/user-api/xxd/media/pptx-preview.png', label: '首页预览' },
    ]);

    // Multi-word Chinese + English AND search
    const skillSearch = await (
      await fetch(`${ctx.baseUrl}/user-api/xxd/skills?q=${encodeURIComponent('商业PPT AUTOMATION')}`, {
        headers: { Cookie: member.cookie },
      })
    ).json();
    assert.equal(skillSearch.total, 1);
    assert.equal(skillSearch.items[0].slug, 'pptx-pro');

    // Escaped LIKE wildcard ('100%') only matches row containing literal '100%'
    const wildcardSearch = await (
      await fetch(`${ctx.baseUrl}/user-api/xxd/skills?q=${encodeURIComponent('100%')}`, {
        headers: { Cookie: member.cookie },
      })
    ).json();
    assert.equal(wildcardSearch.total, 1);
    assert.equal(wildcardSearch.items[0].slug, 'pptx-pro');

    // Category filter
    const officeSkills = await (
      await fetch(`${ctx.baseUrl}/user-api/xxd/skills?category=${encodeURIComponent('办公效率')}`, {
        headers: { Cookie: member.cookie },
      })
    ).json();
    assert.equal(officeSkills.total, 2);

    // 2. SKILL.md download preserves exact YAML frontmatter and strict headers
    const dlRes = await fetch(`${ctx.baseUrl}/user-api/xxd/skills/pptx-pro/download`, {
      headers: { Cookie: member.cookie },
    });
    assert.equal(dlRes.status, 200);
    assert.equal(dlRes.headers.get('content-type'), 'text/markdown; charset=utf-8');
    assert.equal(dlRes.headers.get('content-disposition'), 'attachment; filename="pptx-pro-SKILL.md"');
    assert.equal(dlRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(dlRes.headers.get('cache-control'), 'private, no-store');
    const dlText = await dlRes.text();
    assert.equal(dlText, SAMPLE_SKILL_MD);
    assert.ok(dlText.startsWith('---\nname: pptx-pro\n'));

    // Download on skill without skillMd returns 404
    const dlMissing = await fetch(`${ctx.baseUrl}/user-api/xxd/skills/ui-ux-pro-max/download`, {
      headers: { Cookie: member.cookie },
    });
    assert.equal(dlMissing.status, 404);

    // 3. Prompts search, ratio filter, sort, pagination, slim excerpt vs full detail
    const promptsPopular = await (
      await fetch(`${ctx.baseUrl}/user-api/xxd/prompts?sort=popular&page=1&pageSize=2`, {
        headers: { Cookie: member.cookie },
      })
    ).json();
    assert.equal(promptsPopular.total, 3);
    assert.equal(promptsPopular.totalPages, 2);
    assert.deepEqual(
      promptsPopular.items.map((p) => p.id),
      ['pr-landscape', 'pr-portrait'],
    );
    const portraitItem = promptsPopular.items[1];
    assert.equal('promptText' in portraitItem, false);
    assert.equal(portraitItem.promptExcerpt.length, 180);
    assert.equal(portraitItem.promptLength, longPortraitPrompt.length);
    assert.deepEqual(portraitItem.media, [
      { url: '/user-api/xxd/media/cyber-portrait.webp', label: '竖版成图' },
    ]);

    // Multi-word AND search + ratio filter
    const promptSearch = await (
      await fetch(`${ctx.baseUrl}/user-api/xxd/prompts?q=${encodeURIComponent('赛博 NEON')}&ratio=portrait`, {
        headers: { Cookie: member.cookie },
      })
    ).json();
    assert.equal(promptSearch.total, 1);
    assert.equal(promptSearch.items[0].id, 'pr-portrait');

    // Full prompt detail includes exact full promptText
    const promptDetailRes = await fetch(`${ctx.baseUrl}/user-api/xxd/prompts/pr-portrait`, {
      headers: { Cookie: member.cookie },
    });
    assert.equal(promptDetailRes.status, 200);
    const promptDetail = await promptDetailRes.json();
    assert.equal(promptDetail.prompt.promptText, longPortraitPrompt);
    assert.equal(promptDetail.prompt.promptLength, longPortraitPrompt.length);

    // 4. Media serving headers, bytes, HEAD, and path traversal rejection
    const mediaRes = await fetch(`${ctx.baseUrl}/user-api/xxd/media/cyber-portrait.webp`, {
      headers: { Cookie: member.cookie },
    });
    assert.equal(mediaRes.status, 200);
    assert.equal(mediaRes.headers.get('content-type'), 'image/webp');
    assert.equal(mediaRes.headers.get('cache-control'), 'private, max-age=86400');
    assert.equal(mediaRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(mediaRes.headers.get('content-security-policy'), "default-src 'none'; sandbox");
    const mediaBuf = Buffer.from(await mediaRes.arrayBuffer());
    assert.deepEqual(mediaBuf, SAMPLE_WEBP_BYTES);

    const mediaHead = await fetch(`${ctx.baseUrl}/user-api/xxd/media/pptx-preview.png`, {
      method: 'HEAD',
      headers: { Cookie: member.cookie },
    });
    assert.equal(mediaHead.status, 200);
    assert.equal(mediaHead.headers.get('content-type'), 'image/png');
    assert.equal((await mediaHead.text()).length, 0);

    // Path traversal & invalid filenames rejected with 400 or 404 (never 200)
    const traversalUrls = [
      '/user-api/xxd/media/..%2Fusers.db',
      '/user-api/xxd/media/..%2F..%2Fetc%2Fpasswd',
      '/user-api/xxd/media/..%5Cusers.db',
      '/user-api/xxd/media/sub%2Fpptx-preview.png',
      '/user-api/xxd/media/sub/pptx-preview.png',
      '/user-api/xxd/media/evil.svg',
      '/user-api/xxd/media/..',
    ];
    for (const u of traversalUrls) {
      const r = await fetch(`${ctx.baseUrl}${u}`, { headers: { Cookie: member.cookie } });
      assert.ok(r.status === 400 || r.status === 404, `expected 400/404 for ${u}, got ${r.status}`);
    }

    const missingMedia = await fetch(`${ctx.baseUrl}/user-api/xxd/media/does-not-exist.png`, {
      headers: { Cookie: member.cookie },
    });
    assert.equal(missingMedia.status, 404);

    // 5. Admin HTML includes XXD card with zero inline event handlers and valid CSP nonce
    const adminHtmlRes = await fetch(`${ctx.baseUrl}/user-api/admin`, {
      headers: { Cookie: admin.cookie },
    });
    assert.equal(adminHtmlRes.status, 200);
    const csp = adminHtmlRes.headers.get('content-security-policy') || '';
    const nonceMatch = csp.match(/script-src 'nonce-([^']+)'/);
    assert.ok(nonceMatch);
    const adminHtml = await adminHtmlRes.text();
    assert.ok(adminHtml.includes('视觉提示词与 SKILL 技能库'));
    assert.equal(/小小东|XXD-COM|商业授权/i.test(adminHtml), false);
    assert.ok(adminHtml.includes('id="xxdMinTierSelect"'));
    assert.ok(adminHtml.includes('id="xxdImportFileInput"'));
    assert.ok(adminHtml.includes(`<script nonce="${nonceMatch[1]}">`));
    assert.equal(/\sonclick\s*=/.test(adminHtml), false, 'admin HTML must not contain inline onclick=');
  } finally {
    await ctx.cleanup();
  }
});
