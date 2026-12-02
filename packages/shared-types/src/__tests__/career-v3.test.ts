import { describe, expect, it } from 'vitest';
import {
  CAREER_FIXED_BYTES,
  CAREER_FIXED_BYTES_V3,
  CAREER_FIXED_BYTES_V4,
  CAREER_MAX_BYTES,
  CAREER_VERSION,
  CAREER_VERSION_V3,
  CAREER_VERSION_V4,
  EMPTY_CAREER,
  MAX_DAY_MINUTES,
  hasCareerReport,
  sanitizeCareer,
  type CareerSummary,
} from '../career';
import { decodeCareer, encodeCareer } from '..';

const encoder = new TextEncoder();

function makeCareer(overrides: Partial<CareerSummary> = {}): CareerSummary {
  return {
    ...EMPTY_CAREER,
    firstJoinDate: '2026-03-04',
    province: '浙江',
    todayMinutes: 361,
    ...overrides,
  };
}

/** 构造一份 v4 旧包：行为字段仍在，但解码器只应取入职日 / 工时 / 省份 */
function encodeV4(career: CareerSummary): Uint8Array {
  const provinceBytes = encoder.encode(career.province);
  const bytes = new Uint8Array(CAREER_FIXED_BYTES_V4 + provinceBytes.length);
  const view = new DataView(bytes.buffer);
  view.setUint8(0, CAREER_VERSION_V4);
  view.setUint16(1, 20_000, true);
  view.setUint16(3, career.todayMinutes, true);
  view.setUint16(5, 88, true);
  view.setUint32(7, 123_456, true);
  view.setUint16(11, 21, true);
  view.setUint16(13, 13, true);
  view.setUint16(15, 1, true);
  view.setUint16(17, 4, true);
  view.setUint16(19, 2, true);
  view.setUint16(21, 7, true);
  view.setUint8(23, provinceBytes.length);
  bytes.set(provinceBytes, 24);
  return bytes;
}

/** v3 旧包：18 字节定长 + 省份 */
function encodeV3(career: CareerSummary): Uint8Array {
  const provinceBytes = encoder.encode(career.province);
  const bytes = new Uint8Array(CAREER_FIXED_BYTES_V3 + provinceBytes.length);
  const view = new DataView(bytes.buffer);
  view.setUint8(0, CAREER_VERSION_V3);
  view.setUint16(1, 20_000, true);
  view.setUint16(3, career.todayMinutes, true);
  view.setUint16(5, 88, true);
  view.setUint32(7, 123_456, true);
  view.setUint16(11, 21, true);
  view.setUint16(13, 13, true);
  view.setUint16(15, 1, true);
  view.setUint8(17, provinceBytes.length);
  bytes.set(provinceBytes, 18);
  return bytes;
}

describe('CareerSummary v5', () => {
  it('只保留入职日期、今日工时与省份，定长 6 字节', () => {
    expect(CAREER_VERSION).toBe(5);
    expect(CAREER_FIXED_BYTES).toBe(6);
    const encoded = encodeCareer(makeCareer());
    expect(encoded[0]).toBe(5);
    expect(encoded.length).toBe(CAREER_FIXED_BYTES + 6);
  });

  it('round-trip 保留三个字段与省份', () => {
    const career = makeCareer();
    expect(decodeCareer(encodeCareer(career))).toEqual(career);
  });

  it('兼容 v4 旧包：只取入职日 / 今日工时 / 省份', () => {
    const decoded = decodeCareer(encodeV4(makeCareer()));
    expect(decoded?.todayMinutes).toBe(361);
    expect(decoded?.province).toBe('浙江');
    expect(decoded?.firstJoinDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('兼容 v3 旧包', () => {
    const decoded = decodeCareer(encodeV3(makeCareer()));
    expect(decoded?.todayMinutes).toBe(361);
    expect(decoded?.province).toBe('浙江');
  });

  it('钳制工时上限与非法省份', () => {
    const safe = sanitizeCareer({
      ...EMPTY_CAREER,
      firstJoinDate: '2026-03-04',
      province: '  浙江  ',
      todayMinutes: MAX_DAY_MINUTES + 500,
    });
    expect(safe.todayMinutes).toBe(MAX_DAY_MINUTES);
    expect(safe.province).toBe('浙江');
  });

  it('省份截断后仍不超过最大载荷', () => {
    const encoded = encodeCareer(makeCareer({ province: '浙'.repeat(40) }));
    expect(encoded.length).toBeLessThanOrEqual(CAREER_MAX_BYTES);
  });

  it('没有入职日期视为未上报', () => {
    expect(hasCareerReport(undefined)).toBe(false);
    expect(hasCareerReport({ ...EMPTY_CAREER })).toBe(false);
    expect(hasCareerReport(makeCareer())).toBe(true);
  });
});
