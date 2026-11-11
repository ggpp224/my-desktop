/* AI 生成 By Peng.Guo */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parse, HTMLElement } from 'node-html-parser';
import {
  buildWeeklyReportTaskRowsHtml,
  findWeeklyReportTaskInsertRowIndex,
  insertWeeklyReportTaskRows,
} from '../wiki-tool.js';

const SAMPLE_TABLE = `
<p>工作内容：</p>
<table>
<tbody>
<tr>
<th>特性名</th>
<th colspan="2">说明</th>
<th>本周工作</th>
<th>下周计划</th>
<th>特性文档、开发方案地址及其他说明</th>
</tr>
<tr>
<td rowspan="5">已有特性</td>
<td><div class="content-wrapper">开始时间</div></td>
<td></td>
<td rowspan="5"><br/></td>
<td rowspan="5"><br/></td>
<td rowspan="5"><br/></td>
</tr>
<tr><td><div class="content-wrapper">提测时间</div></td><td></td></tr>
<tr><td><div class="content-wrapper">班车</div></td><td></td></tr>
<tr><td><div class="content-wrapper">负责人</div></td><td>甲</td></tr>
<tr><td><div class="content-wrapper">reviewer</div></td><td>乙</td></tr>
<tr>
<td>其他</td>
<td></td>
<td></td>
<td></td>
<td></td>
<td>备注</td>
</tr>
<tr>
<td rowspan="2">AI Coding 使用总结</td>
<td>红榜</td>
<td></td>
</tr>
<tr>
<td>黑榜</td>
<td></td>
</tr>
</tbody>
</table>
`.trim();

function getRows(html: string): HTMLElement[] {
  const root = parse(html, { comment: true, voidTag: { closingSlash: true } });
  const table = root.querySelector('table');
  assert.ok(table instanceof HTMLElement);
  const rows: HTMLElement[] = [];
  for (const child of table.childNodes) {
    if (!(child instanceof HTMLElement)) continue;
    if (child.tagName.toUpperCase() === 'TR') {
      rows.push(child);
      continue;
    }
    if (child.tagName.toUpperCase() === 'TBODY' || child.tagName.toUpperCase() === 'THEAD') {
      for (const nested of child.childNodes) {
        if (nested instanceof HTMLElement && nested.tagName.toUpperCase() === 'TR') rows.push(nested);
      }
    }
  }
  return rows;
}

describe('buildWeeklyReportTaskRowsHtml', () => {
  it('生成 5 行特性块，空时间为 br，负责人/reviewer 有值', () => {
    const html = buildWeeklyReportTaskRowsHtml({
      featureName: '单据套件',
      owner: '郭鹏',
      reviewer: '刘伟',
    });
    assert.match(html, /rowspan="5"/);
    assert.match(html, /单据套件/);
    assert.match(html, /开始时间/);
    assert.match(html, /提测时间/);
    assert.match(html, /班车/);
    assert.match(html, /负责人/);
    assert.match(html, /reviewer/);
    assert.match(html, /郭鹏/);
    assert.match(html, /刘伟/);
    assert.match(html, /<br\/>/);
  });

  it('特性名为空时特性列写 br', () => {
    const html = buildWeeklyReportTaskRowsHtml({
      featureName: '',
      owner: '郭鹏',
      reviewer: '刘伟',
    });
    assert.match(html, /rowspan="5"[^>]*>\s*<p><br\/><\/p>/);
    assert.match(html, /郭鹏/);
  });
});

describe('findWeeklyReportTaskInsertRowIndex', () => {
  it('插在最后一个标准特性块之后、「其他」之前', () => {
    const rows = getRows(SAMPLE_TABLE);
    // header + 5 feature + 其他 + AI 2 rows => insert before 其他 = index 6
    assert.equal(findWeeklyReportTaskInsertRowIndex(rows), 6);
    assert.equal(rows[6].textContent.replace(/\s+/g, ' ').trim().startsWith('其他'), true);
  });
});

describe('insertWeeklyReportTaskRows', () => {
  it('在其他行之前插入新特性，并保留其他与 AI Coding', () => {
    const out = insertWeeklyReportTaskRows(SAMPLE_TABLE, {
      featureName: '新特性X',
      owner: '郭鹏',
      reviewer: '刘伟',
    });
    assert.equal(out.inserted, true);
    assert.equal(out.alreadyExists, false);
    assert.match(out.html, /新特性X/);
    assert.match(out.html, /郭鹏/);
    assert.match(out.html, /刘伟/);
    assert.match(out.html, /已有特性/);
    assert.match(out.html, /其他/);
    assert.match(out.html, /AI Coding 使用总结/);

    const rows = getRows(out.html);
    const names: string[] = [];
    for (const row of rows) {
      const cells = [...row.childNodes].filter(
        (c): c is HTMLElement => c instanceof HTMLElement && (c.tagName === 'TD' || c.tagName === 'TH'),
      );
      if (cells[0]?.getAttribute('rowspan') === '5') names.push(cells[0].textContent.replace(/\s+/g, ' ').trim());
    }
    assert.deepEqual(names, ['已有特性', '新特性X']);
    const otherIdx = rows.findIndex((r) => r.textContent.replace(/\s+/g, ' ').trim().startsWith('其他'));
    const newIdx = rows.findIndex((r) => r.textContent.includes('新特性X'));
    assert.ok(newIdx > 0 && otherIdx > newIdx);
  });

  it('同名特性已存在则跳过', () => {
    const out = insertWeeklyReportTaskRows(SAMPLE_TABLE, {
      featureName: '已有特性',
      owner: '郭鹏',
      reviewer: '刘伟',
    });
    assert.equal(out.inserted, false);
    assert.equal(out.alreadyExists, true);
    assert.equal(out.html, SAMPLE_TABLE);
  });

  it('特性名为空时仍可插入', () => {
    const out = insertWeeklyReportTaskRows(SAMPLE_TABLE, {
      featureName: '  ',
      owner: '郭鹏',
      reviewer: '刘伟',
    });
    assert.equal(out.inserted, true);
    assert.equal(out.alreadyExists, false);
    assert.match(out.html, /郭鹏/);
  });
});
