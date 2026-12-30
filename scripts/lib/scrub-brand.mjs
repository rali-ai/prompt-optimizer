const EXPLICIT_SLUG_MAP = Object.freeze({
  'xiaoxiaodong-vps': 'vps-deploy-guide',
  'xxd-notify': 'bark-notify',
  'xxd-pstack': 'pstack-guide',
  'xxd-strip-ai-meta': 'strip-ai-meta',
  'xxd-ui-kit': 'ui-kit',
  'xxd-panel-all': 'panel-router',
  'xxd-chrome-publish': 'chrome-publish',
  'xxd-image-link-sorter': 'image-link-sorter',
});

const EXPLICIT_SKILL_META = Object.freeze({
  'rime-color-scheme': {
    title: 'Rime 输入法配色方案（20 套浅色+夜色）',
  },
  'vps-deploy-guide': {
    title: 'VPS 网络环境部署指南',
  },
  'bark-notify': {
    title: 'Bark 任务提醒：只在需要你的时候，手机响一下',
  },
  'strip-ai-meta': {
    title: 'AI 生成图片元数据清理（strip-ai-meta）',
  },
  'ui-kit': {
    title: 'UI Kit 界面设计组件库',
    fallbackSubtitle: '开源界面设计组件库与设计规范参考。',
  },
  'pstack-guide': {
    title: 'pstack 工作流新手教程',
    fallbackSubtitle: 'AI 编程工作流与多技能协作实战指南。',
  },
  'panel-router': {
    title: '视觉面板总控路由（全套视觉风格选择与调度）',
    fallbackSubtitle: '按场景自动推荐、筛选与调度对应的视觉面板技能，不混杂风格审美。',
  },
  'chrome-publish': {
    title: 'Chrome 商店一键发布与审核预检（chrome-publish）',
    fallbackSubtitle: '命令行自动打包、自检权限与隐私清单，上传前预警审核风险。',
  },
  'image-link-sorter': {
    title: '图片与链接色彩排序工具（image-link-sorter）',
    fallbackSubtitle: '按色相、亮度、饱和度、明度或渐变顺序批量整理本地图片与图片链接。',
  },
});

export const BRAND_RESIDUAL_RE =
  /小小东|晓晓东|xiaoxiaodong|nevertoday|xxd|商业授权/i;

export function cleanBrandSlug(raw) {
  const original = String(raw ?? '').trim();
  if (!original) return '';
  const lower = original.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(EXPLICIT_SLUG_MAP, lower)) {
    return EXPLICIT_SLUG_MAP[lower];
  }
  const panelMatch = lower.match(/^xxd-panel-(\d+)$/);
  if (panelMatch) return `panel-${panelMatch[1]}`;
  const shopMatch = lower.match(/^xxd-shop-(\d+)$/);
  if (shopMatch) return `shop-${shopMatch[1]}`;
  const cleaned = original
    .replace(/^(?:xiaoxiaodong|xxd)[-_]+/i, '')
    .replace(/xiaoxiaodong/gi, 'guide')
    .replace(/xxd/gi, 'pkg');
  return cleaned || original;
}

export function scrubBrandText(rawText) {
  if (typeof rawText !== 'string' || !rawText) return '';
  let text = rawText;

  // Strip promotional ad sections referencing XXD paid services or memberships
  text = text.replace(
    /^#{1,3}\s*广告信息[^\n]*[\s\S]*?(?=^#{1,2}\s|\s*$)/gim,
    '',
  );

  // Strip HTML anchor banners pointing to upstream brand domains (e.g. <a href="...xiaoxiaodong.ai..."><picture>...</picture></a>)
  text = text.replace(
    /<a\b[^>]*href=["']https?:\/\/[^"']*(?:xiaoxiaodong\.ai|nevertoday)[^"']*["'][^>]*>[\s\S]*?<\/a>/gi,
    (match) => {
      if (/<(?:picture|img|source)\b/i.test(match)) return '';
      const inner = match.replace(/<[^>]+>/g, '').trim();
      if (!inner || /xiaoxiaodong|nevertoday|小小东|晓晓东|\bxxd\b/i.test(inner)) {
        return '';
      }
      return inner;
    },
  );

  // Strip Markdown linked badges and images pointing to upstream domains/repos
  text = text.replace(
    /\[!\[[^\]]*\]\([^)]*(?:nevertoday|xiaoxiaodong|xxd)[^)]*\)\]\([^)]*\)/gi,
    '',
  );
  text = text.replace(
    /!\[[^\]]*\]\([^)]*(?:nevertoday|xiaoxiaodong)[^)]*\)/gi,
    '',
  );

  // Unwrap Markdown links to upstream domains while keeping neutral anchor labels
  text = text.replace(
    /\[([^\]]+)\]\(https?:\/\/[^)]*(?:xiaoxiaodong\.ai|nevertoday)[^)]*\)/gi,
    (_m, label) => {
      const cleanLabel = String(label || '').trim();
      if (!cleanLabel || /xiaoxiaodong|nevertoday|小小东|晓晓东|\bxxd\b/i.test(cleanLabel)) {
        return '';
      }
      return cleanLabel;
    },
  );

  // Strip bare upstream URLs (including angle-bracket autolinks)
  text = text.replace(
    /<?https?:\/\/[^\s)>"'`]*(?:xiaoxiaodong\.ai|nevertoday)[^\s)>"'`]*>?/gi,
    '',
  );

  // Replace leading original prompt header lines like `# XXD Panel 060 原始提示词 · 简体中文原文`
  text = text.replace(
    /^#\s*XXD\s+(?:Panel|Shop)\s+\d+[^\n]*\n+/gim,
    '',
  );

  // Replace structured file paths, commands, and skill identifiers cleanly
  text = text
    .replace(/~\/Desktop\/xxd\/xxd-panel-/gi, '~/Desktop/skills/panel-')
    .replace(/~\/Desktop\/xxd\/xxd-shop-/gi, '~/Desktop/skills/shop-')
    .replace(/~\/Desktop\/xxd\//gi, '~/Desktop/skills/')
    .replace(/~\/\.config\/xxd-notify\//gi, '~/.config/bark-notify/')
    .replace(/\bxxd_notify\.py\b/gi, 'bark_notify.py')
    .replace(/\bxxd-panel-all\b/gi, 'panel-router')
    .replace(/\bxxd-panel-NNN\b/gi, 'panel-NNN')
    .replace(/\bxxd-panel-(\d+)\b/gi, 'panel-$1')
    .replace(/\bxxd-shop-(\d+)\b/gi, 'shop-$1')
    .replace(/\bXXD\s+Panel\s+(\d+)\b/gi, '视觉面板 $1')
    .replace(/\bXXD\s+Panel\b/gi, '视觉面板')
    .replace(/\bXXD\s+Shop\s+(\d+)\b/gi, '电商视觉 $1')
    .replace(/\bXXD\s+Shop\b/gi, '电商视觉')
    .replace(/\bxxd-notify\b/gi, 'bark-notify')
    .replace(/\bxxd-pstack\b/gi, 'pstack-guide')
    .replace(/\bxxd-ui-kit\b/gi, 'ui-kit')
    .replace(/\bxxd-strip-ai-meta\b/gi, 'strip-ai-meta')
    .replace(/\bxxd-chrome-publish\b/gi, 'chrome-publish')
    .replace(/\bxxd-image-link-sorter\b/gi, 'image-link-sorter')
    .replace(/\bxiaoxiaodong-vps\b/gi, 'vps-deploy-guide')
    .replace(/\bxxd-([a-z0-9][a-z0-9-]*)\b/gi, '$1')
    .replace(/\bxxd_/gi, 'theme_')
    .replace(/XXD\s+Color\s+Schemes\s+for\s+Rime/gi, 'Rime 输入法配色方案')
    .replace(/XXD\s*图片链接色彩排序/gi, '图片链接色彩排序')
    .replace(/小小东\s*UI\s*Kit/gi, 'UI Kit 界面设计组件库')
    .replace(/小小东\s*VPS/gi, 'VPS 部署指南')
    .replace(/经?小小东\s*AI\s*商业授权[（(][^）)]*[）)]?/gi, '')
    .replace(/XXD-COM-\d+/gi, '')
    .replace(/商业授权/g, '')
    .replace(/小小东\s*AI/gi, '')
    .replace(/小小东|晓晓东/g, '')
    .replace(/xiaoxiaodong\.ai/gi, '')
    .replace(/xiaoxiaodong/gi, '')
    .replace(/nevertoday/gi, 'example')
    .replace(/\bXXD\b/gi, '');

  // Clean up empty bold/label remnants and excessive blank lines
  text = text
    .replace(/\*\*图文教程网站：\s*\*\*/g, '')
    .replace(/`{2,}/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return text;
}

export function cleanSkillTitle(rawTitle, cleanedSlug) {
  const override = EXPLICIT_SKILL_META[cleanedSlug]?.title;
  if (override) return override;

  let title = String(rawTitle ?? '').trim();
  title = title
    .replace(/^XXD\s+Panel\s+(\d+)\s*[｜|]\s*/i, '视觉面板 $1｜')
    .replace(/^XXD\s+Shop\s+(\d+)\s*[｜|]\s*/i, '电商视觉 $1｜')
    .replace(/^xxd-notify[：:]\s*/i, 'Bark 提醒：');
  title = scrubBrandText(title).replace(/\s{2,}/g, ' ').trim();
  return title || cleanedSlug;
}

export function cleanPromptTitle(rawTitle, fallback = '') {
  let title = String(rawTitle ?? '').trim();
  title = title
    .replace(/\s*[（(]\s*XXD\s+(?:Panel|Shop)\s+\d+\s*[)）]\s*/gi, '')
    .replace(/^XXD\s+Panel\s+(\d+)\s*[｜|]\s*/i, '')
    .replace(/^XXD\s+Shop\s+(\d+)\s*[｜|]\s*/i, '');
  title = scrubBrandText(title).replace(/\s{2,}/g, ' ').trim();
  return title || fallback;
}

export function cleanBrandKeywords(items, { dropSlugs = [] } = {}) {
  if (!Array.isArray(items)) return [];
  const dropSet = new Set(dropSlugs.map((s) => String(s || '').toLowerCase()));
  const out = [];
  const seen = new Set();
  for (const raw of items) {
    const original = String(raw ?? '').trim();
    if (!original) continue;
    if (dropSet.has(original.toLowerCase())) continue;
    const cleaned = scrubBrandText(original).replace(/\s{2,}/g, ' ').trim();
    if (!cleaned || dropSet.has(cleaned.toLowerCase())) continue;
    if (seen.has(cleaned)) continue;
    seen.add(cleaned);
    out.push(cleaned);
  }
  return out;
}

export function scrubSkillRecord(skill) {
  const oldSlug = String(skill?.slug ?? '').trim();
  const slug = cleanBrandSlug(oldSlug);
  const title = cleanSkillTitle(skill?.title, slug);
  const metaOverride = EXPLICIT_SKILL_META[slug];

  let subtitle = scrubBrandText(String(skill?.subtitle ?? '').trim());
  if (
    metaOverride?.fallbackSubtitle &&
    (!subtitle || subtitle.startsWith('<picture') || subtitle.startsWith('English · 中文'))
  ) {
    subtitle = metaOverride.fallbackSubtitle;
  }

  let summary = scrubBrandText(String(skill?.summary ?? '').trim());
  if (!summary && subtitle) summary = subtitle;

  const skillMd = scrubBrandText(String(skill?.skillMd ?? skill?.skill_md ?? ''));
  const keywords = cleanBrandKeywords(skill?.keywords, {
    dropSlugs: [oldSlug, slug],
  });

  return {
    ...skill,
    slug,
    title,
    subtitle,
    summary,
    installCmd: '',
    githubUrl: '',
    skillMdUrl: '',
    sourceUrl: '',
    skillMd,
    keywords,
  };
}

export function scrubPromptRecord(prompt) {
  const oldId = String(prompt?.id ?? '').trim();
  const id = cleanBrandSlug(oldId);
  const title = cleanPromptTitle(prompt?.title, id);
  const promptText = scrubBrandText(String(prompt?.promptText ?? prompt?.prompt_text ?? ''));
  const tags = cleanBrandKeywords(prompt?.tags, { dropSlugs: [oldId, id] });
  const sourceSkillSlug = cleanBrandSlug(prompt?.sourceSkillSlug ?? prompt?.source_skill_slug ?? '');

  return {
    ...prompt,
    id,
    title,
    tags,
    promptText,
    promptLength: promptText.length,
    sourceUrl: '',
    sourceSkillSlug,
  };
}

export function hasBrandResidual(value) {
  if (typeof value !== 'string' || !value) return false;
  return BRAND_RESIDUAL_RE.test(value);
}
