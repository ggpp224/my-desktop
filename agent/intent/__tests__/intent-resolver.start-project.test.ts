/* AI 生成 By Peng.Guo */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ProjectCapabilityInput } from '../../../config/command-hints.js';
import { resolveIntent } from '../intent-resolver.js';

const STUB_PROJECTS: ProjectCapabilityInput[] = [{ codes: ['mdf', 'mdf-ui', 'mdf-ui-web', 'metapage'] }];
const chat = { projects: STUB_PROJECTS, channel: 'chat' as const };

function startArgsOf(message: string): Record<string, unknown> | undefined {
  const intent = resolveIntent(message, chat);
  if (intent.kind !== 'direct' || intent.tool !== 'run_workflow_step') return undefined;
  assert.equal(intent.skipLlm, true);
  return intent.toolCall.arguments as Record<string, unknown>;
}

describe('resolveIntent：启动工作流外项目', () => {
  it('「/启动 mdf-ui-web」→ run_workflow_step(taskKey=mdf-ui-web)', () => {
    assert.equal(startArgsOf('/启动 mdf-ui-web')?.taskKey, 'mdf-ui-web');
  });

  it('代号前无空格「/启动mdf-ui-web」同样直接路由', () => {
    assert.equal(startArgsOf('/启动mdf-ui-web')?.taskKey, 'mdf-ui-web');
  });

  it('「/启动metapage」无空格直接路由', () => {
    assert.equal(startArgsOf('/启动metapage')?.taskKey, 'metapage');
  });

  it('mdf-ui-web 不会被截断为 mdf-ui', () => {
    assert.notEqual(startArgsOf('/启动mdf-ui-web')?.taskKey, 'mdf-ui');
  });

  it('「/启动mdf」→ taskKey=mdf，且 mdf-ui 不会被截断为 mdf', () => {
    assert.equal(startArgsOf('/启动mdf')?.taskKey, 'mdf');
    assert.equal(startArgsOf('/启动mdf-ui')?.taskKey, 'mdf-ui');
  });

  it('「/启动」后跟中文不按项目启动解析', () => {
    assert.equal(startArgsOf('/启动一下开发环境'), undefined);
  });

  it('裸「启动 mdf」→ llm', () => {
    const intent = resolveIntent('启动 mdf', chat);
    assert.equal(intent.kind, 'llm');
  });
});
