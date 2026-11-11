/* AI 生成 By Peng.Guo */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { jiraChatListOffersClose, resolveJiraChatListKind } from '../jiraChatListKind';

describe('resolveJiraChatListKind', () => {
  it('经办人任务使用可关闭的列表形态', () => {
    const kind = resolveJiraChatListKind('search_assignee_tasks');
    assert.equal(kind, 'assigneeTasks');
    assert.equal(jiraChatListOffersClose(kind), true);
  });

  it('经办人 bug、我的任务等列表不提供关闭', () => {
    assert.equal(jiraChatListOffersClose(resolveJiraChatListKind('search_assignee_bugs')), false);
    assert.equal(jiraChatListOffersClose(resolveJiraChatListKind('search_my_tasks')), false);
    assert.equal(jiraChatListOffersClose(resolveJiraChatListKind('search_todo_bugs')), false);
    assert.equal(jiraChatListOffersClose(resolveJiraChatListKind('search_in_progress_bugs')), false);
  });

  it('未知工具不映射为 Jira 列表', () => {
    assert.equal(resolveJiraChatListKind(undefined), null);
    assert.equal(resolveJiraChatListKind('search_online_bugs'), null);
  });
});
