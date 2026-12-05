import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { detectImageMimeByMagic } from './announcements.js';
import { getEffectiveTier, tierMeetsRequirement } from './membership.js';
import { PayloadError } from './sanitize.js';
import { SAFE_MEDIA_FILENAME_RE, XXD_LICENSE, isSafeMediaFilename } from './xxd-db.js';

export { SAFE_MEDIA_FILENAME_RE, isSafeMediaFilename };

export const MAX_XXD_IMPORT_BODY_BYTES = 25 * 1024 * 1024;
export const MAX_XXD_MEDIA_BYTES = 5 * 1024 * 1024;
export const MAX_XXD_MEDIA_PER_BATCH = 200;

const ALLOWED_DECLARED_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

const BASE64_WHITESPACE_RE = /\s+/g;
const BASE64_CANONICAL_RE = /^[A-Za-z0-9+/]+={0,2}$/;

const SKILL_DOWNLOAD_RE = /^\/user-api\/xxd\/skills\/([^/]+)\/download$/;
const SKILL_DETAIL_RE = /^\/user-api\/xxd\/skills\/([^/]+)$/;
const PROMPT_DETAIL_RE = /^\/user-api\/xxd\/prompts\/([^/]+)$/;
const MEDIA_PATH_RE = /^\/user-api\/xxd\/media\/(.+)$/;

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function resolveSafeMediaPath(mediaDir, filename) {
  if (!isSafeMediaFilename(filename)) return null;
  const rootDir = path.resolve(mediaDir);
  const resolved = path.resolve(rootDir, filename);
  if (!resolved.startsWith(rootDir + path.sep)) {
    return null;
  }
  return resolved;
}

function parseMediaUploadEntry(entry, index, mediaDir) {
  if (!isPlainObject(entry)) {
    throw new PayloadError(`media[${index}] 必须为对象`, 400);
  }
  const filename = typeof entry.filename === 'string' ? entry.filename.trim() : '';
  const targetPath = resolveSafeMediaPath(mediaDir, filename);
  if (!targetPath) {
    throw new PayloadError(`media[${index}] 文件名不合法：${filename || '(空)'}`, 400);
  }

  let rawBase64 = '';
  if (entry.dataUrl !== undefined && entry.dataUrl !== null && entry.dataUrl !== '') {
    if (typeof entry.dataUrl !== 'string') {
      throw new PayloadError(`media[${index}].dataUrl 必须为字符串`, 400);
    }
    const trimmed = entry.dataUrl.trim();
    const commaIdx = trimmed.indexOf(',');
    if (commaIdx <= 0 || commaIdx > 128) {
      throw new PayloadError(`media[${index}] dataUrl 格式无效`, 400);
    }
    const headerMatch = trimmed.slice(0, commaIdx).match(/^data:([^;,]+);base64$/i);
    if (!headerMatch) {
      throw new PayloadError(`media[${index}] dataUrl 仅支持 base64 图片格式`, 400);
    }
    const declaredMime = headerMatch[1].trim().toLowerCase();
    if (!ALLOWED_DECLARED_MIMES.has(declaredMime)) {
      throw new PayloadError(`media[${index}] 仅支持 PNG、JPEG、WebP 或 GIF 图片`, 400);
    }
    rawBase64 = trimmed.slice(commaIdx + 1);
  } else if (entry.base64 !== undefined && entry.base64 !== null && entry.base64 !== '') {
    if (typeof entry.base64 !== 'string') {
      throw new PayloadError(`media[${index}].base64 必须为字符串`, 400);
    }
    rawBase64 = entry.base64;
  } else {
    throw new PayloadError(`media[${index}] 必须提供 dataUrl 或 base64 字段`, 400);
  }

  const compact = rawBase64.replace(BASE64_WHITESPACE_RE, '');
  if (!compact || compact.length % 4 !== 0 || !BASE64_CANONICAL_RE.test(compact)) {
    throw new PayloadError(`media[${index}] base64 数据无效`, 400);
  }

  const maxBase64Len = Math.ceil(MAX_XXD_MEDIA_BYTES / 3) * 4 + 4;
  if (compact.length > maxBase64Len) {
    throw new PayloadError(`media[${index}] (${filename}) 超过 5 MB 大小限制`, 400);
  }

  const buffer = Buffer.from(compact, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_XXD_MEDIA_BYTES) {
    throw new PayloadError(`media[${index}] (${filename}) 图片体积无效或超过 5 MB 限制`, 400);
  }

  const detectedMime = detectImageMimeByMagic(buffer);
  if (!detectedMime) {
    throw new PayloadError(`media[${index}] (${filename}) 文件头校验失败，仅允许 PNG/JPEG/WebP/GIF`, 400);
  }

  return {
    filename,
    targetPath,
    buffer,
    mime: detectedMime,
  };
}

function writeFileAtomicSync(targetPath, buffer) {
  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true });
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

function countMediaFiles(mediaDir) {
  try {
    const entries = fs.readdirSync(mediaDir, { withFileTypes: true });
    let count = 0;
    for (const entry of entries) {
      if (entry.isFile() && isSafeMediaFilename(entry.name)) {
        count += 1;
      }
    }
    return count;
  } catch (err) {
    if (err?.code === 'ENOENT') return 0;
    throw err;
  }
}

function toSafeDownloadSlug(slug) {
  return String(slug || '')
    .replace(/^(?:xxd|xiaoxiaodong)[-_]+/i, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'skill';
}

export function createXxdRouteHandler({
  db,
  xxdDb,
  xxdMediaDir,
  authenticate,
  requireAdmin,
  sendJson,
  readJsonBody,
  decodePathParam,
  serializeUser,
}) {
  function sendStatusOrJson(req, res, statusCode, payload) {
    if ((req.method || 'GET').toUpperCase() === 'HEAD') {
      res.writeHead(statusCode, { 'Cache-Control': 'no-store' });
      res.end();
      return;
    }
    sendJson(res, statusCode, payload);
  }

  function requireXxdMember(req, res) {
    const userRow = authenticate(req);
    if (!userRow) {
      sendStatusOrJson(req, res, 401, {
        error: '请先注册并登录高词会员账号后查看会员专属内容',
        code: 'auth_required',
      });
      return null;
    }
    if (userRow.disabled) {
      sendStatusOrJson(req, res, 403, {
        error: '账号已被停用',
        code: 'account_disabled',
      });
      return null;
    }
    const minTier = db.getXxdMinTier();
    const now = Date.now();
    if (userRow.role !== 'admin' && !tierMeetsRequirement(userRow, minTier, now)) {
      sendStatusOrJson(req, res, 403, {
        error: '该会员专属内容需要更高会员等级',
        code: 'tier_required',
        requiredTier: minTier,
        effectiveTier: getEffectiveTier(userRow, now),
      });
      return null;
    }
    return userRow;
  }

  let cachedMediaCount = null;
  let cachedMediaCountAt = 0;
  const MEDIA_COUNT_CACHE_TTL_MS = 2000;

  function getCachedMediaCount() {
    const now = Date.now();
    if (cachedMediaCount !== null && now - cachedMediaCountAt < MEDIA_COUNT_CACHE_TTL_MS) {
      return cachedMediaCount;
    }
    cachedMediaCount = countMediaFiles(xxdMediaDir);
    cachedMediaCountAt = now;
    return cachedMediaCount;
  }

  return async function handleXxdRequest(req, res, url, pathname, method) {
    if (!pathname.startsWith('/user-api/xxd/') && !pathname.startsWith('/user-api/admin/xxd/')) {
      return false;
    }

    if (method === 'GET' && pathname === '/user-api/xxd/meta') {
      const userRow = authenticate(req);
      const activeUser = userRow && !userRow.disabled ? userRow : null;
      const minTier = db.getXxdMinTier();
      const now = Date.now();
      const authenticated = Boolean(activeUser);
      const hasAccess = Boolean(
        activeUser &&
          (activeUser.role === 'admin' || tierMeetsRequirement(activeUser, minTier, now)),
      );
      const stats = xxdDb.getStats();
      sendJson(res, 200, {
        license: XXD_LICENSE,
        promptCount: stats.promptCount,
        skillCount: stats.skillCount,
        promptCategoryCount: stats.promptCategories.length,
        skillCategoryCount: stats.skillCategories.length,
        mediaCount: getCachedMediaCount(),
        minTier,
        authenticated,
        hasAccess,
        user: activeUser ? serializeUser(activeUser, now) : null,
      });
      return true;
    }

    if (method === 'GET' && pathname === '/user-api/xxd/skills') {
      const member = requireXxdMember(req, res);
      if (!member) return true;
      const result = xxdDb.listSkills({
        q: url.searchParams.get('q') || '',
        category: url.searchParams.get('category') || '',
        sort: url.searchParams.get('sort') || '',
        page: url.searchParams.get('page'),
        pageSize: url.searchParams.get('pageSize'),
      });
      sendJson(res, 200, { ...result, license: XXD_LICENSE });
      return true;
    }

    const skillDownloadMatch = pathname.match(SKILL_DOWNLOAD_RE);
    if (method === 'GET' && skillDownloadMatch) {
      const member = requireXxdMember(req, res);
      if (!member) return true;
      const slug = decodePathParam(skillDownloadMatch[1]);
      const skill = xxdDb.getSkillBySlug(slug);
      if (!skill || !skill.skillMd) {
        sendJson(res, 404, { error: '未找到对应的 SKILL.md 文件' });
        return true;
      }
      const safeSlug = toSafeDownloadSlug(skill.slug);
      const bodyBuf = Buffer.from(skill.skillMd, 'utf8');
      res.writeHead(200, {
        'Content-Type': 'text/markdown; charset=utf-8',
        'Content-Disposition': `attachment; filename="${safeSlug}-SKILL.md"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
        'Content-Length': bodyBuf.length,
      });
      res.end(bodyBuf);
      return true;
    }

    const skillDetailMatch = pathname.match(SKILL_DETAIL_RE);
    if (method === 'GET' && skillDetailMatch) {
      const member = requireXxdMember(req, res);
      if (!member) return true;
      const slug = decodePathParam(skillDetailMatch[1]);
      const skill = xxdDb.getSkillBySlug(slug);
      if (!skill) {
        sendJson(res, 404, { error: '未找到对应的 SKILL' });
        return true;
      }
      sendJson(res, 200, { skill, license: XXD_LICENSE });
      return true;
    }

    if (method === 'GET' && pathname === '/user-api/xxd/prompts') {
      const member = requireXxdMember(req, res);
      if (!member) return true;
      const result = xxdDb.listPrompts({
        q: url.searchParams.get('q') || '',
        category: url.searchParams.get('category') || '',
        ratio: url.searchParams.get('ratio') || '',
        sort: url.searchParams.get('sort') || '',
        page: url.searchParams.get('page'),
        pageSize: url.searchParams.get('pageSize'),
      });
      sendJson(res, 200, { ...result, license: XXD_LICENSE });
      return true;
    }

    const promptDetailMatch = pathname.match(PROMPT_DETAIL_RE);
    if (method === 'GET' && promptDetailMatch) {
      const member = requireXxdMember(req, res);
      if (!member) return true;
      const id = decodePathParam(promptDetailMatch[1]);
      const prompt = xxdDb.getPromptById(id);
      if (!prompt) {
        sendJson(res, 404, { error: '未找到对应的提示词' });
        return true;
      }
      sendJson(res, 200, { prompt, license: XXD_LICENSE });
      return true;
    }

    const mediaMatch = pathname.match(MEDIA_PATH_RE);
    if ((method === 'GET' || method === 'HEAD') && mediaMatch) {
      const member = requireXxdMember(req, res);
      if (!member) return true;
      const filename = decodePathParam(mediaMatch[1]);
      const resolved = resolveSafeMediaPath(xxdMediaDir, filename);
      if (!resolved) {
        sendStatusOrJson(req, res, 400, { error: '无效的媒体文件名' });
        return true;
      }
      const rootDir = path.resolve(xxdMediaDir);
      let realRoot;
      let realTarget;
      try {
        realRoot = await fs.promises.realpath(rootDir);
        realTarget = await fs.promises.realpath(resolved);
      } catch (err) {
        if (err?.code === 'ENOENT') {
          sendStatusOrJson(req, res, 404, { error: '媒体文件不存在' });
          return true;
        }
        throw err;
      }
      if (!realTarget.startsWith(realRoot + path.sep)) {
        sendStatusOrJson(req, res, 400, { error: '无效的媒体文件名' });
        return true;
      }
      let stat;
      try {
        stat = await fs.promises.stat(realTarget);
      } catch (err) {
        if (err?.code === 'ENOENT') {
          sendStatusOrJson(req, res, 404, { error: '媒体文件不存在' });
          return true;
        }
        throw err;
      }
      if (!stat.isFile()) {
        sendStatusOrJson(req, res, 404, { error: '媒体文件不存在' });
        return true;
      }
      const buf = await fs.promises.readFile(realTarget);
      const mime = detectImageMimeByMagic(buf);
      if (!mime) {
        sendStatusOrJson(req, res, 404, { error: '媒体文件不存在' });
        return true;
      }
      res.writeHead(200, {
        'Content-Type': mime,
        'Content-Length': buf.length,
        'Cache-Control': 'private, max-age=86400',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
      });
      res.end(method === 'HEAD' ? undefined : buf);
      return true;
    }

    if (method === 'GET' && pathname === '/user-api/admin/xxd/stats') {
      const adminRow = requireAdmin(req, res);
      if (!adminRow) return true;
      const stats = xxdDb.getStats();
      sendJson(res, 200, {
        ...stats,
        mediaCount: countMediaFiles(xxdMediaDir),
        minTier: db.getXxdMinTier(),
        license: XXD_LICENSE,
      });
      return true;
    }

    if (method === 'POST' && pathname === '/user-api/admin/xxd/import') {
      const adminRow = requireAdmin(req, res);
      if (!adminRow) return true;
      const body = await readJsonBody(req, MAX_XXD_IMPORT_BODY_BYTES);

      const hasSkills = body.skills !== undefined;
      const hasPrompts = body.prompts !== undefined;
      const hasMedia = body.media !== undefined;
      if (!hasSkills && !hasPrompts && !hasMedia) {
        throw new PayloadError('导入请求必须至少包含 prompts、skills 或 media 字段', 400);
      }

      if (hasSkills && !Array.isArray(body.skills)) {
        throw new PayloadError('skills 必须为数组', 400);
      }
      if (hasPrompts && !Array.isArray(body.prompts)) {
        throw new PayloadError('prompts 必须为数组', 400);
      }
      if (hasMedia && !Array.isArray(body.media)) {
        throw new PayloadError('media 必须为数组', 400);
      }

      const rawMedia = hasMedia ? body.media : [];
      if (rawMedia.length > MAX_XXD_MEDIA_PER_BATCH) {
        throw new PayloadError(`单次批量导入最多允许 ${MAX_XXD_MEDIA_PER_BATCH} 张媒体图片`, 400);
      }

      // Validate all media entries before touching disk or database
      const parsedMedia = rawMedia.map((entry, idx) =>
        parseMediaUploadEntry(entry, idx, xxdMediaDir),
      );

      // Atomically validate and upsert skills & prompts into xxd-library.db
      const { skillsUpserted, promptsUpserted } = xxdDb.upsertBatch({
        skills: hasSkills ? body.skills : [],
        prompts: hasPrompts ? body.prompts : [],
      });

      // Persist validated images atomically
      if (parsedMedia.length > 0) {
        fs.mkdirSync(xxdMediaDir, { recursive: true });
        for (const item of parsedMedia) {
          writeFileAtomicSync(item.targetPath, item.buffer);
        }
        cachedMediaCount = null;
      }

      const stats = xxdDb.getStats();
      sendJson(res, 200, {
        ok: true,
        promptsUpserted,
        skillsUpserted,
        mediaSaved: parsedMedia.length,
        totalPrompts: stats.promptCount,
        totalSkills: stats.skillCount,
      });
      return true;
    }

    return false;
  };
}
