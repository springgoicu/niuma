import { describe, expect, it } from 'vitest';
import { REGION_POPULATION_BYTES } from '../constants';
import {
  ByteWriter,
  decodeRegionPopulation,
  encodeRegionPopulation,
  encodeRegionPopulationInto,
} from '../protocol';
import { OpCode } from '../types';

describe('区域在场人数 · 共享契约', () => {
  it('定长 7 字节，opcode 取 0x7a', () => {
    expect(REGION_POPULATION_BYTES).toBe(7);
    expect(OpCode.S2C_REGION_POPULATION).toBe(0x7a);
    const packet = encodeRegionPopulation({ corporate: 12, service: 3, plaza: 40 });
    expect(packet.byteLength).toBe(REGION_POPULATION_BYTES);
    expect(packet[0]).toBe(OpCode.S2C_REGION_POPULATION);
  });

  it('小端 u16 三连编码往返', () => {
    const source = { corporate: 1, service: 258, plaza: 65535 };
    const packet = encodeRegionPopulation(source);
    // 1 → 01 00；258 → 02 01；65535 → ff ff
    expect(Array.from(packet.subarray(1))).toEqual([1, 0, 2, 1, 255, 255]);
    expect(decodeRegionPopulation(packet)).toEqual(source);
  });

  it('可以写进共享的 writer 且不动其它段', () => {
    const writer = new ByteWriter(16);
    writer.u8(0xee);
    encodeRegionPopulationInto(writer, { corporate: 5, service: 6, plaza: 7 });
    const out = writer.finish();
    expect(out.byteLength).toBe(8);
    expect(out[0]).toBe(0xee);
    expect(decodeRegionPopulation(out.subarray(1))).toEqual({ corporate: 5, service: 6, plaza: 7 });
  });

  it('短包、超长包与错 opcode 一律返回 undefined', () => {
    expect(decodeRegionPopulation(Uint8Array.of(OpCode.S2C_REGION_POPULATION))).toBeUndefined();
    expect(
      decodeRegionPopulation(
        Uint8Array.of(OpCode.S2C_REGION_POPULATION, 1, 0, 2, 0, 3, 0, 0),
      ),
    ).toBeUndefined();
    expect(
      decodeRegionPopulation(Uint8Array.of(OpCode.S2C_MUSIC, 1, 0, 2, 0, 3, 0)),
    ).toBeUndefined();
  });

  it('全零是合法快照（园区暂时没人）', () => {
    const packet = encodeRegionPopulation({ corporate: 0, service: 0, plaza: 0 });
    expect(decodeRegionPopulation(packet)).toEqual({ corporate: 0, service: 0, plaza: 0 });
  });
});
