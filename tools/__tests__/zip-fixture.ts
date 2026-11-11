/* AI 生成 By Peng.Guo */
/** 测试用：在内存中构造最小 zip（不写 CRC，读取端不校验） */
import { deflateRawSync } from 'node:zlib';

export interface IZipFixtureEntry {
  name: string;
  content: string;
  method?: 'deflate' | 'stored';
}

export function buildZip(entries: IZipFixtureEntry[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const raw = Buffer.from(entry.content, 'utf8');
    const deflate = entry.method !== 'stored';
    const data = deflate ? deflateRawSync(raw) : raw;
    const method = deflate ? 8 : 0;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    locals.push(local, name, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);

    offset += local.length + name.length + data.length;
  }
  const centralDir = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralDir, eocd]);
}

/** 生成 Playwright HTML 报告形式的 index.html（template 内嵌 base64 zip） */
export function buildHtmlReport(report: unknown): string {
  const zip = buildZip([{ name: 'report.json', content: JSON.stringify(report) }]);
  return `<html><body><div id="root"></div><template id="playwrightReportBase64">data:application/zip;base64,${zip.toString('base64')}</template></body></html>`;
}
