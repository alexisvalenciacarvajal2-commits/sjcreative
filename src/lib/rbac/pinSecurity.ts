import { WorkstationProfile } from '../../types';

export interface StationPinHashRecord {
  salt: string;
  hash: string;
  updatedAt?: string;
}

export type StationPinHashMap = Record<WorkstationProfile, StationPinHashRecord>;

const STATION_PIN_HASHES_STORAGE_KEY = 'sj_rbac_station_pin_hashes_v2';
const LEGACY_PLAINTEXT_PINS_KEY = 'sj_rbac_station_pins_v1';
const PIN_LOCKOUT_STORAGE_KEY = 'sj_rbac_pin_lockout_v1';

export const MAX_PIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 5 * 60 * 1000; // 5 minutos

/**
 * Hashes SHA-256 con sal por rol (sin PINs en texto plano en el bundle ni en localStorage).
 * Formato de entrada: `${salt}:${role}:${pin}`
 */
export const DEFAULT_STATION_PIN_HASHES: StationPinHashMap = {
  dueno: {
    salt: 'sj26-dueno-9f3a7c1e2b4d8a60',
    hash: '5d7b36b8a004dbd3501492b557553a651e3fdd67d4e733afd92687763377c4c0',
  },
  mostrador: {
    salt: 'sj26-mostrador-4e8b2d6f1a9c3e51',
    hash: 'ba6bd047fc5385ad26fe87314aa48e6122b6da73022cedd271052515acc95be1',
  },
  operador_laser: {
    salt: 'sj26-laser-7c1d5e9a3b8f2d42',
    hash: 'eacb2f7663f4d78fe43fe120c48bf8bdcd6a37334cfde7f0969c8b91a545f1e4',
  },
  auxiliar_carpinteria: {
    salt: 'sj26-auxiliar-2a6f9c4e8d1b7a33',
    hash: 'a8b49dd10698e453c61794e3c868f825d6c3cc6700632c7b7b6d7ec6c0a33a99',
  },
  admin_tecnico: {
    salt: 'sj26-admin-8d4e1b7a5c2f9e04',
    hash: '0bea1b3d7240689dd67fdf9e6050e62f1351b7091a4a455ef4dbd57c43bba078',
  },
};

function getRequiredWebCrypto(): Crypto {
  if (typeof globalThis === 'undefined' || !globalThis.crypto) {
    throw new Error('Web Crypto API no está disponible en este entorno.');
  }
  return globalThis.crypto;
}

export async function sha256Hex(input: string): Promise<string> {
  const webCrypto = getRequiredWebCrypto();
  if (!webCrypto.subtle || typeof webCrypto.subtle.digest !== 'function') {
    throw new Error(
      'Web Crypto API (crypto.subtle) requiere un contexto seguro (HTTPS o localhost) para autenticar el PIN.'
    );
  }
  const data = new TextEncoder().encode(input);
  const digest = await webCrypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generatePinSalt(role: WorkstationProfile): string {
  const webCrypto = getRequiredWebCrypto();
  if (typeof webCrypto.getRandomValues !== 'function') {
    throw new Error(
      'Web Crypto API (crypto.getRandomValues) es obligatoria para generar salts criptográficos.'
    );
  }
  const bytes = new Uint8Array(12);
  webCrypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `sj26-${role}-${hex}`;
}

export async function hashStationPin(
  role: WorkstationProfile,
  pin: string,
  salt: string
): Promise<string> {
  const cleanPin = pin.replace(/\D/g, '').slice(0, 4);
  return sha256Hex(`${salt}:${role}:${cleanPin}`);
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyStationPinHash(
  role: WorkstationProfile,
  pinAttempt: string,
  record: StationPinHashRecord
): Promise<boolean> {
  const cleanPin = (pinAttempt || '').replace(/\D/g, '');
  if (cleanPin.length !== 4 || !record?.salt || !record?.hash) return false;
  const computed = await hashStationPin(role, cleanPin, record.salt);
  return constantTimeEqual(computed, record.hash);
}

function isValidHashRecord(rec: any): rec is StationPinHashRecord {
  return (
    Boolean(rec) &&
    typeof rec === 'object' &&
    typeof rec.salt === 'string' &&
    rec.salt.length >= 8 &&
    typeof rec.hash === 'string' &&
    /^[0-9a-f]{64}$/.test(rec.hash)
  );
}

export function mergeStationPinHashes(
  incoming?: Partial<Record<WorkstationProfile, StationPinHashRecord>> | null
): StationPinHashMap {
  const roles: WorkstationProfile[] = [
    'dueno',
    'mostrador',
    'operador_laser',
    'auxiliar_carpinteria',
    'admin_tecnico',
  ];
  const merged: StationPinHashMap = { ...DEFAULT_STATION_PIN_HASHES };
  if (!incoming || typeof incoming !== 'object') return merged;
  for (const r of roles) {
    if (isValidHashRecord(incoming[r])) {
      merged[r] = {
        salt: incoming[r]!.salt,
        hash: incoming[r]!.hash,
        updatedAt: incoming[r]!.updatedAt,
      };
    }
  }
  return merged;
}

export function loadStationPinHashes(): StationPinHashMap {
  try {
    // Eliminar cualquier residuo heredado de PINs en texto plano
    localStorage.removeItem(LEGACY_PLAINTEXT_PINS_KEY);
    const raw = localStorage.getItem(STATION_PIN_HASHES_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATION_PIN_HASHES };
    const parsed = JSON.parse(raw) as Partial<Record<WorkstationProfile, StationPinHashRecord>>;
    return mergeStationPinHashes(parsed);
  } catch {
    return { ...DEFAULT_STATION_PIN_HASHES };
  }
}

export function saveStationPinHashes(hashes: StationPinHashMap) {
  try {
    localStorage.removeItem(LEGACY_PLAINTEXT_PINS_KEY);
    localStorage.setItem(STATION_PIN_HASHES_STORAGE_KEY, JSON.stringify(hashes));
  } catch {}
}

// === Bloqueo por fuerza bruta (5 intentos -> 5 minutos) ===

interface RoleLockoutEntry {
  failedAttempts: number;
  lockedUntilMs: number;
}

type LockoutStore = Partial<Record<WorkstationProfile, RoleLockoutEntry>>;

function readLockoutStore(): LockoutStore {
  try {
    const raw = localStorage.getItem(PIN_LOCKOUT_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as LockoutStore;
  } catch {
    return {};
  }
}

function writeLockoutStore(store: LockoutStore) {
  try {
    localStorage.setItem(PIN_LOCKOUT_STORAGE_KEY, JSON.stringify(store));
  } catch {}
}

export function getPinLockoutStatus(role: WorkstationProfile): {
  locked: boolean;
  remainingMs: number;
  failedAttempts: number;
} {
  const store = readLockoutStore();
  const entry = store[role];
  if (!entry) return { locked: false, remainingMs: 0, failedAttempts: 0 };
  const now = Date.now();
  if (entry.lockedUntilMs > now) {
    return {
      locked: true,
      remainingMs: entry.lockedUntilMs - now,
      failedAttempts: entry.failedAttempts,
    };
  }
  if (entry.lockedUntilMs > 0 && entry.lockedUntilMs <= now) {
    // Lockout expired -> reset
    delete store[role];
    writeLockoutStore(store);
    return { locked: false, remainingMs: 0, failedAttempts: 0 };
  }
  return { locked: false, remainingMs: 0, failedAttempts: entry.failedAttempts };
}

export function recordFailedPinAttempt(role: WorkstationProfile): {
  locked: boolean;
  remainingAttempts: number;
  remainingMs: number;
} {
  const store = readLockoutStore();
  const prev = store[role] || { failedAttempts: 0, lockedUntilMs: 0 };
  const now = Date.now();
  if (prev.lockedUntilMs > now) {
    return {
      locked: true,
      remainingAttempts: 0,
      remainingMs: prev.lockedUntilMs - now,
    };
  }
  const nextAttempts = (prev.failedAttempts || 0) + 1;
  if (nextAttempts >= MAX_PIN_ATTEMPTS) {
    const lockedUntilMs = now + LOCKOUT_DURATION_MS;
    store[role] = { failedAttempts: nextAttempts, lockedUntilMs };
    writeLockoutStore(store);
    return {
      locked: true,
      remainingAttempts: 0,
      remainingMs: LOCKOUT_DURATION_MS,
    };
  }
  store[role] = { failedAttempts: nextAttempts, lockedUntilMs: 0 };
  writeLockoutStore(store);
  return {
    locked: false,
    remainingAttempts: MAX_PIN_ATTEMPTS - nextAttempts,
    remainingMs: 0,
  };
}

export function clearPinLockout(role: WorkstationProfile) {
  const store = readLockoutStore();
  if (store[role]) {
    delete store[role];
    writeLockoutStore(store);
  }
}

export function formatLockoutMinutes(remainingMs: number): string {
  const totalSec = Math.max(1, Math.ceil(remainingMs / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  if (min <= 0) return `${sec}s`;
  return `${min}m ${String(sec).padStart(2, '0')}s`;
}
