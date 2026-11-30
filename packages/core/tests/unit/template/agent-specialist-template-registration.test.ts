import { describe, expect, it } from 'vitest';

import { ALL_TEMPLATES } from '../../../src/services/template/default-templates';
import { TemplateProcessor } from '../../../src/services/template/processor';
import { StaticLoader } from '../../../src/services/template/static-loader';
import { Template } from '../../../src/services/template/types';

const getTemplateText = (template: Template): string =>
  Array.isArray(template.content)
    ? template.content.map((message) => message.content).join('\n')
    : template.content;

const expectContainsOneOf = (content: string, phrases: string[]) => {
  expect(phrases.some((phrase) => content.includes(phrase))).toBe(true);
};

describe('agent-specialist-optimize template registration', () => {
  it('registers zh and en variants under byType.optimize with expected metadata', () => {
    const loader = new StaticLoader();
    const templates = loader.loadTemplates();

    const zhTemplate = templates.byType.optimize.zh['agent-specialist-optimize'];
    const enTemplate = templates.byType.optimize.en['agent-specialist-optimize'];

    expect(zhTemplate).toBeDefined();
    expect(enTemplate).toBeDefined();
    expect(ALL_TEMPLATES.agent_specialist_optimize).toBe(zhTemplate);
    expect(ALL_TEMPLATES.agent_specialist_optimize_en).toBe(enTemplate);

    expect(zhTemplate).toMatchObject({
      id: 'agent-specialist-optimize',
      name: '专家智能体-交付门禁模板',
      isBuiltin: true,
      metadata: {
        version: '1.0.0',
        lastModified: 1704067200000,
        author: 'System',
        description:
          '适合任务型专家 Agent（Claude Code、Cursor、SKILL.md 等），聚焦使命、硬边界、具体交付物与证据门禁，去除泛泛人设套话',
        templateType: 'optimize',
        language: 'zh'
      }
    });

    expect(enTemplate).toMatchObject({
      id: 'agent-specialist-optimize',
      name: 'Specialist Agent Delivery Gate',
      isBuiltin: true,
      metadata: {
        version: '1.0.0',
        lastModified: 1704067200000,
        author: 'System',
        description:
          'Built for task-oriented specialist agents (Claude Code, Cursor, SKILL.md): focuses on mission, hard boundaries, concrete deliverables, and evidence gates without generic persona fluff',
        templateType: 'optimize',
        language: 'en'
      }
    });
  });

  it('enforces specialist agent behavioral contracts in both zh and en variants', () => {
    const loader = new StaticLoader();
    const templates = loader.loadTemplates();
    const variants = [
      templates.byType.optimize.zh['agent-specialist-optimize'],
      templates.byType.optimize.en['agent-specialist-optimize']
    ];

    for (const template of variants) {
      expect(typeof template.content).toBe('string');
      const content = getTemplateText(template);

      // Rewrites the prompt rather than executing the task
      expectContainsOneOf(content, ['不是直接执行用户草稿里的任务', 'not to execute the task']);
      // Preserves runtime variable placeholders verbatim
      expect(content).toContain('{{variable_name}}');
      expectContainsOneOf(content, ['逐字保留', 'preserve them verbatim']);
      // Core operational sections: mission, hard boundaries, workflow, deliverables, verification & failure exit
      expectContainsOneOf(content, ['# 角色与使命', '# Role & Mission']);
      expectContainsOneOf(content, ['# 硬边界与禁令', '# Critical Rules']);
      expectContainsOneOf(content, ['# 执行流程', '# Workflow']);
      expectContainsOneOf(content, ['# 交付物格式', '# Deliverables']);
      expectContainsOneOf(content, ['# 验收门禁与失败出口', '# Verification & Exit Criteria']);
      // Rejects filler sections
      expect(content).toContain('Author');
      expect(content).toContain('Version');
      expect(content).toContain('Initialization');
      // Skeptical evidence gate and honest failure exit
      expectContainsOneOf(content, ['可核验的真实证据', 'verifiable evidence']);
      expectContainsOneOf(content, ['严禁猜测、跳过检查或编造', 'instead of guessing, skipping checks, or fabricating']);
      // Output rules: direct prompt, no preamble, no code fence wrapping
      expectContainsOneOf(content, ['不要添加任何前言、说明', 'Do not add any preamble, explanation']);
      expectContainsOneOf(content, ['不要使用代码块', 'Do not wrap the output in code fences']);
    }
  });

  it('processes cleanly through TemplateProcessor without stripping variable placeholders', () => {
    const loader = new StaticLoader();
    const templates = loader.loadTemplates();
    const draft = 'Review PR changes in {{repo_name}} and report findings for {{branch}}.';

    for (const template of [
      templates.byType.optimize.zh['agent-specialist-optimize'],
      templates.byType.optimize.en['agent-specialist-optimize']
    ]) {
      const messages = TemplateProcessor.processTemplate(template, {
        originalPrompt: draft
      });

      expect(messages).toHaveLength(2);
      expect(messages[0].role).toBe('system');
      expect(messages[0].content).toContain('{{variable_name}}');
      expect(messages[1]).toEqual({ role: 'user', content: draft });
    }
  });
});
