import crypto from 'crypto';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';

export type HybridSignatureSuiteId = 'hyb-v1-hmac256-mldsa65';
export type KemEnvelopeSuiteId = 'mlkem768-hkdf256-aes256gcm-v1';

export interface SealedEnvelope {
  format: KemEnvelopeSuiteId;
  kem: 'ML-KEM-768';
  aead: 'AES-256-GCM';
  kemCiphertext: string;
  iv: string;
  authTag: string;
  ciphertext: string;
}

export interface PqcCryptoService {
  readonly signatureSuite: HybridSignatureSuiteId;
  readonly kemSuite: KemEnvelopeSuiteId;
  signHybridToken: (payload: Record<string, unknown>) => string;
  verifyHybridToken: <T extends Record<string, unknown>>(token?: string | null) => T | null;
  sealEnvelope: <T>(data: T, aadLabel?: string) => SealedEnvelope;
  openEnvelope: <T>(envelope: unknown, aadLabel?: string) => T;
  computeSaltedSha256: (role: string, pin: string, salt: string) => string;
  safeEqualString: (a: string, b: string) => boolean;
}

const HYBRID_TOKEN_PREFIX = 'hyb1';
const HYBRID_TOKEN_CONTEXT = Buffer.from('sj-creative:session-token:hyb1', 'utf-8');
const HKDF_SALT = Buffer.from('sj-creative-pqc-hkdf-salt-v1', 'utf-8');
const MAX_TOKEN_CHARS = 16_384;
const DEFAULT_ENVELOPE_AAD = 'sj-creative:state-envelope:v1';

export const SIGNATURE_SUITE_ID: HybridSignatureSuiteId = 'hyb-v1-hmac256-mldsa65';
export const KEM_ENVELOPE_SUITE_ID: KemEnvelopeSuiteId = 'mlkem768-hkdf256-aes256gcm-v1';

function deriveSubkey(masterKey: Uint8Array, info: string, byteLength: number): Uint8Array {
  const derived = crypto.hkdfSync(
    'sha256',
    masterKey,
    HKDF_SALT,
    Buffer.from(info, 'utf-8'),
    byteLength
  );
  return new Uint8Array(derived);
}

export function isSealedEnvelope(value: unknown): value is SealedEnvelope {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    candidate.format === KEM_ENVELOPE_SUITE_ID &&
    candidate.kem === 'ML-KEM-768' &&
    candidate.aead === 'AES-256-GCM' &&
    typeof candidate.kemCiphertext === 'string' &&
    typeof candidate.iv === 'string' &&
    typeof candidate.authTag === 'string' &&
    typeof candidate.ciphertext === 'string'
  );
}

export function createPqcCryptoService(masterSecret: string | Buffer): PqcCryptoService {
  const masterKey = new Uint8Array(
    crypto.createHash('sha256').update(masterSecret).digest()
  );

  const hmacKey = Buffer.from(
    deriveSubkey(masterKey, 'sj-creative:hmac-sha256:session:v1', 32)
  );

  const mlDsaSeedLen = ml_dsa65.lengths.seed ?? 32;
  const mlDsaSeed = deriveSubkey(masterKey, 'sj-creative:ml-dsa-65:session:v1', mlDsaSeedLen);
  const mlDsaKeys = ml_dsa65.keygen(mlDsaSeed);
  mlDsaSeed.fill(0);

  const mlKemSeedLen = ml_kem768.lengths.seed ?? 64;
  const mlKemSeed = deriveSubkey(masterKey, 'sj-creative:ml-kem-768:envelope:v1', mlKemSeedLen);
  const mlKemKeys = ml_kem768.keygen(mlKemSeed);
  mlKemSeed.fill(0);

  masterKey.fill(0);

  const safeEqualString = (a: string, b: string): boolean => {
    const bufA = Buffer.from(a, 'utf-8');
    const bufB = Buffer.from(b, 'utf-8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  };

  const computeSaltedSha256 = (role: string, pin: string, salt: string): string => {
    return crypto.createHash('sha256').update(`${salt}:${role}:${pin}`).digest('hex');
  };

  const signHybridToken = (payload: Record<string, unknown>): string => {
    const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
    const signingInput = `${HYBRID_TOKEN_PREFIX}.${encodedPayload}`;
    const signingInputBytes = Buffer.from(signingInput, 'utf-8');

    const hmacSig = crypto
      .createHmac('sha256', hmacKey)
      .update(signingInputBytes)
      .digest('base64url');

    const pqcSigBytes = ml_dsa65.sign(signingInputBytes, mlDsaKeys.secretKey, {
      context: HYBRID_TOKEN_CONTEXT,
    });
    const pqcSig = Buffer.from(pqcSigBytes).toString('base64url');

    return `${signingInput}.${hmacSig}.${pqcSig}`;
  };

  const verifyHybridToken = <T extends Record<string, unknown>>(
    token?: string | null
  ): T | null => {
    if (!token || typeof token !== 'string' || token.length > MAX_TOKEN_CHARS) {
      return null;
    }
    const parts = token.split('.');
    if (parts.length !== 4) return null;

    const [prefix, encodedPayload, hmacSig, pqcSig] = parts;
    if (prefix !== HYBRID_TOKEN_PREFIX || !encodedPayload || !hmacSig || !pqcSig) {
      return null;
    }

    const signingInputBytes = Buffer.from(`${prefix}.${encodedPayload}`, 'utf-8');
    const expectedHmac = crypto
      .createHmac('sha256', hmacKey)
      .update(signingInputBytes)
      .digest('base64url');

    if (!safeEqualString(hmacSig, expectedHmac)) {
      return null;
    }

    try {
      const pqcSigBytes = Buffer.from(pqcSig, 'base64url');
      if (pqcSigBytes.length !== ml_dsa65.lengths.signature) {
        return null;
      }
      const pqcValid = ml_dsa65.verify(pqcSigBytes, signingInputBytes, mlDsaKeys.publicKey, {
        context: HYBRID_TOKEN_CONTEXT,
      });
      if (!pqcValid) {
        return null;
      }
      const decodedJson = Buffer.from(encodedPayload, 'base64url').toString('utf-8');
      const parsed = JSON.parse(decodedJson);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return null;
      }
      return parsed as T;
    } catch {
      return null;
    }
  };

  const sealEnvelope = <T>(data: T, aadLabel = DEFAULT_ENVELOPE_AAD): SealedEnvelope => {
    const plaintext = Buffer.from(JSON.stringify(data), 'utf-8');
    const { cipherText, sharedSecret } = ml_kem768.encapsulate(mlKemKeys.publicKey);
    const iv = crypto.randomBytes(12);
    const aesKey = new Uint8Array(
      crypto.hkdfSync(
        'sha256',
        sharedSecret,
        iv,
        Buffer.from(`${KEM_ENVELOPE_SUITE_ID}:${aadLabel}`, 'utf-8'),
        32
      )
    );

    try {
      const cipher = crypto.createCipheriv('aes-256-gcm', aesKey, iv);
      cipher.setAAD(Buffer.from(`${KEM_ENVELOPE_SUITE_ID}:${aadLabel}`, 'utf-8'));
      const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
      const authTag = cipher.getAuthTag();

      return {
        format: KEM_ENVELOPE_SUITE_ID,
        kem: 'ML-KEM-768',
        aead: 'AES-256-GCM',
        kemCiphertext: Buffer.from(cipherText).toString('base64'),
        iv: iv.toString('base64'),
        authTag: authTag.toString('base64'),
        ciphertext: encrypted.toString('base64'),
      };
    } finally {
      sharedSecret.fill(0);
      aesKey.fill(0);
    }
  };

  const openEnvelope = <T>(envelope: unknown, aadLabel = DEFAULT_ENVELOPE_AAD): T => {
    if (!isSealedEnvelope(envelope)) {
      throw new Error('Formato de sobre criptográfico PQC inválido.');
    }
    const kemCiphertextBytes = Buffer.from(envelope.kemCiphertext, 'base64');
    const ivBytes = Buffer.from(envelope.iv, 'base64');
    const authTagBytes = Buffer.from(envelope.authTag, 'base64');
    const ciphertextBytes = Buffer.from(envelope.ciphertext, 'base64');

    if (
      kemCiphertextBytes.length !== ml_kem768.lengths.cipherText ||
      ivBytes.length !== 12 ||
      authTagBytes.length !== 16
    ) {
      throw new Error('Longitudes de parámetro ML-KEM-768 / AES-256-GCM inválidas.');
    }

    const sharedSecret = ml_kem768.decapsulate(kemCiphertextBytes, mlKemKeys.secretKey);
    const aesKey = new Uint8Array(
      crypto.hkdfSync(
        'sha256',
        sharedSecret,
        ivBytes,
        Buffer.from(`${KEM_ENVELOPE_SUITE_ID}:${aadLabel}`, 'utf-8'),
        32
      )
    );

    try {
      const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey, ivBytes);
      decipher.setAAD(Buffer.from(`${KEM_ENVELOPE_SUITE_ID}:${aadLabel}`, 'utf-8'));
      decipher.setAuthTag(authTagBytes);
      const decrypted = Buffer.concat([decipher.update(ciphertextBytes), decipher.final()]);
      return JSON.parse(decrypted.toString('utf-8')) as T;
    } finally {
      sharedSecret.fill(0);
      aesKey.fill(0);
    }
  };

  return {
    signatureSuite: SIGNATURE_SUITE_ID,
    kemSuite: KEM_ENVELOPE_SUITE_ID,
    signHybridToken,
    verifyHybridToken,
    sealEnvelope,
    openEnvelope,
    computeSaltedSha256,
    safeEqualString,
  };
}
