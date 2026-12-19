/**
 * Local-mode persistence and credentials.
 *
 * When Supabase is not configured the app runs in "local mode": data lives in
 * this browser only. Passwords are never stored in clear — only a per-account
 * random salt and a PBKDF2-SHA256 hash. This is real authentication for a
 * single-browser workspace, clearly labelled as local in the UI.
 */

const PREFIX = 'qrm.v1.';

export interface StoredAccount {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  role: 'user';
  status: 'active' | 'suspended';
  locale: 'en' | 'ar';
  salt: string;
  passwordHash: string;
  createdAt: string;
  lastActiveAt: string | null;
}

export function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function readLocal<T>(key: string, fallback: T): T {
  if (!isBrowser()) return fallback;
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeLocal<T>(key: string, value: T): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* quota or private mode — ignore */
  }
}

export function removeLocal(key: string): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(PREFIX + key);
  } catch {
    /* ignore */
  }
}

/* --------------------------------- Crypto -------------------------------- */

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function randomHex(bytes = 16): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

const PBKDF2_ITERATIONS = 120_000;

export async function hashPassword(password: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      // Uint8Array<ArrayBuffer> is required by strict DOM typings
      salt: fromHex(saltHex) as unknown as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return toHex(bits);
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/* ------------------------------ Local accounts ---------------------------- */

export function listAccounts(): StoredAccount[] {
  return readLocal<StoredAccount[]>('accounts', []);
}

export function saveAccounts(accounts: StoredAccount[]): void {
  writeLocal('accounts', accounts);
}

export function findAccountByEmail(email: string): StoredAccount | undefined {
  const normalized = email.trim().toLowerCase();
  return listAccounts().find((a) => a.email.toLowerCase() === normalized);
}

export function getSessionUserId(): string | null {
  return readLocal<string | null>('session', null);
}

export function setSessionUserId(id: string | null): void {
  if (id === null) removeLocal('session');
  else writeLocal('session', id);
}

export async function createLocalAccount(input: {
  email: string;
  password: string;
  fullName: string;
  locale?: 'en' | 'ar';
}): Promise<StoredAccount> {
  const salt = randomHex(16);
  const passwordHash = await hashPassword(input.password, salt);
  const account: StoredAccount = {
    id: `local-${crypto.randomUUID()}`,
    email: input.email.trim().toLowerCase(),
    fullName: input.fullName.trim(),
    avatarUrl: null,
    role: 'user',
    status: 'active',
    locale: input.locale ?? 'en',
    salt,
    passwordHash,
    createdAt: new Date().toISOString(),
    lastActiveAt: new Date().toISOString(),
  };
  const accounts = listAccounts();
  accounts.push(account);
  saveAccounts(accounts);
  return account;
}

export async function verifyLocalPassword(account: StoredAccount, password: string): Promise<boolean> {
  const hash = await hashPassword(password, account.salt);
  return timingSafeEqualHex(hash, account.passwordHash);
}

export function updateLocalAccount(id: string, patch: Partial<StoredAccount>): StoredAccount | null {
  const accounts = listAccounts();
  const index = accounts.findIndex((a) => a.id === id);
  if (index === -1) return null;
  const updated = { ...accounts[index]!, ...patch, id: accounts[index]!.id };
  accounts[index] = updated;
  saveAccounts(accounts);
  return updated;
}

export function removeLocalAccount(id: string): void {
  saveAccounts(listAccounts().filter((a) => a.id !== id));
  if (getSessionUserId() === id) setSessionUserId(null);
}

/* ------------------------------ Scan history ------------------------------ */

export interface LocalScanEntry {
  id: string;
  payload: string;
  kind: string;
  scannedAt: string;
}

export function readScanHistory(): LocalScanEntry[] {
  return readLocal<LocalScanEntry[]>('scanHistory', []);
}

export function writeScanHistory(entries: LocalScanEntry[]): void {
  writeLocal('scanHistory', entries.slice(0, 100));
}

export function clearScanHistory(): void {
  removeLocal('scanHistory');
}
