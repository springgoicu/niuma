/**
 * 魔搭创空间的单端口网关（生产环境替代 nginx）。
 *
 * 平台只放行一个公开端口（7860），而这个项目是「Next 外壳 + 独立权威游戏服」两个进程，
 * 浏览器又必须从同一个 origin 同时拿页面和 WebSocket。这里用一个纯 Node 的
 * 升级代理把两条流量分到各自的回环端口：
 *
 *   GET /ws      -> game-server（WebSocket 升级）
 *   GET /health  -> game-server（探活与准入水位）
 *   其余          -> Next standalone
 *
 * 为什么不用 nginx：alpine 里装 nginx 会带进一整个 c 工具链，且 ws 升级配置、
 * 临时目录、pid 文件在只读容器里都是额外故障面。Node 的 http 模块本来就支持
 * upgrade 事件，这个网关 120 行，出问题时看堆栈就能定位。
 */
import http from 'node:http';
import net from 'node:net';

const LISTEN_PORT = Number(process.env.PORT ?? 7860);
const LISTEN_HOST = process.env.HOSTNAME && process.env.HOSTNAME !== '0.0.0.0'
  ? '0.0.0.0'  // 平台要求对外监听 0.0.0.0
  : '0.0.0.0';
const WEB_HOST = '127.0.0.1';
const WEB_PORT = Number(process.env.WEB_INTERNAL_PORT ?? 3002);
const GAME_HOST = '127.0.0.1';
const GAME_PORT = Number(process.env.GAME_SERVER_PORT ?? 3001);

/** 这两个路径属于游戏服：一个是 WS 升级，一个是探活 JSON */
function pickTarget(urlPath) {
  const path = (urlPath ?? '/').split('?')[0];
  if (path === '/ws' || path === '/health') {
    return { host: GAME_HOST, port: GAME_PORT };
  }
  return { host: WEB_HOST, port: WEB_PORT };
}

const proxy = http.createServer((req, res) => {
  const target = pickTarget(req.url);
  const headers = { ...req.headers, 'x-forwarded-host': req.headers.host ?? '', 'x-forwarded-proto': 'https' };
  // 平台占用 Authorization 头，不透传上游避免与业务冲突
  delete headers.authorization;

  const upstream = http.request(
    { hostname: target.host, port: target.port, path: req.url ?? '/', method: req.method, headers },
    (upRes) => {
      res.writeHead(upRes.statusCode ?? 502, upRes.headers);
      upRes.pipe(res);
    },
  );
  upstream.on('error', (err) => {
    console.error('[gateway] upstream error', target, err.message);
    if (!res.headersSent) {
      res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8', 'retry-after': 1 });
    }
    res.end('Service starting, please refresh in a moment.');
  });
  req.pipe(upstream);
});

proxy.on('upgrade', (req, clientSocket, head) => {
  const target = pickTarget(req.url);
  const upstreamSocket = net.connect(target.port, target.host, () => {
    // 手工重放握手头：Node 的 http.request 不支持 upgrade 透传
    const lines = [`${req.method} ${req.url ?? '/'} HTTP/${req.httpVersion}`];
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      lines.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}`);
    }
    upstreamSocket.write(`${lines.join('\r\n')}\r\n\r\n`);
    if (head.length > 0) upstreamSocket.write(head);
    upstreamSocket.pipe(clientSocket);
    clientSocket.pipe(upstreamSocket);
  });
  upstreamSocket.on('error', () => clientSocket.destroy());
  clientSocket.on('error', () => upstreamSocket.destroy());
});

proxy.listen(LISTEN_PORT, LISTEN_HOST, () => {
  console.log(`[gateway] listening on ${LISTEN_HOST}:${LISTEN_PORT} (web:${WEB_PORT}, game:${GAME_PORT})`);
});
