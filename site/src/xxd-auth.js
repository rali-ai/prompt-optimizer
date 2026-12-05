import { escapeHtml } from './html.js'
import { safeExternalHref } from './locale.js'
import { OPTIMIZER_URL } from './shell.js'

export const DEFAULT_LICENSE = Object.freeze({
  code: '',
  licensor: '',
  licensee: '高词 GoPrmpt',
  notice: ''
})

export const SKILLS_PAGE_SIZE = 36
export const PROMPTS_PAGE_SIZE = 24
export const SKILLS_SORT_OPTIONS = ['default', 'stars', 'newest']
export const PROMPTS_RATIO_OPTIONS = ['all', 'portrait', 'landscape', 'square']
export const PROMPTS_SORT_OPTIONS = ['recommended', 'popular', 'newest']

const MEDIA_PATH_PREFIX = '/user-api/xxd/media/'
const SAFE_MEDIA_RE = /^\/user-api\/xxd\/media\/[^\s"'<>\\?#]+$/
const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/

const TIER_LABELS = {
  'zh-CN': {
    admin: '管理员',
    free: '普通注册用户',
    standard: '标准会员',
    pro: '专业会员',
    internal: '内部会员',
    fallback: '注册会员'
  },
  en: {
    admin: 'Admin',
    free: 'Free Member',
    standard: 'Standard Member',
    pro: 'Pro Member',
    internal: 'Internal Member',
    fallback: 'Member'
  }
}

const AUTH_COPY = {
  'zh-CN': {
    memberBadge: '会员专属专区',
    statsLine: (skills, prompts) => `已收录 ${skills} 个 SKILL · ${prompts} 套视觉提示词`,
    tabLogin: '登录高词账号',
    tabRegister: '免费注册',
    usernameLabel: '用户名',
    usernameLoginPlaceholder: '输入用户名或邮箱',
    usernameRegisterPlaceholder: '设置用户名（3–32 位字母、数字或下划线）',
    emailLabel: '邮箱（选填）',
    emailPlaceholder: '用于找回账号或接收会员通知',
    passwordLabel: '密码',
    passwordLoginPlaceholder: '输入密码',
    passwordRegisterPlaceholder: '至少 6 位密码',
    submitLogin: '登录并解锁专区',
    submitRegister: '注册并进入专区',
    submitting: '提交中…',
    accountNote: '同一高词账号与 goprmpt.net 工作台、浏览器侧边栏插件完全互通。',
    tierLockedTitle: '当前会员等级暂未开通此专区',
    tierLockedBody: (username, currentTier, requiredTier) =>
      `当前账号「${username}」（${currentTier}）已登录，该会员专区需「${requiredTier}」及以上会员等级。`,
    tierLockedHint: '前往高词工作台查看公告与会员说明，或切换其他已开通账号登录。',
    openWorkbench: '前往高词工作台',
    logout: '退出登录',
    loggedInAs: '当前登录',
    workbenchLink: '工作台 ↗',
    prevPage: '上一页',
    nextPage: '下一页',
    paginationAria: '分页导航',
    pageSummary: (total, page, totalPages) => `共 ${total} 条，第 ${page}/${totalPages} 页`,
    fillRequired: '请填写用户名和密码',
    passwordTooShort: '密码长度至少需要 6 位',
    loginFailed: '登录失败，请检查账号或密码',
    registerFailed: '注册失败，请检查填写信息后重试',
    lightboxAria: '大图预览',
    lightboxClose: '关闭大图预览',
    discoveryBadge: '会员专属专区',
    discoveryTitle: '探索视觉提示词库与 SKILL 技能库',
    discoveryBody:
      '高词会员可直达精选视觉提示词库与 Agent SKILL 技能库，支持检索筛选、高清样图预览与一键复制下载。',
    discoveryStylesTitle: '视觉提示词库',
    discoveryStylesDesc: '多画幅样图预览、按分类/比例检索、一键复制与 Markdown 导出',
    discoveryStylesTag: (count) => (count > 0 ? `STYLE PROMPTS · ${count} 套` : 'STYLE PROMPTS'),
    discoveryStylesBtn: (count) => (count > 0 ? `视觉提示词库 (${count}) →` : '视觉提示词库 →'),
    discoverySkillsTitle: 'SKILL 技能库',
    discoverySkillsDesc: '在线查阅说明、一键复制与直接下载 SKILL.md',
    discoverySkillsTag: (count) => (count > 0 ? `AGENT SKILLS · ${count} 个` : 'AGENT SKILLS'),
    discoverySkillsBtn: (count) => (count > 0 ? `SKILL 技能库 (${count}) →` : 'SKILL 技能库 →'),
    discoveryStatsPill: (prompts, skills) => `实时收录 ${prompts} 套视觉提示词 · ${skills} 个 SKILL`,
    discoveryEnter: '进入专区 →'
  },
  en: {
    memberBadge: 'Members-Only Channel',
    statsLine: (skills, prompts) => `${skills} Skills · ${prompts} Visual Prompts curated`,
    tabLogin: 'Sign in',
    tabRegister: 'Free Sign up',
    usernameLabel: 'Username',
    usernameLoginPlaceholder: 'Username or email',
    usernameRegisterPlaceholder: 'Choose a username (3–32 chars)',
    emailLabel: 'Email (optional)',
    emailPlaceholder: 'Optional email for account recovery',
    passwordLabel: 'Password',
    passwordLoginPlaceholder: 'Enter your password',
    passwordRegisterPlaceholder: 'At least 6 characters',
    submitLogin: 'Sign in & Unlock',
    submitRegister: 'Create Account & Unlock',
    submitting: 'Submitting…',
    accountNote: 'Your GoPrmpt account works seamlessly across goprmpt.net workbench and the browser extension.',
    tierLockedTitle: 'Membership upgrade required',
    tierLockedBody: (username, currentTier, requiredTier) =>
      `Signed in as "${username}" (${currentTier}). This member channel requires ${requiredTier} or higher.`,
    tierLockedHint: 'Visit the GoPrmpt workbench for membership announcements, or switch accounts below.',
    openWorkbench: 'Open Workbench',
    logout: 'Sign out',
    loggedInAs: 'Signed in',
    workbenchLink: 'Workbench ↗',
    prevPage: 'Previous',
    nextPage: 'Next',
    paginationAria: 'Pagination',
    pageSummary: (total, page, totalPages) => `${total} total · Page ${page} / ${totalPages}`,
    fillRequired: 'Please enter both username and password.',
    passwordTooShort: 'Password must be at least 6 characters.',
    loginFailed: 'Sign in failed. Please check your credentials.',
    registerFailed: 'Registration failed. Please check your details and try again.',
    lightboxAria: 'Image preview',
    lightboxClose: 'Close preview',
    discoveryBadge: 'Members Only',
    discoveryTitle: 'Explore Visual Prompts & Agent Skills',
    discoveryBody:
      'GoPrmpt members unlock curated visual style prompts with gallery previews and ready-to-use SKILL.md packages.',
    discoveryStylesTitle: 'Visual Prompts',
    discoveryStylesDesc: 'Gallery previews, aspect-ratio filtering, one-click copy & Markdown export',
    discoveryStylesTag: (count) => (count > 0 ? `STYLE PROMPTS · ${count}` : 'STYLE PROMPTS'),
    discoveryStylesBtn: (count) => (count > 0 ? `Visual Prompts (${count}) →` : 'Visual Prompts →'),
    discoverySkillsTitle: 'Skills Library',
    discoverySkillsDesc: 'Browse docs online, copy content, and download SKILL.md directly',
    discoverySkillsTag: (count) => (count > 0 ? `AGENT SKILLS · ${count}` : 'AGENT SKILLS'),
    discoverySkillsBtn: (count) => (count > 0 ? `Skills (${count}) →` : 'Skills Library →'),
    discoveryStatsPill: (prompts, skills) => `Live: ${prompts} visual prompts · ${skills} skills`,
    discoveryEnter: 'Explore →'
  }
}

export class XxdApiError extends Error {
  constructor(message, { status = 0, code = '', data = null } = {}) {
    super(message)
    this.name = 'XxdApiError'
    this.status = status
    this.code = code
    this.data = data
  }
}

export function authCopy(locale = 'zh-CN') {
  return AUTH_COPY[locale] ?? AUTH_COPY['zh-CN']
}

export function normalizeLicense(raw) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const pick = (key) => {
    const val = typeof src[key] === 'string' ? src[key].trim() : ''
    return val || DEFAULT_LICENSE[key]
  }
  return {
    code: pick('code'),
    licensor: pick('licensor'),
    licensee: pick('licensee'),
    notice: pick('notice')
  }
}

export function safeHttpsHref(rawUrl) {
  const checked = safeExternalHref(rawUrl)
  if (!checked) return null
  try {
    const parsed = new URL(checked)
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null
    return parsed.toString()
  } catch {
    return null
  }
}

export function safeMediaUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return null
  const trimmed = rawUrl.trim()
  if (!trimmed.startsWith(MEDIA_PATH_PREFIX)) return null
  if (trimmed.length <= MEDIA_PATH_PREFIX.length) return null
  if (trimmed.includes('..') || trimmed.includes('//')) return null
  if (!SAFE_MEDIA_RE.test(trimmed)) return null
  return trimmed
}

export function safeHexColor(rawColor) {
  if (typeof rawColor !== 'string') return null
  const trimmed = rawColor.trim()
  return HEX_COLOR_RE.test(trimmed) ? trimmed : null
}

export { safeExternalHref }

export function formatTierLabel(tier, locale = 'zh-CN', role = '') {
  const labels = TIER_LABELS[locale] ?? TIER_LABELS['zh-CN']
  if (role === 'admin') return labels.admin
  const key = String(tier ?? '').trim().toLowerCase()
  return labels[key] ?? labels.fallback
}

export function formatCompactCount(value) {
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) return '0'
  if (num >= 10000) return `${(num / 1000).toFixed(0)}k`
  if (num >= 1000) return `${(num / 1000).toFixed(1).replace(/\.0$/, '')}k`
  return String(Math.floor(num))
}

export function formatAspectRatioLabel(ratio, locale = 'zh-CN') {
  const key = String(ratio ?? '').trim().toLowerCase()
  const zh = {
    all: '全部画幅',
    portrait: '竖版',
    landscape: '横版',
    square: '方形'
  }
  const en = {
    all: 'All ratios',
    portrait: 'Portrait',
    landscape: 'Landscape',
    square: 'Square'
  }
  const map = locale === 'en' ? en : zh
  return map[key] ?? (String(ratio ?? '').trim() || map.all)
}

export function parsePositiveInt(value, fallback = 1) {
  const parsed = Number.parseInt(String(value ?? ''), 10)
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : fallback
}

export function buildSkillsApiQuery({
  q = '',
  category = '',
  sort = 'default',
  page = 1,
  pageSize = SKILLS_PAGE_SIZE
} = {}) {
  const params = new URLSearchParams()
  const cleanQ = String(q ?? '').trim()
  const cleanCategory = String(category ?? '').trim()
  const cleanSort = SKILLS_SORT_OPTIONS.includes(sort) ? sort : 'default'
  const cleanPage = parsePositiveInt(page, 1)
  const cleanPageSize = Math.min(100, Math.max(1, parsePositiveInt(pageSize, SKILLS_PAGE_SIZE)))

  if (cleanQ) params.set('q', cleanQ)
  if (cleanCategory && cleanCategory !== 'all') params.set('category', cleanCategory)
  params.set('sort', cleanSort)
  params.set('page', String(cleanPage))
  params.set('pageSize', String(cleanPageSize))
  return `?${params.toString()}`
}

export function buildPromptsApiQuery({
  q = '',
  category = '',
  ratio = 'all',
  sort = 'recommended',
  page = 1,
  pageSize = PROMPTS_PAGE_SIZE
} = {}) {
  const params = new URLSearchParams()
  const cleanQ = String(q ?? '').trim()
  const cleanCategory = String(category ?? '').trim()
  const cleanRatio = PROMPTS_RATIO_OPTIONS.includes(ratio) ? ratio : 'all'
  const cleanSort = PROMPTS_SORT_OPTIONS.includes(sort) ? sort : 'recommended'
  const cleanPage = parsePositiveInt(page, 1)
  const cleanPageSize = Math.min(100, Math.max(1, parsePositiveInt(pageSize, PROMPTS_PAGE_SIZE)))

  if (cleanQ) params.set('q', cleanQ)
  if (cleanCategory && cleanCategory !== 'all') params.set('category', cleanCategory)
  params.set('ratio', cleanRatio)
  params.set('sort', cleanSort)
  params.set('page', String(cleanPage))
  params.set('pageSize', String(cleanPageSize))
  return `?${params.toString()}`
}

export function parseSkillsUrlState(search = '') {
  const params = new URLSearchParams(search)
  const rawSort = (params.get('sort') ?? 'default').trim()
  const rawCategory = (params.get('category') ?? '').trim()
  return {
    q: (params.get('q') ?? '').trim(),
    category: rawCategory === 'all' ? '' : rawCategory,
    sort: SKILLS_SORT_OPTIONS.includes(rawSort) ? rawSort : 'default',
    page: parsePositiveInt(params.get('page'), 1),
    slug: (params.get('slug') ?? '').trim()
  }
}

export function buildSkillsUrlSearch(state = {}) {
  const params = new URLSearchParams()
  const q = String(state.q ?? '').trim()
  const category = String(state.category ?? '').trim()
  const sort = SKILLS_SORT_OPTIONS.includes(state.sort) ? state.sort : 'default'
  const page = parsePositiveInt(state.page, 1)
  const slug = String(state.slug ?? '').trim()

  if (q) params.set('q', q)
  if (category && category !== 'all') params.set('category', category)
  if (sort !== 'default') params.set('sort', sort)
  if (page > 1) params.set('page', String(page))
  if (slug) params.set('slug', slug)
  const serialized = params.toString()
  return serialized ? `?${serialized}` : ''
}

export function parseStylesUrlState(search = '') {
  const params = new URLSearchParams(search)
  const rawRatio = (params.get('ratio') ?? 'all').trim()
  const rawSort = (params.get('sort') ?? 'recommended').trim()
  const rawCategory = (params.get('category') ?? '').trim()
  return {
    q: (params.get('q') ?? '').trim(),
    category: rawCategory === 'all' ? '' : rawCategory,
    ratio: PROMPTS_RATIO_OPTIONS.includes(rawRatio) ? rawRatio : 'all',
    sort: PROMPTS_SORT_OPTIONS.includes(rawSort) ? rawSort : 'recommended',
    page: parsePositiveInt(params.get('page'), 1),
    id: (params.get('id') ?? '').trim()
  }
}

export function buildStylesUrlSearch(state = {}) {
  const params = new URLSearchParams()
  const q = String(state.q ?? '').trim()
  const category = String(state.category ?? '').trim()
  const ratio = PROMPTS_RATIO_OPTIONS.includes(state.ratio) ? state.ratio : 'all'
  const sort = PROMPTS_SORT_OPTIONS.includes(state.sort) ? state.sort : 'recommended'
  const page = parsePositiveInt(state.page, 1)
  const id = String(state.id ?? '').trim()

  if (q) params.set('q', q)
  if (category && category !== 'all') params.set('category', category)
  if (ratio !== 'all') params.set('ratio', ratio)
  if (sort !== 'recommended') params.set('sort', sort)
  if (page > 1) params.set('page', String(page))
  if (id) params.set('id', id)
  const serialized = params.toString()
  return serialized ? `?${serialized}` : ''
}

export function buildPaginationModel({ page = 1, totalPages = 1, maxButtons = 7 } = {}) {
  const safeTotal = Math.max(1, parsePositiveInt(totalPages, 1))
  const safePage = Math.min(safeTotal, parsePositiveInt(page, 1))
  const budget = Math.max(5, parsePositiveInt(maxButtons, 7))

  const items = []
  if (safeTotal <= budget) {
    for (let i = 1; i <= safeTotal; i += 1) items.push(i)
  } else {
    const windowSize = budget - 4 // space for first, last, and two ellipsis slots
    let start = Math.max(2, safePage - Math.floor(windowSize / 2))
    let end = Math.min(safeTotal - 1, start + windowSize - 1)
    start = Math.max(2, end - windowSize + 1)

    if (start <= 3) {
      start = 2
      end = Math.min(safeTotal - 1, budget - 2)
    } else if (end >= safeTotal - 2) {
      end = safeTotal - 1
      start = Math.max(2, safeTotal - (budget - 3))
    }

    items.push(1)
    if (start > 2) items.push('ellipsis')
    for (let i = start; i <= end; i += 1) items.push(i)
    if (end < safeTotal - 1) items.push('ellipsis')
    items.push(safeTotal)
  }

  return {
    page: safePage,
    totalPages: safeTotal,
    hasPrev: safePage > 1,
    hasNext: safePage < safeTotal,
    prevPage: Math.max(1, safePage - 1),
    nextPage: Math.min(safeTotal, safePage + 1),
    items
  }
}

export function renderPaginationHtml({ page = 1, totalPages = 1, total = 0, locale = 'zh-CN' } = {}) {
  const model = buildPaginationModel({ page, totalPages })
  if (model.totalPages <= 1) return ''
  const copy = authCopy(locale)
  const safeTotal = Number.isFinite(Number(total)) && Number(total) >= 0 ? Math.floor(Number(total)) : 0

  return `
    <nav class="xxd-pagination" aria-label="${escapeHtml(copy.paginationAria)}">
      <div class="xxd-pagination__controls">
        <button
          type="button"
          class="xxd-page-btn"
          data-page="${model.prevPage}"
          ${model.hasPrev ? '' : 'disabled'}
        >${escapeHtml(copy.prevPage)}</button>
        ${model.items
          .map((item) => {
            if (item === 'ellipsis') {
              return '<span class="xxd-page-ellipsis" aria-hidden="true">…</span>'
            }
            const isCurrent = item === model.page
            return `
              <button
                type="button"
                class="xxd-page-btn${isCurrent ? ' xxd-page-btn--active' : ''}"
                data-page="${item}"
                ${isCurrent ? 'aria-current="page"' : ''}
              >${item}</button>
            `
          })
          .join('')}
        <button
          type="button"
          class="xxd-page-btn"
          data-page="${model.nextPage}"
          ${model.hasNext ? '' : 'disabled'}
        >${escapeHtml(copy.nextPage)}</button>
      </div>
      <p class="xxd-pagination__summary">${escapeHtml(copy.pageSummary(safeTotal, model.page, model.totalPages))}</p>
    </nav>
  `.trim()
}

export function sanitizeFilenamePart(raw, fallback = 'prompt') {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/^xxd[-_]+/i, '')
    .replace(/[^a-zA-Z0-9._\-\u4e00-\u9fa5]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 64)
  return cleaned || fallback
}

export function formatVisualPromptMarkdown(prompt) {
  const id = sanitizeFilenamePart(prompt?.id, 'visual-prompt')
  const title = String(prompt?.title ?? '').trim() || id
  const category = String(prompt?.category ?? '').trim()
  const aspectRatio = String(prompt?.aspectRatio ?? '').trim()
  const tags = Array.isArray(prompt?.tags)
    ? prompt.tags.map((t) => String(t ?? '').trim()).filter(Boolean)
    : []
  const colors = Array.isArray(prompt?.colors)
    ? prompt.colors.map((c) => safeHexColor(c)).filter(Boolean)
    : []
  const promptText = String(prompt?.promptText ?? prompt?.promptExcerpt ?? '').trim()
  const sourceSkillSlug = String(prompt?.sourceSkillSlug ?? '').trim()

  const lines = [`# ${title}`, '']
  const metaLines = []
  if (category) metaLines.push(`- **分类**：${category}`)
  if (aspectRatio) metaLines.push(`- **画幅比例**：${aspectRatio}`)
  if (tags.length) metaLines.push(`- **标签**：${tags.map((t) => `#${t}`).join(' ')}`)
  if (colors.length) metaLines.push(`- **推荐色板**：${colors.join(' / ')}`)
  if (metaLines.length) {
    lines.push(...metaLines, '')
  }

  lines.push('## 完整提示词', '', '```text', promptText, '```', '')

  if (sourceSkillSlug) {
    lines.push(
      '## 对应 SKILL',
      '',
      `https://goprmpt.com/skills/?slug=${encodeURIComponent(sourceSkillSlug)}`,
      ''
    )
  }

  return {
    filename: `${id}.md`,
    content: lines.join('\n')
  }
}

export function renderLicenseBadge() {
  return ''
}

export function renderMemberBar(user, locale = 'zh-CN') {
  if (!user || typeof user !== 'object') return ''
  const copy = authCopy(locale)
  const username = String(user.username ?? '').trim() || 'Member'
  const rawTier = user.effectiveTier || user.tier || 'free'
  const tierLabel = formatTierLabel(rawTier, locale, user.role)
  const tierModifier = user.role === 'admin'
    ? 'admin'
    : (['standard', 'pro', 'internal'].includes(String(rawTier).toLowerCase()) ? String(rawTier).toLowerCase() : 'free')

  return `
    <div class="xxd-member-bar" role="region" aria-label="${escapeHtml(copy.loggedInAs)}">
      <div class="xxd-member-bar__identity">
        <span class="xxd-member-bar__dot" aria-hidden="true"></span>
        <span class="xxd-member-bar__label">${escapeHtml(copy.loggedInAs)}</span>
        <strong class="xxd-member-bar__name">${escapeHtml(username)}</strong>
        <span class="xxd-tier-badge xxd-tier-badge--${escapeHtml(tierModifier)}">${escapeHtml(tierLabel)}</span>
      </div>
      <div class="xxd-member-bar__actions">
        <a class="xxd-member-bar__link" href="${OPTIMIZER_URL}" target="_blank" rel="noopener noreferrer">${escapeHtml(copy.workbenchLink)}</a>
        <button type="button" class="xxd-member-bar__logout" data-xxd-logout>${escapeHtml(copy.logout)}</button>
      </div>
    </div>
  `.trim()
}

export function renderMemberGate({
  meta = {},
  channelTitle = '',
  channelDesc = '',
  locale = 'zh-CN',
  mode = 'login',
  error = '',
  busy = false
} = {}) {
  const copy = authCopy(locale)
  const skillCount = Number.isFinite(Number(meta?.skillCount)) ? Math.max(0, Math.floor(Number(meta.skillCount))) : 0
  const promptCount = Number.isFinite(Number(meta?.promptCount)) ? Math.max(0, Math.floor(Number(meta.promptCount))) : 0
  const statsHtml =
    skillCount > 0 || promptCount > 0
      ? `<p class="xxd-gate__stats">${escapeHtml(copy.statsLine(skillCount, promptCount))}</p>`
      : ''

  if (meta?.authenticated && !meta?.hasAccess) {
    const user = meta.user ?? {}
    const username = String(user.username ?? '').trim() || 'Member'
    const currentTier = formatTierLabel(user.effectiveTier || user.tier, locale, user.role)
    const requiredTier = formatTierLabel(meta.minTier || 'standard', locale)

    return `
      <section class="xxd-gate-wrap">
        <div class="glass-card xxd-gate-card">
          <span class="pill">${escapeHtml(copy.memberBadge)}</span>
          <h1 class="xxd-gate__title">${escapeHtml(channelTitle)}</h1>
          ${channelDesc ? `<p class="xxd-gate__desc">${escapeHtml(channelDesc)}</p>` : ''}
          ${statsHtml}

          <div class="xxd-gate__notice-box" role="status">
            <h2>${escapeHtml(copy.tierLockedTitle)}</h2>
            <p>${escapeHtml(copy.tierLockedBody(username, currentTier, requiredTier))}</p>
            <p class="xxd-gate__hint">${escapeHtml(copy.tierLockedHint)}</p>
          </div>

          <div class="xxd-gate__actions">
            <a class="button button--primary" href="${OPTIMIZER_URL}" target="_blank" rel="noopener noreferrer">${escapeHtml(copy.openWorkbench)}</a>
            <button type="button" class="button" data-xxd-logout>${escapeHtml(copy.logout)}</button>
          </div>
        </div>
      </section>
    `.trim()
  }

  const activeMode = mode === 'register' ? 'register' : 'login'
  const isRegister = activeMode === 'register'

  return `
    <section class="xxd-gate-wrap">
      <div class="glass-card xxd-gate-card">
        <span class="pill">${escapeHtml(copy.memberBadge)}</span>
        <h1 class="xxd-gate__title">${escapeHtml(channelTitle)}</h1>
        ${channelDesc ? `<p class="xxd-gate__desc">${escapeHtml(channelDesc)}</p>` : ''}
        ${statsHtml}

        <div class="xxd-gate__tabs" role="tablist">
          <button
            type="button"
            role="tab"
            class="xxd-gate__tab"
            data-auth-tab="login"
            aria-selected="${!isRegister}"
          >${escapeHtml(copy.tabLogin)}</button>
          <button
            type="button"
            role="tab"
            class="xxd-gate__tab"
            data-auth-tab="register"
            aria-selected="${isRegister}"
          >${escapeHtml(copy.tabRegister)}</button>
        </div>

        <form class="xxd-gate__form" data-xxd-auth-form data-auth-mode="${activeMode}" novalidate>
          <label class="xxd-field">
            <span>${escapeHtml(copy.usernameLabel)}</span>
            <input
              type="text"
              name="username"
              required
              autocomplete="${isRegister ? 'username' : 'username'}"
              placeholder="${escapeHtml(isRegister ? copy.usernameRegisterPlaceholder : copy.usernameLoginPlaceholder)}"
              ${busy ? 'disabled' : ''}
            />
          </label>

          ${
            isRegister
              ? `
                <label class="xxd-field">
                  <span>${escapeHtml(copy.emailLabel)}</span>
                  <input
                    type="email"
                    name="email"
                    autocomplete="email"
                    placeholder="${escapeHtml(copy.emailPlaceholder)}"
                    ${busy ? 'disabled' : ''}
                  />
                </label>
              `
              : ''
          }

          <label class="xxd-field">
            <span>${escapeHtml(copy.passwordLabel)}</span>
            <input
              type="password"
              name="password"
              required
              minlength="6"
              autocomplete="${isRegister ? 'new-password' : 'current-password'}"
              placeholder="${escapeHtml(isRegister ? copy.passwordRegisterPlaceholder : copy.passwordLoginPlaceholder)}"
              ${busy ? 'disabled' : ''}
            />
          </label>

          ${error ? `<p class="xxd-gate__error" role="alert">${escapeHtml(error)}</p>` : '<p class="xxd-gate__error" role="alert" hidden></p>'}

          <button type="submit" class="button button--primary xxd-gate__submit" ${busy ? 'disabled' : ''}>
            ${escapeHtml(busy ? copy.submitting : (isRegister ? copy.submitRegister : copy.submitLogin))}
          </button>
        </form>

        <p class="xxd-gate__sync-note">${escapeHtml(copy.accountNote)}</p>
      </div>
    </section>
  `.trim()
}

export function renderDiscoveryBanner(locale = 'zh-CN', { variant = 'home', stats = null } = {}) {
  const copy = authCopy(locale)
  const promptCount = Number(stats?.promptCount) > 0 ? Math.floor(Number(stats.promptCount)) : 0
  const skillCount = Number(stats?.skillCount) > 0 ? Math.floor(Number(stats.skillCount)) : 0
  const hasCounts = promptCount > 0 || skillCount > 0

  if (variant === 'library') {
    return `
      <aside class="xxd-discovery-strip" aria-label="${escapeHtml(copy.discoveryTitle)}">
        <div class="xxd-discovery-strip__copy">
          <div class="xxd-discovery-strip__badges">
            <span class="pill">${escapeHtml(copy.discoveryBadge)}</span>
            <span class="pill pill--quiet" data-discovery-live-summary${hasCounts ? '' : ' hidden'}>${
              hasCounts ? escapeHtml(copy.discoveryStatsPill(promptCount, skillCount)) : ''
            }</span>
          </div>
          <strong>${escapeHtml(copy.discoveryTitle)}</strong>
          <p>${escapeHtml(copy.discoveryBody)}</p>
        </div>
        <div class="xxd-discovery-strip__actions">
          <a class="button button--primary" href="/styles/" data-discovery-styles-btn>${escapeHtml(copy.discoveryStylesBtn(promptCount))}</a>
          <a class="button" href="/skills/" data-discovery-skills-btn>${escapeHtml(copy.discoverySkillsBtn(skillCount))}</a>
        </div>
      </aside>
    `.trim()
  }

  return `
    <section class="section--plain" id="member-channels">
      <div class="glass-card xxd-home-discovery">
        <div class="xxd-home-discovery__head">
          <div>
            <div class="section-eyebrow">${escapeHtml(copy.discoveryBadge)}</div>
            <h2>${escapeHtml(copy.discoveryTitle)}</h2>
            <p class="section-lead">${escapeHtml(copy.discoveryBody)}</p>
          </div>
        </div>
        <div class="xxd-home-discovery__cards">
          <a class="xxd-channel-card" href="/styles/">
            <span class="xxd-channel-card__tag" data-discovery-styles-tag>${escapeHtml(copy.discoveryStylesTag(promptCount))}</span>
            <h3>${escapeHtml(copy.discoveryStylesTitle)}</h3>
            <p>${escapeHtml(copy.discoveryStylesDesc)}</p>
            <span class="text-link">${escapeHtml(copy.discoveryEnter)}</span>
          </a>
          <a class="xxd-channel-card" href="/skills/">
            <span class="xxd-channel-card__tag" data-discovery-skills-tag>${escapeHtml(copy.discoverySkillsTag(skillCount))}</span>
            <h3>${escapeHtml(copy.discoverySkillsTitle)}</h3>
            <p>${escapeHtml(copy.discoverySkillsDesc)}</p>
            <span class="text-link">${escapeHtml(copy.discoveryEnter)}</span>
          </a>
        </div>
      </div>
    </section>
  `.trim()
}

export function updateDiscoveryBannerStats(stats, locale = 'zh-CN') {
  if (typeof document === 'undefined' || !stats) return
  const copy = authCopy(locale)
  const promptCount = Number(stats.promptCount) > 0 ? Math.floor(Number(stats.promptCount)) : 0
  const skillCount = Number(stats.skillCount) > 0 ? Math.floor(Number(stats.skillCount)) : 0
  const hasCounts = promptCount > 0 || skillCount > 0

  document.querySelectorAll('[data-discovery-styles-tag]').forEach((el) => {
    el.textContent = copy.discoveryStylesTag(promptCount)
  })
  document.querySelectorAll('[data-discovery-skills-tag]').forEach((el) => {
    el.textContent = copy.discoverySkillsTag(skillCount)
  })
  document.querySelectorAll('[data-discovery-styles-btn]').forEach((el) => {
    el.textContent = copy.discoveryStylesBtn(promptCount)
  })
  document.querySelectorAll('[data-discovery-skills-btn]').forEach((el) => {
    el.textContent = copy.discoverySkillsBtn(skillCount)
  })
  document.querySelectorAll('[data-discovery-live-summary]').forEach((el) => {
    if (hasCounts) {
      el.textContent = copy.discoveryStatsPill(promptCount, skillCount)
      el.hidden = false
    }
  })
}

export function renderLightboxDialog(locale = 'zh-CN') {
  const copy = authCopy(locale)
  return `
    <dialog class="guide-lightbox xxd-lightbox" id="xxd-lightbox" aria-label="${escapeHtml(copy.lightboxAria)}">
      <div class="guide-lightbox__inner">
        <button type="button" class="icon-button guide-lightbox__close" data-close-lightbox aria-label="${escapeHtml(copy.lightboxClose)}">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          </svg>
        </button>
        <img class="guide-lightbox__img" data-lightbox-img src="" alt="" />
        <p class="guide-lightbox__caption" data-lightbox-caption></p>
      </div>
    </dialog>
  `.trim()
}

async function apiRequest(path, { method = 'GET', body, signal } = {}) {
  const headers = { Accept: 'application/json' }
  const init = {
    method,
    credentials: 'include',
    cache: 'no-store',
    headers,
    signal
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    init.body = JSON.stringify(body)
  }

  const response = await fetch(path, init)
  const text = await response.text()
  let data = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = null
    }
  }

  if (!response.ok) {
    const msg =
      (typeof data?.error === 'string' && data.error.trim()) ||
      (typeof data?.message === 'string' && data.message.trim()) ||
      `HTTP ${response.status}`
    throw new XxdApiError(msg, {
      status: response.status,
      code: typeof data?.code === 'string' ? data.code : '',
      data
    })
  }

  return data
}

export async function fetchXxdMeta(signal) {
  const data = await apiRequest('/user-api/xxd/meta', { signal })
  return {
    license: normalizeLicense(data?.license),
    promptCount: Number(data?.promptCount) || 0,
    skillCount: Number(data?.skillCount) || 0,
    promptCategoryCount: Number(data?.promptCategoryCount) || 0,
    skillCategoryCount: Number(data?.skillCategoryCount) || 0,
    mediaCount: Number(data?.mediaCount) || 0,
    minTier: typeof data?.minTier === 'string' ? data.minTier : 'free',
    authenticated: Boolean(data?.authenticated),
    hasAccess: Boolean(data?.hasAccess),
    user: data?.user && typeof data.user === 'object' ? data.user : null
  }
}

export function subscribeLiveVaultStats(onStats, { minIntervalMs = 10_000 } = {}) {
  if (typeof window === 'undefined' || typeof onStats !== 'function') {
    return { refresh: async () => null, stop: () => {} }
  }

  let stopped = false
  let lastFetchedAt = 0
  let inflight = null

  async function refresh({ force = false } = {}) {
    if (stopped) return null
    const now = Date.now()
    if (!force && inflight) return inflight
    if (!force && now - lastFetchedAt < minIntervalMs) return null

    inflight = fetchXxdMeta()
      .then((stats) => {
        if (stopped) return null
        lastFetchedAt = Date.now()
        onStats(stats)
        return stats
      })
      .catch(() => null)
      .finally(() => {
        inflight = null
      })

    return inflight
  }

  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      void refresh({ force: false })
    }
  }

  document.addEventListener('visibilitychange', handleVisibility)
  void refresh({ force: true })

  return {
    refresh,
    stop() {
      stopped = true
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }
}

export async function loginMember(username, password) {
  return apiRequest('/user-api/login', {
    method: 'POST',
    body: {
      username: String(username ?? '').trim(),
      password: String(password ?? '')
    }
  })
}

export async function registerMember(username, password, email = '') {
  const payload = {
    username: String(username ?? '').trim(),
    password: String(password ?? '')
  }
  const cleanEmail = String(email ?? '').trim()
  if (cleanEmail) payload.email = cleanEmail
  return apiRequest('/user-api/register', {
    method: 'POST',
    body: payload
  })
}

export async function logoutMember() {
  return apiRequest('/user-api/logout', { method: 'POST' })
}

export async function fetchXxdSkills(params = {}, signal) {
  return apiRequest(`/user-api/xxd/skills${buildSkillsApiQuery(params)}`, { signal })
}

export async function fetchXxdSkillDetail(slug, signal) {
  return apiRequest(`/user-api/xxd/skills/${encodeURIComponent(String(slug ?? '').trim())}`, { signal })
}

export async function fetchXxdPrompts(params = {}, signal) {
  return apiRequest(`/user-api/xxd/prompts${buildPromptsApiQuery(params)}`, { signal })
}

export async function fetchXxdPromptDetail(id, signal) {
  return apiRequest(`/user-api/xxd/prompts/${encodeURIComponent(String(id ?? '').trim())}`, { signal })
}

export async function copyText(text, container) {
  if (typeof document === 'undefined') return false
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.className = 'copy-buffer'
    ;(container ?? document.body).append(textarea)
    textarea.select()
    const copied = document.execCommand('copy')
    textarea.remove()
    return copied
  }
}

let toastTimer = null

export function showToast(message, { variant = 'ok' } = {}) {
  if (typeof document === 'undefined' || !message) return
  let toast = document.getElementById('xxd-toast')
  if (!toast) {
    toast = document.createElement('div')
    toast.id = 'xxd-toast'
    toast.className = 'xxd-toast'
    toast.setAttribute('role', 'status')
    toast.setAttribute('aria-live', 'polite')
    document.body.append(toast)
  }
  toast.textContent = message
  toast.dataset.variant = variant
  toast.classList.add('is-visible')
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    toast.classList.remove('is-visible')
  }, 2200)
}

export function downloadTextFile(filename, content, mimeType = 'text/markdown;charset=utf-8') {
  if (typeof document === 'undefined') return
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.style.display = 'none'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function openLightbox({ src, alt = '', caption = '' }) {
  if (typeof document === 'undefined') return
  const validSrc = safeMediaUrl(src)
  if (!validSrc) return
  const dialog = document.getElementById('xxd-lightbox')
  const img = dialog?.querySelector('[data-lightbox-img]')
  const cap = dialog?.querySelector('[data-lightbox-caption]')
  if (!dialog || !img || !cap) return
  img.src = validSrc
  img.alt = alt
  cap.textContent = caption || alt
  cap.hidden = !cap.textContent
  if (!dialog.open) dialog.showModal()
}

export async function submitMemberAuthForm(form, { locale = 'zh-CN' } = {}) {
  const copy = authCopy(locale)
  const mode = form.dataset.authMode === 'register' ? 'register' : 'login'
  const username = String(form.elements.username?.value ?? '').trim()
  const password = String(form.elements.password?.value ?? '')
  const email = String(form.elements.email?.value ?? '').trim()

  if (!username || !password) {
    throw new Error(copy.fillRequired)
  }
  if (mode === 'register' && password.length < 6) {
    throw new Error(copy.passwordTooShort)
  }

  try {
    if (mode === 'register') {
      await registerMember(username, password, email)
      const meta = await fetchXxdMeta()
      if (!meta.authenticated) {
        await loginMember(username, password)
        return await fetchXxdMeta()
      }
      return meta
    }
    await loginMember(username, password)
    return await fetchXxdMeta()
  } catch (err) {
    const fallback = mode === 'register' ? copy.registerFailed : copy.loginFailed
    const message = err instanceof XxdApiError && err.message ? err.message : fallback
    throw new Error(message)
  }
}
