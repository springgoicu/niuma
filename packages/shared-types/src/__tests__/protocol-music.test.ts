import { describe, expect, it } from 'vitest';
import {
  DEFAULT_APPEARANCE,
  MAX_MUSIC_DISPLAY_UNITS,
  buildSpawnBody,
  decodeMusicBroadcast,
  decodeSetMusic,
  decodeSpawn,
  displayWidth,
  encodeMusicBroadcast,
  encodeSetMusic,
  encodeSpawn,
  truncateMusic,
} from '../index';

const baseSpawn = {
  id: 12,
  x: 512,
  y: 384,
  state: 2,
  name: '听歌牛马',
  appearance: DEFAULT_APPEARANCE.cow,
};

describe('正在听 · 歌名钳制', () => {
  it('没超预算的歌名原样返回，不白挂省略号', () => {
    expect(truncateMusic('晴天')).toBe('晴天');
    expect(truncateMusic('  Hotel  ')).toBe('Hotel');
    // 12 个半角刚好放满
    expect(truncateMusic('abcdefghijkl')).toBe('abcdefghijkl');
  });

  it('超宽时截断并补省略号，结果宽度不超过预算', () => {
    const long = '反方向的钟还有一些很长的副标题';
    const cut = truncateMusic(long);
    expect(cut.endsWith('…')).toBe(true);
    expect(displayWidth(cut)).toBeLessThanOrEqual(MAX_MUSIC_DISPLAY_UNITS);
  });

  it('空输入与纯空白都表示「没在听」', () => {
    expect(truncateMusic('')).toBe('');
    expect(truncateMusic('   ')).toBe('');
    expect(truncateMusic(undefined)).toBe('');
    expect(truncateMusic(null)).toBe('');
  });

  it('控制字符被替换、空白被折叠', () => {
    expect(truncateMusic('晴\u0000天\n夜曲')).toBe('晴 天 夜曲');
  });
});

describe('正在听 · 上下行包', () => {
  it('上行包往返无损，空串表示停止', () => {
    expect(decodeSetMusic(encodeSetMusic('晴天'))).toBe('晴天');
    expect(decodeSetMusic(encodeSetMusic(''))).toBe('');
  });

  it('上行包长度字段被伪造时按「停止」处理，不越过缓冲', () => {
    const packet = encodeSetMusic('夜曲');
    packet[1] = 0xff;
    packet[2] = 0xff;
    expect(decodeSetMusic(packet)).toBe('');
  });

  it('广播包往返无损', () => {
    const decoded = decodeMusicBroadcast(encodeMusicBroadcast(9, '夜的第七章'));
    expect(decoded.entityId).toBe(9);
    expect(decoded.music).toBe('夜的第七章');
  });
});

describe('正在听 · 入场包尾段', () => {
  it('带状态与歌名时两段都读得回来', () => {
    const decoded = decodeSpawn(
      encodeSpawn({ ...baseSpawn, status: '摸鱼中', music: '晴天', onlineSec: 30 }),
    );
    expect(decoded.status).toBe('摸鱼中');
    expect(decoded.music).toBe('晴天');
    expect(decoded.onlineSec).toBe(30);
  });

  it('没有状态只有歌名时，0xf3 不会被误读成状态长度', () => {
    const decoded = decodeSpawn(encodeSpawn({ ...baseSpawn, music: '晴天' }));
    expect(decoded.status).toBe('');
    expect(decoded.music).toBe('晴天');
  });

  it('没在听歌时整段不写，包体与旧版一致', () => {
    const plain = encodeSpawn(baseSpawn);
    const empty = encodeSpawn({ ...baseSpawn, music: '' });
    expect(empty.byteLength).toBe(plain.byteLength);
    expect(decodeSpawn(plain).music).toBeUndefined();
  });

  it('歌名段与后续扩展段不互相干扰', () => {
    const decoded = decodeSpawn(
      encodeSpawn({
        ...baseSpawn,
        status: '巡场中',
        music: '夜的第七章',
        onlineSec: 88,
        role: 1,
        vip: true,
      }),
    );
    expect(decoded.status).toBe('巡场中');
    expect(decoded.music).toBe('夜的第七章');
    expect(decoded.onlineSec).toBe(88);
    expect(decoded.role).toBe(1);
    expect(decoded.vip).toBe(true);
  });

  it('只有真的在听歌才写入歌名段：魔数 1 + 长度 1 + utf8', () => {
    const without = buildSpawnBody('听歌牛马', DEFAULT_APPEARANCE.cow, '');
    const withMusic = buildSpawnBody('听歌牛马', DEFAULT_APPEARANCE.cow, '', '晴天');
    const bytes = new TextEncoder().encode('晴天').length;
    expect(withMusic.byteLength - without.byteLength).toBe(2 + bytes);
  });
});
