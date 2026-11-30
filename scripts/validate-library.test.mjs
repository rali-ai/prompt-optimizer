import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { findNearDuplicates } from './validate-library.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const script = path.join(ROOT, 'scripts/validate-library.mjs')

// 复制真实的 library/ 到临时目录，改一处后跑校验脚本。
function validate(mutate) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'validate-library-'))
  try {
    fs.cpSync(path.join(ROOT, 'library'), dir, { recursive: true })
    const file = path.join(dir, 'prompts.json')
    const prompts = JSON.parse(fs.readFileSync(file, 'utf8'))
    mutate(prompts)
    fs.writeFileSync(file, JSON.stringify(prompts))
    return spawnSync(process.execPath, [script, dir], { encoding: 'utf8' })
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

test('an empty category is a warning and does not fail the run', () => {
  const result = validate((prompts) => prompts.splice(0, prompts.length, ...prompts.filter((p) => p.category !== 'writing')))
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stderr, /分类 writing 下还没有提示词/)
})

test('a banned cliché fails the run', () => {
  const result = validate((prompts) => { prompts[0].prompt = `作为一个AI，${prompts[0].prompt}` })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /含套话：作为一个AI/)
})

test('schema problems fail the run with the full list', () => {
  const result = validate((prompts) => { prompts[0].target = 'video'; prompts[1].category = 'nope' })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /2 处错误/)
})

test('a reskinned clone fails the run as near-duplicate', () => {
  const result = validate((prompts) => {
    const base = prompts[0]
    const clone = structuredClone(base)
    clone.id = `${base.id}-reskin`
    clone.title = `${base.title}改版`
    clone.en.title = `${base.en.title} Variant`
    clone.prompt = `${base.prompt}\n补充一条新的输出约束。`
    clone.en.prompt = `${base.en.prompt}\nAdd one extra output constraint.`
    prompts.push(clone)
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /正文重复度过高/)
})

test('moderately overlapping prompts emit a warning without failing', () => {
  const result = validate((prompts) => {
    const sharedZh = '请先按事实依据核对核心结论与数据口径再列出关键风险点与可执行改写方案最后给出优先级排序。'
    const first = {
      id: 'overlap-check-a',
      title: '重叠度样本甲',
      category: 'writing',
      tags: ['核查', '写作'],
      summary: '用于测试中度相似告警的样本甲。',
      target: 'basic-user',
      prompt: `${sharedZh}甲端补充：聚焦供应链履约周期盘点、仓配异常排查、采购合同付款节点与供应商备选清单整理。`,
      variables: [],
      en: {
        title: 'Overlap Sample Alpha',
        summary: 'Sample alpha for moderate similarity warning.',
        prompt: 'Verify every supply chain milestone, warehouse bottleneck, procurement payment term, and backup vendor contingency list.',
        variables: []
      }
    }
    const second = {
      id: 'overlap-check-b',
      title: '重叠度样本乙',
      category: 'writing',
      tags: ['核查', '写作'],
      summary: '用于测试中度相似告警的样本乙。',
      target: 'basic-user',
      prompt: `${sharedZh}乙端补充：聚焦门店陈列动线诊断、客单价结构拆解、会员复购激励设计与季度促销排期复盘分析。`,
      variables: [],
      en: {
        title: 'Overlap Sample Beta',
        summary: 'Sample beta for moderate similarity warning.',
        prompt: 'Review retail store layout flow, basket size breakdown, loyalty retention incentives, and quarterly promotional calendars.',
        variables: []
      }
    }
    prompts.push(first, second)
  })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stderr, /overlap-check-a \/ overlap-check-b/)
  assert.match(result.stderr, /正文高度相似/)
})

test('findNearDuplicates separates distinct, warning, and failure pairs across zh and en', () => {
  const sharedZh = '请核对全部交付物与生产日志证据确认上线前无遗漏并记录风险'
  const sharedEn = 'verify every release artifact against concrete production logs before signing off on deployment readiness'
  const prompts = [
    {
      id: 'alpha',
      locales: {
        zh: { prompt: `${sharedZh}，然后按严重级别输出整改清单、回归用例与回滚预案。{{项目}}` },
        en: { prompt: `${sharedEn} and list concrete rollback triggers for database schema migrations across staging clusters. {{project}}` }
      }
    },
    {
      id: 'beta-warn',
      locales: {
        zh: { prompt: `${sharedZh}，再结合客服工单趋势拆解用户投诉高频场景与话术模板。{{场景}}` },
        en: { prompt: `${sharedEn} and summarize customer support escalation trends with clear owner assignments for weekly reviews. {{scope}}` }
      }
    },
    {
      id: 'alpha-clone',
      locales: {
        zh: { prompt: `${sharedZh}，然后按严重级别输出整改清单、回归用例与回滚预案。{{系统}}` },
        en: { prompt: `${sharedEn} and list concrete rollback triggers for database schema migrations across staging clusters. {{system}}` }
      }
    },
    {
      id: 'tiny',
      locales: {
        zh: { prompt: '太短' },
        en: { prompt: 'too short' }
      }
    }
  ]

  const result = findNearDuplicates(prompts)
  assert.ok(result.failures.some((item) => item.a === 'alpha' && item.b === 'alpha-clone' && item.language === 'zh'))
  assert.ok(result.failures.some((item) => item.a === 'alpha' && item.b === 'alpha-clone' && item.language === 'en'))
  assert.ok(result.warnings.some((item) => item.a === 'alpha' && item.b === 'beta-warn' && item.language === 'zh'))
  assert.ok(result.warnings.some((item) => item.a === 'alpha' && item.b === 'beta-warn' && item.language === 'en'))
  assert.equal(result.warnings.some((item) => item.a === 'alpha' && item.b === 'alpha-clone'), false)
  assert.equal(result.failures.some((item) => item.a === 'tiny' || item.b === 'tiny'), false)
  assert.equal(result.warnings.some((item) => item.a === 'tiny' || item.b === 'tiny'), false)
})
