/* AI 生成 By Peng.Guo */
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

/**
 * macOS /bin/sh（bash 3.2）在 set -u 下会把 `$VAR` 后紧跟的非 ASCII 字节并进变量名，
 * 例如 `$SPRINT_BRANCH（` → 查找 `SPRINT_BRANCH\xef` → unbound variable。
 * 工作流 echo 须写成 `${VAR}（` / `${VAR}，`。
 */
const UNBRACED_VAR_BEFORE_NON_ASCII = /\$(?!\{)([A-Za-z_][A-Za-z0-9_]*)([^\x00-\x7f])/g;

describe('workflow-shell.utf8-var-adjacency', () => {
  it('workflows/*.json 的 shell cmd 不含 $VAR 紧贴非 ASCII', async () => {
    const workflowsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../workflows');
    const files = (await readdir(workflowsDir)).filter((name) => name.endsWith('.json')).sort();
    assert.ok(files.length > 0, '应至少有一个工作流 JSON');

    const violations: string[] = [];
    for (const name of files) {
      const raw = await readFile(path.join(workflowsDir, name), 'utf-8');
      const def = JSON.parse(raw) as { steps?: Array<{ cmd?: string }> };
      for (const [index, step] of (def.steps ?? []).entries()) {
        const cmd = step.cmd ?? '';
        for (const match of cmd.matchAll(UNBRACED_VAR_BEFORE_NON_ASCII)) {
          violations.push(`${name} step[${index}]: $${match[1]} 紧贴 ${JSON.stringify(match[2])}`);
        }
      }
    }

    assert.deepEqual(violations, [], violations.join('\n'));
  });
});
