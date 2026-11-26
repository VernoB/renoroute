import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  createChunkedStorage,
  createWebStorage,
  supabaseAuthOptions,
  type KeyValueStore,
} from './session-storage.ts';

function memoryStore(): KeyValueStore {
  const values = new Map<string, string>();
  return {
    async getItem(key) {
      return values.get(key) ?? null;
    },
    async setItem(key, value) {
      values.set(key, value);
    },
    async removeItem(key) {
      values.delete(key);
    },
  };
}

test('web storage round-trips through localStorage', async () => {
  const values = new Map<string, string>();
  (
    globalThis as {
      localStorage?: {
        getItem: (key: string) => string | null;
        setItem: (key: string, value: string) => void;
        removeItem: (key: string) => void;
      };
    }
  ).localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
    removeItem: (key) => {
      values.delete(key);
    },
  };
  const storage = createWebStorage();
  await storage.setItem('sb-auth-token', 'token-1');
  assert.equal(await storage.getItem('sb-auth-token'), 'token-1');
  await storage.removeItem('sb-auth-token');
  assert.equal(await storage.getItem('sb-auth-token'), null);
});

test('a session larger than one SecureStore slot round-trips', async () => {
  const storage = createChunkedStorage(memoryStore());
  const session = `header.${'a'.repeat(5000)}.signature`;
  await storage.setItem('session', session);
  assert.equal(await storage.getItem('session'), session);
  await storage.removeItem('session');
  assert.equal(await storage.getItem('session'), null);
});

test('the Supabase client persists and refreshes the session', () => {
  assert.equal(supabaseAuthOptions.persistSession, true);
  assert.equal(supabaseAuthOptions.autoRefreshToken, true);
  assert.equal(supabaseAuthOptions.detectSessionInUrl, false);
});
