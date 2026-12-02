import { describe, expect, it } from 'vitest';
import {
  APPEARANCE_BYTES,
  DEFAULT_APPEARANCE,
  VIP_SWATCHES,
  decodeAppearance,
  decodeSpawn,
  decodeWelcome,
  deriveUserId,
  encodeAppearance,
  encodeSpawn,
  encodeWelcome,
  isUserId,
  isVipAura,
  isVipColor,
  isVipCosmetic,
  normalizeColor,
  normalizeUserId,
  sanitizeAppearanceForVip,
} from '../index';

describe('唯一用户 ID 派生与归一化', () => {
  it('由 16 位 hex deviceId 稳定派生出 NM-XXXXXXXX，且不同设备互相区分', () => {
    const uidA1 = deriveUserId('0123456789abcdef');
    const uidA2 = deriveUserId('0123456789abcdef');
    const uidB = deriveUserId('fedcba9876543210');

    expect(uidA1).toBe(uidA2);
    expect(uidA1).not.toBe(uidB);
    expect(uidA1).toMatch(/^NM-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/);
    expect(isUserId(uidA1)).toBe(true);
    expect(isUserId('nm-23456789')).toBe(false);
    expect(deriveUserId('not-hex')).toBe('');
  });

  it('normalizeUserId 兼容大小写、去前缀 8 位码及 16 位 hex deviceId', () => {
    const dev = '0011223344556677';
    const uid = deriveUserId(dev);
    const code = uid.slice(3);

    expect(normalizeUserId(`  ${uid.toLowerCase()}  `)).toBe(uid);
    expect(normalizeUserId(code.toLowerCase())).toBe(uid);
    expect(normalizeUserId(dev.toUpperCase())).toBe(uid);
    expect(normalizeUserId('NM-0O1I2345')).toBeNull();
    expect(normalizeUserId('')).toBeNull();
    expect(normalizeUserId(123)).toBeNull();
  });
});

describe('VIP 外观编码、协议扩展与权威剥离', () => {
  it('32 字节外观编解码无损往返 VIP 配饰与第 31 字节 aura', () => {
    const base = DEFAULT_APPEARANCE.cow;
    const styled = {
      ...base,
      cosmetics: {
        headwear: 'vip_halo',
        eyewear: 'star_visor',
        neckwear: 'royal_cape',
        hairstyle: 'flame_crest',
      },
      aura: 'founder_gold' as const,
    };

    const bytes = encodeAppearance(styled);
    expect(bytes.byteLength).toBe(APPEARANCE_BYTES);
    expect(APPEARANCE_BYTES).toBe(32);

    const decoded = decodeAppearance(bytes);
    expect(decoded.cosmetics).toEqual(styled.cosmetics);
    expect(decoded.aura).toBe('founder_gold');

    const rainbow = decodeAppearance(encodeAppearance({ ...styled, aura: 'prism_rainbow' }));
    expect(rainbow.aura).toBe('prism_rainbow');

    const none = decodeAppearance(encodeAppearance({ ...base, aura: 'none' }));
    expect(none.aura).toBe('none');
  });

  it('S2C_WELCOME 与 S2C_ENTITY_SPAWN 正确编解码 vip 与 uid 扩展段', () => {
    const welcomeVip = decodeWelcome(
      encodeWelcome({ entityId: 7, tick: 120, x: 300, y: 400, state: 1, sessionSec: 45, vip: true }),
    );
    expect(welcomeVip.vip).toBe(true);
    expect(welcomeVip.sessionSec).toBe(45);

    const welcomeNormal = decodeWelcome(
      encodeWelcome({ entityId: 8, tick: 120, x: 300, y: 400, state: 0 }),
    );
    expect(welcomeNormal.vip).toBeUndefined();

    const uid = deriveUserId('0123456789abcdef');
    const spawnBuf = encodeSpawn({
      id: 9,
      x: 512,
      y: 384,
      state: 2,
      name: '创始牛马',
      appearance: {
        ...DEFAULT_APPEARANCE.horse,
        aura: 'neon_cyber',
      },
      status: '巡场中',
      onlineSec: 88,
      vip: true,
      uid,
    });
    const decodedSpawn = decodeSpawn(spawnBuf);
    expect(decodedSpawn.vip).toBe(true);
    expect(decodedSpawn.uid).toBe(uid);
    expect(decodedSpawn.status).toBe('巡场中');
    expect(decodedSpawn.onlineSec).toBe(88);
    expect(decodedSpawn.appearance.aura).toBe('neon_cyber');
  });

  it('sanitizeAppearanceForVip 对非 VIP 强制剥离 VIP 配饰、光环与高定色板', () => {
    const goldHex = VIP_SWATCHES[0]!.hex;
    const base = DEFAULT_APPEARANCE.cow;
    const vipLook = {
      ...base,
      colors: {
        ...base.colors,
        body: goldHex,
        headwear: VIP_SWATCHES[1]!.hex,
      },
      cosmetics: {
        headwear: 'dragon_crown',
        eyewear: 'phantom_mask',
        neckwear: 'founder_medal',
        hairstyle: 'starlight_twins',
      },
      aura: 'jade_flame' as const,
    };

    const keptForVip = sanitizeAppearanceForVip(vipLook, true);
    expect(keptForVip.aura).toBe('jade_flame');
    expect(keptForVip.cosmetics).toEqual(vipLook.cosmetics);
    expect(keptForVip.colors.body).toBe(normalizeColor(goldHex));

    const stripped = sanitizeAppearanceForVip(vipLook, false);
    expect(isVipAura(stripped.aura)).toBe(false);
    expect(stripped.aura).toBe('none');
    expect(isVipCosmetic('headwear', stripped.cosmetics.headwear)).toBe(false);
    expect(isVipCosmetic('eyewear', stripped.cosmetics.eyewear)).toBe(false);
    expect(isVipCosmetic('neckwear', stripped.cosmetics.neckwear)).toBe(false);
    expect(isVipCosmetic('hairstyle', stripped.cosmetics.hairstyle)).toBe(false);
    expect(stripped.cosmetics).toEqual({
      headwear: 'none',
      eyewear: 'none',
      neckwear: 'none',
      hairstyle: 'none',
    });
    expect(isVipColor(stripped.colors.body)).toBe(false);
    expect(isVipColor(stripped.colors.headwear)).toBe(false);
  });
});
