import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { ApiError, DEFAULT_MODEL, generateReply } from '../server/gemini.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (existsSync(path.join(root, '.env.local'))) process.loadEnvFile(path.join(root, '.env.local'));
try {
  const reply = await generateReply({ requestId: randomUUID(), messages: [{ role: 'user', text: 'Xin chào, hãy trả lời ngắn trong một câu giới thiệu RecycleBot.' }] }, { apiKey: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL || DEFAULT_MODEL });
  console.log(`GEMINI_LIVE_CHECK_SUCCESS · ${reply.model}`);
  console.log(reply.text);
} catch (error) {
  console.error(error instanceof ApiError ? `${error.code}: ${error.message}` : 'Không kiểm tra được kết nối Gemini.');
  process.exitCode = 1;
}
