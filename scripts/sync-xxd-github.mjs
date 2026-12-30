#!/usr/bin/env node
/**
 * Official GitHub Sync Script for Xiaoxiaodong (nevertoday/*) SKILLs & Panel Prompts
 * Covered by Commercial Use Authorization: XXD-COM-008
 *
 * Usage:
 *   node scripts/sync-xxd-github.mjs --out <dir> [--concurrency 8] [--skip-media] [--limit 5] [--refresh-repos] [--no-cache] [--no-retry-empty-media]
 *
 * Features:
 *   - Uses GitHub REST API only to list public repos (cached in <out>/repos-cache.json)
 *   - Uses raw.githubusercontent.com directly for SKILL.md, profiles, prompts, and preview images (no REST API quota burn)
 *   - 100% resumable: per-item atomic cache in <out>/.cache/ and deterministic media filenames in <out>/media/
 *   - Emits <out>/skills.json, <out>/prompts.json, <out>/summary.json atomically
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { scrubPromptRecord, scrubSkillRecord } from './lib/scrub-brand.mjs';

const OWNER = 'nevertoday';
const RAW_BASE = `https://raw.githubusercontent.com/${OWNER}`;
const GITHUB_API_BASE = 'https://api.github.com';
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const PREFERRED_IMAGE_BYTES = 800 * 1024;
const SAFE_MEDIA_FILENAME_RE = /^[a-zA-Z0-9._-]{3,140}\.(webp|png|jpg|jpeg|gif)$/i;
const DEFAULT_CONCURRENCY = 8;
const REQUEST_TIMEOUT_MS = 20_000;

const LAYOUT_REPO_NAME = '350-layout-compositions';
const PANEL_SAMPLE_CANDIDATES = [
  { sampleId: '01', file: 'sample-01.jpg', ext: 'jpg' },
  { sampleId: '02', file: 'sample-02.jpg', ext: 'jpg' },
  { sampleId: '01', file: 'sample-01.webp', ext: 'webp' },
  { sampleId: '02', file: 'sample-02.webp', ext: 'webp' },
  { sampleId: '01', file: 'sample-01.png', ext: 'png' },
  { sampleId: '02', file: 'sample-02.png', ext: 'png' },
  { sampleId: '05', file: 'sample-05.png', ext: 'png' },
  { sampleId: '06', file: 'sample-06.png', ext: 'png' },
  { sampleId: '03', file: 'sample-03.png', ext: 'png' },
  { sampleId: '04', file: 'sample-04.png', ext: 'png' },
];

const COLOR_REPO_NAME = 'world-traditional-colors';
const COLOR_SKILLS = [
  { slug: 'xxd-content-series', category: '内容创作', zhTitle: '中国传统色｜内容系列配色', sortOrder: 1 },
  { slug: 'xxd-ui-token', category: '配色设计', zhTitle: '中国传统色｜UI Design Token', sortOrder: 2 },
  { slug: 'xxd-print-packaging', category: '配色设计', zhTitle: '中国传统色｜印刷包装配色', sortOrder: 3 },
  { slug: 'xxd-palette-builder', category: '配色设计', zhTitle: '中国传统色｜色盘构建器', sortOrder: 4 },
  { slug: 'xxd-palette-applier', category: '配色设计', zhTitle: '中国传统色｜色盘落地应用', sortOrder: 5 },
  { slug: 'xxd-existing-design-audit', category: '配色设计', zhTitle: '中国传统色｜既有设计配色审计', sortOrder: 6 },
  { slug: 'xxd-data-viz', category: '配色设计', zhTitle: '中国传统色｜数据可视化配色', sortOrder: 7 },
  { slug: 'xxd-color-brief', category: '配色设计', zhTitle: '中国传统色｜色彩需求简报', sortOrder: 8 },
  { slug: 'xxd-brand-system', category: '配色设计', zhTitle: '中国传统色｜品牌色彩系统', sortOrder: 9 },
  { slug: 'xxd-accessible-color', category: '配色设计', zhTitle: '中国传统色｜无障碍对比度配色', sortOrder: 10 },
];

const FEATURED_REPOS = [
  { name: 'xxd-panel-all', category: '视觉面板', sortOrder: 15 },
  { name: '350-layout-compositions', category: '构图与版式', sortOrder: 16 },
  { name: 'xiaoxiaodong-vps', category: '效率工具', sortOrder: 17 },
  { name: 'xxd-notify', category: '效率工具', sortOrder: 18 },
  { name: 'chrome-store-submission', category: '效率工具', sortOrder: 19 },
  { name: 'writing-dna-skill', category: '内容创作', sortOrder: 20 },
  { name: 'xxd-strip-ai-meta', category: '效率工具', sortOrder: 21 },
  { name: 'xxd-pstack', category: '效率工具', sortOrder: 22 },
  { name: 'dsh-theme-plugin', category: '配色设计', sortOrder: 23 },
  { name: 'xxd-ui-kit', category: '配色设计', sortOrder: 24 },
  { name: 'rime-color-scheme', category: '配色设计', sortOrder: 25 },
  { name: 'claude_skill_vibe-writing', category: '内容创作', sortOrder: 26 },
  { name: 'xxd-chrome-publish', category: '效率工具', sortOrder: 27 },
  { name: 'xxd-image-link-sorter', category: '视觉设计', sortOrder: 28 },
];

const VISUAL_CATEGORY_RULES = [
  {
    category: '东方美学',
    pattern: /国风|水墨|工笔|东方|敦煌|宋代|青绿|传统|宣纸|印章|书法|浮世绘|禅意|中式|汉唐|古风|山水|青花|漆器|缂丝/,
  },
  {
    category: '复古印刷',
    pattern: /复古|印刷|版画|丝网|套印|孔版|risograph|报纸|杂志|胶片|怀旧|老照片|旧书|邮票|铜版|木刻|铅字|纸感|海报纸|做旧/,
  },
  {
    category: '信息视觉',
    pattern: /信息图|图表|图鉴|解剖|蓝图|测绘|示意图|流程图|百科|博物|标本|结构图|数据|手账|笔记|清单|网格|卡片|档案/,
  },
  {
    category: '人像摄影',
    pattern: /人像|肖像|摄影|时尚|电影感|写实|街拍|棚拍|光影|纪实|镜头|特写|胶卷|大片|模特/,
  },
  {
    category: '插画手绘',
    pattern: /插画|手绘|绘本|水彩|水粉|彩铅|粉蜡笔|铅笔|速写|漫画|卡通|涂鸦|儿童|童趣|稚拙|扁平|民间|童话|像素|黏土|毛毡|定格/,
  },
  {
    category: '海报版式',
    pattern: /海报|排版|字体|版式|封面|包豪斯|瑞士|现代主义|几何|拼贴|波普|构成|招贴|平面设计/,
  },
  {
    category: '艺术质感',
    pattern: /油画|厚涂|雕塑|陶瓷|玻璃|金属|刺绣|织物|剪纸|折纸|肌理|抽象|超现实|赛博|故障|荧光|霓虹|3d|微缩|材质|质感/i,
  },
];

// ---------------------------------------------------------------------------
// CLI parsing & atomic file helpers
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const args = {
    out: path.resolve('xxd-github-bundle'),
    concurrency: DEFAULT_CONCURRENCY,
    skipMedia: false,
    skipLayouts: false,
    panelMin: 1,
    limit: null,
    refreshRepos: false,
    noCache: false,
    retryEmptyMedia: true,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--help' || token === '-h') {
      args.help = true;
    } else if (token === '--out' || token === '-o') {
      const val = argv[++i];
      if (!val) throw new Error('Missing value for --out');
      args.out = path.resolve(val);
    } else if (token.startsWith('--out=')) {
      args.out = path.resolve(token.slice('--out='.length));
    } else if (token === '--concurrency' || token === '-c') {
      const n = Number(argv[++i]);
      if (!Number.isFinite(n) || n < 1) throw new Error('Invalid value for --concurrency');
      args.concurrency = Math.min(24, Math.max(1, Math.floor(n)));
    } else if (token.startsWith('--concurrency=')) {
      const n = Number(token.slice('--concurrency='.length));
      if (!Number.isFinite(n) || n < 1) throw new Error('Invalid value for --concurrency');
      args.concurrency = Math.min(24, Math.max(1, Math.floor(n)));
    } else if (token === '--panel-min') {
      const n = Number(argv[++i]);
      if (!Number.isFinite(n) || n < 1) throw new Error('Invalid value for --panel-min');
      args.panelMin = Math.floor(n);
    } else if (token.startsWith('--panel-min=')) {
      const n = Number(token.slice('--panel-min='.length));
      if (!Number.isFinite(n) || n < 1) throw new Error('Invalid value for --panel-min');
      args.panelMin = Math.floor(n);
    } else if (token === '--limit' || token === '-l') {
      const n = Number(argv[++i]);
      if (!Number.isFinite(n) || n < 1) throw new Error('Invalid value for --limit');
      args.limit = Math.floor(n);
    } else if (token.startsWith('--limit=')) {
      const n = Number(token.slice('--limit='.length));
      if (!Number.isFinite(n) || n < 1) throw new Error('Invalid value for --limit');
      args.limit = Math.floor(n);
    } else if (token === '--skip-media') {
      args.skipMedia = true;
    } else if (token === '--skip-layouts') {
      args.skipLayouts = true;
    } else if (token === '--refresh-repos') {
      args.refreshRepos = true;
    } else if (token === '--no-cache') {
      args.noCache = true;
    } else if (token === '--no-retry-empty-media') {
      args.retryEmptyMedia = false;
    } else {
      throw new Error(`Unknown option: ${token}`);
    }
  }
  return args;
}

function printHelp() {
  console.log(`Usage: node scripts/sync-xxd-github.mjs [options]

Options:
  --out <dir>          Output directory (default: ./xxd-github-bundle)
  --concurrency <N>    Concurrent raw fetches (1..24, default: 8)
  --skip-media         Skip downloading preview images
  --limit <N>          Cap items per group for fast smoke testing
  --refresh-repos        Re-fetch GitHub repos list instead of reading repos-cache.json
  --no-cache             Ignore per-item .cache/ checkpoints
  --no-retry-empty-media Skip re-checking images for cached panels that currently have empty media
  --help, -h             Show this help
`);
}

function writeFileAtomic(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, content);
  fs.renameSync(tmpPath, filePath);
}

function writeJsonAtomic(filePath, data) {
  writeFileAtomic(filePath, `${JSON.stringify(data, null, 2)}\n`);
}

function readJsonSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Pure parsing helpers
// ---------------------------------------------------------------------------

export function parseFrontmatter(markdown) {
  const text = String(markdown || '').replace(/^\uFEFF/, '');
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) return { meta: {}, body: text };

  const rawBlock = match[1];
  const body = text.slice(match[0].length);
  const meta = {};
  const lines = rawBlock.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const kv = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1];
    let val = kv[2].trim();

    if (val === '|' || val === '>') {
      const blockLines = [];
      while (i + 1 < lines.length && /^[ \t]+/.test(lines[i + 1])) {
        blockLines.push(lines[++i].replace(/^[ \t]+/, ''));
      }
      val = blockLines.join(val === '>' ? ' ' : '\n').trim();
    } else if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1).replace(/\\"/g, '"').replace(/\\n/g, '\n');
    }
    meta[key] = val;
  }

  return { meta, body };
}

export function cleanPromptMarkdown(raw) {
  let text = String(raw || '').replace(/^\uFEFF/, '').trim();
  if (!text) return '';
  // Strip leading `# Original XXD Panel ...` or `# Original XXD Shop ...` heading
  text = text.replace(/^#\s+Original\s+XXD\s+(?:Panel|Shop)[^\r\n]*\r?\n+/i, '').trim();
  return text;
}

export function detectAspectRatio(text, hint = '') {
  const combined = `${hint || ''} ${text || ''}`;
  if (/(?:16\s*[:：/x×]\s*9|3\s*[:：/x×]\s*2|4\s*[:：/x×]\s*3|横版|横屏|landscape)/i.test(combined)) {
    return 'landscape';
  }
  if (/(?:1\s*[:：/x×]\s*1(?:\s*(?:正方|方形|画幅|构图))|正方形|方形构图|square)/i.test(combined)) {
    return 'square';
  }
  return 'portrait';
}

export function deriveVisualCategory({ traits = [], tagline = '', look = '', promptText = '' }) {
  const highSignal = `${(traits || []).join(' ')} ${tagline || ''}`;
  const lowSignal = `${look || ''} ${promptText || ''}`;

  let bestCategory = '视觉设计';
  let bestScore = 0;

  for (const rule of VISUAL_CATEGORY_RULES) {
    const highMatches = highSignal.match(new RegExp(rule.pattern.source, 'gi')) || [];
    const lowMatches = lowSignal.match(new RegExp(rule.pattern.source, 'gi')) || [];
    const score = highMatches.length * 3 + lowMatches.length;
    if (score > bestScore) {
      bestScore = score;
      bestCategory = rule.category;
    }
  }
  return bestCategory;
}

function dedupeStrings(list) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const s = String(item || '').trim();
    if (!s || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
  }
  return out;
}

function extractHeadingAndSummaryFromMarkdown(md, fallbackTitle, fallbackSummary) {
  const { meta, body } = parseFrontmatter(md);
  const lines = body.split(/\r?\n/);

  let h1 = '';
  let h3 = '';
  let paragraph = '';

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^<(?:div|p|a|img|br|hr|table|tr|td|strong|span|details|summary)\b/i.test(line)) continue;
    if (/^\[!\[/.test(line) || /^!\[/.test(line)) continue;
    if (/^<!--/.test(line)) continue;

    if (!h1 && /^#\s+/.test(line)) {
      h1 = line.replace(/^#\s+/, '').replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\s]+/u, '').trim();
      continue;
    }
    if (!h3 && /^#{2,3}\s+/.test(line) && !/^##\s+(?:Purpose|Overview|Installation|Usage|Quick Start|目录|安装|使用)/i.test(line)) {
      h3 = line.replace(/^#{2,3}\s+/, '').trim();
      continue;
    }
    if (!paragraph && !/^#/.test(line) && !/^```/.test(line) && !/^[-*>|]/.test(line)) {
      const cleaned = line
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/[`*_]/g, '')
        .trim();
      if (cleaned.length >= 8) {
        paragraph = cleaned;
      }
    }
    if (h1 && (h3 || paragraph)) break;
  }

  const title = h1 || meta.title || meta.name || fallbackTitle;
  const subtitle = h3 || meta.description || paragraph || fallbackSummary || '';
  const summary = meta.description || paragraph || h3 || fallbackSummary || '';
  return { meta, title, subtitle: subtitle.slice(0, 260), summary: summary.slice(0, 600) };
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

export function aspectRatioFromDimensions(width, height) {
  const w = Number(width);
  const h = Number(height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return 'portrait';
  const ratio = w / h;
  if (ratio > 1.05) return 'landscape';
  if (ratio < 0.95) return 'portrait';
  return 'square';
}

function encodePathSegments(relPath) {
  return String(relPath || '')
    .replace(/^\/+/, '')
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

export function buildLayoutTaxonomyIndex(taxonomy) {
  const byCategorySlug = new Map();
  const byCategoryTitle = new Map();
  const bySubSlug = new Map();
  const bySubTitle = new Map();

  const categories = Array.isArray(taxonomy?.categories) ? taxonomy.categories : [];
  for (const cat of categories) {
    if (!cat || typeof cat !== 'object') continue;
    if (cat.slug) byCategorySlug.set(String(cat.slug), cat);
    if (cat.title) byCategoryTitle.set(String(cat.title), cat);
    const subs = Array.isArray(cat.subcategories) ? cat.subcategories : [];
    for (const sub of subs) {
      if (!sub || typeof sub !== 'object') continue;
      if (cat.slug && sub.slug) bySubSlug.set(`${cat.slug}:${sub.slug}`, sub);
      if (sub.title) bySubTitle.set(String(sub.title), sub);
    }
  }

  return { byCategorySlug, byCategoryTitle, bySubSlug, bySubTitle };
}

export function buildLayoutCompositionPrompt(item, taxIndex) {
  const name = String(item?.name || '').trim() || `构图版式 ${item?.id || ''}`.trim();
  const category = String(item?.category || '构图与版式').trim();
  const subcategory = String(item?.subcategory || '').trim();
  const catInfo = taxIndex.byCategorySlug.get(String(item?.category_slug || ''))
    || taxIndex.byCategoryTitle.get(category);
  const subInfo = taxIndex.bySubSlug.get(`${item?.category_slug || ''}:${item?.subcategory_slug || ''}`)
    || taxIndex.bySubTitle.get(subcategory);
  const aspect = aspectRatioFromDimensions(item?.width, item?.height);
  const ratioLabel = aspect === 'landscape'
    ? '横版画幅'
    : aspect === 'square'
      ? '方形画幅'
      : '竖版画幅（约 3:4）';

  const catDesc = String(catInfo?.description || '').trim();
  const subDesc = String(subInfo?.description || '').trim();
  const systemDetail = [catDesc, subDesc ? `细分聚焦：${subDesc}` : ''].filter(Boolean).join(' ');

  return [
    `请以「${name}」作为核心版式与视觉骨架，围绕【替换为你的具体主体/主题】生成一张结构清晰、可直接落地的视觉作品。`,
    `构图体系：归属「${category}${subcategory ? ` · ${subcategory}` : ''}」。${systemDetail}`,
    `空间与层级要求：严格按照「${name}」的几何分区与视觉动线排布核心主体、辅助元素与留白区域；明确区分主视觉焦点、次级信息带与负空间呼吸感，避免元素拥挤或视觉重心失衡。`,
    `画幅与排版建议：采用${ratioLabel}构图；若画面包含标题或说明文字，使文字块顺应「${name}」的对齐轴线与比例节奏，保持清晰对比度与可读性；光影、色彩与材质服务于整体结构秩序，边缘利落、主次分明。`,
  ].join('\n');
}

function hasValidImageMagic(buf, ext) {
  if (!buf || buf.length < 12) return false;
  if (ext === 'jpg' || ext === 'jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (ext === 'png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (ext === 'webp') {
    return (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (ext === 'gif') {
    const head6 = buf.subarray(0, 6).toString('ascii');
    return head6 === 'GIF87a' || head6 === 'GIF89a';
  }
  return false;
}

function isValidImageBuffer(buf, ext) {
  if (!buf || buf.length < 16 || buf.length > MAX_IMAGE_BYTES) return false;
  return hasValidImageMagic(buf, ext);
}

function isValidExistingImageFile(filePath, ext) {
  try {
    if (!fs.existsSync(filePath)) return false;
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size < 16 || stat.size > MAX_IMAGE_BYTES) return false;
    const fd = fs.openSync(filePath, 'r');
    try {
      const header = Buffer.alloc(12);
      const bytesRead = fs.readSync(fd, header, 0, 12, 0);
      if (bytesRead < 12) return false;
      return hasValidImageMagic(header, ext);
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Polite HTTP helpers with backoff
// ---------------------------------------------------------------------------

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchWithBackoff(url, options = {}, maxRetries = 3) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (res.status === 404) return res;
      if (res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504) {
        if (attempt >= maxRetries) return res;
        const retryAfter = Number(res.headers.get('retry-after'));
        const waitMs = Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(30_000, retryAfter * 1000)
          : Math.min(15_000, 750 * 2 ** attempt + Math.random() * 400);
        await sleep(waitMs);
        continue;
      }
      return res;
    } catch (err) {
      if (attempt >= maxRetries) throw err;
      await sleep(Math.min(10_000, 600 * 2 ** attempt + Math.random() * 300));
    }
  }
  throw new Error(`Fetch retries exhausted for ${url}`);
}

async function fetchTextOrNull(url) {
  try {
    const res = await fetchWithBackoff(url, {
      headers: { 'User-Agent': 'GoPrmpt-XXD-Sync/1.0' },
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

async function fetchJsonOrNull(url) {
  const txt = await fetchTextOrNull(url);
  if (!txt) return null;
  try {
    return JSON.parse(txt);
  } catch {
    return null;
  }
}

async function downloadBestImage(candidates, mediaDir, baseSlug) {
  // Check if any deterministic file already exists on disk (idempotent resume)
  for (const ext of ['webp', 'jpg', 'png']) {
    const existingName = `${baseSlug}.${ext}`;
    const existingPath = path.join(mediaDir, existingName);
    if (fs.existsSync(existingPath) && fs.statSync(existingPath).size > 0) {
      return existingName;
    }
  }

  let fallbackCandidate = null;
  for (const candidate of candidates) {
    const { url, ext } = candidate;
    try {
      const head = await fetchWithBackoff(url, {
        method: 'HEAD',
        headers: { 'User-Agent': 'GoPrmpt-XXD-Sync/1.0' },
      }, 1);
      if (!head.ok) continue;

      const contentLength = Number(head.headers.get('content-length') || 0);
      if (contentLength > MAX_IMAGE_BYTES) continue;

      // If larger than 800KB and there are more candidates (e.g. a lighter .webp), remember fallback and keep probing
      if (contentLength > PREFERRED_IMAGE_BYTES && ext !== 'webp' && !fallbackCandidate) {
        fallbackCandidate = candidate;
        continue;
      }

      const saved = await downloadSingleImage(url, ext, mediaDir, baseSlug);
      if (saved) return saved;
    } catch {
      // try next candidate
    }
  }

  if (fallbackCandidate) {
    try {
      return await downloadSingleImage(fallbackCandidate.url, fallbackCandidate.ext, mediaDir, baseSlug);
    } catch {
      return null;
    }
  }

  return null;
}

async function downloadSingleImage(url, ext, mediaDir, baseSlug) {
  const filename = `${baseSlug}.${ext}`;
  if (!isSafeMediaFilename(filename)) {
    throw new Error(`Unsafe media filename refused: ${filename}`);
  }
  const res = await fetchWithBackoff(url, {
    headers: { 'User-Agent': 'GoPrmpt-XXD-Sync/1.0' },
  }, 2);
  if (!res.ok) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  if (!isValidImageBuffer(buf, ext)) return null;
  writeFileAtomic(path.join(mediaDir, filename), buf);
  return filename;
}

function findExistingMediaByBase(mediaDir, baseSlug) {
  for (const ext of ['jpg', 'webp', 'png']) {
    const filename = `${baseSlug}.${ext}`;
    if (isSafeMediaFilename(filename) && isValidExistingImageFile(path.join(mediaDir, filename), ext)) {
      return filename;
    }
  }
  return null;
}

export async function downloadPanelImages(rawRepo, mediaDir, paddedNum) {
  const existing01 = findExistingMediaByBase(mediaDir, `panel-${paddedNum}-01`);
  const existing02 = findExistingMediaByBase(mediaDir, `panel-${paddedNum}-02`);
  if (existing01 && existing02) {
    return [
      { filename: existing01, label: '效果示例 1' },
      { filename: existing02, label: '效果示例 2' },
    ];
  }

  const media = [];
  const usedSampleIds = new Set();

  for (const candidate of PANEL_SAMPLE_CANDIDATES) {
    if (media.length >= 2) break;
    if (usedSampleIds.has(candidate.sampleId)) continue;

    const url = `${rawRepo}/assets/examples/${candidate.file}`;
    const slotNum = media.length + 1;
    const slotIdx = String(slotNum).padStart(2, '0');
    const baseSlug = `panel-${paddedNum}-${slotIdx}`;
    const targetName = `${baseSlug}.${candidate.ext}`;
    if (!isSafeMediaFilename(targetName)) continue;

    try {
      const head = await fetchWithBackoff(url, {
        method: 'HEAD',
        headers: { 'User-Agent': 'GoPrmpt-XXD-Sync/1.0' },
      }, 1);
      if (!head.ok) continue;

      const contentLength = Number(head.headers.get('content-length') || 0);
      if (contentLength > MAX_IMAGE_BYTES) continue;

      const targetPath = path.join(mediaDir, targetName);
      if (
        contentLength > 0 &&
        isValidExistingImageFile(targetPath, candidate.ext) &&
        fs.statSync(targetPath).size === contentLength
      ) {
        usedSampleIds.add(candidate.sampleId);
        media.push({ filename: targetName, label: `效果示例 ${slotNum}` });
        continue;
      }

      const saved = await downloadSingleImage(url, candidate.ext, mediaDir, baseSlug);
      if (saved) {
        usedSampleIds.add(candidate.sampleId);
        media.push({ filename: saved, label: `效果示例 ${slotNum}` });
      }
    } catch {
      // try next candidate
    }
  }

  return media;
}

async function runPool(items, concurrency, worker) {
  let cursor = 0;
  const results = new Array(items.length);
  const runners = Array.from({ length: Math.min(concurrency, Math.max(1, items.length)) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
  return results;
}

// ---------------------------------------------------------------------------
// Repo discovery (cached + synthetic fallback)
// ---------------------------------------------------------------------------

function buildSyntheticRepoList() {
  const repos = [];
  for (let i = 1; i <= 514; i++) {
    repos.push({
      name: `xxd-panel-${String(i).padStart(3, '0')}`,
      description: '',
      stargazers_count: 0,
      default_branch: 'main',
    });
  }
  for (let i = 1; i <= 10; i++) {
    repos.push({
      name: `xxd-shop-${String(i).padStart(3, '0')}`,
      description: '',
      stargazers_count: 0,
      default_branch: 'main',
    });
  }
  repos.push({
    name: COLOR_REPO_NAME,
    description: '中国传统色设计 SKILL 集合',
    stargazers_count: 0,
    default_branch: 'main',
  });
  for (const f of FEATURED_REPOS) {
    repos.push({
      name: f.name,
      description: '',
      stargazers_count: 0,
      default_branch: 'main',
    });
  }
  return repos;
}

async function loadOwnerRepos(outDir, refreshRepos) {
  const cachePath = path.join(outDir, 'repos-cache.json');
  if (!refreshRepos) {
    const cached = readJsonSafe(cachePath);
    if (Array.isArray(cached?.repos) && cached.repos.length > 0) {
      console.log(`[sync-xxd] Loaded ${cached.repos.length} repos from cache: ${cachePath}`);
      return cached.repos;
    }
  }

  const headers = {
    'User-Agent': 'GoPrmpt-XXD-Sync/1.0',
    Accept: 'application/vnd.github+json',
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  const allRepos = [];
  let apiFailed = false;

  for (let page = 1; page <= 10; page++) {
    const url = `${GITHUB_API_BASE}/users/${OWNER}/repos?per_page=100&page=${page}&type=public`;
    try {
      const res = await fetchWithBackoff(url, { headers }, 2);
      if (!res.ok) {
        console.warn(`[sync-xxd] GitHub API page ${page} returned HTTP ${res.status} (rate remaining=${res.headers.get('x-ratelimit-remaining') ?? 'unknown'})`);
        apiFailed = true;
        break;
      }
      const batch = await res.json();
      if (!Array.isArray(batch) || batch.length === 0) break;
      for (const r of batch) {
        allRepos.push({
          name: r.name,
          description: r.description || '',
          stargazers_count: Number(r.stargazers_count || 0),
          default_branch: r.default_branch || 'main',
          updated_at: r.updated_at || null,
        });
      }
      if (batch.length < 100) break;
    } catch (err) {
      console.warn(`[sync-xxd] GitHub API page ${page} failed: ${err.message}`);
      apiFailed = true;
      break;
    }
  }

  if (allRepos.length > 0 && !apiFailed) {
    writeJsonAtomic(cachePath, {
      owner: OWNER,
      fetchedAt: new Date().toISOString(),
      count: allRepos.length,
      repos: allRepos,
    });
    console.log(`[sync-xxd] Fetched ${allRepos.length} repos from GitHub API and cached to ${cachePath}`);
    return allRepos;
  }

  // Fallback to existing cache if available, otherwise synthetic catalog (raw.githubusercontent.com still works)
  const existingCache = readJsonSafe(cachePath);
  if (Array.isArray(existingCache?.repos) && existingCache.repos.length > 0) {
    console.warn(`[sync-xxd] Falling back to previous repos-cache.json (${existingCache.repos.length} repos)`);
    return existingCache.repos;
  }

  console.warn('[sync-xxd] GitHub API unavailable; falling back to deterministic raw repo list (stars default to 0).');
  return buildSyntheticRepoList();
}

// ---------------------------------------------------------------------------
// Per-group processors
// ---------------------------------------------------------------------------

function readCachedItem(cacheDir, key, mediaDir, skipMedia, noCache) {
  if (noCache) return null;
  const cached = readJsonSafe(path.join(cacheDir, `${key}.json`));
  if (!cached || !cached.skill) return null;
  if (!skipMedia && Array.isArray(cached.skill.media) && cached.skill.media.length > 0) {
    const allPresent = cached.skill.media.every((m) => {
      const full = path.join(mediaDir, m.filename);
      return fs.existsSync(full) && fs.statSync(full).size > 0;
    });
    if (!allPresent) return null;
  }
  return cached;
}

function writeCachedItem(cacheDir, key, payload) {
  writeJsonAtomic(path.join(cacheDir, `${key}.json`), payload);
}

export async function processPanelRepo(repo, { mediaDir, cacheDir, skipMedia, noCache, retryEmptyMedia = true }) {
  const match = repo.name.match(/^xxd-panel-(\d+)$/i);
  if (!match) return null;
  const panelNum = Number(match[1]);
  const paddedNum = String(panelNum).padStart(3, '0');
  const branch = repo.default_branch || 'main';
  const rawRepo = `${RAW_BASE}/${repo.name}/${branch}`;

  const cached = readCachedItem(cacheDir, `panel-${paddedNum}`, mediaDir, skipMedia, noCache);
  if (cached) {
    let dirty = false;
    // Refresh dynamic stars from repos list if updated
    if (repo.stargazers_count > 0 && cached.skill.stars !== repo.stargazers_count) {
      cached.skill.stars = repo.stargazers_count;
      if (cached.prompt) {
        cached.prompt.favoriteCount = repo.stargazers_count;
        cached.prompt.ratingLabel = repo.stargazers_count >= 50 ? '精选面板' : '官方面板';
        cached.prompt.sortScore = 1000 + repo.stargazers_count * 10 - panelNum;
      }
      dirty = true;
    }
    const cachedMedia = Array.isArray(cached.skill.media) ? cached.skill.media : [];
    if (!skipMedia && retryEmptyMedia && cachedMedia.length === 0) {
      const retriedMedia = await downloadPanelImages(rawRepo, mediaDir, paddedNum);
      if (retriedMedia.length > 0) {
        cached.skill.media = retriedMedia;
        if (cached.prompt) cached.prompt.media = retriedMedia;
        dirty = true;
      }
    }
    if (dirty) {
      writeCachedItem(cacheDir, `panel-${paddedNum}`, cached);
    }
    return cached;
  }

  const [skillMd, profile, originalPromptRaw] = await Promise.all([
    fetchTextOrNull(`${rawRepo}/SKILL.md`),
    fetchJsonOrNull(`${rawRepo}/references/readme-profile.json`),
    fetchTextOrNull(`${rawRepo}/references/original-prompt/zh-CN.md`),
  ]);

  if (!skillMd) return null;

  let promptRaw = originalPromptRaw;
  if (!promptRaw) {
    promptRaw = await fetchTextOrNull(`${rawRepo}/references/${repo.name}-prompt.zh-CN.md`);
  }
  if (!promptRaw) {
    promptRaw = await fetchTextOrNull(`${rawRepo}/README.md`);
  }

  const { meta } = parseFrontmatter(skillMd);
  const zh = profile?.['zh-CN'] || profile?.zh || profile?.en || null;

  let zhName = String(zh?.name || '').trim();
  if (!zhName && meta.description) {
    const descMatch = meta.description.match(/XXD\s+Panel\s+\d+\s*[｜|]\s*([^:：—–-]+)/i);
    if (descMatch) zhName = descMatch[1].trim();
  }
  if (!zhName) zhName = `视觉面板 ${paddedNum}`;

  const traits = Array.isArray(zh?.traits) ? zh.traits.map((t) => String(t || '').trim()).filter(Boolean) : [];
  const usageHints = Array.isArray(zh?.good) ? zh.good.map((g) => String(g || '').trim()).filter(Boolean) : [];
  const subtitle = String(zh?.tagline || profile?.short_description || repo.description || '').trim();
  const summary = String(zh?.look || zh?.tagline || profile?.short_description || meta.description || repo.description || '').trim();

  const media = skipMedia ? [] : await downloadPanelImages(rawRepo, mediaDir, paddedNum);

  const stars = Number(repo.stargazers_count || 0);
  const skill = {
    slug: repo.name,
    title: `XXD Panel ${paddedNum}｜${zhName}`,
    subtitle,
    category: '视觉面板',
    summary,
    stars,
    installCmd: `npx skills add ${OWNER}/${repo.name} --skill ${repo.name}`,
    githubUrl: `https://github.com/${OWNER}/${repo.name}`,
    skillMdUrl: `${rawRepo}/SKILL.md`,
    skillMd,
    keywords: dedupeStrings([...traits, '视觉面板']),
    usageHints,
    media,
    sourceUrl: `https://vip.xiaoxiaodong.ai/skills/${repo.name}`,
    sortOrder: panelNum + 100,
  };

  const promptText = cleanPromptMarkdown(promptRaw);
  const prompt = promptText
    ? {
        id: `xxd-panel-${paddedNum}`,
        title: `${zhName}（XXD Panel ${paddedNum}）`,
        category: deriveVisualCategory({ traits, tagline: subtitle, look: zh?.look, promptText }),
        tags: dedupeStrings([...traits, '视觉面板', '双联海报']),
        promptText,
        aspectRatio: detectAspectRatio(promptText),
        favoriteCount: stars,
        ratingLabel: stars >= 50 ? '精选面板' : '官方面板',
        media,
        sourceUrl: `https://github.com/${OWNER}/${repo.name}`,
        sourceSkillSlug: repo.name,
        sortScore: 1000 + stars * 10 - panelNum,
      }
    : null;

  const result = { skill, prompt };
  writeCachedItem(cacheDir, `panel-${paddedNum}`, result);
  return result;
}

async function processColorSkill(spec, colorRepo, { cacheDir, noCache }) {
  const branch = colorRepo?.default_branch || 'main';
  const skillMdUrl = `${RAW_BASE}/${COLOR_REPO_NAME}/${branch}/skills/${spec.slug}/SKILL.md`;
  const stars = Number(colorRepo?.stargazers_count || 0);

  const cached = readCachedItem(cacheDir, `color-${spec.slug}`, '', true, noCache);
  if (cached) {
    if (stars > 0) cached.skill.stars = stars;
    return cached;
  }

  const skillMd = await fetchTextOrNull(skillMdUrl);
  if (!skillMd) return null;

  const { meta } = parseFrontmatter(skillMd);
  const description = String(meta.description || '').trim();
  const skill = {
    slug: spec.slug,
    title: spec.zhTitle || meta.name || spec.slug,
    subtitle: description.slice(0, 240),
    category: spec.category,
    summary: description,
    stars,
    installCmd: `npx skills add ${OWNER}/${COLOR_REPO_NAME} --skill ${spec.slug}`,
    githubUrl: `https://github.com/${OWNER}/${COLOR_REPO_NAME}/tree/${branch}/skills/${spec.slug}`,
    skillMdUrl,
    skillMd,
    keywords: dedupeStrings([spec.category, '中国传统色', spec.slug]),
    media: [],
    sourceUrl: `https://vip.xiaoxiaodong.ai/skills/${spec.slug}`,
    sortOrder: spec.sortOrder,
  };

  const result = { skill, prompt: null };
  writeCachedItem(cacheDir, `color-${spec.slug}`, result);
  return result;
}

async function processShopRepo(repo, { mediaDir, cacheDir, skipMedia, noCache }) {
  const match = repo.name.match(/^xxd-shop-(\d+)$/i);
  if (!match) return null;
  const shopNum = Number(match[1]);
  const paddedNum = String(shopNum).padStart(3, '0');
  const branch = repo.default_branch || 'main';
  const rawRepo = `${RAW_BASE}/${repo.name}/${branch}`;

  const cached = readCachedItem(cacheDir, `shop-${paddedNum}`, mediaDir, skipMedia, noCache);
  if (cached) {
    if (repo.stargazers_count > 0) {
      cached.skill.stars = repo.stargazers_count;
      if (cached.prompt) {
        cached.prompt.favoriteCount = repo.stargazers_count;
        cached.prompt.sortScore = 1200 + repo.stargazers_count * 10 - shopNum;
      }
    }
    return cached;
  }

  const [skillMd, readmeMd, promptRaw, manifest] = await Promise.all([
    fetchTextOrNull(`${rawRepo}/SKILL.md`),
    fetchTextOrNull(`${rawRepo}/README.md`),
    fetchTextOrNull(`${rawRepo}/references/original-prompt/zh-CN.md`),
    fetchJsonOrNull(`${rawRepo}/assets/examples/manifest.json`),
  ]);

  if (!skillMd && !readmeMd) return null;

  const { meta } = parseFrontmatter(skillMd || '');
  const parsedReadme = extractHeadingAndSummaryFromMarkdown(
    readmeMd || skillMd || '',
    `XXD Shop ${paddedNum}`,
    meta.description || repo.description || '',
  );

  const title = parsedReadme.title.includes('XXD Shop')
    ? parsedReadme.title
    : `XXD Shop ${paddedNum}｜${parsedReadme.title}`;
  const shortName = title.replace(/^XXD\s+Shop\s+\d+\s*[｜|]\s*/i, '').trim() || `电商视觉 ${paddedNum}`;
  const subtitle = parsedReadme.subtitle || meta.description || repo.description || '';
  const summary = parsedReadme.summary || meta.description || repo.description || '';

  const manifestItems = Array.isArray(manifest?.items) ? manifest.items : [];
  const manifestCategories = dedupeStrings(
    manifestItems.map((it) => it?.cat?.zh || it?.use?.zh).filter(Boolean),
  ).slice(0, 6);

  const media = [];
  if (!skipMedia) {
    const selectedItems = [...manifestItems]
      .sort((a, b) => Number(Boolean(b?.hero)) - Number(Boolean(a?.hero)))
      .filter((it) => typeof it?.file === 'string' && it.file.trim())
      .slice(0, 2);

    if (selectedItems.length > 0) {
      for (let i = 0; i < selectedItems.length; i++) {
        const item = selectedItems[i];
        const idx = String(i + 1).padStart(2, '0');
        const baseName = item.file.replace(/\.(png|jpe?g|webp)$/i, '');
        const origExt = (item.file.match(/\.(png|jpe?g|webp)$/i)?.[1] || 'png').toLowerCase().replace('jpeg', 'jpg');
        const candidates = [
          { url: `${rawRepo}/assets/examples/preview/${baseName}.webp`, ext: 'webp' },
          { url: `${rawRepo}/assets/examples/preview/${baseName}.jpg`, ext: 'jpg' },
          { url: `${rawRepo}/assets/examples/${item.file}`, ext: origExt },
        ];
        const filename = await downloadBestImage(candidates, mediaDir, `shop-${paddedNum}-${idx}`);
        if (filename) {
          const label = item?.use?.zh || item?.product?.zh || `电商示例 ${i + 1}`;
          media.push({ filename, label });
        }
      }
    } else {
      for (const idx of ['01', '02']) {
        const candidates = [
          { url: `${rawRepo}/assets/examples/sample-${idx}.webp`, ext: 'webp' },
          { url: `${rawRepo}/assets/examples/sample-${idx}.jpg`, ext: 'jpg' },
          { url: `${rawRepo}/assets/examples/sample-${idx}.png`, ext: 'png' },
        ];
        const filename = await downloadBestImage(candidates, mediaDir, `shop-${paddedNum}-${idx}`);
        if (filename) media.push({ filename, label: `电商示例 ${Number(idx)}` });
      }
    }
  }

  const stars = Number(repo.stargazers_count || 0);
  const skill = {
    slug: repo.name,
    title,
    subtitle,
    category: '电商视觉',
    summary,
    stars,
    installCmd: skillMd
      ? `npx skills add ${OWNER}/${repo.name} --skill ${repo.name}`
      : `git clone https://github.com/${OWNER}/${repo.name}.git`,
    githubUrl: `https://github.com/${OWNER}/${repo.name}`,
    skillMdUrl: `${rawRepo}/${skillMd ? 'SKILL.md' : 'README.md'}`,
    skillMd: skillMd || readmeMd || '',
    keywords: dedupeStrings(['电商视觉', ...manifestCategories]),
    media,
    sourceUrl: `https://vip.xiaoxiaodong.ai/skills/${repo.name}`,
    sortOrder: 40 + shopNum,
  };

  let promptText = cleanPromptMarkdown(promptRaw);
  if (!promptText) {
    const altPrompt = await fetchTextOrNull(`${rawRepo}/references/${repo.name}-prompt.zh-CN.md`);
    promptText = cleanPromptMarkdown(altPrompt);
  }

  const prompt = promptText
    ? {
        id: `xxd-shop-${paddedNum}`,
        title: `${shortName}（XXD Shop ${paddedNum}）`,
        category: '电商视觉',
        tags: dedupeStrings(['电商视觉', '商业主视觉', ...manifestCategories]),
        promptText,
        aspectRatio: detectAspectRatio(promptText, selectedAspectHint(manifestItems)),
        favoriteCount: stars,
        ratingLabel: stars >= 50 ? '精选电商' : '官方电商',
        media,
        sourceUrl: `https://github.com/${OWNER}/${repo.name}`,
        sourceSkillSlug: repo.name,
        sortScore: 1200 + stars * 10 - shopNum,
      }
    : null;

  const result = { skill, prompt };
  writeCachedItem(cacheDir, `shop-${paddedNum}`, result);
  return result;
}

function selectedAspectHint(items) {
  if (!Array.isArray(items) || items.length === 0) return '';
  return String(items[0]?.ratio || '');
}

async function processFeaturedRepo(spec, repo, { cacheDir, noCache }) {
  const branch = repo?.default_branch || 'main';
  const rawRepo = `${RAW_BASE}/${spec.name}/${branch}`;
  const stars = Number(repo?.stargazers_count || 0);

  const cached = readCachedItem(cacheDir, `featured-${spec.name}`, '', true, noCache);
  if (cached) {
    if (stars > 0) cached.skill.stars = stars;
    return cached;
  }

  const skillMd = await fetchTextOrNull(`${rawRepo}/SKILL.md`);
  let content = skillMd;
  let docPath = 'SKILL.md';

  if (!content) {
    const zhReadme = await fetchTextOrNull(`${rawRepo}/README.zh-CN.md`);
    if (zhReadme) {
      content = zhReadme;
      docPath = 'README.zh-CN.md';
    }
  }
  if (!content) {
    const enReadme = await fetchTextOrNull(`${rawRepo}/README.md`);
    if (enReadme) {
      content = enReadme;
      docPath = 'README.md';
    }
  }
  if (!content) return null;

  const parsed = extractHeadingAndSummaryFromMarkdown(content, spec.name, repo?.description || '');
  const skill = {
    slug: spec.name,
    title: parsed.title || spec.name,
    subtitle: parsed.subtitle || repo?.description || '',
    category: spec.category,
    summary: parsed.summary || repo?.description || '',
    stars,
    installCmd: skillMd
      ? `npx skills add ${OWNER}/${spec.name}`
      : `git clone https://github.com/${OWNER}/${spec.name}.git`,
    githubUrl: `https://github.com/${OWNER}/${spec.name}`,
    skillMdUrl: `${rawRepo}/${docPath}`,
    skillMd: content,
    keywords: dedupeStrings([spec.category, spec.name]),
    media: [],
    sourceUrl: `https://github.com/${OWNER}/${spec.name}`,
    sortOrder: spec.sortOrder,
  };

  const result = { skill, prompt: null };
  writeCachedItem(cacheDir, `featured-${spec.name}`, result);
  return result;
}

async function processLayoutCompositions(layoutRepo, { mediaDir, cacheDir, skipMedia, noCache, limit, concurrency }) {
  const branch = layoutRepo?.default_branch || 'main';
  const rawRepo = `${RAW_BASE}/${LAYOUT_REPO_NAME}/${branch}`;
  const catalogCachePath = path.join(cacheDir, 'layout-catalog.json');
  const taxonomyCachePath = path.join(cacheDir, 'layout-taxonomy.json');

  let catalog = !noCache ? readJsonSafe(catalogCachePath) : null;
  let taxonomy = !noCache ? readJsonSafe(taxonomyCachePath) : null;

  if (!Array.isArray(catalog) || catalog.length === 0) {
    catalog = await fetchJsonOrNull(`${rawRepo}/v2/catalog.json`);
    if (Array.isArray(catalog) && catalog.length > 0) {
      writeJsonAtomic(catalogCachePath, catalog);
    }
  }
  if (!taxonomy || !Array.isArray(taxonomy.categories)) {
    taxonomy = await fetchJsonOrNull(`${rawRepo}/v2/taxonomy.json`);
    if (taxonomy && Array.isArray(taxonomy.categories)) {
      writeJsonAtomic(taxonomyCachePath, taxonomy);
    }
  }

  if (!Array.isArray(catalog) || catalog.length === 0) {
    throw new Error(`Failed to fetch ${LAYOUT_REPO_NAME}/v2/catalog.json`);
  }

  const taxIndex = buildLayoutTaxonomyIndex(taxonomy);
  const selected = limit ? catalog.slice(0, limit) : catalog;
  console.log(`[sync-xxd] Group E: syncing ${selected.length} 350-layout-compositions items...`);

  let doneLayouts = 0;
  const errors = [];
  const results = await runPool(selected, concurrency, async (item) => {
    const rawId = String(item?.id || '').trim();
    const numId = Number(rawId);
    const paddedId = Number.isFinite(numId) && numId > 0
      ? String(Math.trunc(numId)).padStart(3, '0')
      : rawId.replace(/[^a-zA-Z0-9_-]/g, '');
    if (!paddedId) return null;

    try {
      const name = String(item.name || '').trim() || `构图版式 ${paddedId}`;
      const category = String(item.category || '构图与版式').trim();
      const subcategory = String(item.subcategory || '').trim();
      const media = [];

      if (!skipMedia && typeof item.thumbnail === 'string' && item.thumbnail.trim()) {
        const baseSlug = `layout-${paddedId}`;
        const targetName = `${baseSlug}.jpg`;
        if (isSafeMediaFilename(targetName)) {
          const targetPath = path.join(mediaDir, targetName);
          let filename = null;
          if (isValidExistingImageFile(targetPath, 'jpg')) {
            filename = targetName;
          } else {
            const thumbUrl = `${rawRepo}/${encodePathSegments(item.thumbnail)}`;
            filename = await downloadSingleImage(thumbUrl, 'jpg', mediaDir, baseSlug);
          }
          if (filename) {
            media.push({ filename, label: `${name} 构图示意` });
          }
        }
      }

      const promptText = buildLayoutCompositionPrompt(item, taxIndex);
      const numericOrder = Number.isFinite(numId) ? Math.trunc(numId) : 0;
      const prompt = {
        id: `xxd-layout-${paddedId}`,
        title: `${name}（构图版式 ${paddedId}）`,
        category,
        tags: dedupeStrings([category, subcategory, '350种构图', '版式参考']),
        promptText,
        aspectRatio: aspectRatioFromDimensions(item.width, item.height),
        favoriteCount: Math.max(1, 500 - numericOrder),
        ratingLabel: '350构图库',
        media,
        sourceUrl: `https://github.com/${OWNER}/${LAYOUT_REPO_NAME}`,
        sourceSkillSlug: LAYOUT_REPO_NAME,
        sortScore: 850 - numericOrder,
      };

      doneLayouts++;
      if (doneLayouts % 50 === 0 || doneLayouts === selected.length) {
        console.log(`[sync-xxd] Group E progress: ${doneLayouts}/${selected.length} layouts processed`);
      }
      return prompt;
    } catch (err) {
      doneLayouts++;
      errors.push({ group: 'E', id: `xxd-layout-${paddedId}`, error: err.message });
      return null;
    }
  });

  return {
    prompts: results.filter(Boolean),
    errors,
  };
}

// ---------------------------------------------------------------------------
// Main orchestrator
// ---------------------------------------------------------------------------

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }

  const startedAt = Date.now();
  const mediaDir = path.join(args.out, 'media');
  const cacheDir = path.join(args.out, '.cache');
  fs.mkdirSync(args.out, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });
  if (!args.skipMedia) fs.mkdirSync(mediaDir, { recursive: true });

  console.log(`[sync-xxd] Output: ${args.out} | concurrency=${args.concurrency} | skipMedia=${args.skipMedia}${args.limit ? ` | limit=${args.limit}` : ''}`);

  const repos = await loadOwnerRepos(args.out, args.refreshRepos);
  const repoMap = new Map(repos.map((r) => [r.name.toLowerCase(), r]));

  const applyLimit = (arr) => (args.limit ? arr.slice(0, args.limit) : arr);

  // Group A: xxd-panel-* sorted naturally
  let panelRepos = repos
    .filter((r) => /^xxd-panel-\d+$/i.test(r.name))
    .filter((r) => Number(r.name.match(/\d+/)[0]) >= args.panelMin)
    .sort((a, b) => Number(a.name.match(/\d+/)[0]) - Number(b.name.match(/\d+/)[0]));
  panelRepos = applyLimit(panelRepos);

  // Group B: zhongguo-traditional-colors 10 skills
  const colorRepo = repoMap.get(COLOR_REPO_NAME) || { name: COLOR_REPO_NAME, default_branch: 'main', stargazers_count: 0 };
  const colorSpecs = applyLimit(COLOR_SKILLS);

  // Group C: xxd-shop-* sorted naturally
  let shopRepos = repos
    .filter((r) => /^xxd-shop-\d+$/i.test(r.name))
    .sort((a, b) => Number(a.name.match(/\d+/)[0]) - Number(b.name.match(/\d+/)[0]));
  shopRepos = applyLimit(shopRepos);

  // Group D: Featured utility / toolkit repos
  const featuredSpecs = applyLimit(FEATURED_REPOS);

  const ctx = {
    mediaDir,
    cacheDir,
    skipMedia: args.skipMedia,
    noCache: args.noCache,
    retryEmptyMedia: args.retryEmptyMedia,
    limit: args.limit,
    concurrency: args.concurrency,
  };
  const skills = [];
  const prompts = [];
  const errors = [];

  // Run Group B, C, D first (fast, high-value top-sorted core skills)
  console.log(`[sync-xxd] Group B: syncing ${colorSpecs.length} traditional color skills...`);
  const colorResults = await runPool(colorSpecs, args.concurrency, async (spec) => {
    try {
      return await processColorSkill(spec, colorRepo, ctx);
    } catch (err) {
      errors.push({ group: 'B', id: spec.slug, error: err.message });
      return null;
    }
  });
  for (const r of colorResults) {
    if (r?.skill) skills.push(r.skill);
  }

  console.log(`[sync-xxd] Group D: syncing ${featuredSpecs.length} featured toolkit repos...`);
  const featuredResults = await runPool(featuredSpecs, args.concurrency, async (spec) => {
    const repo = repoMap.get(spec.name.toLowerCase()) || { name: spec.name, default_branch: 'main', stargazers_count: 0 };
    try {
      return await processFeaturedRepo(spec, repo, ctx);
    } catch (err) {
      errors.push({ group: 'D', id: spec.name, error: err.message });
      return null;
    }
  });
  for (const r of featuredResults) {
    if (r?.skill) skills.push(r.skill);
  }

  console.log(`[sync-xxd] Group C: syncing ${shopRepos.length} xxd-shop-* repos...`);
  const shopResults = await runPool(shopRepos, args.concurrency, async (repo) => {
    try {
      return await processShopRepo(repo, ctx);
    } catch (err) {
      errors.push({ group: 'C', id: repo.name, error: err.message });
      return null;
    }
  });
  for (const r of shopResults) {
    if (r?.skill) skills.push(r.skill);
    if (r?.prompt) prompts.push(r.prompt);
  }

  // Group A: xxd-panel-* with transparent progress every 25 repos
  console.log(`[sync-xxd] Group A: syncing ${panelRepos.length} xxd-panel-* repos...`);
  let donePanels = 0;
  const panelResults = await runPool(panelRepos, args.concurrency, async (repo) => {
    try {
      const res = await processPanelRepo(repo, ctx);
      donePanels++;
      if (donePanels % 25 === 0 || donePanels === panelRepos.length) {
        console.log(`[sync-xxd] Group A progress: ${donePanels}/${panelRepos.length} panels processed`);
      }
      return res;
    } catch (err) {
      donePanels++;
      errors.push({ group: 'A', id: repo.name, error: err.message });
      return null;
    }
  });
  for (const r of panelResults) {
    if (r?.skill) skills.push(r.skill);
    if (r?.prompt) prompts.push(r.prompt);
  }

  // Group E: 350-layout-compositions visual composition prompts + JPG thumbnails
  let layoutPrompts = [];
  if (!args.skipLayouts) {
    const layoutRepo = repoMap.get(LAYOUT_REPO_NAME) || { name: LAYOUT_REPO_NAME, default_branch: 'main', stargazers_count: 0 };
    try {
      const layoutRes = await processLayoutCompositions(layoutRepo, ctx);
      layoutPrompts = layoutRes.prompts;
      prompts.push(...layoutPrompts);
      errors.push(...layoutRes.errors);
    } catch (err) {
      errors.push({ group: 'E', id: LAYOUT_REPO_NAME, error: err.message });
    }
  }

  const cleanSkills = skills
    .map((s) => scrubSkillRecord(s))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.slug.localeCompare(b.slug));
  const cleanPrompts = prompts
    .map((p) => scrubPromptRecord(p))
    .sort((a, b) => b.sortScore - a.sortScore || a.id.localeCompare(b.id));

  const mediaFiles = !args.skipMedia && fs.existsSync(mediaDir)
    ? fs.readdirSync(mediaDir).filter((f) => !f.endsWith('.tmp') && isSafeMediaFilename(f))
    : [];

  const summary = {
    format: 'goprmpt-vault-bundle-v1',
    syncedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    counts: {
      totalSkills: cleanSkills.length,
      totalPrompts: cleanPrompts.length,
      mediaFiles: mediaFiles.length,
      groupA_panels: panelResults.filter((r) => r?.skill).length,
      groupB_colorSkills: colorResults.filter((r) => r?.skill).length,
      groupC_shops: shopResults.filter((r) => r?.skill).length,
      groupD_featured: featuredResults.filter((r) => r?.skill).length,
      groupE_layouts: layoutPrompts.length,
      errors: errors.length,
    },
    errors: errors.slice(0, 50),
  };

  writeJsonAtomic(path.join(args.out, 'skills.json'), cleanSkills);
  writeJsonAtomic(path.join(args.out, 'prompts.json'), cleanPrompts);
  writeJsonAtomic(path.join(args.out, 'summary.json'), summary);

  console.log('[sync-xxd] Done:', JSON.stringify(summary.counts));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('[sync-xxd] Fatal error:', err);
    process.exit(1);
  });
}
