import { APPEARANCE_BYTES } from './constants';
import {
  AURA_IDS,
  EYEWEAR_IDS,
  HAIR_IDS,
  HEADWEAR_IDS,
  NECKWEAR_IDS,
  SPECIES_LIMITS,
  catalogIndexOf,
  catalogValue,
  type AuraId,
} from './catalog';
import { APPEARANCE_COLOR_KEYS, DEFAULT_APPEARANCE, type CharacterAppearance, type Species } from './types';

/**
 * 32 字节定长外观：
 * [0] species | [1..22] 11×u16 RGB565 | [23..26] parts | [27..30] 配件索引 | [31] aura 发光特效索引
 */
const COLORS_OFFSET = 1;
const PARTS_OFFSET = COLORS_OFFSET + APPEARANCE_COLOR_KEYS.length * 2;
const COSMETICS_OFFSET = PARTS_OFFSET + 4;
const AURA_OFFSET = COSMETICS_OFFSET + 4;

export function clampColor(hex: number): number {
  if (!Number.isFinite(hex)) return 0;
  const value = Math.floor(hex);
  if (value < 0) return 0;
  if (value > 0xffffff) return 0xffffff;
  return value;
}

export function hexToRgb565(hex: number): number {
  const c = clampColor(hex);
  const r = (c >> 16) & 0xff;
  const g = (c >> 8) & 0xff;
  const b = c & 0xff;
  return ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
}

export function rgb565ToHex(value: number): number {
  const v = value & 0xffff;
  const r = (v >> 11) & 0x1f;
  const g = (v >> 5) & 0x3f;
  const b = v & 0x1f;
  const r8 = (r << 3) | (r >> 2);
  const g8 = (g << 2) | (g >> 4);
  const b8 = (b << 3) | (b >> 2);
  return (r8 << 16) | (g8 << 8) | b8;
}

/** 把任意颜色规范化为 565 可表达值，保证本地预览与远处玩家看到的完全一致 */
export function normalizeColor(hex: number): number {
  return rgb565ToHex(hexToRgb565(hex));
}

function clampIndex(value: number, length: number): number {
  if (!Number.isFinite(value)) return 0;
  const idx = Math.floor(value);
  if (idx < 0) return 0;
  return idx >= length ? length - 1 : idx;
}

function pickCosmetic(catalog: readonly string[], value: string | undefined): string {
  return catalogValue(catalog, catalogIndexOf(catalog, value));
}

/**
 * 服务端与捏人端共用的合法性钳制。
 * 客户端可能被篡改，任何进入世界的对象都必须先过这里。
 */
export function sanitizeAppearance(input: Partial<CharacterAppearance> | null | undefined): CharacterAppearance {
  const species: Species = input?.species === 'horse' ? 'horse' : 'cow';
  const base = DEFAULT_APPEARANCE[species];
  const limits = SPECIES_LIMITS[species];
  const inputColors = input?.colors;
  const parts = input?.parts;
  const cosmetics = input?.cosmetics;
  const extraRaw = species === 'cow' ? parts?.hornId : parts?.maneId;
  const extraId = clampIndex(extraRaw ?? (species === 'cow' ? base.parts.hornId ?? 1 : base.parts.maneId ?? 1), limits.extras);

  const colors = {} as CharacterAppearance['colors'];
  for (const key of APPEARANCE_COLOR_KEYS) {
    colors[key] = normalizeColor(inputColors?.[key] ?? base.colors[key]);
  }

  const auraRaw = input?.aura;
  const aura = (typeof auraRaw === 'string' && (AURA_IDS as readonly string[]).includes(auraRaw)
    ? auraRaw
    : base.aura ?? 'none') as AuraId;

  const appearance: CharacterAppearance = {
    species,
    colors,
    parts: {
      patternId: clampIndex(parts?.patternId ?? base.parts.patternId, limits.patterns),
      snoutId: clampIndex(parts?.snoutId ?? base.parts.snoutId, limits.snouts),
      tailId: clampIndex(parts?.tailId ?? base.parts.tailId, limits.tails),
    },
    cosmetics: {
      headwear: pickCosmetic(HEADWEAR_IDS, cosmetics?.headwear ?? base.cosmetics.headwear),
      eyewear: pickCosmetic(EYEWEAR_IDS, cosmetics?.eyewear ?? base.cosmetics.eyewear),
      neckwear: pickCosmetic(NECKWEAR_IDS, cosmetics?.neckwear ?? base.cosmetics.neckwear),
      hairstyle: pickCosmetic(HAIR_IDS, cosmetics?.hairstyle ?? base.cosmetics.hairstyle),
    },
    aura,
  };

  if (species === 'cow') {
    appearance.parts.hornId = extraId;
  } else {
    appearance.parts.maneId = extraId;
  }
  return appearance;
}

export function encodeAppearance(appearance: CharacterAppearance): Uint8Array {
  const a = sanitizeAppearance(appearance);
  const out = new Uint8Array(APPEARANCE_BYTES);
  const view = new DataView(out.buffer);
  out[0] = a.species === 'horse' ? 1 : 0;
  for (let i = 0; i < APPEARANCE_COLOR_KEYS.length; i += 1) {
    const key = APPEARANCE_COLOR_KEYS[i]!;
    view.setUint16(COLORS_OFFSET + i * 2, hexToRgb565(a.colors[key]), true);
  }
  const extraId = a.species === 'cow' ? a.parts.hornId ?? 0 : a.parts.maneId ?? 0;
  out[PARTS_OFFSET] = a.parts.patternId;
  out[PARTS_OFFSET + 1] = a.parts.snoutId;
  out[PARTS_OFFSET + 2] = extraId;
  out[PARTS_OFFSET + 3] = a.parts.tailId;
  out[COSMETICS_OFFSET] = catalogIndexOf(HEADWEAR_IDS, a.cosmetics.headwear);
  out[COSMETICS_OFFSET + 1] = catalogIndexOf(EYEWEAR_IDS, a.cosmetics.eyewear);
  out[COSMETICS_OFFSET + 2] = catalogIndexOf(NECKWEAR_IDS, a.cosmetics.neckwear);
  out[COSMETICS_OFFSET + 3] = catalogIndexOf(HAIR_IDS, a.cosmetics.hairstyle);
  out[AURA_OFFSET] = catalogIndexOf(AURA_IDS, a.aura);
  return out;
}

export function decodeAppearance(bytes: Uint8Array, offset = 0): CharacterAppearance {
  if (bytes.byteLength - offset < APPEARANCE_BYTES) {
    throw new Error(`appearance needs ${APPEARANCE_BYTES} bytes, got ${bytes.byteLength - offset}`);
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset + offset, APPEARANCE_BYTES);
  const species: Species = bytes[offset] === 1 ? 'horse' : 'cow';

  const colors = {} as CharacterAppearance['colors'];
  for (let i = 0; i < APPEARANCE_COLOR_KEYS.length; i += 1) {
    colors[APPEARANCE_COLOR_KEYS[i]!] = rgb565ToHex(view.getUint16(COLORS_OFFSET + i * 2, true));
  }

  const parts = {
    patternId: bytes[offset + PARTS_OFFSET]!,
    snoutId: bytes[offset + PARTS_OFFSET + 1]!,
    tailId: bytes[offset + PARTS_OFFSET + 3]!,
  } as CharacterAppearance['parts'];
  const extraId = bytes[offset + PARTS_OFFSET + 2]!;
  if (species === 'cow') parts.hornId = extraId;
  else parts.maneId = extraId;

  return sanitizeAppearance({
    species,
    colors,
    parts,
    cosmetics: {
      headwear: catalogValue(HEADWEAR_IDS, bytes[offset + COSMETICS_OFFSET]!),
      eyewear: catalogValue(EYEWEAR_IDS, bytes[offset + COSMETICS_OFFSET + 1]!),
      neckwear: catalogValue(NECKWEAR_IDS, bytes[offset + COSMETICS_OFFSET + 2]!),
      hairstyle: catalogValue(HAIR_IDS, bytes[offset + COSMETICS_OFFSET + 3]!),
    },
    aura: catalogValue(AURA_IDS, bytes[offset + AURA_OFFSET]!) as AuraId,
  });
}

