/**
 * GoPrmpt × 晓晓东精选库（vip.xiaoxiaodong.ai）礼貌分批导出脚本
 *
 * 授权说明：仅限已获得商业使用授权（XXD-COM-008）的账号在本人已登录的
 * https://vip.xiaoxiaodong.ai/ 页面 Chrome / Edge DevTools Console 中运行。
 *
 * 使用方式：
 * 1. 登录 https://vip.xiaoxiaodong.ai/，按 F12 打开 DevTools -> Console。
 * 2. 根据需要修改下方 CONFIG 参数（例如 START_PAGE / MAX_ITEMS / SORT）。
 * 3. 复制整段代码粘贴并回车执行；控制台会持续打印进度。
 * 4. 每累计约 15 MB 会自动触发一次下载：xxd-prompts-batch-part1.json、part2.json ...
 * 5. 如需中途优雅停止并导出已抓到的内容，在控制台执行：window.__xxdExporterAbort()
 * 6. 导出的 JSON 分片可直接上传至 GoPrmpt 管理后台 `/user-api/admin`「批量导入」，
 *    或通过 CLI 导入：`node scripts/import-xxd-bundle.mjs --json xxd-prompts-batch-part1.json`
 */
(async () => {
  const CONFIG = {
    START_PAGE: 1,          // 起始页码（从 1 开始，续跑时可改为上次结束页 + 1）
    MAX_ITEMS: 1000,        // 本次最多导出条数（建议 1000–3000）
    PAGE_SIZE: 36,          // 每页条数（与站点 /api/catalog 默认一致）
    SORT: 'popular',        // 排序：'popular' | 'recommended' | 'latest'
    INCLUDE_THUMBS: true,   // 是否内嵌首张 WebP 缩略图（base64 dataUrl，单张约 20–40 KB）
    CONCURRENCY: 2,         // 礼貌并发数（建议 1–3，避免给源站造成压力）
    DELAY_MS: 350,          // 请求间隔基准毫秒数（附带随机抖动）
    CHUNK_MAX_BYTES: 15 * 1024 * 1024, // 单个分片约 15 MB（远低于后端 25 MB / Nginx 30 MB 上限）
    MAX_MEDIA_PER_CHUNK: 200,          // 单个分片最多 200 张图片（与后端 MAX_XXD_MEDIA_PER_BATCH 对齐）
    MAX_THUMB_BYTES: 1024 * 1024,      // 单张缩略图上限 1 MB，超出自动跳过
    MAX_RETRIES: 4,         // 429 / 503 指数退避重试次数
    FILE_PREFIX: 'xxd-prompts-batch',
  };

  if (!/xiaoxiaodong\.ai$/i.test(location.hostname)) {
    console.warn(
      '[XXD Exporter] 当前域名不是 vip.xiaoxiaodong.ai（当前：%s），若非镜像站请切换到已登录的 vip.xiaoxiaodong.ai 页面后运行。',
      location.hostname,
    );
  }

  let aborted = false;
  window.__xxdExporterAbort = () => {
    aborted = true;
    console.warn('[XXD Exporter] 收到停止指令，将在当前请求结束后导出已抓取的数据...');
  };

  const encoder = new TextEncoder();
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const politeDelay = () =>
    sleep(CONFIG.DELAY_MS + Math.floor(Math.random() * 150));

  function sanitizeFilenameSegment(raw) {
    return String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80);
  }

  function normalizeAspectRatio(raw, text = '') {
    const src = `${raw || ''} ${text || ''}`.toLowerCase();
    if (/16\s*[:：/x×]\s*9|3\s*[:：/x×]\s*2|4\s*[:：/x×]\s*3|landscape|横版|横屏/.test(src)) {
      return 'landscape';
    }
    if (/1\s*[:：/x×]\s*1|square|方形|正方/.test(src)) {
      return 'square';
    }
    return 'portrait';
  }

  function extFromMimeOrPath(mime, urlPath) {
    const m = String(mime || '').toLowerCase();
    if (m.includes('webp')) return 'webp';
    if (m.includes('jpeg') || m.includes('jpg')) return 'jpg';
    if (m.includes('png')) return 'png';
    const match = String(urlPath || '').match(/\.(webp|jpe?g|png)(?:[?#].*)?$/i);
    if (match) {
      const ext = match[1].toLowerCase();
      return ext === 'jpeg' ? 'jpg' : ext;
    }
    return 'webp';
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error || new Error('FileReader 失败'));
      reader.readAsDataURL(blob);
    });
  }

  async function fetchWithRetry(url, responseType = 'json') {
    for (let attempt = 0; attempt <= CONFIG.MAX_RETRIES; attempt++) {
      if (aborted) return { ok: false, status: 0, aborted: true };
      let res;
      try {
        res = await fetch(url, {
          credentials: 'include',
          headers: responseType === 'json' ? { Accept: 'application/json' } : undefined,
        });
      } catch (err) {
        if (attempt >= CONFIG.MAX_RETRIES) {
          return { ok: false, status: 0, error: err?.message || String(err) };
        }
        const waitMs = Math.min(30000, 1000 * 2 ** attempt + Math.random() * 500);
        console.warn(`[XXD Exporter] 网络异常，${Math.round(waitMs)}ms 后重试 (${attempt + 1}/${CONFIG.MAX_RETRIES}): ${url}`);
        await sleep(waitMs);
        continue;
      }

      if (res.status === 401 || res.status === 403) {
        return { ok: false, status: res.status, authError: true };
      }

      if (res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504) {
        if (attempt >= CONFIG.MAX_RETRIES) {
          return { ok: false, status: res.status };
        }
        const retryAfterSec = Number(res.headers.get('Retry-After'));
        const waitMs =
          Number.isFinite(retryAfterSec) && retryAfterSec > 0
            ? Math.min(60000, retryAfterSec * 1000)
            : Math.min(30000, 1200 * 2 ** attempt + Math.random() * 600);
        console.warn(`[XXD Exporter] 收到 HTTP ${res.status}，退避等待 ${Math.round(waitMs)}ms (${attempt + 1}/${CONFIG.MAX_RETRIES}): ${url}`);
        await sleep(waitMs);
        continue;
      }

      if (!res.ok) {
        return { ok: false, status: res.status };
      }

      if (responseType === 'blob') {
        return { ok: true, status: res.status, data: await res.blob() };
      }
      return { ok: true, status: res.status, data: await res.json() };
    }
    return { ok: false, status: 0 };
  }

  function resolveUrl(pathOrUrl) {
    if (!pathOrUrl) return '';
    try {
      return new URL(String(pathOrUrl), location.origin).toString();
    } catch {
      return '';
    }
  }

  function extractCatalogItems(payload) {
    if (!payload) return [];
    if (Array.isArray(payload)) return payload;
    const candidates = [
      payload.items,
      payload.list,
      payload.records,
      payload.styles,
      payload.prompts,
      payload.data?.items,
      payload.data?.list,
      payload.data?.records,
      payload.data,
    ];
    for (const c of candidates) {
      if (Array.isArray(c)) return c;
    }
    return [];
  }

  function pickDetailFromBundle(bundle, item) {
    if (!bundle || typeof bundle !== 'object') return {};
    const targetIds = new Set(
      [item.id, item.slug, item.styleId, item.key].filter(Boolean).map(String),
    );

    if (Array.isArray(bundle)) {
      return (
        bundle.find((entry) =>
          entry && [entry.id, entry.slug, entry.styleId, entry.key].some((v) => targetIds.has(String(v))),
        ) || bundle[0] || {}
      );
    }

    const list = bundle.items || bundle.styles || bundle.prompts || bundle.list;
    if (Array.isArray(list)) {
      return (
        list.find((entry) =>
          entry && [entry.id, entry.slug, entry.styleId, entry.key].some((v) => targetIds.has(String(v))),
        ) || list[0] || {}
      );
    }

    for (const id of targetIds) {
      if (bundle[id] && typeof bundle[id] === 'object') return bundle[id];
      if (bundle.map?.[id] && typeof bundle.map[id] === 'object') return bundle.map[id];
    }

    return bundle.data && typeof bundle.data === 'object' && !Array.isArray(bundle.data)
      ? bundle.data
      : bundle;
  }

  function extractPromptText(item, detail) {
    const candidates = [
      detail?.promptText,
      detail?.prompt_text,
      detail?.promptZh,
      detail?.prompt_zh,
      detail?.zhPrompt,
      detail?.zh?.prompt,
      detail?.['zh-CN']?.prompt,
      detail?.prompt,
      detail?.fullPrompt,
      detail?.content,
      item?.promptText,
      item?.prompt_text,
      item?.promptZh,
      item?.prompt,
    ];
    for (const val of candidates) {
      if (typeof val === 'string' && val.trim()) return val.trim();
      if (val && typeof val === 'object') {
        const nested = val['zh-CN'] || val.zh || val.cn || val.text || val.en;
        if (typeof nested === 'string' && nested.trim()) return nested.trim();
      }
    }
    return '';
  }

  function extractStringList(raw) {
    if (Array.isArray(raw)) {
      return raw.map((x) => (typeof x === 'string' ? x.trim() : String(x?.name || x?.label || '').trim())).filter(Boolean);
    }
    if (typeof raw === 'string' && raw.trim()) {
      return raw.split(/[,，、|/]+/).map((s) => s.trim()).filter(Boolean);
    }
    return [];
  }

  function pickThumbPath(item, detail) {
    const candidates = [
      item?.thumbPath,
      detail?.thumbPath,
      item?.thumb,
      detail?.thumb,
      item?.cover,
      detail?.cover,
      item?.thumbnail,
      detail?.thumbnail,
      item?.previewUrl,
      detail?.previewUrl,
      Array.isArray(item?.thumbs) ? item.thumbs[0] : null,
      Array.isArray(detail?.thumbs) ? detail.thumbs[0] : null,
      Array.isArray(item?.images) ? (typeof item.images[0] === 'string' ? item.images[0] : item.images[0]?.thumbPath || item.images[0]?.url) : null,
      Array.isArray(detail?.images) ? (typeof detail.images[0] === 'string' ? detail.images[0] : detail.images[0]?.thumbPath || detail.images[0]?.url) : null,
    ];
    for (const c of candidates) {
      if (typeof c === 'string' && c.trim()) return c.trim();
    }
    return '';
  }

  // 分片下载器：单片达 ~15 MB 或 200 张图自动落盘释放内存，直接兼容 /user-api/admin/xxd/import
  let chunkPart = 1;
  let chunkPrompts = [];
  let chunkMedia = [];
  let chunkMediaSeen = new Set();
  let chunkBytes = 256;
  const downloadedFiles = [];

  async function flushChunk(reason = '') {
    if (chunkPrompts.length === 0 && chunkMedia.length === 0) return;
    const partNo = chunkPart++;
    const filename = `${CONFIG.FILE_PREFIX}-part${partNo}.json`;
    const payload = {
      format: 'goprmpt-xxd-bundle-v1',
      source: 'vip.xiaoxiaodong.ai',
      exportedAt: new Date().toISOString(),
      part: partNo,
      sort: CONFIG.SORT,
      startPage: CONFIG.START_PAGE,
      skills: [],
      prompts: chunkPrompts,
      media: chunkMedia,
    };

    const jsonStr = JSON.stringify(payload);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 15_000);

    const mb = (blob.size / (1024 * 1024)).toFixed(2);
    console.log(
      `[XXD Exporter] 已触发下载 ${filename}（${chunkPrompts.length} 条，${chunkMedia.length} 张缩略图，${mb} MB${reason ? `，${reason}` : ''}）`,
    );
    downloadedFiles.push({ filename, count: chunkPrompts.length, mediaCount: chunkMedia.length, bytes: blob.size });

    chunkPrompts = [];
    chunkMedia = [];
    chunkMediaSeen = new Set();
    chunkBytes = 256;
    await sleep(600);
  }

  async function pushToChunk(promptEntry, mediaFile) {
    const entryBytes = encoder.encode(JSON.stringify(promptEntry)).length + 16;
    const willAddMedia = Boolean(mediaFile && !chunkMediaSeen.has(mediaFile.filename));
    const mediaBytes = willAddMedia
      ? encoder.encode(mediaFile.filename).length + encoder.encode(mediaFile.dataUrl).length + 32
      : 0;

    const hitByteCap = chunkPrompts.length > 0 && chunkBytes + entryBytes + mediaBytes > CONFIG.CHUNK_MAX_BYTES;
    const hitMediaCap = willAddMedia && chunkMedia.length >= CONFIG.MAX_MEDIA_PER_CHUNK;
    if (hitByteCap || hitMediaCap) {
      await flushChunk(hitMediaCap ? `达到单片 ${CONFIG.MAX_MEDIA_PER_CHUNK} 张图片上限` : '达到分片大小上限');
    }

    chunkPrompts.push(promptEntry);
    chunkBytes += entryBytes;
    if (mediaFile && !chunkMediaSeen.has(mediaFile.filename)) {
      chunkMediaSeen.add(mediaFile.filename);
      chunkMedia.push({ filename: mediaFile.filename, dataUrl: mediaFile.dataUrl });
      chunkBytes += mediaBytes;
    }
  }

  // 缓存已拉取的 /api/styles/<bundle>.json，避免同分包重复请求
  const bundleCache = new Map();
  async function loadStyleBundle(dataPath) {
    const url = resolveUrl(dataPath);
    if (!url) return { ok: true, data: null };
    if (bundleCache.has(url)) return { ok: true, data: bundleCache.get(url) };
    await politeDelay();
    const res = await fetchWithRetry(url, 'json');
    if (res.ok) {
      if (bundleCache.size > 200) {
        const oldestKey = bundleCache.keys().next().value;
        bundleCache.delete(oldestKey);
      }
      bundleCache.set(url, res.data);
    }
    return res;
  }

  async function runPool(items, concurrency, worker) {
    let cursor = 0;
    const workers = Array.from({ length: Math.max(1, concurrency) }, async () => {
      while (cursor < items.length && !aborted) {
        const index = cursor++;
        await worker(items[index], index);
      }
    });
    await Promise.all(workers);
  }

  console.log('[XXD Exporter] 开始礼貌抓取...', CONFIG);

  const seenIds = new Set();
  const stats = {
    pagesFetched: 0,
    exported: 0,
    thumbsEmbedded: 0,
    skippedEmptyPrompt: 0,
    failedItems: 0,
    lastPage: CONFIG.START_PAGE - 1,
  };

  let page = CONFIG.START_PAGE;
  let authFailed = false;

  while (!aborted && !authFailed && stats.exported < CONFIG.MAX_ITEMS) {
    const catalogUrl = resolveUrl(
      `/api/catalog?page=${encodeURIComponent(page)}&size=${encodeURIComponent(CONFIG.PAGE_SIZE)}&sort=${encodeURIComponent(CONFIG.SORT)}`,
    );
    const pageRes = await fetchWithRetry(catalogUrl, 'json');
    if (pageRes.authError) {
      authFailed = true;
      console.error('[XXD Exporter] 鉴权失败（HTTP %s），请确认已在当前标签页登录 vip.xiaoxiaodong.ai。', pageRes.status);
      break;
    }
    if (!pageRes.ok) {
      console.error('[XXD Exporter] 目录页 %d 拉取失败（status=%s），停止翻页。', page, pageRes.status);
      break;
    }

    const rawItems = extractCatalogItems(pageRes.data);
    stats.pagesFetched++;
    stats.lastPage = page;

    if (rawItems.length === 0) {
      console.log('[XXD Exporter] 第 %d 页无更多条目，抓取结束。', page);
      break;
    }

    const remaining = CONFIG.MAX_ITEMS - stats.exported;
    const batchItems = [];
    for (const item of rawItems) {
      const rawId = item?.id ?? item?.slug ?? item?.styleId ?? `${page}-${batchItems.length}`;
      const dedupeKey = String(rawId);
      if (seenIds.has(dedupeKey)) continue;
      seenIds.add(dedupeKey);
      batchItems.push(item);
      if (batchItems.length >= remaining) break;
    }

    if (batchItems.length === 0) {
      console.log('[XXD Exporter] 第 %d 页全部重复，停止翻页。', page);
      break;
    }

    const pageResults = new Array(batchItems.length);
    await runPool(batchItems, CONFIG.CONCURRENCY, async (item, idx) => {
      if (aborted || authFailed) return;
      try {
        let detail = {};
        const dataPath = item?.dataPath || item?.detailPath || item?.jsonPath;
        if (dataPath) {
          const bundleRes = await loadStyleBundle(dataPath);
          if (bundleRes.authError) {
            authFailed = true;
            return;
          }
          if (bundleRes.ok && bundleRes.data) {
            detail = pickDetailFromBundle(bundleRes.data, item);
          }
        }

        const promptText = extractPromptText(item, detail);
        if (!promptText) {
          stats.skippedEmptyPrompt++;
          return;
        }

        const rawId = String(item?.id ?? detail?.id ?? item?.slug ?? `page${page}-${idx + 1}`);
        const safeId = sanitizeFilenameSegment(rawId) || `item-${page}-${idx + 1}`;
        const id = safeId.startsWith('xxd-') || safeId.startsWith('vip-') ? safeId : `vip-${safeId}`;
        const title = String(
          item?.title || detail?.title || item?.name || detail?.name || `晓晓东视觉提示词 ${rawId}`,
        ).trim();
        const category = String(
          item?.category || detail?.category || item?.categoryName || detail?.categoryName || '视觉设计',
        ).trim() || '视觉设计';

        const tagSet = new Set([
          ...extractStringList(item?.tags),
          ...extractStringList(detail?.tags),
          ...extractStringList(item?.keywords),
          ...extractStringList(detail?.keywords),
        ]);
        const tags = Array.from(tagSet).slice(0, 12);

        const favoriteCount = Math.max(
          0,
          Number(item?.favoriteCount ?? detail?.favoriteCount ?? item?.likes ?? item?.favorites ?? item?.stars ?? 0) || 0,
        );
        const ratingLabel = String(
          item?.ratingLabel || detail?.ratingLabel || item?.badge || (favoriteCount >= 100 ? '高赞精选' : '官方精选'),
        ).trim();
        const colors = extractStringList(item?.colors || detail?.colors).slice(0, 8);
        const aspectRatio = normalizeAspectRatio(
          item?.aspectRatio || detail?.aspectRatio || item?.ratio || detail?.ratio,
          promptText,
        );
        const sourceUrl = resolveUrl(
          item?.sourceUrl || detail?.sourceUrl || item?.url || `/styles/${encodeURIComponent(rawId)}`,
        );

        let mediaFile = null;
        const mediaRefs = [];
        if (CONFIG.INCLUDE_THUMBS) {
          const thumbPath = pickThumbPath(item, detail);
          const thumbUrl = resolveUrl(thumbPath);
          if (thumbUrl) {
            await politeDelay();
            const thumbRes = await fetchWithRetry(thumbUrl, 'blob');
            if (thumbRes.authError) {
              authFailed = true;
              return;
            }
            if (thumbRes.ok && thumbRes.data && thumbRes.data.size > 0 && thumbRes.data.size <= CONFIG.MAX_THUMB_BYTES) {
              const dataUrl = await blobToDataUrl(thumbRes.data);
              if (/^data:image\/(webp|jpeg|jpg|png|gif);base64,/i.test(dataUrl)) {
                const ext = extFromMimeOrPath(thumbRes.data.type, thumbPath);
                const filename = `${id}-01.${ext}`;
                mediaFile = { filename, dataUrl };
                mediaRefs.push({ filename, label: '效果预览' });
              }
            }
          }
        }

        pageResults[idx] = {
          promptEntry: {
            id,
            title,
            category,
            tags,
            colors,
            promptText,
            aspectRatio,
            favoriteCount,
            ratingLabel,
            media: mediaRefs,
            sourceUrl,
            sourceSkillSlug: item?.skillSlug || detail?.skillSlug || '',
            sortScore: Math.round(favoriteCount * 10 + (CONFIG.SORT === 'popular' ? 500 : 300)),
          },
          mediaFile,
        };
      } catch (err) {
        stats.failedItems++;
        console.warn('[XXD Exporter] 单条处理失败:', item?.id || idx, err?.message || err);
      }
    });

    for (const res of pageResults) {
      if (!res) continue;
      await pushToChunk(res.promptEntry, res.mediaFile);
      stats.exported++;
      if (res.mediaFile) stats.thumbsEmbedded++;
    }

    console.log(
      `[XXD Exporter] 第 ${page} 页完成 | 累计导出 ${stats.exported}/${CONFIG.MAX_ITEMS} 条 | 缩略图 ${stats.thumbsEmbedded} 张 | 跳过无正文 ${stats.skippedEmptyPrompt} 条`,
    );

    if (rawItems.length < CONFIG.PAGE_SIZE) {
      console.log('[XXD Exporter] 已到达最后一页。');
      break;
    }

    page++;
    await politeDelay();
  }

  await flushChunk(aborted ? '手动停止收尾' : '全部完成');

  console.log('[XXD Exporter] 导出结束汇总：', {
    ...stats,
    nextStartPage: stats.lastPage + 1,
    files: downloadedFiles,
  });
})();
