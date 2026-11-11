/* AI 生成 By Peng.Guo */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildLogqlFromFriendlyParts, parseFriendlyLogQuery } from '../grafana-log-tool.js';

describe('grafana-log-tool.query', () => {
  it('compiles namespace + keyword into LogQL', () => {
    const built = buildLogqlFromFriendlyParts({
      namespace: 'hsy-inte1',
      keyword: 'timeout',
    });
    assert.ok(!('error' in built));
    assert.equal(built.logql, '{k8s_namespace_name="hsy-inte1"} |= "timeout"');
  });

  it('uses default namespace when namespace omitted', () => {
    const built = buildLogqlFromFriendlyParts({
      keyword: 'error',
      defaultNamespace: 'hsy-inte1',
    });
    assert.ok(!('error' in built));
    assert.equal(built.namespace, 'hsy-inte1');
    assert.equal(built.logql, '{k8s_namespace_name="hsy-inte1"} |= "error"');
  });

  it('rejects keyword query without scope', () => {
    const built = buildLogqlFromFriendlyParts({ keyword: 'error' });
    assert.ok('error' in built);
  });

  it('parses friendly tokens and remaining keywords', () => {
    const parsed = parseFriendlyLogQuery(
      'namespace=hsy-inte1 service=c0518 hours=2 limit=20 NullPointer Exception',
      { defaultHours: 1, defaultLimit: 50 }
    );
    assert.ok(!('error' in parsed));
    assert.equal(parsed.rawLogql, false);
    assert.equal(parsed.hours, 2);
    assert.equal(parsed.limit, 20);
    assert.equal(parsed.keyword, 'NullPointer Exception');
    assert.match(parsed.logql, /k8s_namespace_name="hsy-inte1"/);
    assert.match(parsed.logql, /service_name=~"\.\*c0518\.\*"/);
    assert.match(parsed.logql, /\|= "NullPointer Exception"/);
  });

  it('passes through raw LogQL', () => {
    const logql = '{k8s_namespace_name="hsy-inte1"} |= "x"';
    const parsed = parseFriendlyLogQuery(logql);
    assert.ok(!('error' in parsed));
    assert.equal(parsed.rawLogql, true);
    assert.equal(parsed.logql, logql);
  });

  it('allows hours/limit prefix before raw LogQL', () => {
    const logql =
      '{k8s_namespace_name="hsy-test1"} | user_req_id="webxtestxccxb12439los7x1k72ihahnxpu17fc"';
    const parsed = parseFriendlyLogQuery(`hours=1 limit=100 ${logql}`);
    assert.ok(!('error' in parsed));
    assert.equal(parsed.rawLogql, true);
    assert.equal(parsed.logql, logql);
    assert.equal(parsed.hours, 1);
    assert.equal(parsed.limit, 100);
  });

  it('escapes quotes in keyword', () => {
    const built = buildLogqlFromFriendlyParts({
      namespace: 'hsy-inte1',
      keyword: 'say "hi"',
    });
    assert.ok(!('error' in built));
    assert.equal(built.logql, '{k8s_namespace_name="hsy-inte1"} |= "say \\"hi\\""');
  });
});
