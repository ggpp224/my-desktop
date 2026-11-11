/* AI 生成 By Peng.Guo */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { extractGqlIo } from '../extractGqlIo.js';

describe('extractGqlIo.parse', () => {
  it('extracts graphql request body and truncated response meta', () => {
    const req =
      '[R14q] INFO c.c.s.c.i.SecurityAndLoggingFilter - http request - |[URI: /basesrv/graphql/]| |[method: POST]| |[body: {"query":"{\\n             GoodsIssueDetail (maxResult:100) { id }}","variables":{}}]|';
    const res =
      '[webx:0a4-R14q] INFO c.c.s.c.i.SecurityAndLoggingFilter - http response - [URI: /basesrv/graphql/] [method: POST] [status: 200] [cost: 2575 ms] [db: 1] [body #3758+: ]';

    const extracted = extractGqlIo([
      { timeText: '2026-11-10T12:00:00.000Z', line: req },
      { timeText: '2026-11-10T12:00:02.000Z', line: res },
    ]);

    assert.equal(extracted.operation, 'GoodsIssueDetail');
    assert.match(extracted.input, /GoodsIssueDetail/);
    assert.equal(extracted.outputTruncated, true);
    assert.match(extracted.output, /truncated/);
    assert.match(extracted.output, /200/);
  });

  it('extracts partial truncated response body when present', () => {
    const res =
      '[x:R1] INFO SecurityAndLoggingFilter - http response - [URI: /setup/x] [status: 200] [cost: 10 ms] [body #100+: {"code":"000000","data":{"ok":true}}]';
    const extracted = extractGqlIo([{ timeText: '2026-11-10T12:00:00.000Z', line: res }]);
    assert.match(extracted.output, /"data"/);
    assert.equal(extracted.outputTruncated, true);
  });

  it('strips trailing |[headers:…] and formats SalesOrderDetail query', () => {
    const req =
      '[R9] INFO SecurityAndLoggingFilter - http request - |[URI: /basesrv/graphql/]| |[method: POST]| |[body: {"query":"{\\n             SalesOrderDetail (maxResult:50,firstResult:0,sortBy:[{fieldName:\\"masterVoucherId.id\\",order:\\"Descending\\"}])  { id,versionNo,masterVoucherId {code, id} } Count: Count (boName:\\"SalesOrderDetail\\")\\n            \\n        }"}]| |[headers: {host=pre-test.example, accept=application/json, text/plain, */*, token=secret}]';
    const extracted = extractGqlIo([{ timeText: '2026-11-11T02:00:00.000Z', line: req }]);
    assert.equal(extracted.operation, 'SalesOrderDetail');
    assert.match(extracted.input, /^\{/);
    assert.match(extracted.input, /SalesOrderDetail\(/);
    assert.match(extracted.input, /maxResult: 50/);
    assert.match(extracted.input, /\n    id\n/);
    assert.doesNotMatch(extracted.input, /\\n/);
    assert.doesNotMatch(extracted.input, /headers:/);
    assert.doesNotMatch(extracted.input, /token=/);
    assert.match(extracted.requestHeaders || '', /"host": "pre-test.example"/);
    assert.match(extracted.requestHeaders || '', /"accept": "application\/json, text\/plain, \*\/\*"/);
    assert.match(extracted.requestHeaders || '', /"token": "secret"/);
  });

  it('falls back to other lines when Filter body is empty truncated', () => {
    const req =
      '[R2] INFO SecurityAndLoggingFilter - http request - |[URI: /basesrv/graphql/]| |[body: {"query":"{ Foo { id }}"}]|';
    const res =
      '[x:R2] INFO SecurityAndLoggingFilter - http response - [URI: /basesrv/graphql/] [status: 200] [cost: 12 ms] [body #2000+: ]';
    const alt =
      'gql executed Foo result={"data":{"Foo":{"id":"1"}},"extensions":{}}';
    const extracted = extractGqlIo([
      { timeText: '2026-11-10T12:00:00.000Z', line: req },
      { timeText: '2026-11-10T12:00:01.000Z', line: res },
      { timeText: '2026-11-10T12:00:01.100Z', line: alt },
    ]);
    assert.match(extracted.input, /Foo/);
    assert.match(extracted.output, /"Foo"/);
    assert.equal(extracted.outputTruncated, true);
  });
});
