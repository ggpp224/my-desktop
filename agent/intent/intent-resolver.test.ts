/* AI 生成 By Peng.Guo */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ProjectCapabilityInput } from '../../config/command-hints.js';
import { resolveIntent } from './intent-resolver.js';

const STUB_PROJECTS: ProjectCapabilityInput[] = [
  {
    codes: ['react18', 'nova', 'scm'],
    jenkins: { jobName: 'BUILD-react18', defaultBranch: 'test-260922' },
    merge: { targetBranch: 'test', runRelease: true },
  },
];

const chat = { projects: STUB_PROJECTS, channel: 'chat' as const };
const cli = { projects: STUB_PROJECTS, channel: 'cli' as const };

function toolOf(intent: ReturnType<typeof resolveIntent>): string | undefined {
  if (intent.kind === 'direct' || intent.kind === 'knowledge') return intent.tool;
  return undefined;
}

describe('resolveIntent (chat / 强命令)', () => {
  it('固定口令：/打开json配置中心 → open_json_config_center，跳过 LLM', () => {
    const intent = resolveIntent('/打开json配置中心', chat);
    assert.equal(intent.kind, 'direct');
    assert.equal(intent.skipLlm, true);
    assert.equal(toolOf(intent), 'open_json_config_center');
  });

  it('固定口令：/开始工作 → run_workflow start-work', () => {
    const intent = resolveIntent('/开始工作', chat);
    assert.equal(intent.kind, 'direct');
    assert.equal(toolOf(intent), 'run_workflow');
    if (intent.kind === 'direct') {
      assert.equal((intent.toolCall.arguments as { name?: string }).name, 'start-work');
    }
  });

  it('裸「开始工作」→ llm，不直达', () => {
    const intent = resolveIntent('开始工作', chat);
    assert.equal(intent.kind, 'llm');
    assert.equal(intent.skipLlm, false);
  });

  it('固定口令：/添加私人知识库 → open_knowledge_base_manager', () => {
    const intent = resolveIntent('/添加私人知识库', chat);
    assert.equal(intent.kind, 'direct');
    assert.equal(toolOf(intent), 'open_knowledge_base_manager');
  });

  it('固定口令：/统计常用指令 → open_command_stats', () => {
    const intent = resolveIntent('/统计常用指令', chat);
    assert.equal(intent.kind, 'direct');
    assert.equal(toolOf(intent), 'open_command_stats');
  });

  it('固定口令：/运行集成用例 → open_integration_test_runner', () => {
    const intent = resolveIntent('/运行集成用例', chat);
    assert.equal(intent.kind, 'direct');
    assert.equal(toolOf(intent), 'open_integration_test_runner');
  });

  it('固定口令：/打开MF联调 → open_domain_entry_panel', () => {
    const intent = resolveIntent('/打开MF联调', chat);
    assert.equal(intent.kind, 'direct');
    assert.equal(toolOf(intent), 'open_domain_entry_panel');
  });

  it('固定口令：/切到本地联调 → apply_domain_entry_env inte', () => {
    const intent = resolveIntent('/切到本地联调', chat);
    assert.equal(intent.kind, 'direct');
    assert.equal(toolOf(intent), 'apply_domain_entry_env');
    if (intent.kind === 'direct') {
      assert.equal((intent.toolCall.arguments as { env?: string }).env, 'inte');
    }
  });

  it('固定口令：/test联调切本地 → apply_domain_entry_env test', () => {
    const intent = resolveIntent('/test联调切本地', chat);
    assert.equal(intent.kind, 'direct');
    assert.equal(toolOf(intent), 'apply_domain_entry_env');
    if (intent.kind === 'direct') {
      assert.equal((intent.toolCall.arguments as { env?: string }).env, 'test');
    }
  });

  it('模式：/部署 react18 → deploy_jenkins', () => {
    const intent = resolveIntent('/部署 react18', chat);
    assert.equal(intent.kind, 'direct');
    assert.equal(toolOf(intent), 'deploy_jenkins');
    if (intent.kind === 'direct') {
      assert.equal((intent.toolCall.arguments as { job?: string }).job, 'react18');
    }
  });

  it('裸「部署 nova」→ llm，不直达 Jenkins', () => {
    const intent = resolveIntent('部署 nova', chat);
    assert.equal(intent.kind, 'llm');
  });

  it('模式：/合并 nova 集测 → merge_repo nova-pretest', () => {
    const intent = resolveIntent('/合并 nova 集测', chat);
    assert.equal(intent.kind, 'direct');
    assert.equal(toolOf(intent), 'merge_repo');
    if (intent.kind === 'direct') {
      assert.equal((intent.toolCall.arguments as { repo?: string }).repo, 'nova-pretest');
    }
  });

  it('固定口令：/tun → start_macostunmode', () => {
    const intent = resolveIntent('/tun', chat);
    assert.equal(intent.kind, 'direct');
    assert.equal(toolOf(intent), 'start_macostunmode');
  });

  it('固定口令：/自动 upsource → accept_upsource_reviews', () => {
    const intent = resolveIntent('/自动 upsource', chat);
    assert.equal(intent.kind, 'direct');
    assert.equal(intent.skipLlm, true);
    assert.equal(toolOf(intent), 'accept_upsource_reviews');
  });

  it('固定口令：/自动upsource → accept_upsource_reviews', () => {
    const intent = resolveIntent('/自动upsource', chat);
    assert.equal(intent.kind, 'direct');
    assert.equal(toolOf(intent), 'accept_upsource_reviews');
  });

  it('固定口令：/upsource need to review → list_upsource_need_review', () => {
    const intent = resolveIntent('/upsource need to review', chat);
    assert.equal(intent.kind, 'direct');
    assert.equal(intent.skipLlm, true);
    assert.equal(toolOf(intent), 'list_upsource_need_review');
  });

  it('固定口令：/周报插入任务 → insert_weekly_report_task', () => {
    const intent = resolveIntent('/周报插入任务', chat);
    assert.equal(intent.kind, 'direct');
    assert.equal(intent.skipLlm, true);
    assert.equal(toolOf(intent), 'insert_weekly_report_task');
  });

  it('模式：/周报插入任务 单据套件 → insert_weekly_report_task(featureName)', () => {
    const intent = resolveIntent('/周报插入任务 单据套件', chat);
    assert.equal(intent.kind, 'direct');
    assert.equal(toolOf(intent), 'insert_weekly_report_task');
    if (intent.kind === 'direct') {
      assert.equal((intent.toolCall.arguments as { featureName?: string }).featureName, '单据套件');
      assert.equal(intent.source, 'pattern-weekly-task');
    }
  });

  it('自然语言知识问题 → llm（不再 knowledge 直达）', () => {
    const intent = resolveIntent('如何使用 AdvanceGrid 条件格式化', chat);
    assert.equal(intent.kind, 'llm');
    assert.equal(intent.skipLlm, false);
  });

  it('/未知口令 → unresolved', () => {
    const intent = resolveIntent('/不存在的口令xyz', chat);
    assert.equal(intent.kind, 'unresolved');
    assert.equal(intent.skipLlm, true);
    if (intent.kind === 'unresolved') {
      assert.match(intent.message, /未识别命令/);
    }
  });

  it('复合口令：/合并nova并部署相关服务', () => {
    const intent = resolveIntent('/合并nova并部署相关服务', chat);
    assert.equal(intent.kind, 'direct');
    assert.equal(toolOf(intent), 'composite_nova_merge_and_deploy');
  });
});

describe('resolveIntent (cli 命令通道)', () => {
  it('裸「部署 react18」仍 direct', () => {
    const intent = resolveIntent('部署 react18', cli);
    assert.equal(intent.kind, 'direct');
    assert.equal(toolOf(intent), 'deploy_jenkins');
  });

  it('可选「/部署 nova」同样 direct', () => {
    const intent = resolveIntent('/部署 nova', cli);
    assert.equal(intent.kind, 'direct');
    assert.equal(toolOf(intent), 'deploy_jenkins');
  });

  it('未命中 → unresolved', () => {
    const intent = resolveIntent('随便聊聊今天天气', cli);
    assert.equal(intent.kind, 'unresolved');
  });
});
