import './styles.css'
import './pages.css'
import { initSiteChrome, renderSiteFooter, renderSiteHeader, siteBackground } from './shell.js'
import { escapeHtml } from './html.js'
import {
  applyDocumentMeta,
  getInitialLocale,
  localeFocusRegion,
  restoreLocaleFocus,
  toggleLocale
} from './locale.js'
import {
  SKILLS_PAGE_SIZE,
  XxdApiError,
  buildSkillsUrlSearch,
  copyText,
  fetchXxdMeta,
  fetchXxdSkillDetail,
  fetchXxdSkills,
  formatCompactCount,
  logoutMember,
  normalizeLicense,
  openLightbox,
  parseSkillsUrlState,
  renderLicenseBadge,
  renderLightboxDialog,
  renderMemberBar,
  renderMemberGate,
  renderPaginationHtml,
  safeHttpsHref,
  safeMediaUrl,
  showToast,
  submitMemberAuthForm
} from './xxd-auth.js'

const copyByLocale = {
  'zh-CN': {
    metaTitle: 'SKILL 技能库 · 高词 GoPrmpt',
    metaDescription:
      '经小小东 AI 商业授权（XXD-COM-008）的会员专属 Agent SKILL 技能库，支持检索筛选、一键复制安装命令与下载 SKILL.md。',
    heading: 'SKILL 技能库',
    lead: '精选可即装即用的 Agent SKILL 技能包，支持一键复制安装命令、在线查阅说明与直接下载 SKILL.md。',
    gateDesc: '登录高词会员账号即可浏览全部商业授权 SKILL 技能包、安装命令与 SKILL.md 源码。',
    crossStyles: '浏览视觉提示词库 →',
    crossLibrary: '通用提示词库 →',
    totalBadge: (n) => `共收录 ${n} 个 SKILL`,
    searchPlaceholder: '搜索技能名称、关键词或简介',
    searchAria: '搜索 SKILL 技能',
    sortAria: '排序方式',
    sorts: {
      default: '默认推荐',
      stars: '星标最多',
      newest: '最新收录'
    },
    categoryAria: '分类筛选',
    allCategory: '全部',
    resultSummary: (shown, total) => `共找到 ${total} 个 SKILL，当前展示 ${shown} 个`,
    viewDetail: '查看详情',
    copyInstall: '复制安装命令',
    copiedInstall: '已复制安装命令',
    copySkillMd: '复制 SKILL.md',
    copiedSkillMd: '已复制 SKILL.md',
    downloadSkillMd: '下载 SKILL.md',
    viewGithub: '查看 GitHub 仓库',
    copyFailed: '复制失败，请手动复制',
    installTitle: '一键安装命令',
    galleryTitle: '预览图集',
    galleryZoomHint: '点击查看大图',
    skillMdTitle: 'SKILL.md 内容预览',
    skillMdEmpty: '当前条目暂未附带 SKILL.md 正文。',
    charCount: (n) => `${n} 字符`,
    loadingMeta: '正在加载专区信息…',
    loadingList: '正在加载技能列表…',
    loadingDetail: '正在加载技能详情…',
    emptyResult: '没有找到匹配的 SKILL，换个关键词或切换分类试试。',
    clearFilters: '清除筛选',
    loadError: '加载失败，请稍后重试。',
    retry: '重新加载',
    notFoundTitle: '未找到该 SKILL',
    notFoundBody: '该技能可能已下架或链接有误，请返回列表查看其他技能。',
    closeAria: '关闭详情',
    noCoverLabel: 'AGENT SKILL',
    logoutDone: '已退出登录'
  },
  en: {
    metaTitle: 'Skills Library · GoPrmpt',
    metaDescription:
      'Member-exclusive Agent SKILL library commercially licensed by XXD-COM-008. Search, copy install commands, preview and download SKILL.md.',
    heading: 'Skills Library',
    lead: 'Curated Agent SKILL packages with one-click install commands, live SKILL.md previews, and direct downloads.',
    gateDesc: 'Sign in with your GoPrmpt member account to unlock all commercially licensed Agent Skills and SKILL.md files.',
    crossStyles: 'Visual Prompts →',
    crossLibrary: 'General Prompt Library →',
    totalBadge: (n) => `${n} Skills`,
    searchPlaceholder: 'Search skill title, keywords, or summary',
    searchAria: 'Search skills',
    sortAria: 'Sort skills',
    sorts: {
      default: 'Recommended',
      stars: 'Most Stars',
      newest: 'Newest'
    },
    categoryAria: 'Filter by category',
    allCategory: 'All',
    resultSummary: (shown, total) => `${total} skills matched · showing ${shown}`,
    viewDetail: 'Details',
    copyInstall: 'Copy Install',
    copiedInstall: 'Install command copied',
    copySkillMd: 'Copy SKILL.md',
    copiedSkillMd: 'SKILL.md copied',
    downloadSkillMd: 'Download SKILL.md',
    viewGithub: 'View on GitHub',
    copyFailed: 'Copy failed',
    installTitle: 'Install Command',
    galleryTitle: 'Preview Gallery',
    galleryZoomHint: 'Click to zoom',
    skillMdTitle: 'SKILL.md Preview',
    skillMdEmpty: 'No SKILL.md content available for this item.',
    charCount: (n) => `${n} chars`,
    loadingMeta: 'Checking membership access…',
    loadingList: 'Loading skills…',
    loadingDetail: 'Loading skill details…',
    emptyResult: 'No skills match your filters. Try another keyword or clear filters.',
    clearFilters: 'Clear filters',
    loadError: 'Failed to load data. Please try again.',
    retry: 'Retry',
    notFoundTitle: 'Skill not found',
    notFoundBody: 'This skill may have been removed or the link is invalid.',
    closeAria: 'Close details',
    noCoverLabel: 'AGENT SKILL',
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
const initialState = parseSkillsUrlState(window.location.search)
const state = {
  q: initialState.q,
  category: initialState.category,
  sort: initialState.sort,
  page: initialState.page,
  slug: initialState.slug
}

let meta = null
let metaLoading = true
let metaError = ''
let authMode = 'login'
let authError = ''
let authBusy = false

let listLoading = false
let listError = ''
let listData = {
  items: [],
  total: 0,
  page: 1,
  pageSize: SKILLS_PAGE_SIZE,
  totalPages: 1,
  categories: []
}
let allCategoryCounts = []
let listAbort = null
let detailAbort = null
let searchDebounceTimer = null

const skillDetailCache = new Map()
let activeSkillDetail = null
let detailLoading = false
let detailError = ''
let openedFromList = false

const currentCopy = () => copyByLocale[locale] ?? copyByLocale['zh-CN']

function updateDocumentMeta() {
  const copy = currentCopy()
  const title = activeSkillDetail?.title
    ? `${activeSkillDetail.title} · ${copy.metaTitle}`
    : copy.metaTitle
  applyDocumentMeta({ locale, title, description: copy.metaDescription })
}

function syncUrl({ push = false } = {}) {
  const search = buildSkillsUrlSearch(state)
  const targetUrl = `${window.location.pathname}${search}`
  const currentUrl = `${window.location.pathname}${window.location.search}`
  if (targetUrl === currentUrl) return
  if (push) {
    window.history.pushState(null, '', targetUrl)
  } else {
    window.history.replaceState(window.history.state, '', targetUrl)
  }
}

function renderSkillPlaceholder(item, copy) {
  const badge = item.category || copy.noCoverLabel
  const initials = String(item.title ?? item.slug ?? 'SK').trim().slice(0, 2).toUpperCase()
  return `
    <div class="xxd-card__placeholder" aria-hidden="true">
      <span class="xxd-card__placeholder-code">${escapeHtml(initials)}</span>
      <span class="xxd-card__placeholder-label">${escapeHtml(badge)}</span>
    </div>
  `
}

function renderSkillCard(item) {
  const copy = currentCopy()
  const slug = String(item.slug ?? '').trim()
  const coverUrl = safeMediaUrl(item.media?.[0]?.url)
  const coverAlt = String(item.media?.[0]?.label || item.title || slug)
  const stars = Number(item.stars) || 0
  const desc = String(item.summary || item.subtitle || '').trim()
  const keywords = Array.isArray(item.keywords)
    ? item.keywords.map((k) => String(k ?? '').trim()).filter(Boolean)
    : []
  const shownKeywords = keywords.slice(0, 4)
  const extraCount = Math.max(0, keywords.length - shownKeywords.length)
  const installCmd = String(item.installCmd ?? '').trim()
  const detailHref = `/skills/${buildSkillsUrlSearch({ ...state, slug })}`

  return `
    <li class="xxd-card xxd-skill-card">
      <a class="xxd-card__media-link" href="${escapeHtml(detailHref)}" data-open-skill="${escapeHtml(slug)}">
        <div class="xxd-card__media xxd-card__media--skill">
          ${
            coverUrl
              ? `<img class="xxd-card__img" src="${escapeHtml(coverUrl)}" alt="${escapeHtml(coverAlt)}" loading="lazy" decoding="async" />`
              : ''
          }
          ${renderSkillPlaceholder(item, copy)}
        </div>
      </a>
      <div class="xxd-card__body">
        <div class="xxd-card__meta">
          ${item.category ? `<span class="pill">${escapeHtml(item.category)}</span>` : ''}
          ${stars > 0 ? `<span class="xxd-star-pill" title="GitHub Stars">★ ${escapeHtml(formatCompactCount(stars))}</span>` : ''}
        </div>
        <a class="xxd-card__title-link" href="${escapeHtml(detailHref)}" data-open-skill="${escapeHtml(slug)}">
          <h3 class="xxd-card__title">${escapeHtml(item.title || slug)}</h3>
        </a>
        ${desc ? `<p class="xxd-card__desc">${escapeHtml(desc)}</p>` : ''}
        ${
          shownKeywords.length
            ? `
              <div class="xxd-keyword-list">
                ${shownKeywords.map((kw) => `<span class="xxd-keyword-pill">${escapeHtml(kw)}</span>`).join('')}
                ${extraCount > 0 ? `<span class="xxd-keyword-pill xxd-keyword-pill--more">+${extraCount}</span>` : ''}
              </div>
            `
            : ''
        }
        <div class="xxd-card__actions">
          <button type="button" class="button xxd-card__btn" data-open-skill="${escapeHtml(slug)}">${escapeHtml(copy.viewDetail)}</button>
          ${
            installCmd
              ? `<button type="button" class="button button--primary xxd-card__btn" data-copy-install="${escapeHtml(installCmd)}">${escapeHtml(copy.copyInstall)}</button>`
              : ''
          }
        </div>
      </div>
    </li>
  `
}

function renderSkillsListArea() {
  const copy = currentCopy()
  const countEl = document.querySelector('[data-skills-count]')
  const catRow = document.querySelector('[data-skills-categories]')
  const gridEl = document.querySelector('[data-skills-grid]')
  const pagerEl = document.querySelector('[data-skills-pagination]')
  const heroTotal = document.querySelector('[data-skills-total-badge]')
  if (!gridEl) return

  const totalCount = meta?.skillCount || listData.total || 0
  if (heroTotal && totalCount > 0) {
    heroTotal.textContent = copy.totalBadge(totalCount)
    heroTotal.hidden = false
  }

  const cats = listData.categories.length > 0 ? listData.categories : allCategoryCounts
  if (catRow) {
    const allTotal = cats.reduce((acc, c) => acc + (Number(c.count) || 0), 0) || totalCount
    catRow.innerHTML = `
      <button type="button" class="chip" data-skill-category="" aria-pressed="${!state.category}">
        ${escapeHtml(copy.allCategory)}${allTotal > 0 ? ` <span class="count">${allTotal}</span>` : ''}
      </button>
      ${cats
        .map((cat) => {
          const name = String(cat?.name ?? '').trim()
          if (!name) return ''
          const count = Number(cat.count) || 0
          return `
            <button
              type="button"
              class="chip"
              data-skill-category="${escapeHtml(name)}"
              aria-pressed="${state.category === name}"
            >${escapeHtml(name)} <span class="count">${count}</span></button>
          `
        })
        .join('')}
    `
  }

  if (listLoading) {
    if (countEl) countEl.textContent = copy.loadingList
    gridEl.innerHTML = Array.from({ length: 6 })
      .map(
        () => `
          <li class="xxd-card xxd-card--skeleton" aria-hidden="true">
            <div class="xxd-skeleton xxd-skeleton--media"></div>
            <div class="xxd-card__body">
              <div class="xxd-skeleton xxd-skeleton--pill"></div>
              <div class="xxd-skeleton xxd-skeleton--title"></div>
              <div class="xxd-skeleton xxd-skeleton--line"></div>
              <div class="xxd-skeleton xxd-skeleton--line xxd-skeleton--short"></div>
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
        <button type="button" class="button" data-retry-skills>${escapeHtml(copy.retry)}</button>
      </li>
    `
    if (pagerEl) pagerEl.innerHTML = ''
    return
  }

  if (countEl) {
    countEl.textContent = copy.resultSummary(listData.items.length, listData.total)
  }

  if (listData.items.length === 0) {
    const hasFilter = Boolean(state.q || state.category || state.sort !== 'default')
    gridEl.innerHTML = `
      <li class="empty-state">
        <p>${escapeHtml(copy.emptyResult)}</p>
        ${hasFilter ? `<button type="button" class="button" data-clear-skill-filters>${escapeHtml(copy.clearFilters)}</button>` : ''}
      </li>
    `
    if (pagerEl) pagerEl.innerHTML = ''
    return
  }

  gridEl.innerHTML = listData.items.map(renderSkillCard).join('')
  if (pagerEl) {
    pagerEl.innerHTML = renderPaginationHtml({
      page: listData.page,
      totalPages: listData.totalPages,
      total: listData.total,
      locale
    })
  }
}

function renderSkillDrawerContent() {
  const copy = currentCopy()
  const license = normalizeLicense(activeSkillDetail?.license ?? meta?.license)

  if (detailLoading) {
    return `
      <header class="drawer__header">
        <div class="drawer__heading">
          <h2 id="drawer-title">${escapeHtml(copy.loadingDetail)}</h2>
        </div>
        <button class="icon-button" type="button" data-drawer-close aria-label="${escapeHtml(copy.closeAria)}">${closeIcon}</button>
      </header>
      <div class="drawer__body">
        <div class="xxd-skeleton xxd-skeleton--media"></div>
        <div class="xxd-skeleton xxd-skeleton--line"></div>
        <div class="xxd-skeleton xxd-skeleton--line xxd-skeleton--short"></div>
      </div>
    `
  }

  if (detailError || !activeSkillDetail) {
    return `
      <header class="drawer__header">
        <div class="drawer__heading">
          <h2 id="drawer-title">${escapeHtml(copy.notFoundTitle)}</h2>
        </div>
        <button class="icon-button" type="button" data-drawer-close aria-label="${escapeHtml(copy.closeAria)}">${closeIcon}</button>
      </header>
      <div class="drawer__body">
        <p class="drawer__summary">${escapeHtml(detailError || copy.notFoundBody)}</p>
        ${state.slug ? `<div><button type="button" class="button" data-retry-skill-detail>${escapeHtml(copy.retry)}</button></div>` : ''}
      </div>
    `
  }

  const skill = activeSkillDetail
  const slug = String(skill.slug ?? '').trim()
  const stars = Number(skill.stars) || 0
  const installCmd = String(skill.installCmd ?? '').trim()
  const githubHref = safeHttpsHref(skill.githubUrl)
  const skillMd = typeof skill.skillMd === 'string' ? skill.skillMd : ''
  const keywords = Array.isArray(skill.keywords)
    ? skill.keywords.map((k) => String(k ?? '').trim()).filter(Boolean)
    : []
  const media = Array.isArray(skill.media)
    ? skill.media
        .map((m) => ({
          url: safeMediaUrl(m?.url),
          label: String(m?.label ?? '').trim()
        }))
        .filter((m) => Boolean(m.url))
    : []
  const downloadHref = `/user-api/xxd/skills/${encodeURIComponent(slug)}/download`
  const downloadName = `${slug || 'skill'}-SKILL.md`

  return `
    <header class="drawer__header">
      <div class="drawer__heading">
        <p class="drawer__meta">
          ${escapeHtml(skill.category || copy.noCoverLabel)}
          ${stars > 0 ? ` · ★ ${escapeHtml(formatCompactCount(stars))}` : ''}
        </p>
        <h2 id="drawer-title">${escapeHtml(skill.title || slug)}</h2>
      </div>
      <div class="drawer__tools">
        <button class="icon-button" type="button" data-drawer-close aria-label="${escapeHtml(copy.closeAria)}">${closeIcon}</button>
      </div>
    </header>

    <div class="drawer__body">
      ${skill.subtitle ? `<p class="drawer__summary">${escapeHtml(skill.subtitle)}</p>` : ''}
      ${skill.summary && skill.summary !== skill.subtitle ? `<p class="xxd-drawer-desc">${escapeHtml(skill.summary)}</p>` : ''}

      ${
        keywords.length
          ? `
            <div class="xxd-keyword-list">
              ${keywords.map((kw) => `<span class="xxd-keyword-pill">${escapeHtml(kw)}</span>`).join('')}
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
                        data-lightbox-alt="${escapeHtml(m.label || `${skill.title || slug} #${idx + 1}`)}"
                      >
                        <img src="${escapeHtml(m.url)}" alt="${escapeHtml(m.label || skill.title || slug)}" loading="lazy" decoding="async" />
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
        installCmd
          ? `
            <section class="drawer__section">
              <h3>${escapeHtml(copy.installTitle)}</h3>
              <div class="xxd-install-box">
                <code class="xxd-install-box__cmd">${escapeHtml(installCmd)}</code>
                <button type="button" class="button button--primary xxd-install-box__copy" data-copy-install="${escapeHtml(installCmd)}">${escapeHtml(copy.copyInstall)}</button>
              </div>
            </section>
          `
          : ''
      }

      <section class="drawer__section">
        <div class="drawer__section-head">
          <h3>${escapeHtml(copy.skillMdTitle)}</h3>
          ${skillMd ? `<span class="drawer__progress">${escapeHtml(copy.charCount(skillMd.length))}</span>` : ''}
        </div>
        ${
          skillMd
            ? `<pre class="xxd-skillmd-pre"><code>${escapeHtml(skillMd)}</code></pre>`
            : `<p class="drawer__summary">${escapeHtml(copy.skillMdEmpty)}</p>`
        }
      </section>

      ${renderLicenseBadge(license, locale)}
    </div>

    <footer class="drawer__actions">
      ${
        skillMd || skill.hasSkillMd !== false
          ? `<a class="button button--primary" href="${escapeHtml(downloadHref)}" download="${escapeHtml(downloadName)}">${escapeHtml(copy.downloadSkillMd)}</a>`
          : ''
      }
      ${
        skillMd
          ? `<button type="button" class="button" data-copy-skill-md>${escapeHtml(copy.copySkillMd)}</button>`
          : ''
      }
      ${
        githubHref
          ? `<a class="button" href="${escapeHtml(githubHref)}" target="_blank" rel="noopener noreferrer">${escapeHtml(copy.viewGithub)} ↗</a>`
          : ''
      }
    </footer>
  `
}

function renderOpenDrawer() {
  const drawer = document.getElementById('skill-drawer')
  if (!drawer) return
  drawer.innerHTML = renderSkillDrawerContent()
}

function renderChannelMain() {
  const copy = currentCopy()
  const main = document.querySelector('[data-skills-main]')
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

  const totalCount = meta.skillCount || listData.total || 0

  main.innerHTML = `
    ${renderMemberBar(meta.user, locale)}

    <section class="page-head xxd-hero">
      <div class="xxd-hero__top">
        <div class="xxd-hero__copy">
          <div class="xxd-hero__title-row">
            <h1>${escapeHtml(copy.heading)}</h1>
            <span class="pill" data-skills-total-badge${totalCount > 0 ? '' : ' hidden'}>${escapeHtml(copy.totalBadge(totalCount))}</span>
          </div>
          <p class="page-lead">${escapeHtml(copy.lead)}</p>
        </div>
        <div class="xxd-hero__links">
          <a class="button" href="/styles/">${escapeHtml(copy.crossStyles)}</a>
          <a class="button" href="/library/">${escapeHtml(copy.crossLibrary)}</a>
        </div>
      </div>
      ${renderLicenseBadge(meta.license, locale)}
    </section>

    <section class="section xxd-channel-section" aria-label="${escapeHtml(copy.heading)}">
      <div class="library-toolbar">
        <label class="search-field">
          ${searchIcon}
          <input
            type="search"
            data-skill-search
            value="${escapeHtml(state.q)}"
            placeholder="${escapeHtml(copy.searchPlaceholder)}"
            aria-label="${escapeHtml(copy.searchAria)}"
            autocomplete="off"
          />
        </label>
        <div class="library-toolbar__switches">
          <select class="xxd-select" data-skill-sort aria-label="${escapeHtml(copy.sortAria)}">
            ${Object.entries(copy.sorts)
              .map(
                ([value, label]) =>
                  `<option value="${escapeHtml(value)}"${state.sort === value ? ' selected' : ''}>${escapeHtml(label)}</option>`
              )
              .join('')}
          </select>
        </div>
      </div>

      <div class="chip-row" role="group" aria-label="${escapeHtml(copy.categoryAria)}" data-skills-categories></div>

      <p class="result-count" aria-live="polite" data-skills-count></p>
      <ul class="xxd-card-grid xxd-skills-grid" data-skills-grid></ul>
      <div data-skills-pagination></div>
    </section>
  `

  renderSkillsListArea()
}

function renderShell({ preserveFocus = false } = {}) {
  const focusRegion = preserveFocus ? localeFocusRegion() : null
  const menuExpanded = document.querySelector('.site-menu-button')?.getAttribute('aria-expanded') ?? 'false'

  document.querySelector('#app').innerHTML = `
    <div class="site-shell">
      ${siteBackground}
      ${renderSiteHeader({ locale, current: '/skills/', showLocale: true, menuExpanded })}
      <main class="page" data-skills-main></main>
      ${renderSiteFooter({ locale, current: '/skills/', showLocale: true })}
    </div>

    <dialog class="drawer" id="skill-drawer" aria-labelledby="drawer-title"></dialog>
    ${renderLightboxDialog(locale)}
  `

  bindDialogListeners()
  renderChannelMain()
  updateDocumentMeta()
  if (state.slug && meta?.hasAccess) {
    void openSkillDrawer(state.slug)
  }
  if (focusRegion) restoreLocaleFocus(focusRegion)
}

async function handleAuthDenied() {
  const drawer = document.getElementById('skill-drawer')
  if (drawer?.open) drawer.close()
  skillDetailCache.clear()
  activeSkillDetail = null
  await loadMetaAndData()
}

async function loadSkillsList() {
  if (!meta?.hasAccess) return
  if (listAbort) listAbort.abort()
  listAbort = new AbortController()
  const { signal } = listAbort

  listLoading = true
  listError = ''
  renderSkillsListArea()

  try {
    const data = await fetchXxdSkills(
      {
        q: state.q,
        category: state.category,
        sort: state.sort,
        page: state.page,
        pageSize: SKILLS_PAGE_SIZE
      },
      signal
    )
    if (signal.aborted) return

    const categories = Array.isArray(data?.categories) ? data.categories : []
    if (!state.q && !state.category && categories.length > 0) {
      allCategoryCounts = categories
    } else if (allCategoryCounts.length === 0 && categories.length > 0) {
      allCategoryCounts = categories
    }

    listData = {
      items: Array.isArray(data?.items) ? data.items : [],
      total: Number(data?.total) || 0,
      page: Number(data?.page) || state.page,
      pageSize: Number(data?.pageSize) || SKILLS_PAGE_SIZE,
      totalPages: Math.max(1, Number(data?.totalPages) || 1),
      categories
    }
    if (data?.license) {
      meta = { ...meta, license: normalizeLicense(data.license) }
    }
    listLoading = false
    renderSkillsListArea()
  } catch (err) {
    if (signal.aborted) return
    if (err instanceof XxdApiError && (err.status === 401 || err.status === 403)) {
      await handleAuthDenied()
      return
    }
    listLoading = false
    listError = currentCopy().loadError
    renderSkillsListArea()
  }
}

async function openSkillDrawer(slug) {
  const drawer = document.getElementById('skill-drawer')
  if (!drawer || !meta?.hasAccess) return

  if (!slug) {
    activeSkillDetail = null
    detailLoading = false
    detailError = ''
    if (drawer.open) drawer.close()
    updateDocumentMeta()
    return
  }

  if (detailAbort) detailAbort.abort()

  if (skillDetailCache.has(slug)) {
    activeSkillDetail = skillDetailCache.get(slug)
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
  activeSkillDetail = null
  detailLoading = true
  detailError = ''
  renderOpenDrawer()
  if (!drawer.open) drawer.showModal()

  try {
    const data = await fetchXxdSkillDetail(slug, signal)
    if (signal.aborted) return
    const skill = data?.skill ? { ...data.skill, license: data.license ?? meta?.license } : null
    if (skill) skillDetailCache.set(slug, skill)
    activeSkillDetail = skill
    detailLoading = false
    detailError = skill ? '' : currentCopy().notFoundBody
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
  state.slug = ''
  syncUrl({ push: false })
  void openSkillDrawer('')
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
      await loadSkillsList()
      if (state.slug) {
        await openSkillDrawer(state.slug)
      }
    }
  } catch {
    metaLoading = false
    metaError = currentCopy().loadError
    renderChannelMain()
  }
}

function bindDialogListeners() {
  const drawer = document.getElementById('skill-drawer')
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

      const copyInstallBtn = event.target.closest('[data-copy-install]')
      if (copyInstallBtn) {
        const cmd = copyInstallBtn.dataset.copyInstall || ''
        if (!cmd) return
        const ok = await copyText(cmd, drawer)
        showToast(ok ? currentCopy().copiedInstall : currentCopy().copyFailed, {
          variant: ok ? 'ok' : 'error'
        })
        return
      }

      if (event.target.closest('[data-copy-skill-md]') && activeSkillDetail?.skillMd) {
        const ok = await copyText(activeSkillDetail.skillMd, drawer)
        showToast(ok ? currentCopy().copiedSkillMd : currentCopy().copyFailed, {
          variant: ok ? 'ok' : 'error'
        })
        return
      }

      if (event.target.closest('[data-retry-skill-detail]') && state.slug) {
        void openSkillDrawer(state.slug)
      }
    })

    drawer.addEventListener('cancel', (event) => {
      event.preventDefault()
      requestCloseDrawer()
    })

    drawer.addEventListener('close', () => {
      const closedSlug = state.slug
      activeSkillDetail = null
      if (state.slug) {
        state.slug = ''
        syncUrl({ push: false })
        updateDocumentMeta()
      }
      if (closedSlug) {
        document
          .querySelector(`[data-skills-grid] [data-open-skill="${CSS.escape(closedSlug)}"]`)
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
  // Capture broken image loads cleanly without inline onerror attributes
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
    const searchInput = event.target.closest('[data-skill-search]')
    if (!searchInput) return
    const nextQ = searchInput.value.trim()
    window.clearTimeout(searchDebounceTimer)
    searchDebounceTimer = window.setTimeout(() => {
      if (state.q === nextQ) return
      state.q = nextQ
      state.page = 1
      syncUrl({ push: false })
      void loadSkillsList()
    }, 250)
  })

  document.addEventListener('change', (event) => {
    const sortSelect = event.target.closest('[data-skill-sort]')
    if (!sortSelect) return
    state.sort = sortSelect.value
    state.page = 1
    syncUrl({ push: false })
    void loadSkillsList()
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
        await loadSkillsList()
        if (state.slug) await openSkillDrawer(state.slug)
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
        // Ignore logout transport errors and still re-verify meta
      }
      skillDetailCache.clear()
      showToast(currentCopy().logoutDone)
      await loadMetaAndData()
      return
    }

    if (target.closest('[data-retry-meta]')) {
      await loadMetaAndData()
      return
    }

    if (target.closest('[data-retry-skills]')) {
      await loadSkillsList()
      return
    }

    const catBtn = target.closest('[data-skill-category]')
    if (catBtn) {
      const nextCat = catBtn.dataset.skillCategory ?? ''
      if (nextCat !== state.category) {
        state.category = nextCat
        state.page = 1
        syncUrl({ push: false })
        void loadSkillsList()
      }
      return
    }

    if (target.closest('[data-clear-skill-filters]')) {
      state.q = ''
      state.category = ''
      state.sort = 'default'
      state.page = 1
      const input = document.querySelector('[data-skill-search]')
      if (input) input.value = ''
      const select = document.querySelector('[data-skill-sort]')
      if (select) select.value = 'default'
      syncUrl({ push: false })
      void loadSkillsList()
      return
    }

    const pageBtn = target.closest('[data-skills-pagination] [data-page]')
    if (pageBtn && !pageBtn.disabled) {
      const nextPage = Number.parseInt(pageBtn.dataset.page ?? '1', 10)
      if (Number.isFinite(nextPage) && nextPage >= 1 && nextPage !== state.page) {
        state.page = nextPage
        syncUrl({ push: false })
        void loadSkillsList()
        document.querySelector('.xxd-channel-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
      return
    }

    const copyInstallBtn = target.closest('[data-skills-grid] [data-copy-install]')
    if (copyInstallBtn) {
      const cmd = copyInstallBtn.dataset.copyInstall || ''
      if (!cmd) return
      const ok = await copyText(cmd)
      showToast(ok ? currentCopy().copiedInstall : currentCopy().copyFailed, {
        variant: ok ? 'ok' : 'error'
      })
      return
    }

    const openTrigger = target.closest('[data-skills-grid] [data-open-skill]')
    if (openTrigger) {
      if (openTrigger.tagName === 'A' && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)) {
        return
      }
      event.preventDefault()
      const slug = openTrigger.dataset.openSkill || ''
      if (!slug) return
      openedFromList = true
      state.slug = slug
      syncUrl({ push: true })
      void openSkillDrawer(slug)
    }
  })

  window.addEventListener('popstate', () => {
    const parsed = parseSkillsUrlState(window.location.search)
    const listChanged =
      parsed.q !== state.q ||
      parsed.category !== state.category ||
      parsed.sort !== state.sort ||
      parsed.page !== state.page
    const slugChanged = parsed.slug !== state.slug

    state.q = parsed.q
    state.category = parsed.category
    state.sort = parsed.sort
    state.page = parsed.page
    state.slug = parsed.slug

    if (listChanged && meta?.hasAccess) {
      const input = document.querySelector('[data-skill-search]')
      if (input && input.value !== state.q) input.value = state.q
      const select = document.querySelector('[data-skill-sort]')
      if (select) select.value = state.sort
      void loadSkillsList()
    }
    if (slugChanged && meta?.hasAccess) {
      void openSkillDrawer(state.slug)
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
