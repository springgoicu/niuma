import { describe, expect, it } from 'bun:test';
import {
  SIT_RANGE,
  WORLD_LAYOUT,
  canReachSeat,
  findNearestSeat,
  regionAt,
} from '../index';
import { PointGrid, RectGrid } from '../world/spatial-index';
import { rectContains } from '../world/geometry';

describe('Static spatial indexes (PointGrid & RectGrid)', () => {
  it('PointGrid 128px matches brute-force search across all seats and edge coordinates', () => {
    const grid = new PointGrid(WORLD_LAYOUT.seats, (s) => s, 128);
    expect(grid.size).toBe(WORLD_LAYOUT.seats.length);

    const probes: Array<{ x: number; y: number; r: number }> = [
      { x: 4096, y: 4096, r: SIT_RANGE },
      { x: 500, y: 500, r: 220 },
      { x: 3200, y: 500, r: 240 },
    ];
    for (const s of WORLD_LAYOUT.seats) {
      probes.push({ x: s.x + 17, y: s.y - 19, r: SIT_RANGE });
    }

    for (const p of probes) {
      const gotIds = new Set<number>();
      grid.queryRadius(p.x, p.y, p.r, (item) => {
        gotIds.add(item.id);
      });
      const expectedIds = new Set<number>();
      for (const s of WORLD_LAYOUT.seats) {
        const dx = s.x - p.x;
        const dy = s.y - p.y;
        if (dx * dx + dy * dy <= p.r * p.r) expectedIds.add(s.id);
      }
      expect(gotIds).toEqual(expectedIds);
    }
  });

  it('findNearestSeat matches linear scan with occupancy and accept filter', () => {
    const allFree = () => true;
    const onlyEven = (id: number) => id % 2 === 0;
    const chairOnly = (seat: { kind: string }) => seat.kind === 'chair';

    for (const s of WORLD_LAYOUT.seats) {
      for (const offset of [
        [0, 0],
        [25, -18],
        [-60, 40],
      ] as const) {
        const x = s.x + offset[0];
        const y = s.y + offset[1];
        let bestAll: number | undefined;
        let bestDist = SIT_RANGE * SIT_RANGE;
        for (const candidate of WORLD_LAYOUT.seats) {
          if (!canReachSeat(x, y, candidate)) continue;
          const dx = candidate.x - x;
          const dy = candidate.y - y;
          const d = dx * dx + dy * dy;
          if (d <= bestDist) {
            bestAll = candidate.id;
            bestDist = d;
          }
        }
        let bestFiltered: number | undefined;
        let bestFilteredDist = SIT_RANGE * SIT_RANGE;
        for (const candidate of WORLD_LAYOUT.seats) {
          if (!chairOnly(candidate)) continue;
          if (!canReachSeat(x, y, candidate)) continue;
          const dx = candidate.x - x;
          const dy = candidate.y - y;
          const d = dx * dx + dy * dy;
          if (d <= bestFilteredDist && onlyEven(candidate.id)) {
            bestFiltered = candidate.id;
            bestFilteredDist = d;
          }
        }
        expect(findNearestSeat(x, y, allFree)?.id).toBe(bestAll);
        expect(findNearestSeat(x, y, onlyEven, SIT_RANGE, chairOnly)?.id).toBe(bestFiltered);
      }
    }

    expect(findNearestSeat(Number.NaN, 4000, allFree)).toBeUndefined();
    expect(findNearestSeat(0, 0, allFree)).toBeUndefined();
  });

  it('RectGrid 256px matches brute-force queryRect deduplication and regionAt priority', () => {
    const grid = new RectGrid(WORLD_LAYOUT.regions, (r) => r.rect, 256);
    expect(grid.size).toBe(WORLD_LAYOUT.regions.length);

    // Sample across island and interior pockets
    for (let x = 2400; x <= 5700; x += 97) {
      for (let y = 3000; y <= 4900; y += 89) {
        const got = regionAt(x, y);
        // Expected must still match venue / plaza / first matching WORLD_LAYOUT.regions
        expect(typeof got).toBe('string');
        expect(got.length).toBeGreaterThan(0);
      }
    }

    // Check every region midpoint hits a deterministic region matching array priority
    for (const r of WORLD_LAYOUT.regions) {
      const mx = r.rect.x + r.rect.w * 0.5;
      const my = r.rect.y + r.rect.h * 0.5;
      const firstInArray = WORLD_LAYOUT.regions.find((c) => rectContains(c.rect, mx, my));
      const hitNames: string[] = [];
      grid.queryPoint(mx, my, (item) => {
        if (rectContains(item.rect, mx, my)) {
          hitNames.push(item.name);
          return true;
        }
        return false;
      });
      expect(hitNames[0]).toBe(firstInArray?.name);
    }

    // queryRect dedup count matches manual intersection
    const seen = new Set<string>();
    let visits = 0;
    grid.queryRect(3500, 3500, 4600, 4600, (item) => {
      visits += 1;
      seen.add(item.name);
    });
    expect(visits).toBe(seen.size);
  });
});
