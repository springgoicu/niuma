/**
 * 匿名设备号与公开唯一用户 ID（创始 VIP 标识）。
 *
 * 服务端不保存账号，而匿名档案与创始 VIP 需要跨会话稳定标识：
 * - 客户端在 localStorage 里生成 8 字节随机私密凭据 `deviceId`（16 位小写 hex）；
 * - 公开唯一用户 ID `NM-XXXXXXXX` 由 `deriveUserId(deviceId)` 通过 SHA-256 单向派生，
 *   全端可展示、可放进服务端配置文件、可复制给管理员，且旁观者看到 ID 也无法反推 `deviceId`。
 */

export const DEVICE_ID_BYTES = 8;

const DEVICE_ID_PATTERN = /^[0-9a-f]{16}$/;

/** 无歧义大写 Base32 字符表（去掉 0/O/1/I，避免人工抄写混淆） */
export const USER_ID_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const USER_ID_PREFIX = 'NM-';
export const USER_ID_CODE_LEN = 8;
const USER_ID_SALT = 'niuma:uid:v1:';
const USER_ID_PATTERN = /^NM-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/;
const USER_ID_CODE_PATTERN = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/;

const textEncoder = new TextEncoder();

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

/** 纯 TS SHA-256，不依赖 node:crypto / WebCrypto，保证前后端与 Worker 完全同构 */
function sha256Bytes(input: string): Uint8Array {
  const src = textEncoder.encode(input);
  const bitLen = src.length * 8;
  const paddedLen = Math.ceil((src.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(src);
  padded[src.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x1_0000_0000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15]!, 7) ^ rotr(w[i - 15]!, 18) ^ (w[i - 15]! >>> 3);
      const s1 = rotr(w[i - 2]!, 17) ^ rotr(w[i - 2]!, 19) ^ (w[i - 2]! >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i]! + w[i]!) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  outView.setUint32(20, h5, false);
  outView.setUint32(24, h6, false);
  outView.setUint32(28, h7, false);
  return out;
}

export function isDeviceId(value: unknown): value is string {
  return typeof value === 'string' && DEVICE_ID_PATTERN.test(value);
}

/** hex → 8 字节；长度或字符不合法时返回 undefined（调用方跳过整段） */
export function deviceIdToBytes(id: string | undefined): Uint8Array | undefined {
  if (!id || !isDeviceId(id)) return undefined;
  const bytes = new Uint8Array(DEVICE_ID_BYTES);
  for (let i = 0; i < DEVICE_ID_BYTES; i += 1) {
    bytes[i] = Number.parseInt(id.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

/** 8 字节 → 小写 hex；长度不对返回 undefined */
export function bytesToDeviceId(bytes: Uint8Array): string | undefined {
  if (bytes.length !== DEVICE_ID_BYTES) return undefined;
  let out = '';
  for (let i = 0; i < DEVICE_ID_BYTES; i += 1) {
    out += bytes[i]!.toString(16).padStart(2, '0');
  }
  return out;
}

/**
 * 由设备号单向派生公开唯一用户 ID（`NM-XXXXXXXX`）。
 * 取 SHA-256 前 5 字节（40 bits）编码为 8 位无歧义大写 Base32 字符。
 */
export function deriveUserId(deviceId: string): string {
  if (!isDeviceId(deviceId)) return '';
  const hash = sha256Bytes(`${USER_ID_SALT}${deviceId}`);
  // 40 bits = 8 * 5 bits
  let value = 0n;
  for (let i = 0; i < 5; i += 1) {
    value = (value << 8n) | BigInt(hash[i]!);
  }
  let code = '';
  for (let i = USER_ID_CODE_LEN - 1; i >= 0; i -= 1) {
    const idx = Number((value >> BigInt(i * 5)) & 31n);
    code += USER_ID_ALPHABET[idx]!;
  }
  return `${USER_ID_PREFIX}${code}`;
}

export function isUserId(value: unknown): value is string {
  return typeof value === 'string' && USER_ID_PATTERN.test(value);
}

/**
 * 归一化配置/输入中的唯一 ID：
 * - 合法 `NM-XXXXXXXX`（忽略大小写和前后空白）→ 规范 `NM-XXXXXXXX`
 * - 不带前缀的 8 位编码 → 自动补 `NM-`
 * - 16 位 hex `deviceId` → 单向派生为 `NM-XXXXXXXX`
 */
export function normalizeUserId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (isDeviceId(lower)) return deriveUserId(lower);
  const upper = trimmed.toUpperCase();
  if (USER_ID_PATTERN.test(upper)) return upper;
  if (USER_ID_CODE_PATTERN.test(upper)) return `${USER_ID_PREFIX}${upper}`;
  return null;
}

/** `NM-XXXXXXXX` 的 8 字节 ASCII 编码（供 SPAWN 尾部段使用） */
export function encodeUidCodeBytes(uid: string | undefined): Uint8Array | undefined {
  if (!isUserId(uid)) return undefined;
  const code = uid.slice(USER_ID_PREFIX.length);
  const out = new Uint8Array(USER_ID_CODE_LEN);
  for (let i = 0; i < USER_ID_CODE_LEN; i += 1) {
    out[i] = code.charCodeAt(i);
  }
  return out;
}

/** 从 8 字节 ASCII 还原 `NM-XXXXXXXX` */
export function decodeUidCodeBytes(bytes: Uint8Array): string | undefined {
  if (bytes.length !== USER_ID_CODE_LEN) return undefined;
  let code = '';
  for (let i = 0; i < USER_ID_CODE_LEN; i += 1) {
    code += String.fromCharCode(bytes[i]!);
  }
  const uid = `${USER_ID_PREFIX}${code}`;
  return isUserId(uid) ? uid : undefined;
}

