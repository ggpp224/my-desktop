/* AI 生成 By Peng.Guo */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveIntent } from '../intent-resolver.js';

const chat = { projects: [], channel: 'chat' as const };
const cli = { projects: [], channel: 'cli' as const };

describe('intent-resolver.grafana-logs', () => {
  it('routes /查日志 as exact command to open panel', () => {
    const intent = resolveIntent('/查日志', chat);
    assert.equal(intent.kind, 'direct');
    if (intent.kind !== 'direct') return;
    assert.equal(intent.tool, 'open_grafana_logs_panel');
    assert.equal(intent.source, 'fixed-exact');
  });

  it('routes /查日志 with args via pattern to open panel', () => {
    const intent = resolveIntent('/查日志 namespace=hsy-inte1 error', chat);
    assert.equal(intent.kind, 'direct');
    if (intent.kind !== 'direct') return;
    assert.equal(intent.source, 'pattern-grafana-logs');
    assert.equal(intent.toolCall.name, 'open_grafana_logs_panel');
  });

  it('bare 查日志 → llm on chat', () => {
    const intent = resolveIntent('查日志', chat);
    assert.equal(intent.kind, 'llm');
  });

  it('cli bare 查日志 opens panel', () => {
    const intent = resolveIntent('查日志', cli);
    assert.equal(intent.kind, 'direct');
    if (intent.kind !== 'direct') return;
    assert.equal(intent.tool, 'open_grafana_logs_panel');
  });
});
