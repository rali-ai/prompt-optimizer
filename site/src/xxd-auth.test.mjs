import test from 'node:test'
import assert from 'node:assert/strict'

import {
  DEFAULT_LICENSE,
  PROMPTS_PAGE_SIZE,
  SKILLS_PAGE_SIZE,
  buildPaginationModel,
  buildPromptsApiQuery,
  buildSkillsApiQuery,
  buildSkillsUrlSearch,
  buildStylesUrlSearch,
  formatCompactCount,
  formatVisualPromptMarkdown,
  parseSkillsUrlState,
  parseStylesUrlState,
  renderDiscoveryBanner,
  renderLicenseBadge,
  renderMemberBar,
  renderMemberGate,
  renderPaginationHtml,
  safeExternalHref,
  safeHexColor,
  safeHttpsHref,
  safeMediaUrl
} from './xxd-auth.js'
import { renderSiteFooter, renderSiteHeader } from './shell.js'

test('skills and prompts API query builders sanitize inputs and apply defaults', () => {
  assert.equal(buildSkillsApiQuery(), `?sort=default&page=1&pageSize=${SKILLS_PAGE_SIZE}`)
  assert.equal(
    buildSkillsApiQuery({ q: '  配色  ', category: '视觉面板', sort: 'stars', page: 3, pageSize: 20 }),
    '?q=%E9%85%8D%E8%89%B2&category=%E8%A7%86%E8%A7%89%E9%9D%A2%E6%9D%BF&sort=stars&page=3&pageSize=20'
  )
  // Invalid sort, category=all, negative page, oversized pageSize fall back cleanly
  assert.equal(
    buildSkillsApiQuery({ category: 'all', sort: 'hacked', page: -2, pageSize: 999 }),
    '?sort=default&page=1&pageSize=100'
  )

  assert.equal(buildPromptsApiQuery(), `?ratio=all&sort=recommended&page=1&pageSize=${PROMPTS_PAGE_SIZE}`)
  assert.equal(
    buildPromptsApiQuery({ q: '海报', category: '插画', ratio: 'portrait', sort: 'popular', page: 2, pageSize: 24 }),
    '?q=%E6%B5%B7%E6%8A%A5&category=%E6%8F%92%E7%94%BB&ratio=portrait&sort=popular&page=2&pageSize=24'
  )
  assert.equal(
    buildPromptsApiQuery({ ratio: 'invalid', sort: 'invalid', page: 'abc', pageSize: 0 }),
    `?ratio=all&sort=recommended&page=1&pageSize=${PROMPTS_PAGE_SIZE}`
  )
})

test('URL state parsers and serializers round-trip skills and styles deep links while omitting defaults', () => {
  assert.deepEqual(parseSkillsUrlState('?q=poster&category=UI&sort=newest&page=4&slug=my-skill'), {
    q: 'poster',
    category: 'UI',
    sort: 'newest',
    page: 4,
    slug: 'my-skill'
  })
  assert.equal(
    buildSkillsUrlSearch({ q: 'poster', category: 'UI', sort: 'newest', page: 4, slug: 'my-skill' }),
    '?q=poster&category=UI&sort=newest&page=4&slug=my-skill'
  )
  assert.equal(buildSkillsUrlSearch({ q: '', category: 'all', sort: 'default', page: 1, slug: '' }), '')

  assert.deepEqual(parseStylesUrlState('?q=ink&category=%E6%B5%B7%E6%8A%A5&ratio=landscape&sort=popular&page=2&id=p-42'), {
    q: 'ink',
    category: '海报',
    ratio: 'landscape',
    sort: 'popular',
    page: 2,
    id: 'p-42'
  })
  assert.equal(
    buildStylesUrlSearch({ q: 'ink', category: '海报', ratio: 'landscape', sort: 'popular', page: 2, id: 'p-42' }),
    '?q=ink&category=%E6%B5%B7%E6%8A%A5&ratio=landscape&sort=popular&page=2&id=p-42'
  )
  assert.equal(buildStylesUrlSearch({ ratio: 'all', sort: 'recommended', page: 1 }), '')
})

test('pagination model and HTML handle single page, compact windows, clamping, and locales', () => {
  assert.equal(renderPaginationHtml({ page: 1, totalPages: 1, total: 10, locale: 'zh-CN' }), '')

  const small = buildPaginationModel({ page: 2, totalPages: 5 })
  assert.deepEqual(small.items, [1, 2, 3, 4, 5])
  assert.equal(small.hasPrev, true)
  assert.equal(small.hasNext, true)
  assert.equal(small.prevPage, 1)
  assert.equal(small.nextPage, 3)

  const mid = buildPaginationModel({ page: 6, totalPages: 12 })
  assert.deepEqual(mid.items, [1, 'ellipsis', 5, 6, 7, 'ellipsis', 12])

  const nearStart = buildPaginationModel({ page: 2, totalPages: 12 })
  assert.deepEqual(nearStart.items, [1, 2, 3, 4, 5, 'ellipsis', 12])

  const nearEnd = buildPaginationModel({ page: 11, totalPages: 12 })
  assert.deepEqual(nearEnd.items, [1, 'ellipsis', 8, 9, 10, 11, 12])

  // Page greater than totalPages clamps to totalPages
  const clamped = buildPaginationModel({ page: 99, totalPages: 4 })
  assert.equal(clamped.page, 4)
  assert.equal(clamped.hasNext, false)

  const zhHtml = renderPaginationHtml({ page: 2, totalPages: 12, total: 280, locale: 'zh-CN' })
  assert.match(zhHtml, />上一页<\/button>/)
  assert.match(zhHtml, />下一页<\/button>/)
  assert.match(zhHtml, /data-page="2"[\s\S]*?aria-current="page"/)
  assert.match(zhHtml, /共 280 条，第 2\/12 页/)

  const enHtml = renderPaginationHtml({ page: 1, totalPages: 3, total: 60, locale: 'en' })
  assert.match(enHtml, /Previous<\/button>/)
  assert.match(enHtml, /Next<\/button>/)
  assert.match(enHtml, /60 total · Page 1 \/ 3/)
})

test('formatVisualPromptMarkdown outputs sanitized filename, prompt body, related skill link, and zero upstream branding', () => {
  const result = formatVisualPromptMarkdown(
    {
      id: 'xxd-poster/2026:spring?v=1',
      title: '东方水墨节气海报',
      category: '平面海报',
      aspectRatio: 'portrait',
      tags: ['水墨', '海报'],
      colors: ['#FAF9F5', '#0F766E', 'red; background:url(evil)'],
      promptText: '现代新中式平面设计海报，宣纸留白。',
      sourceSkillSlug: 'ink-poster-skill'
    },
    DEFAULT_LICENSE
  )

  assert.equal(result.filename, 'poster-2026-spring-v-1.md')
  assert.ok(result.content.includes('# 东方水墨节气海报'))
  assert.ok(result.content.includes('- **分类**：平面海报'))
  assert.ok(result.content.includes('- **标签**：#水墨 #海报'))
  assert.ok(result.content.includes('- **推荐色板**：#FAF9F5 / #0F766E'))
  assert.equal(result.content.includes('evil'), false)
  assert.ok(result.content.includes('现代新中式平面设计海报，宣纸留白。'))
  assert.ok(result.content.includes('https://goprmpt.com/skills/?slug=ink-poster-skill'))
  assert.equal(/xxd|小小东|商业授权/i.test(result.content), false)
})

test('URL and color validators enforce strict boundaries against XSS and path traversal', () => {
  assert.equal(safeMediaUrl('/user-api/xxd/media/sample-01.webp'), '/user-api/xxd/media/sample-01.webp')
  assert.equal(safeMediaUrl('/user-api/xxd/media/nested/img_2.png'), '/user-api/xxd/media/nested/img_2.png')
  for (const badMedia of [
    '',
    null,
    '/user-api/xxd/media/',
    '/user-api/xxd/media/../secret.json',
    '/user-api/xxd/media//double.png',
    '/user-api/xxd/media/a.png?x=1',
    '/user-api/xxd/media/a.png#frag',
    'https://evil.example/a.png',
    'javascript:alert(1)',
    'data:image/svg+xml,<svg/>',
    '/user-api/xxd/media/"onerror="alert(1)'
  ]) {
    assert.equal(safeMediaUrl(badMedia), null, `expected null for ${String(badMedia)}`)
  }

  assert.equal(safeHttpsHref('https://github.com/org/repo'), 'https://github.com/org/repo')
  assert.equal(safeHttpsHref('http://github.com/org/repo'), null)
  assert.equal(safeHttpsHref('https://user:pass@github.com/repo'), null)
  assert.equal(safeHttpsHref('javascript:alert(1)'), null)
  assert.equal(safeExternalHref('https://goprmpt.com/skills/'), 'https://goprmpt.com/skills/')

  assert.equal(safeHexColor('#0F766E'), '#0F766E')
  assert.equal(safeHexColor('#fff'), '#fff')
  assert.equal(safeHexColor('expression(alert(1))'), null)

  assert.equal(formatCompactCount(1520), '1.5k')
  assert.equal(formatCompactCount(1000), '1k')
  assert.equal(formatCompactCount(42), '42')
  assert.equal(formatCompactCount(-5), '0')
})

test('license badge is disabled and member gate/bar escape dynamic fields strictly without upstream branding', () => {
  const badgeHtml = renderLicenseBadge(
    {
      code: 'XXD-COM-008',
      licensor: '<script>小小东 AI</script>',
      notice: '仅供会员学习 & "非官方"'
    },
    'zh-CN'
  )
  assert.equal(badgeHtml, '')

  const loginGate = renderMemberGate({
    meta: { authenticated: false, hasAccess: false, skillCount: 48, promptCount: 320, license: DEFAULT_LICENSE },
    channelTitle: 'SKILL 技能库',
    channelDesc: '会员解锁',
    locale: 'zh-CN',
    mode: 'register',
    error: '<img src=x onerror=1>'
  })
  assert.ok(loginGate.includes('已收录 48 个 SKILL · 320 套视觉提示词'))
  assert.ok(loginGate.includes('name="email"'))
  assert.ok(loginGate.includes('goprmpt.net'))
  assert.equal(loginGate.includes('<img'), false)
  assert.ok(loginGate.includes('&lt;img src=x onerror=1&gt;'))
  assert.equal(/小小东|XXD-COM|商业授权|xxd-license-ribbon/i.test(loginGate), false)

  const tierGate = renderMemberGate({
    meta: {
      authenticated: true,
      hasAccess: false,
      minTier: 'pro',
      user: { username: '<b>alice</b>', tier: 'free' },
      license: DEFAULT_LICENSE
    },
    channelTitle: '视觉提示词库',
    locale: 'zh-CN'
  })
  assert.equal(tierGate.includes('<b>alice</b>'), false)
  assert.ok(tierGate.includes('&lt;b&gt;alice&lt;/b&gt;'))
  assert.ok(tierGate.includes('专业会员'))
  assert.ok(tierGate.includes('data-xxd-logout'))
  assert.equal(/小小东|XXD-COM|商业授权|xxd-license-ribbon/i.test(tierGate), false)

  const barHtml = renderMemberBar({ username: 'bob<1>', effectiveTier: 'pro', role: 'user' }, 'zh-CN')
  assert.equal(barHtml.includes('<1>'), false)
  assert.ok(barHtml.includes('bob&lt;1&gt;'))
  assert.ok(barHtml.includes('专业会员'))
  assert.ok(barHtml.includes('data-xxd-logout'))
})

test('navigation shell and discovery banners link cleanly to /styles/ and /skills/ without upstream branding', () => {
  const headerSkills = renderSiteHeader({ locale: 'zh-CN', current: '/skills/' })
  assert.ok(headerSkills.includes('<a href="/styles/">视觉提示词</a>'))
  assert.ok(headerSkills.includes('<a href="/skills/" aria-current="page">SKILL 技能库</a>'))

  const footerEn = renderSiteFooter({ locale: 'en', current: '/styles/' })
  assert.ok(footerEn.includes('<a href="/styles/" aria-current="page">Visual Prompts</a>'))
  assert.ok(footerEn.includes('<a href="/skills/">Skills</a>'))

  const homeBanner = renderDiscoveryBanner('zh-CN', {
    variant: 'home',
    stats: { promptCount: 790, skillCount: 395 }
  })
  assert.equal(/小小东|XXD-COM|商业授权/i.test(homeBanner), false)
  assert.ok(homeBanner.includes('STYLE PROMPTS · 790 套'))
  assert.ok(homeBanner.includes('AGENT SKILLS · 395 个'))
  assert.ok(homeBanner.includes('href="/styles/"'))
  assert.ok(homeBanner.includes('href="/skills/"'))

  const libBanner = renderDiscoveryBanner('en', {
    variant: 'library',
    stats: { promptCount: 790, skillCount: 395 }
  })
  assert.equal(/小小东|XXD-COM|Commercially Licensed/i.test(libBanner), false)
  assert.ok(libBanner.includes('Live: 790 visual prompts · 395 skills'))
  assert.ok(libBanner.includes('Visual Prompts (790) →'))
  assert.ok(libBanner.includes('Skills (395) →'))
  assert.ok(libBanner.includes('href="/styles/"'))
  assert.ok(libBanner.includes('href="/skills/"'))
})
