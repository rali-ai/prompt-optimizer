export function yamlQuote(value) {
  const normalized = String(value ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
  return `"${normalized}"`
}

function normalizePrompt(prompt) {
  return String(prompt ?? '').replace(/\r\n?/g, '\n').replace(/\n+$/, '')
}

function renderFrontmatter(fields, title, prompt) {
  return `---\n${fields.join('\n')}\n---\n\n# ${title}\n\n${normalizePrompt(prompt)}\n`
}

export const AGENT_EXPORT_FORMATS = [
  {
    id: 'claude-code',
    labels: {
      'zh-CN': 'Claude Code 子代理 (.claude/agents/)',
      en: 'Claude Code Subagent (.claude/agents/)'
    },
    filename: (slug) => `${slug}.md`,
    pathHint: (slug) => `.claude/agents/${slug}.md`,
    render: ({ slug, title, summary, prompt }) =>
      renderFrontmatter([`name: ${slug}`, `description: ${yamlQuote(summary)}`], title, prompt)
  },
  {
    id: 'cursor',
    labels: {
      'zh-CN': 'Cursor 规则 (.cursor/rules/)',
      en: 'Cursor Rule (.cursor/rules/)'
    },
    filename: (slug) => `${slug}.mdc`,
    pathHint: (slug) => `.cursor/rules/${slug}.mdc`,
    render: ({ title, summary, prompt }) =>
      renderFrontmatter([`description: ${yamlQuote(summary)}`, 'alwaysApply: false'], title, prompt)
  },
  {
    id: 'skill-md',
    labels: {
      'zh-CN': '通用技能文件 (SKILL.md)',
      en: 'Agent Skill (SKILL.md)'
    },
    filename: (slug) => `${slug}-SKILL.md`,
    pathHint: (slug) => `skills/${slug}/SKILL.md`,
    render: ({ slug, title, summary, prompt }) =>
      renderFrontmatter([`name: ${slug}`, `description: ${yamlQuote(summary)}`], title, prompt)
  },
  {
    id: 'soul-md',
    labels: {
      'zh-CN': 'OpenClaw / Hermes (SOUL.md)',
      en: 'OpenClaw / Hermes (SOUL.md)'
    },
    filename: (slug) => `${slug}-SOUL.md`,
    pathHint: () => 'SOUL.md',
    render: ({ title, summary, prompt }) =>
      `# ${title}\n\n> ${String(summary ?? '').replace(/[\r\n]+/g, ' ')}\n\n${normalizePrompt(prompt)}\n`
  }
]

const FORMAT_BY_ID = new Map(AGENT_EXPORT_FORMATS.map((format) => [format.id, format]))

export function supportsAgentExport(entry) {
  return entry?.target === 'basic-system'
}

export function formatAgentExport(entry, formatId, { language = 'zh', promptText } = {}) {
  if (!supportsAgentExport(entry)) {
    throw new Error(`Prompt "${entry?.id ?? 'unknown'}" does not support agent config export (target: ${entry?.target})`)
  }
  const format = FORMAT_BY_ID.get(formatId)
  if (!format) {
    throw new Error(`Unknown agent export format: ${formatId}`)
  }
  const localeContent = entry.locales?.[language] ?? entry.locales?.zh
  if (!localeContent) {
    throw new Error(`Prompt "${entry.id}" has no locale content for "${language}"`)
  }
  const slug = entry.id
  const prompt = promptText ?? localeContent.prompt
  return {
    formatId: format.id,
    filename: format.filename(slug),
    pathHint: format.pathHint(slug),
    content: format.render({
      slug,
      title: localeContent.title,
      summary: localeContent.summary,
      prompt
    })
  }
}
