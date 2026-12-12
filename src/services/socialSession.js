import { SocialClientError } from './social.js';

/** Secrets are kept separately from profile state. The native adapter is
 * Keychain/Keystore; web uses storage scoped to this application's origin. */
export function createSocialSessionVault({ read, write, remove, randomId }) {
  return {
    async save(auth) {
      const key = `greensteps.social.${await randomId()}`;
      const value = { token: auth.session.token, accountId: auth.account.id, baseUrl: auth.session.baseUrl, expiresAt: auth.session.expiresAt };
      try { await write(key, JSON.stringify(value)); }
      catch { throw new SocialClientError('STORAGE'); }
      return { key, accountId: value.accountId, baseUrl: value.baseUrl, expiresAt: value.expiresAt };
    },
    async load(binding) {
      if (!/^greensteps\.social\.[a-f0-9]{24,64}$/.test(binding?.key || '')) return null;
      try {
        const raw = await read(binding.key); if (!raw) return null;
        const value = JSON.parse(raw);
        if (value.accountId !== binding.accountId || value.baseUrl !== binding.baseUrl || value.expiresAt !== binding.expiresAt || !/^[A-Za-z0-9_-]{32,256}$/.test(value.token || '') || !Number.isFinite(Date.parse(value.expiresAt)) || Date.parse(value.expiresAt) <= Date.now()) return null;
        return { token: value.token, accountId: value.accountId, baseUrl: value.baseUrl, expiresAt: value.expiresAt };
      } catch { return null; }
    },
    async clear(binding) {
      if (!/^greensteps\.social\.[a-f0-9]{24,64}$/.test(binding?.key || '')) return;
      try { await remove(binding.key); } catch { /* Local logout still drops the only binding. */ }
    },
  };
}
