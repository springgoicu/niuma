import { normalizeColor } from './appearance-codec';
import type { AuraId } from './catalog';
import type { AppearanceColorKey, CharacterAppearance } from './types';
import { APPEARANCE_COLOR_KEYS, DEFAULT_APPEARANCE } from './types';

/** 创始 VIP 专属头饰 */
export const VIP_HEADWEAR_IDS = ['vip_halo', 'founder_laurel', 'dragon_crown'] as const;
/** 创始 VIP 专属眼镜 */
export const VIP_EYEWEAR_IDS = ['star_visor', 'phantom_mask'] as const;
/** 创始 VIP 专属颈饰 */
export const VIP_NECKWEAR_IDS = ['royal_cape', 'founder_medal'] as const;
/** 创始 VIP 专属发型 */
export const VIP_HAIR_IDS = ['flame_crest', 'starlight_twins'] as const;
/** 创始 VIP 专属发光特效 */
export const VIP_AURA_IDS = [
  'founder_gold',
  'neon_cyber',
  'starlight_violet',
  'jade_flame',
  'prism_rainbow',
] as const;

const VIP_HEADWEAR_SET = new Set<string>(VIP_HEADWEAR_IDS);
const VIP_EYEWEAR_SET = new Set<string>(VIP_EYEWEAR_IDS);
const VIP_NECKWEAR_SET = new Set<string>(VIP_NECKWEAR_IDS);
const VIP_HAIR_SET = new Set<string>(VIP_HAIR_IDS);
const VIP_AURA_SET = new Set<string>(VIP_AURA_IDS);

export interface VipColorSwatch {
  readonly id: string;
  readonly name: string;
  readonly hex: number;
}

/**
 * 创始 VIP 专属高定色块（经 RGB565 归一化，确保协议编解码与远端一致；
 * 严格避开纯黑 0x000000 与中性死灰）。
 */
export const VIP_SWATCHES: readonly VipColorSwatch[] = [
  { id: 'imperial_gold', name: '帝王流金', hex: normalizeColor(0xffd700) },
  { id: 'cyber_cyan', name: '赛博电青', hex: normalizeColor(0x00f5ff) },
  { id: 'neon_magenta', name: '霓虹幻粉', hex: normalizeColor(0xff2a85) },
  { id: 'astral_violet', name: '星穹极紫', hex: normalizeColor(0x9d4edd) },
  { id: 'aurora_jade', name: '极光翡绿', hex: normalizeColor(0x00ff9d) },
  { id: 'obsidian_indigo', name: '曜夜深靛', hex: normalizeColor(0x1c2230) },
];

const VIP_COLOR_SET = new Set<number>(VIP_SWATCHES.map((item) => item.hex));

export type VipCosmeticSlot = 'headwear' | 'eyewear' | 'neckwear' | 'hairstyle';

export function isVipCosmetic(slot: VipCosmeticSlot, id: string | undefined): boolean {
  if (!id || id === 'none') return false;
  switch (slot) {
    case 'headwear':
      return VIP_HEADWEAR_SET.has(id);
    case 'eyewear':
      return VIP_EYEWEAR_SET.has(id);
    case 'neckwear':
      return VIP_NECKWEAR_SET.has(id);
    case 'hairstyle':
      return VIP_HAIR_SET.has(id);
  }
}

export function isVipAura(aura: AuraId | string | undefined): boolean {
  return typeof aura === 'string' && aura !== 'none' && VIP_AURA_SET.has(aura);
}

export function isVipColor(hex: number): boolean {
  return VIP_COLOR_SET.has(normalizeColor(hex));
}

/**
 * 非 VIP 调色滑轨如果恰好落到 VIP 专属色码，把最低蓝通道偏移 1 档，
 * 视觉上几乎无感但保证普通玩家绝不会占用专属高定色值。
 */
export function nudgeNonVipColor(hex: number): number {
  const normalized = normalizeColor(hex);
  if (!VIP_COLOR_SET.has(normalized)) return normalized;
  const r = (normalized >> 16) & 0xff;
  const g = (normalized >> 8) & 0xff;
  const b = normalized & 0xff;
  const nudgedB = b >= 0x10 ? b - 8 : b + 8;
  const candidate = normalizeColor((r << 16) | (g << 8) | nudgedB);
  return VIP_COLOR_SET.has(candidate) ? normalizeColor((r << 16) | ((g ^ 0x08) << 8) | b) : candidate;
}

/**
 * 权威 VIP 外观校验与剥离：
 * - 创始 VIP 原样保留（仍经过基础合法性钳制）；
 * - 非 VIP 用户强制移除所有 VIP 专属装扮、发光特效与专属色值。
 */
export function sanitizeAppearanceForVip(
  appearance: CharacterAppearance,
  isVip: boolean,
): CharacterAppearance {
  if (isVip) return appearance;

  const base = DEFAULT_APPEARANCE[appearance.species];
  let changed = false;

  const nextColors = { ...appearance.colors };
  for (const key of APPEARANCE_COLOR_KEYS as readonly AppearanceColorKey[]) {
    const value = nextColors[key];
    if (isVipColor(value)) {
      const fallback = base.colors[key];
      nextColors[key] = isVipColor(fallback) ? nudgeNonVipColor(value) : normalizeColor(fallback);
      changed = true;
    }
  }

  const nextCosmetics = { ...appearance.cosmetics };
  if (isVipCosmetic('headwear', nextCosmetics.headwear)) {
    nextCosmetics.headwear = 'none';
    changed = true;
  }
  if (isVipCosmetic('eyewear', nextCosmetics.eyewear)) {
    nextCosmetics.eyewear = 'none';
    changed = true;
  }
  if (isVipCosmetic('neckwear', nextCosmetics.neckwear)) {
    nextCosmetics.neckwear = 'none';
    changed = true;
  }
  if (isVipCosmetic('hairstyle', nextCosmetics.hairstyle)) {
    nextCosmetics.hairstyle = 'none';
    changed = true;
  }

  const nextAura: AuraId = isVipAura(appearance.aura) ? 'none' : (appearance.aura ?? 'none');
  if (nextAura !== (appearance.aura ?? 'none')) {
    changed = true;
  }

  if (!changed) return appearance;

  return {
    ...appearance,
    colors: nextColors,
    cosmetics: nextCosmetics,
    aura: nextAura,
  };
}
