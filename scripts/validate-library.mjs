#!/usr/bin/env node
// 在 library/schema.mjs 的结构校验之上做编辑检查，并按分类打印提示词数量。
// 套话与过高正文重复算错误；空分类与中度相似只提示，不影响退出码（内容会陆续补上）。
// 用法：node scripts/validate-library.mjs [libraryDir]

import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { LibraryError, PROMPT_LANGUAGES, TARGETS, loadLibrary } from '../library/schema.mjs'
import { toComparableFileUrl } from './direct-execution.mjs'

const BANNED_PHRASES = ['作为一个AI', '作为AI', '作为一个强大的', '强大的AI']
const PLACEHOLDER = /\{\{[^{}]*\}\}/gu
const SHINGLE_SIZE = 6

function buildShingles(text, language) {
  const stripped = String(text ?? '').replace(PLACEHOLDER, ' ')
  const shingles = new Set()
  if (language === 'zh') {
    const normalized = stripped.replace(/[\s\p{P}\p{S}]+/gu, '').toLowerCase()
    for (let i = 0; i <= normalized.length - SHINGLE_SIZE; i += 1) {
      shingles.add(normalized.slice(i, i + SHINGLE_SIZE))
    }
    return shingles
  }
  const words = stripped.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean)
  for (let i = 0; i <= words.length - SHINGLE_SIZE; i += 1) {
    shingles.add(words.slice(i, i + SHINGLE_SIZE).join(' '))
  }
  return shingles
}

function jaccardSimilarity(a, b) {
  if (a.size === 0 || b.size === 0) return 0
  const [small, large] = a.size <= b.size ? [a, b] : [b, a]
  let intersection = 0
  for (const shingle of small) {
    if (large.has(shingle)) intersection += 1
  }
  if (intersection === 0) return 0
  return intersection / (a.size + b.size - intersection)
}

export function findNearDuplicates(prompts, { warnThreshold = 0.25, failThreshold = 0.45 } = {}) {
  const warnings = []
  const failures = []

  for (const language of PROMPT_LANGUAGES) {
    const shingleSets = prompts.map((prompt) => buildShingles(prompt.locales?.[language]?.prompt, language))
    for (let i = 0; i < prompts.length; i += 1) {
      for (let j = i + 1; j < prompts.length; j += 1) {
        const similarity = jaccardSimilarity(shingleSets[i], shingleSets[j])
        if (similarity >= failThreshold) {
          failures.push({ a: prompts[i].id, b: prompts[j].id, language, similarity })
        } else if (similarity >= warnThreshold) {
          warnings.push({ a: prompts[i].id, b: prompts[j].id, language, similarity })
        }
      }
    }
  }

  return { warnings, failures }
}

function formatPercent(similarity) {
  return (similarity * 100).toFixed(1)
}

function main() {
  const libraryDir = process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '..', 'library')

  let library
  try {
    library = loadLibrary(libraryDir)
  } catch (error) {
    if (!(error instanceof LibraryError)) throw error
    console.error(error.message)
    process.exit(1)
  }
  const { categories, prompts, lessons } = library

  const errors = []
  for (const prompt of prompts) {
    for (const language of PROMPT_LANGUAGES) {
      const { title, summary, prompt: text } = prompt.locales[language]
      for (const phrase of BANNED_PHRASES) {
        if (`${title}${summary}${text}`.includes(phrase)) errors.push(`prompts.json(${prompt.id}).${language}：含套话：${phrase}`)
      }
    }
  }

  const warnings = []
  const duplicates = findNearDuplicates(prompts)
  for (const { a, b, language, similarity } of duplicates.warnings) {
    warnings.push(`prompts.json(${a} / ${b}).${language}：正文高度相似（${formatPercent(similarity)}%），请确认不是换壳重复`)
  }
  for (const { a, b, language, similarity } of duplicates.failures) {
    errors.push(`prompts.json(${a} / ${b}).${language}：正文重复度过高（${formatPercent(similarity)}%），疑似换壳重复`)
  }

  const rows = categories.map((category) => {
    const counts = Object.fromEntries(TARGETS.map((target) => [target, 0]))
    for (const prompt of prompts) if (prompt.category === category.id) counts[prompt.target] += 1
    const total = TARGETS.reduce((sum, target) => sum + counts[target], 0)
    if (total === 0) warnings.push(`分类 ${category.id} 下还没有提示词`)
    return { 分类: category.name, id: category.id, 合计: total, ...counts }
  })
  console.table(rows)
  const totals = TARGETS.map((target) => `${target} ${rows.reduce((sum, row) => sum + row[target], 0)}`)
  console.log(`提示词 ${prompts.length} 条（${totals.join('，')}），分类 ${categories.length} 个，课程 ${lessons.length} 课。`)

  if (warnings.length > 0) {
    console.warn(`\n提示 ${warnings.length} 处：`)
    for (const warning of warnings) console.warn(`- ${warning}`)
  }
  if (errors.length > 0) {
    console.error(`\n校验失败，共 ${errors.length} 处：`)
    for (const error of errors) console.error(`- ${error}`)
    process.exit(1)
  }
  console.log('校验通过。')
}

if (import.meta.url === toComparableFileUrl(process.argv[1])) {
  main()
}
