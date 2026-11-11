/* AI 生成 By Peng.Guo */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { extractGqlIo, formatGraphqlQuery } from '../extractGqlIo.js';

describe('formatGraphqlQuery', () => {
  it('formats via graphql-js print(parse) like GraphiQL', () => {
    const raw =
      'query getCity($city: String) { cities(name: $city) { population weather { temperature precipitation } } }';
    const out = formatGraphqlQuery(raw);
    assert.equal(
      out,
      `query getCity($city: String) {
  cities(name: $city) {
    population
    weather {
      temperature
      precipitation
    }
  }
}`
    );
  });

  it('formats GoodsIssueDetail-style field args and nested selections', () => {
    const raw =
      '{ GoodsIssueDetail(maxResult:100,firstResult:0,sortBy:[{fieldName:"code",order:"Ascending"}]){id,versionNo,boName{value}} }';
    const out = formatGraphqlQuery(raw);
    assert.match(out, /maxResult: 100/);
    assert.match(out, /fieldName: "code"/);
    assert.match(out, /\n    id\n    versionNo\n/);
    assert.doesNotMatch(out, /id,\n/);
  });

  it('returns original text when query is not valid GraphQL', () => {
    const raw = 'not a { graphql';
    assert.equal(formatGraphqlQuery(raw), raw);
  });
});

describe('extractGqlIo.format input query', () => {
  it('shows readable multiline GQL in input instead of escaped JSON query string', () => {
    const req =
      '[R14q] INFO c.c.s.c.i.SecurityAndLoggingFilter - http request - |[URI: /basesrv/graphql/]| |[method: POST]| |[body: {"query":"{\\n             GoodsIssueDetail (maxResult:100) { id, versionNo }}","variables":{}}]|';
    const extracted = extractGqlIo([{ timeText: '2026-11-10T12:00:00.000Z', line: req }]);
    assert.match(extracted.input, /^\{/);
    assert.match(extracted.input, /GoodsIssueDetail\(/);
    assert.match(extracted.input, /maxResult: 100/);
    assert.match(extracted.input, /\n    id\n    versionNo\n/);
    assert.doesNotMatch(extracted.input, /\\n/);
  });
});
