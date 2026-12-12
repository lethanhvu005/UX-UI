const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const children = new Set();
let stopping = false;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill('SIGTERM');
  process.exitCode = code;
}

function launch(args, options = {}) {
  const child = spawn(process.execPath, args, { cwd: root, stdio: 'inherit', env: process.env, ...options });
  children.add(child);
  child.on('error', () => { console.error('Không khởi động được tiến trình. Kiểm tra npm ci và phiên bản Node.js.'); stop(1); });
  child.on('exit', code => { children.delete(child); if (!stopping) stop(code ?? 1); });
  return child;
}

async function main() {
  if (!process.loadEnvFile || !globalThis.fetch) throw new Error('Cần Node.js 22 LTS từ 22.13 hoặc Node.js 24 LTS từ 24.3.');
  const envFile = path.join(root, '.env.local');
  if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
  const port = Number(process.env.API_PORT || 8787);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('API_PORT cần nằm trong khoảng 1–65535.');
  process.env.EXPO_PUBLIC_API_PORT = String(port);
  if (process.env.HTTPS_PROXY || process.env.HTTP_PROXY) process.env.NODE_USE_ENV_PROXY ??= '1';
  if (!process.env.EXPO_PUBLIC_API_URL) {
    let existing = null;
    try { existing = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(600) }); } catch {}
    if (existing) throw new Error(`Cổng API ${port} đang được dùng. Dừng terminal npm start / npm run api cũ rồi chạy lại.`);
    const api = launch([path.join(root, 'server/index.mjs')]);
    let ready = false;
    for (let i = 0; i < 50 && !stopping; i++) {
      if (api.exitCode !== null) break;
      try {
        const response = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(500) });
        const health = await response.json();
        if (health.service === 'greensteps-gemini') { ready = true; break; }
      } catch {}
      await delay(100);
    }
    if (!ready) throw new Error(`Không khởi động được API GreenSteps. Kiểm tra thông báo phía trên và cổng ${port}.`);
  } else {
    console.log('Tài khoản, tin nhắn, nhận diện và RecycleBot dùng máy chủ trong EXPO_PUBLIC_API_URL.');
  }
  if (process.argv.includes('--tunnel') && !process.env.EXPO_PUBLIC_API_URL) {
    console.log('Metro tunnel chỉ chuyển tiếp app. Để dùng tài khoản, tin nhắn và nhận diện qua tunnel, đặt EXPO_PUBLIC_API_URL tới cùng máy chủ HTTPS hoặc dùng cùng Wi-Fi với npm run start:lan.');
  }
  const cli = path.join(path.dirname(require.resolve('expo/package.json')), 'bin', 'cli');
  const args = process.argv.slice(2);
  launch([cli, 'start', ...(args.includes('--web') || args.includes('--dev-client') || args.includes('--go') ? [] : ['--go']), ...args]);
}

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => stop(0));
main().catch(error => { console.error(error.message); stop(1); });
