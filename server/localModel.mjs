import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = path.dirname(fileURLToPath(import.meta.url));
const defaultModel = path.join(directory, 'trained_model', 'model.keras');
const workerFile = path.join(directory, 'trained_model', 'worker.py');

/** Optional local classifier; model binaries stay off GitHub and are loaded
 * only on the gateway machine. A single long-lived worker avoids reloading
 * TensorFlow on every scan. Inputs never leave this worker. */
export function createTrainedWastePredictor({
  modelPath = process.env.GREENSTEPS_TRAINED_MODEL_PATH || defaultModel,
  python = process.env.GREENSTEPS_PYTHON || (process.platform === 'win32' ? 'python' : 'python3'),
} = {}) {
  if (!existsSync(modelPath) || !existsSync(path.join(path.dirname(modelPath), 'labels.json')) || !existsSync(workerFile)) return null;
  let child = null, buffer = '', nextId = 0;
  const jobs = new Map();
  const failed = () => new Error('LOCAL_MODEL_UNAVAILABLE');

  function stop(reason = failed()) {
    const current = child; child = null; buffer = '';
    if (current) { try { current.kill(); } catch {} }
    for (const job of jobs.values()) job.reject(reason);
    jobs.clear();
  }
  function ensureWorker() {
    if (child) return child;
    const proc = spawn(python, ['-u', workerFile], {
      cwd: directory, env: { ...process.env, TF_CPP_MIN_LOG_LEVEL: '3', GREENSTEPS_TRAINED_MODEL_PATH: modelPath },
      stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true,
    });
    child = proc;
    proc.stdout.setEncoding('utf8');
    proc.stdout.on('data', data => {
      if (child !== proc) return;
      buffer += data;
      if (buffer.length > 128 * 1024) { stop(); return; }
      let end;
      while ((end = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, end); buffer = buffer.slice(end + 1);
        let response;
        try { response = JSON.parse(line); } catch { stop(); return; }
        const job = jobs.get(response.id);
        if (!job) continue;
        jobs.delete(response.id);
        if (response.ok && response.result) job.resolve(response.result);
        else job.reject(failed());
      }
    });
    proc.once('error', () => { if (child === proc) stop(); });
    proc.once('exit', () => { if (child === proc) stop(); });
    return proc;
  }
  async function predict(input, { signal, timeoutMs = 12000 } = {}) {
    if (signal?.aborted) throw failed();
    if (input?.image?.mimeType !== 'image/jpeg' || typeof input.image.data !== 'string') throw failed();
    const proc = ensureWorker();
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      let finished = false;
      const cleanup = () => { clearTimeout(timer); signal?.removeEventListener('abort', cancel); };
      const complete = (fn, value) => {
        if (finished) return;
        finished = true; cleanup(); jobs.delete(id); fn(value);
      };
      const timer = setTimeout(() => { complete(reject, failed()); stop(); }, Math.min(Math.max(timeoutMs, 1), 20000));
      const cancel = () => complete(reject, failed());
      signal?.addEventListener('abort', cancel, { once: true });
      jobs.set(id, { resolve: value => complete(resolve, value), reject: value => complete(reject, value) });
      if (signal?.aborted) { cancel(); return; }
      proc.stdin.write(JSON.stringify({ id, image: input.image.data }) + '\n', error => {
        if (error) { complete(reject, failed()); stop(); }
      });
    });
  }
  return { predict, close: () => stop() };
}
