/* AI 生成 By Peng.Guo */
/**
 * 极简 zip 读取：按中央目录定位单个条目并解压（仅支持 stored / deflate，不支持 zip64 与加密）。
 */
import { inflateRawSync } from 'node:zlib';

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const EOCD_MIN_SIZE = 22;
/** EOCD 之后最多跟 65535 字节注释 */
const EOCD_MAX_SEARCH = EOCD_MIN_SIZE + 0xffff;
const METHOD_STORED = 0;
const METHOD_DEFLATE = 8;

function findEndOfCentralDirectory(buf: Buffer): number {
  const stop = Math.max(0, buf.length - EOCD_MAX_SEARCH);
  for (let i = buf.length - EOCD_MIN_SIZE; i >= stop; i--) {
    if (buf.readUInt32LE(i) === EOCD_SIGNATURE) return i;
  }
  return -1;
}

function extractEntryData(buf: Buffer, localOffset: number, method: number, compressedSize: number): Buffer {
  if (buf.readUInt32LE(localOffset) !== LOCAL_SIGNATURE) throw new Error('zip 本地文件头损坏');
  const dataStart = localOffset + 30 + buf.readUInt16LE(localOffset + 26) + buf.readUInt16LE(localOffset + 28);
  const data = buf.subarray(dataStart, dataStart + compressedSize);
  if (method === METHOD_STORED) return Buffer.from(data);
  if (method === METHOD_DEFLATE) return inflateRawSync(data);
  throw new Error(`不支持的 zip 压缩方式：${method}`);
}

/** 读取指定条目内容；条目不存在返回 null，格式不合法抛错 */
export function readZipEntry(buf: Buffer, entryName: string): Buffer | null {
  const eocd = findEndOfCentralDirectory(buf);
  if (eocd < 0) throw new Error('不是合法的 zip 数据');
  const entryCount = buf.readUInt16LE(eocd + 10);
  let offset = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < entryCount; i++) {
    if (buf.readUInt32LE(offset) !== CENTRAL_SIGNATURE) throw new Error('zip 中央目录损坏');
    const method = buf.readUInt16LE(offset + 10);
    const compressedSize = buf.readUInt32LE(offset + 20);
    const nameLength = buf.readUInt16LE(offset + 28);
    const extraLength = buf.readUInt16LE(offset + 30);
    const commentLength = buf.readUInt16LE(offset + 32);
    const localOffset = buf.readUInt32LE(offset + 42);
    const name = buf.toString('utf8', offset + 46, offset + 46 + nameLength);
    if (name === entryName) return extractEntryData(buf, localOffset, method, compressedSize);
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return null;
}
