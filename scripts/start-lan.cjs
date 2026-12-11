const { existsSync } = require('node:fs');
const { networkInterfaces } = require('node:os');
const { spawn } = require('node:child_process');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const envFile = path.join(root, '.env.local');
if (existsSync(envFile) && process.loadEnvFile) process.loadEnvFile(envFile);
let interfaces = [];
try { interfaces = Object.values(networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal); }
catch { console.warn('Không đọc được danh sách mạng. Expo sẽ tự chọn kết nối.'); }
const addresses = [...new Set(interfaces.map(a => a.address))];
const host = process.env.REACT_NATIVE_PACKAGER_HOSTNAME;
if (host && host !== 'YOUR_COMPUTER_WIFI_IPV4' && addresses.length && !addresses.includes(host)) {
  console.error('IP trong .env.local không thuộc máy tính hiện tại. Xóa dòng IP để Expo tự chọn hoặc thay bằng:', addresses.join(', '));
  process.exit(1);
}
if (host === 'YOUR_COMPUTER_WIFI_IPV4') delete process.env.REACT_NATIVE_PACKAGER_HOSTNAME;
console.log('IPv4 khả dụng:', addresses.join(', ') || 'Chưa có mạng LAN. Có thể dùng npm run start:tunnel.');
if (process.argv.includes('--check')) process.exit(0);
const child = spawn(process.execPath, [path.join(root, 'scripts/start-dev.cjs'), '--lan', ...process.argv.slice(2)], { cwd: root, stdio: 'inherit', env: process.env });
child.on('error', error => { console.error(error.message); process.exitCode = 1; });
child.on('exit', code => { process.exitCode = code ?? 1; });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill('SIGTERM'));
