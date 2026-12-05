import './styles.css'
import './pages.css'
import { libraryStats } from 'virtual:library/stats'
import { OPTIMIZER_URL, initSiteChrome, renderSiteFooter, renderSiteHeader, siteBackground } from './shell.js'
import { escapeHtml } from './html.js'
import {
  applyDocumentMeta,
  getInitialLocale,
  localeFocusRegion,
  restoreLocaleFocus,
  toggleLocale
} from './locale.js'
import {
  PROMPTS_PAGE_SIZE,
  PROMPTS_RATIO_OPTIONS,
  XxdApiError,
  buildStylesUrlSearch,
  copyText,
  downloadTextFile,
  fetchXxdMeta,
  fetchXxdPromptDetail,
  fetchXxdPrompts,
  formatAspectRatioLabel,
  formatCompactCount,
  formatVisualPromptMarkdown,
  logoutMember,
  openLightbox,
  parseStylesUrlState,
  renderLightboxDialog,
  renderMemberBar,
  renderMemberGate,
  renderPaginationHtml,
  safeHexColor,
  safeMediaUrl,
  showToast,
  submitMemberAuthForm
} from './xxd-auth.js'

const COLLAPSED_CATEGORY_LIMIT = 12

const copyByLocale = {
  'zh-CN': {
    metaTitle: '视觉提示词库 · 高词 GoPrmpt',
    metaDescription:
      '高词会员专属视觉提示词库，支持分类与画幅比例检索、高清样图预览、一键复制与 Markdown 导出。',
    heading: '视觉提示词库',
    lead: '面向 AI 图像与视觉设计的高密度提示词精选，支持按画幅比例与视觉风格检索、多图样张对比及一键导出。',
    gateDesc: '登录高词会员账号即可浏览全部精选视觉提示词、样图画廊与完整提示词正文。',
    crossLibrary: `${libraryStats.promptCount} 条通用词库 →`,
    crossSkills: (n) => (n > 0 ? `${n} 个 SKILL 技能 →` : 'SKILL 技能库 →'),
    totalBadge: (n) => `共收录 ${n} 套视觉提示词`,
    searchPlaceholder: '搜索风格标题、视觉标签或关键词',
    searchAria: '搜索视觉提示词',
    ratioAria: '画幅比例筛选',
    sortAria: '排序方式',
    sorts: {
      recommended: '推荐排序',
      popular: '最受欢迎',
      newest: '最新收录'
    },
    categoryAria: '视觉分类筛选',
    allCategory: '全部分类',
    expandCategories: (n) => `展开全部 (${n})`,
    collapseCategories: '收起分类',
    resultSummary: (shown, total) => `共找到 ${total} 套视觉提示词，当前展示 ${shown} 套`,
    viewDetail: '查看详情',
    copyPrompt: '复制提示词',
    copyFullPrompt: '复制完整提示词',
    copiedPrompt: '已复制完整提示词',
    downloadMarkdown: '下载 Markdown',
    downloadedMarkdown: '已开始下载 Markdown',
    openWorkbench: '在工作台打开优化',
    viewRelatedSkill: '查看对应 SKILL →',
    copyFailed: '复制失败，请手动复制',
    galleryTitle: '视觉样图画廊',
    galleryZoomHint: '点击任意样图放大查看',
    promptTitle: '完整提示词正文',
    charCount: (n) => `共 ${n} 字`,
    paletteTitle: '参考配色',
    loadingMeta: '正在加载专区信息…',
    loadingList: '正在加载视觉提示词…',
    loadingDetail: '正在加载提示词详情…',
    loadingCopy: '正在获取完整提示词…',
    emptyResult: '没有找到匹配的视觉提示词，换个关键词或调整画幅与分类试试。',
    clearFilters: '清除筛选',
    loadError: '加载失败，请稍后重试。',
    retry: '重新加载',
    notFoundTitle: '未找到该视觉提示词',
    notFoundBody: '该条目可能已下架或链接有误，请返回列表浏览其他风格。',
    closeAria: '关闭详情',
    noCoverLabel: 'VISUAL STYLE',
    logoutDone: '已退出登录'
  },
  en: {
    metaTitle: 'Visual Prompts · GoPrmpt',
    metaDescription:
      'Member-exclusive visual prompt library on GoPrmpt. Filter by category and aspect ratio, preview galleries, copy and export Markdown.',
    heading: 'Visual Prompts',
    lead: 'Curated visual design & AI image prompts with multi-image sample galleries, aspect-ratio filtering, one-click copy, and Markdown export.',
    gateDesc: 'Sign in with your GoPrmpt member account to browse all curated visual style prompts and sample galleries.',
    crossLibrary: `${libraryStats.promptCount} General Prompts →`,
    crossSkills: (n) => (n > 0 ? `${n} Agent Skills →` : 'Skills Library →'),
    totalBadge: (n) => `${n} Visual Prompts`,
    searchPlaceholder: 'Search style title, tags, or keywords',
    searchAria: 'Search visual prompts',
    ratioAria: 'Filter by aspect ratio',
    sortAria: 'Sort prompts',
    sorts: {
      recommended: 'Recommended',
      popular: 'Most Popular',
      newest: 'Newest'
    },
    categoryAria: 'Filter by category',
    allCategory: 'All',
    expandCategories: (n) => `Show all (${n})`,
    collapseCategories: 'Show fewer',
    resultSummary: (shown, total) => `${total} prompts matched · showing ${shown}`,
    viewDetail: 'Details',
    copyPrompt: 'Copy Prompt',
    copyFullPrompt: 'Copy Full Prompt',
    copiedPrompt: 'Full prompt copied',
    downloadMarkdown: 'Download Markdown',
    downloadedMarkdown: 'Markdown downloaded',
    openWorkbench: 'Refine in Workbench',
    viewRelatedSkill: 'View Related SKILL →',
    copyFailed: 'Copy failed',
    galleryTitle: 'Sample Gallery',
    galleryZoomHint: 'Click any image to zoom',
    promptTitle: 'Full Prompt',
    charCount: (n) => `${n} chars`,
    paletteTitle: 'Color Palette',
    loadingMeta: 'Checking membership access…',
    loadingList: 'Loading visual prompts…',
    loadingDetail: 'Loading prompt details…',
    loadingCopy: 'Fetching full prompt…',
    emptyResult: 'No visual prompts match these filters. Try another keyword or clear filters.',
    clearFilters: 'Clear filters',
    loadError: 'Failed to load data. Please try again.',
    retry: 'Retry',
    notFoundTitle: 'Visual prompt not found',
    notFoundBody: 'This prompt may have been removed or the link is invalid.',
    closeAria: 'Close details',
    noCoverLabel: 'VISUAL STYLE',
    logoutDone: 'Signed out'
  }
}

const searchIcon = `
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="1.8" />
    <path d="m16 16 4.5 4.5" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.8" />
  </svg>
`

const closeIcon = `
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false">
    <path d="m6 6 12 12M18 6 6 18" />
  </svg>
`

let locale = getInitialLocale()
const initialState = parseStylesUrlState(window.location.search)
const state = {
  q: initialState.q,
  category: initialState.category,
  ratio: initialState.ratio,
  sort: initialState.sort,
  page: initialState.page,
  id: initialState.id
}

let meta = null
let metaLoading = true
let metaError = ''
let authMode = 'login'
let authError = ''
let authBusy = false
let categoriesExpanded = false

let listLoading = false
let listError = ''
let listData = {
  items: [],
  total: 0,
  page: 1,
  pageSize: PROMPTS_PAGE_SIZE,
  totalPages: 1,
  categories: []
}
let allCategoryCounts = []
let listAbort = null
let detailAbort = null
let searchDebounceTimer = null

const promptDetailCache = new Map()
let activePromptDetail = null
let detailLoading = false
let detailError = ''
let openedFromList = false

const currentCopy = () => copyByLocale[locale] ?? copyByLocale['zh-CN']

function updateDocumentMeta() {
  const copy = currentCopy()
  const title = activePromptDetail?.title
    ? `${activePromptDetail.title} · ${copy.metaTitle}`
    : copy.metaTitle
  applyDocumentMeta({ locale, title, description: copy.metaDescription })
}

function syncUrl({ push = false } = {}) {
  const search = buildStylesUrlSearch(state)
  const targetUrl = `${window.location.pathname}${search}`
  const currentUrl = `${window.location.pathname}${window.location.search}`
  if (targetUrl === currentUrl) return
  if (push) {
    window.history.pushState(null, '', targetUrl)
  } else {
    window.history.replaceState(window.history.state, '', targetUrl)
  }
}

function renderStylePlaceholder(item, copy) {
  const label = item.category || copy.noCoverLabel
  const initials = String(item.title ?? item.id ?? 'VP').trim().slice(0, 2).toUpperCase()
  return `
    <div class="xxd-card__placeholder" aria-hidden="true">
      <span class="xxd-card__placeholder-code">${escapeHtml(initials)}</span>
      <span class="xxd-card__placeholder-label">${escapeHtml(label)}</span>
    </div>
  `
}

function renderStyleCard(item) {
  const copy = currentCopy()
  const id = String(item.id ?? '').trim()
  const coverUrl = safeMediaUrl(item.media?.[0]?.url)
  const coverAlt = String(item.media?.[0]?.label || item.title || id)
  const favCount = Number(item.favoriteCount) || 0
  const ratingLabel = String(item.ratingLabel ?? '').trim()
  const aspectRatio = String(item.aspectRatio ?? '').trim()
  const tags = Array.isArray(item.tags)
    ? item.tags.map((t) => String(t ?? '').trim()).filter(Boolean)
    : []
  const shownTags = tags.slice(0, 4)
  const excerpt = String(item.promptExcerpt ?? '').trim()
  const detailHref = `/styles/${buildStylesUrlSearch({ ...state, id })}`

  return `
    <li class="xxd-card xxd-style-card">
      <a class="xxd-card__media-link" href="${escapeHtml(detailHref)}" data-open-style="${escapeHtml(id)}">
        <div class="xxd-card__media xxd-card__media--style">
          ${
            coverUrl
              ? `<img class="xxd-card__img" src="${escapeHtml(coverUrl)}" alt="${escapeHtml(coverAlt)}" loading="lazy" decoding="async" />`
              : ''
          }
          ${renderStylePlaceholder(item, copy)}
          <div class="xxd-card__overlay-badges">
            ${aspectRatio ? `<span class="xxd-media-badge">${escapeHtml(formatAspectRatioLabel(aspectRatio, locale))}</span>` : ''}
            ${ratingLabel ? `<span class="xxd-media-badge xxd-media-badge--accent">${escapeHtml(ratingLabel)}</span>` : ''}
            ${favCount > 0 ? `<span class="xxd-media-badge">♥ ${escapeHtml(formatCompactCount(favCount))}</span>` : ''}
          </div>
        </div>
      </a>
      <div class="xxd-card__body">
        <div class="xxd-card__meta">
          ${item.category ? `<span class="pill">${escapeHtml(item.category)}</span>` : ''}
          ${item.sourceSkillSlug ? `<span class="pill pill--quiet">SKILL</span>` : ''}
        </div>
        <a class="xxd-card__title-link" href="${escapeHtml(detailHref)}" data-open-style="${escapeHtml(id)}">
          <h3 class="xxd-card__title">${escapeHtml(item.title || id)}</h3>
        </a>
        ${excerpt ? `<p class="xxd-card__desc">${escapeHtml(excerpt)}</p>` : ''}
        ${
          shownTags.length
            ? `
              <div class="xxd-keyword-list">
                ${shownTags.map((tag) => `<span class="xxd-keyword-pill">#${escapeHtml(tag)}</span>`).join('')}
              </div>
            `
            : ''
        }
        <div class="xxd-card__actions">
          <button type="button" class="button xxd-card__btn" data-open-style="${escapeHtml(id)}">${escapeHtml(copy.viewDetail)}</button>
          <button type="button" class="button button--primary xxd-card__btn" data-copy-style="${escapeHtml(id)}">${escapeHtml(copy.copyPrompt)}</button>
        </div>
      </div>
    </li>
  `
}

function renderCategoryPills(cats, totalCount) {
  const copy = currentCopy()
  const allTotal = cats.reduce((acc, c) => acc + (Number(c.count) || 0), 0) || totalCount
  const validCats = cats.filter((c) => String(c?.name ?? '').trim())
  const needsToggle = validCats.length > COLLAPSED_CATEGORY_LIMIT

  let visibleCats = categoriesExpanded || !needsToggle
    ? validCats
    : validCats.slice(0, COLLAPSED_CATEGORY_LIMIT)

  // Always keep the currently selected category visible even when collapsed
  if (state.category && !visibleCats.some((c) => c.name === state.category)) {
    const activeCat = validCats.find((c) => c.name === state.category)
    if (activeCat) visibleCats = [...visibleCats, activeCat]
  }

  return `
    <button type="button" class="chip" data-style-category="" aria-pressed="${!state.category}">
      ${escapeHtml(copy.allCategory)}${allTotal > 0 ? ` <span class="count">${allTotal}</span>` : ''}
    </button>
    ${visibleCats
      .map((cat) => {
        const name = String(cat.name).trim()
        const count = Number(cat.count) || 0
        return `
          <button
            type="button"
            class="chip"
            data-style-category="${escapeHtml(name)}"
            aria-pressed="${state.category === name}"
          >${escapeHtml(name)} <span class="count">${count}</span></button>
        `
      })
      .join('')}
    ${
      needsToggle
        ? `<button type="button" class="chip xxd-chip-toggle" data-toggle-categories>${escapeHtml(categoriesExpanded ? copy.collapseCategories : copy.expandCategories(validCats.length))}</button>`
        : ''
    }
  `
}

function renderStylesListArea() {
  const copy = currentCopy()
  const countEl = document.querySelector('[data-styles-count]')
  const catRow = document.querySelector('[data-styles-categories]')
  const gridEl = document.querySelector('[data-styles-grid]')
  const pagerEl = document.querySelector('[data-styles-pagination]')
  const heroTotal = document.querySelector('[data-styles-total-badge]')
  if (!gridEl) return

  const totalCount = meta?.promptCount || listData.total || 0
  if (heroTotal && totalCount > 0) {
    heroTotal.textContent = copy.totalBadge(totalCount)
    heroTotal.hidden = false
  }
  const skillsLink = document.querySelector('[data-styles-cross-skills]')
  if (skillsLink) {
    skillsLink.textContent = copy.crossSkills(meta?.skillCount || 0)
  }

  document.querySelectorAll('[data-style-ratio]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.styleRatio === state.ratio))
  })

  const cats = listData.categories.length > 0 ? listData.categories : allCategoryCounts
  if (catRow) {
    catRow.innerHTML = renderCategoryPills(cats, totalCount)
  }

  if (listLoading) {
    if (countEl) countEl.textContent = copy.loadingList
    gridEl.innerHTML = Array.from({ length: 6 })
      .map(
        () => `
          <li class="xxd-card xxd-card--skeleton" aria-hidden="true">
            <div class="xxd-skeleton xxd-skeleton--media-tall"></div>
            <div class="xxd-card__body">
              <div class="xxd-skeleton xxd-skeleton--pill"></div>
              <div class="xxd-skeleton xxd-skeleton--title"></div>
              <div class="xxd-skeleton xxd-skeleton--line"></div>
            </div>
          </li>
        `
      )
      .join('')
    if (pagerEl) pagerEl.innerHTML = ''
    return
  }

  if (listError) {
    if (countEl) countEl.textContent = ''
    gridEl.innerHTML = `
      <li class="empty-state">
        <p>${escapeHtml(listError)}</p>
        <button type="button" class="button" data-retry-styles>${escapeHtml(copy.retry)}</button>
      </li>
    `
    if (pagerEl) pagerEl.innerHTML = ''
    return
  }

  if (countEl) {
    countEl.textContent = copy.resultSummary(listData.items.length, listData.total)
  }

  if (listData.items.length === 0) {
    const hasFilter = Boolean(state.q || state.category || state.ratio !== 'all' || state.sort !== 'recommended')
    gridEl.innerHTML = `
      <li class="empty-state">
        <p>${escapeHtml(copy.emptyResult)}</p>
        ${hasFilter ? `<button type="button" class="button" data-clear-style-filters>${escapeHtml(copy.clearFilters)}</button>` : ''}
      </li>
    `
    if (pagerEl) pagerEl.innerHTML = ''
    return
  }

  gridEl.innerHTML = listData.items.map(renderStyleCard).join('')
  if (pagerEl) {
    pagerEl.innerHTML = renderPaginationHtml({
      page: listData.page,
      totalPages: listData.totalPages,
      total: listData.total,
      locale
    })
  }
}

function renderStyleDrawerContent() {
  const copy = currentCopy()

  if (detailLoading) {
    return `
      <header class="drawer__header">
        <div class="drawer__heading">
          <h2 id="drawer-title">${escapeHtml(copy.loadingDetail)}</h2>
        </div>
        <button class="icon-button" type="button" data-drawer-close aria-label="${escapeHtml(copy.closeAria)}">${closeIcon}</button>
      </header>
      <div class="drawer__body">
        <div class="xxd-skeleton xxd-skeleton--media-tall"></div>
        <div class="xxd-skeleton xxd-skeleton--line"></div>
        <div class="xxd-skeleton xxd-skeleton--line xxd-skeleton--short"></div>
      </div>
    `
  }

  if (detailError || !activePromptDetail) {
    return `
      <header class="drawer__header">
        <div class="drawer__heading">
          <h2 id="drawer-title">${escapeHtml(copy.notFoundTitle)}</h2>
        </div>
        <button class="icon-button" type="button" data-drawer-close aria-label="${escapeHtml(copy.closeAria)}">${closeIcon}</button>
      </header>
      <div class="drawer__body">
        <p class="drawer__summary">${escapeHtml(detailError || copy.notFoundBody)}</p>
        ${state.id ? `<div><button type="button" class="button" data-retry-style-detail>${escapeHtml(copy.retry)}</button></div>` : ''}
      </div>
    `
  }

  const prompt = activePromptDetail
  const promptText = String(prompt.promptText ?? prompt.promptExcerpt ?? '')
  const promptLength = Number(prompt.promptLength) || promptText.length
  const favCount = Number(prompt.favoriteCount) || 0
  const ratingLabel = String(prompt.ratingLabel ?? '').trim()
  const aspectRatio = String(prompt.aspectRatio ?? '').trim()
  const sourceSkillSlug = String(prompt.sourceSkillSlug ?? '').trim()
  const tags = Array.isArray(prompt.tags)
    ? prompt.tags.map((t) => String(t ?? '').trim()).filter(Boolean)
    : []
  const colors = Array.isArray(prompt.colors)
    ? prompt.colors.map((c) => safeHexColor(c)).filter(Boolean)
    : []
  const media = Array.isArray(prompt.media)
    ? prompt.media
        .map((m) => ({
          url: safeMediaUrl(m?.url),
          label: String(m?.label ?? '').trim()
        }))
        .filter((m) => Boolean(m.url))
    : []

  const metaParts = [
    prompt.category || copy.noCoverLabel,
    aspectRatio ? formatAspectRatioLabel(aspectRatio, locale) : '',
    ratingLabel,
    favCount > 0 ? `♥ ${formatCompactCount(favCount)}` : ''
  ].filter(Boolean)

  return `
    <header class="drawer__header">
      <div class="drawer__heading">
        <p class="drawer__meta">${escapeHtml(metaParts.join(' · '))}</p>
        <h2 id="drawer-title">${escapeHtml(prompt.title || prompt.id)}</h2>
      </div>
      <div class="drawer__tools">
        <button class="icon-button" type="button" data-drawer-close aria-label="${escapeHtml(copy.closeAria)}">${closeIcon}</button>
      </div>
    </header>

    <div class="drawer__body">
      ${
        sourceSkillSlug
          ? `
            <div class="xxd-related-skill-row">
              <a class="xxd-related-skill-pill" href="/skills/?slug=${encodeURIComponent(sourceSkillSlug)}">
                <span>${escapeHtml(copy.viewRelatedSkill)}</span>
              </a>
            </div>
          `
          : ''
      }

      ${
        tags.length
          ? `
            <div class="xxd-keyword-list">
              ${tags.map((tag) => `<span class="xxd-keyword-pill">#${escapeHtml(tag)}</span>`).join('')}
            </div>
          `
          : ''
      }

      ${
        media.length
          ? `
            <section class="drawer__section">
              <div class="drawer__section-head">
                <h3>${escapeHtml(copy.galleryTitle)}</h3>
                <span class="drawer__progress">${escapeHtml(copy.galleryZoomHint)}</span>
              </div>
              <div class="xxd-gallery${media.length === 1 ? ' xxd-gallery--single' : ''}">
                ${media
                  .map(
                    (m, idx) => `
                      <button
                        type="button"
                        class="xxd-gallery__item"
                        data-lightbox-src="${escapeHtml(m.url)}"
                        data-lightbox-alt="${escapeHtml(m.label || `${prompt.title || prompt.id} #${idx + 1}`)}"
                      >
                        <img src="${escapeHtml(m.url)}" alt="${escapeHtml(m.label || prompt.title || prompt.id)}" loading="lazy" decoding="async" />
                        ${m.label ? `<span class="xxd-gallery__caption">${escapeHtml(m.label)}</span>` : ''}
                      </button>
                    `
                  )
                  .join('')}
              </div>
            </section>
          `
          : ''
      }

      ${
        colors.length
          ? `
            <section class="drawer__section">
              <h3>${escapeHtml(copy.paletteTitle)}</h3>
              <div class="xxd-palette-row">
                ${colors
                  .map(
                    (hex) => `
                      <span class="xxd-swatch">
                        <span class="xxd-swatch__dot" style="background:${escapeHtml(hex)};"></span>
                        <code>${escapeHtml(hex)}</code>
                      </span>
                    `
                  )
                  .join('')}
              </div>
            </section>
          `
          : ''
      }

      <section class="drawer__section">
        <div class="drawer__section-head">
          <h3>${escapeHtml(copy.promptTitle)}</h3>
          <span class="drawer__progress">${escapeHtml(copy.charCount(promptLength))}</span>
        </div>
        <pre class="prompt-preview xxd-style-prompt-pre">${escapeHtml(promptText)}</pre>
      </section>
    </div>

    <footer class="drawer__actions">
      <button type="button" class="button button--primary" data-copy-full-prompt>${escapeHtml(copy.copyFullPrompt)}</button>
      <button type="button" class="button" data-download-style-md>${escapeHtml(copy.downloadMarkdown)}</button>
      <a class="button" href="${OPTIMIZER_URL}" target="_blank" rel="noopener noreferrer">${escapeHtml(copy.openWorkbench)} ↗</a>
    </footer>
  `
}

function renderOpenDrawer() {
  const drawer = document.getElementById('style-drawer')
  if (!drawer) return
  drawer.innerHTML = renderStyleDrawerContent()
}

function renderChannelMain() {
  const copy = currentCopy()
  const main = document.querySelector('[data-styles-main]')
  if (!main) return

  if (metaLoading) {
    main.innerHTML = `
      <section class="xxd-gate-wrap">
        <div class="glass-card xxd-gate-card xxd-gate-card--loading">
          <p class="xxd-gate__desc">${escapeHtml(copy.loadingMeta)}</p>
        </div>
      </section>
    `
    return
  }

  if (metaError) {
    main.innerHTML = `
      <section class="xxd-gate-wrap">
        <div class="glass-card xxd-gate-card">
          <h1 class="xxd-gate__title">${escapeHtml(copy.heading)}</h1>
          <p class="xxd-gate__desc">${escapeHtml(metaError)}</p>
          <div class="xxd-gate__actions">
            <button type="button" class="button button--primary" data-retry-meta>${escapeHtml(copy.retry)}</button>
          </div>
        </div>
      </section>
    `
    return
  }

  if (!meta?.authenticated || !meta?.hasAccess) {
    main.innerHTML = renderMemberGate({
      meta,
      channelTitle: copy.heading,
      channelDesc: copy.gateDesc,
      locale,
      mode: authMode,
      error: authError,
      busy: authBusy
    })
    return
  }

  const totalCount = meta.promptCount || listData.total || 0

  main.innerHTML = `
    ${renderMemberBar(meta.user, locale)}

    <section class="page-head xxd-hero">
      <div class="xxd-hero__top">
        <div class="xxd-hero__copy">
          <div class="xxd-hero__title-row">
            <h1>${escapeHtml(copy.heading)}</h1>
            <span class="pill" data-styles-total-badge${totalCount > 0 ? '' : ' hidden'}>${escapeHtml(copy.totalBadge(totalCount))}</span>
          </div>
          <p class="page-lead">${escapeHtml(copy.lead)}</p>
        </div>
        <div class="xxd-hero__links">
          <a class="button" href="/library/">${escapeHtml(copy.crossLibrary)}</a>
          <a class="button" href="/skills/" data-styles-cross-skills>${escapeHtml(copy.crossSkills(meta?.skillCount || 0))}</a>
        </div>
      </div>
    </section>

    <section class="section xxd-channel-section" aria-label="${escapeHtml(copy.heading)}">
      <div class="library-toolbar">
        <label class="search-field">
          ${searchIcon}
          <input
            type="search"
            data-style-search
            value="${escapeHtml(state.q)}"
            placeholder="${escapeHtml(copy.searchPlaceholder)}"
            aria-label="${escapeHtml(copy.searchAria)}"
            autocomplete="off"
          />
        </label>
        <div class="library-toolbar__switches">
          <div class="segmented" role="group" aria-label="${escapeHtml(copy.ratioAria)}">
            ${PROMPTS_RATIO_OPTIONS.map(
              (ratio) => `
                <button
                  type="button"
                  data-style-ratio="${escapeHtml(ratio)}"
                  aria-pressed="${state.ratio === ratio}"
                >${escapeHtml(formatAspectRatioLabel(ratio, locale))}</button>
              `
            ).join('')}
          </div>
          <select class="xxd-select" data-style-sort aria-label="${escapeHtml(copy.sortAria)}">
            ${Object.entries(copy.sorts)
              .map(
                ([value, label]) =>
                  `<option value="${escapeHtml(value)}"${state.sort === value ? ' selected' : ''}>${escapeHtml(label)}</option>`
              )
              .join('')}
          </select>
        </div>
      </div>

      <div class="chip-row" role="group" aria-label="${escapeHtml(copy.categoryAria)}" data-styles-categories></div>

      <p class="result-count" aria-live="polite" data-styles-count></p>
      <ul class="xxd-card-grid xxd-styles-grid" data-styles-grid></ul>
      <div data-styles-pagination></div>
    </section>
  `

  renderStylesListArea()
}

function renderShell({ preserveFocus = false } = {}) {
  const focusRegion = preserveFocus ? localeFocusRegion() : null
  const menuExpanded = document.querySelector('.site-menu-button')?.getAttribute('aria-expanded') ?? 'false'

  document.querySelector('#app').innerHTML = `
    <div class="site-shell">
      ${siteBackground}
      ${renderSiteHeader({ locale, current: '/styles/', showLocale: true, menuExpanded })}
      <main class="page" data-styles-main></main>
      ${renderSiteFooter({ locale, current: '/styles/', showLocale: true })}
    </div>

    <dialog class="drawer" id="style-drawer" aria-labelledby="drawer-title"></dialog>
    ${renderLightboxDialog(locale)}
  `

  bindDialogListeners()
  renderChannelMain()
  updateDocumentMeta()
  if (state.id && meta?.hasAccess) {
    void openStyleDrawer(state.id)
  }
  if (focusRegion) restoreLocaleFocus(focusRegion)
}

async function handleAuthDenied() {
  const drawer = document.getElementById('style-drawer')
  if (drawer?.open) drawer.close()
  promptDetailCache.clear()
  activePromptDetail = null
  await loadMetaAndData()
}

async function loadStylesList() {
  if (!meta?.hasAccess) return
  if (listAbort) listAbort.abort()
  listAbort = new AbortController()
  const { signal } = listAbort

  listLoading = true
  listError = ''
  renderStylesListArea()

  try {
    const data = await fetchXxdPrompts(
      {
        q: state.q,
        category: state.category,
        ratio: state.ratio,
        sort: state.sort,
        page: state.page,
        pageSize: PROMPTS_PAGE_SIZE
      },
      signal
    )
    if (signal.aborted) return

    const categories = Array.isArray(data?.categories) ? data.categories : []
    if (!state.q && !state.category && state.ratio === 'all' && categories.length > 0) {
      allCategoryCounts = categories
    } else if (allCategoryCounts.length === 0 && categories.length > 0) {
      allCategoryCounts = categories
    }

    listData = {
      items: Array.isArray(data?.items) ? data.items : [],
      total: Number(data?.total) || 0,
      page: Number(data?.page) || state.page,
      pageSize: Number(data?.pageSize) || PROMPTS_PAGE_SIZE,
      totalPages: Math.max(1, Number(data?.totalPages) || 1),
      categories
    }
    if (!state.q && !state.category && state.ratio === 'all' && meta) {
      meta = { ...meta, promptCount: listData.total }
    }
    listLoading = false
    renderStylesListArea()
  } catch (err) {
    if (signal.aborted) return
    if (err instanceof XxdApiError && (err.status === 401 || err.status === 403)) {
      await handleAuthDenied()
      return
    }
    listLoading = false
    listError = currentCopy().loadError
    renderStylesListArea()
  }
}

async function openStyleDrawer(id) {
  const drawer = document.getElementById('style-drawer')
  if (!drawer || !meta?.hasAccess) return

  if (!id) {
    activePromptDetail = null
    detailLoading = false
    detailError = ''
    if (drawer.open) drawer.close()
    updateDocumentMeta()
    return
  }

  if (detailAbort) detailAbort.abort()

  if (promptDetailCache.has(id)) {
    activePromptDetail = promptDetailCache.get(id)
    detailLoading = false
    detailError = ''
    renderOpenDrawer()
    if (!drawer.open) drawer.showModal()
    const body = drawer.querySelector('.drawer__body')
    if (body) body.scrollTop = 0
    updateDocumentMeta()
    return
  }

  detailAbort = new AbortController()
  const { signal } = detailAbort
  activePromptDetail = null
  detailLoading = true
  detailError = ''
  renderOpenDrawer()
  if (!drawer.open) drawer.showModal()

  try {
    const data = await fetchXxdPromptDetail(id, signal)
    if (signal.aborted) return
    const prompt = data?.prompt ? { ...data.prompt, license: data.license ?? meta?.license } : null
    if (prompt) promptDetailCache.set(id, prompt)
    activePromptDetail = prompt
    detailLoading = false
    detailError = prompt ? '' : currentCopy().notFoundBody
    renderOpenDrawer()
    const body = drawer.querySelector('.drawer__body')
    if (body) body.scrollTop = 0
    updateDocumentMeta()
  } catch (err) {
    if (signal.aborted) return
    if (err instanceof XxdApiError && (err.status === 401 || err.status === 403)) {
      await handleAuthDenied()
      return
    }
    detailLoading = false
    detailError = err instanceof XxdApiError && err.status === 404
      ? currentCopy().notFoundBody
      : currentCopy().loadError
    renderOpenDrawer()
  }
}

function requestCloseDrawer() {
  if (openedFromList) {
    openedFromList = false
    window.history.back()
    return
  }
  state.id = ''
  syncUrl({ push: false })
  void openStyleDrawer('')
}

async function copyPromptById(id, button) {
  const copy = currentCopy()
  if (!id) return
  try {
    let detail = promptDetailCache.get(id)
    if (!detail) {
      if (button) button.disabled = true
      const data = await fetchXxdPromptDetail(id)
      detail = data?.prompt ? { ...data.prompt, license: data.license ?? meta?.license } : null
      if (detail) promptDetailCache.set(id, detail)
    }
    const text = String(detail?.promptText ?? '').trim()
    if (!text) {
      showToast(copy.copyFailed, { variant: 'error' })
      return
    }
    const ok = await copyText(text)
    showToast(ok ? copy.copiedPrompt : copy.copyFailed, { variant: ok ? 'ok' : 'error' })
  } catch (err) {
    if (err instanceof XxdApiError && (err.status === 401 || err.status === 403)) {
      await handleAuthDenied()
      return
    }
    showToast(copy.copyFailed, { variant: 'error' })
  } finally {
    if (button) button.disabled = false
  }
}

async function loadMetaAndData() {
  metaLoading = true
  metaError = ''
  renderChannelMain()

  try {
    meta = await fetchXxdMeta()
    metaLoading = false
    authError = ''
    renderChannelMain()
    if (meta.hasAccess) {
      await loadStylesList()
      if (state.id) {
        await openStyleDrawer(state.id)
      }
    }
  } catch {
    metaLoading = false
    metaError = currentCopy().loadError
    renderChannelMain()
  }
}

function bindDialogListeners() {
  const drawer = document.getElementById('style-drawer')
  if (drawer && drawer.dataset.bound !== 'true') {
    drawer.dataset.bound = 'true'

    drawer.addEventListener('click', async (event) => {
      if (event.target === drawer || event.target.closest('[data-drawer-close]')) {
        requestCloseDrawer()
        return
      }

      const zoomBtn = event.target.closest('[data-lightbox-src]')
      if (zoomBtn) {
        openLightbox({
          src: zoomBtn.dataset.lightboxSrc,
          alt: zoomBtn.dataset.lightboxAlt ?? '',
          caption: zoomBtn.dataset.lightboxAlt ?? ''
        })
        return
      }

      if (event.target.closest('[data-copy-full-prompt]') && activePromptDetail) {
        const text = String(activePromptDetail.promptText ?? activePromptDetail.promptExcerpt ?? '')
        const ok = await copyText(text, drawer)
        showToast(ok ? currentCopy().copiedPrompt : currentCopy().copyFailed, {
          variant: ok ? 'ok' : 'error'
        })
        return
      }

      if (event.target.closest('[data-download-style-md]') && activePromptDetail) {
        const exported = formatVisualPromptMarkdown(activePromptDetail)
        downloadTextFile(exported.filename, exported.content)
        showToast(currentCopy().downloadedMarkdown)
        return
      }

      if (event.target.closest('[data-retry-style-detail]') && state.id) {
        void openStyleDrawer(state.id)
      }
    })

    drawer.addEventListener('cancel', (event) => {
      event.preventDefault()
      requestCloseDrawer()
    })

    drawer.addEventListener('close', () => {
      const closedId = state.id
      activePromptDetail = null
      if (state.id) {
        state.id = ''
        syncUrl({ push: false })
        updateDocumentMeta()
      }
      if (closedId) {
        document
          .querySelector(`[data-styles-grid] [data-open-style="${CSS.escape(closedId)}"]`)
          ?.focus({ preventScroll: true })
      }
    })
  }

  const lightbox = document.getElementById('xxd-lightbox')
  if (lightbox && lightbox.dataset.bound !== 'true') {
    lightbox.dataset.bound = 'true'
    lightbox.addEventListener('click', (event) => {
      if (event.target === lightbox || event.target.closest('[data-close-lightbox]')) {
        event.stopPropagation()
        lightbox.close()
      }
    })
  }
}

function bindGlobalEvents() {
  document.addEventListener(
    'error',
    (event) => {
      const img = event.target
      if (img instanceof HTMLImageElement && img.classList.contains('xxd-card__img')) {
        img.hidden = true
      }
    },
    true
  )

  document.addEventListener('input', (event) => {
    const searchInput = event.target.closest('[data-style-search]')
    if (!searchInput) return
    const nextQ = searchInput.value.trim()
    window.clearTimeout(searchDebounceTimer)
    searchDebounceTimer = window.setTimeout(() => {
      if (state.q === nextQ) return
      state.q = nextQ
      state.page = 1
      syncUrl({ push: false })
      void loadStylesList()
    }, 250)
  })

  document.addEventListener('change', (event) => {
    const sortSelect = event.target.closest('[data-style-sort]')
    if (!sortSelect) return
    state.sort = sortSelect.value
    state.page = 1
    syncUrl({ push: false })
    void loadStylesList()
  })

  document.addEventListener('submit', async (event) => {
    const form = event.target.closest('[data-xxd-auth-form]')
    if (!form) return
    event.preventDefault()
    if (authBusy) return

    authBusy = true
    authError = ''
    const submitBtn = form.querySelector('.xxd-gate__submit')
    const errorEl = form.querySelector('.xxd-gate__error')
    if (submitBtn) {
      submitBtn.disabled = true
      submitBtn.textContent = locale === 'en' ? 'Submitting…' : '提交中…'
    }
    if (errorEl) {
      errorEl.hidden = true
      errorEl.textContent = ''
    }

    try {
      meta = await submitMemberAuthForm(form, { locale })
      authBusy = false
      authError = ''
      renderChannelMain()
      if (meta.hasAccess) {
        await loadStylesList()
        if (state.id) await openStyleDrawer(state.id)
      }
    } catch (err) {
      authBusy = false
      authError = err?.message || currentCopy().loadError
      if (errorEl) {
        errorEl.textContent = authError
        errorEl.hidden = false
      }
      if (submitBtn) {
        submitBtn.disabled = false
        submitBtn.textContent =
          authMode === 'register'
            ? (locale === 'en' ? 'Create Account & Unlock' : '注册并进入专区')
            : (locale === 'en' ? 'Sign in & Unlock' : '登录并解锁专区')
      }
    }
  })

  document.addEventListener('click', async (event) => {
    const target = event.target

    const authTab = target.closest('[data-auth-tab]')
    if (authTab) {
      const nextMode = authTab.dataset.authTab === 'register' ? 'register' : 'login'
      if (nextMode !== authMode) {
        authMode = nextMode
        authError = ''
        renderChannelMain()
      }
      return
    }

    if (target.closest('[data-xxd-logout]')) {
      try {
        await logoutMember()
      } catch {
        // Re-fetch authoritative meta even if logout response errored
      }
      promptDetailCache.clear()
      showToast(currentCopy().logoutDone)
      await loadMetaAndData()
      return
    }

    if (target.closest('[data-retry-meta]')) {
      await loadMetaAndData()
      return
    }

    if (target.closest('[data-retry-styles]')) {
      await loadStylesList()
      return
    }

    const ratioBtn = target.closest('[data-style-ratio]')
    if (ratioBtn) {
      const nextRatio = ratioBtn.dataset.styleRatio || 'all'
      if (nextRatio !== state.ratio) {
        state.ratio = nextRatio
        state.page = 1
        syncUrl({ push: false })
        void loadStylesList()
      }
      return
    }

    const catBtn = target.closest('[data-style-category]')
    if (catBtn) {
      const nextCat = catBtn.dataset.styleCategory ?? ''
      if (nextCat !== state.category) {
        state.category = nextCat
        state.page = 1
        syncUrl({ push: false })
        void loadStylesList()
      }
      return
    }

    if (target.closest('[data-toggle-categories]')) {
      categoriesExpanded = !categoriesExpanded
      renderStylesListArea()
      return
    }

    if (target.closest('[data-clear-style-filters]')) {
      state.q = ''
      state.category = ''
      state.ratio = 'all'
      state.sort = 'recommended'
      state.page = 1
      const input = document.querySelector('[data-style-search]')
      if (input) input.value = ''
      const select = document.querySelector('[data-style-sort]')
      if (select) select.value = 'recommended'
      syncUrl({ push: false })
      void loadStylesList()
      return
    }

    const pageBtn = target.closest('[data-styles-pagination] [data-page]')
    if (pageBtn && !pageBtn.disabled) {
      const nextPage = Number.parseInt(pageBtn.dataset.page ?? '1', 10)
      if (Number.isFinite(nextPage) && nextPage >= 1 && nextPage !== state.page) {
        state.page = nextPage
        syncUrl({ push: false })
        void loadStylesList()
        document.querySelector('.xxd-channel-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
      return
    }

    const copyStyleBtn = target.closest('[data-styles-grid] [data-copy-style]')
    if (copyStyleBtn) {
      const id = copyStyleBtn.dataset.copyStyle || ''
      void copyPromptById(id, copyStyleBtn)
      return
    }

    const openTrigger = target.closest('[data-styles-grid] [data-open-style]')
    if (openTrigger) {
      if (openTrigger.tagName === 'A' && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)) {
        return
      }
      event.preventDefault()
      const id = openTrigger.dataset.openStyle || ''
      if (!id) return
      openedFromList = true
      state.id = id
      syncUrl({ push: true })
      void openStyleDrawer(id)
    }
  })

  window.addEventListener('popstate', () => {
    const parsed = parseStylesUrlState(window.location.search)
    const listChanged =
      parsed.q !== state.q ||
      parsed.category !== state.category ||
      parsed.ratio !== state.ratio ||
      parsed.sort !== state.sort ||
      parsed.page !== state.page
    const idChanged = parsed.id !== state.id

    state.q = parsed.q
    state.category = parsed.category
    state.ratio = parsed.ratio
    state.sort = parsed.sort
    state.page = parsed.page
    state.id = parsed.id

    if (listChanged && meta?.hasAccess) {
      const input = document.querySelector('[data-style-search]')
      if (input && input.value !== state.q) input.value = state.q
      const select = document.querySelector('[data-style-sort]')
      if (select) select.value = state.sort
      void loadStylesList()
    }
    if (idChanged && meta?.hasAccess) {
      void openStyleDrawer(state.id)
    }
  })
}

initSiteChrome({
  onLocaleToggle: () => {
    locale = toggleLocale(locale)
    renderShell({ preserveFocus: true })
  }
})

bindGlobalEvents()
renderShell()
void loadMetaAndData()

let lastMetaRefreshAt = Date.now()
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return
  if (Date.now() - lastMetaRefreshAt < 15_000) return
  lastMetaRefreshAt = Date.now()
  fetchXxdMeta()
    .then((fresh) => {
      if (!fresh) return
      const prevPromptCount = meta?.promptCount ?? 0
      const prevSkillCount = meta?.skillCount ?? 0
      const prevAccess = Boolean(meta?.hasAccess)
      meta = fresh
      if (fresh.hasAccess !== prevAccess) {
        renderChannelMain()
        if (fresh.hasAccess) void loadStylesList()
        return
      }
      if (fresh.promptCount !== prevPromptCount || fresh.skillCount !== prevSkillCount) {
        renderStylesListArea()
        if (fresh.hasAccess && fresh.promptCount !== prevPromptCount) {
          void loadStylesList()
        }
      }
    })
    .catch(() => {})
})
