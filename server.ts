import express, { NextFunction, Request, Response } from 'express';
import http from 'http';
import fs from 'fs';
import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { createPqcCryptoService, isSealedEnvelope } from './server/cryptoService';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

app.use(express.json({ limit: '15mb' }));

type StationRole =
  | 'dueno'
  | 'mostrador'
  | 'operador_laser'
  | 'auxiliar_carpinteria'
  | 'admin_tecnico';

interface PinHashRecord {
  salt: string;
  hash: string;
  updatedAt?: string;
}

type SessionPayload = {
  role: StationRole;
  exp: number;
  iat: number;
};

interface AuthenticatedRequest extends Request {
  session?: SessionPayload;
}

const VALID_ROLES = new Set<StationRole>([
  'dueno',
  'mostrador',
  'operador_laser',
  'auxiliar_carpinteria',
  'admin_tecnico',
]);

// Clave de firma de sesiones en memoria (o SESSION_SECRET en entorno)
const HAS_PERSISTENT_SESSION_SECRET = Boolean(process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim());
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 horas
const cryptoService = createPqcCryptoService(SESSION_SECRET);

// Hashes SHA-256 con sal por defecto (sin PINs en texto plano)
const DEFAULT_PIN_HASHES: Record<StationRole, PinHashRecord> = {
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

// Persistent shared workshop state
const DATA_DIR = path.resolve(__dirname, '.workshop-data');
const STATE_FILE = path.join(DATA_DIR, 'state.json');

interface PersistedWorkshopState {
  version: number;
  updatedAt: string;
  collections: Record<string, any>;
}

const ALLOWED_COLLECTIONS = new Set([
  'workOrders',
  'quotes',
  'materials',
  'offcuts',
  'clients',
  'transactions',
  'purchases',
  'settings',
  'ruijieMachine',
  'laserParams',
  'staffMembers',
  'dynamicRoles',
  'attendanceRecords',
  'catalogProducts',
  'notifications',
  'approvalRequests',
  'interCompanyEntries',
  'blindCashCloses',
  'scrapReports',
]);

// Matriz de escritura permitida por rol en backend Express
const COLLECTION_WRITE_ROLES: Record<string, Set<StationRole>> = {
  workOrders: new Set(['admin_tecnico', 'dueno', 'mostrador', 'operador_laser', 'auxiliar_carpinteria']),
  quotes: new Set(['admin_tecnico', 'dueno', 'mostrador']),
  materials: new Set(['admin_tecnico', 'dueno', 'operador_laser', 'auxiliar_carpinteria']),
  offcuts: new Set(['admin_tecnico', 'dueno', 'mostrador', 'operador_laser', 'auxiliar_carpinteria']),
  clients: new Set(['admin_tecnico', 'dueno', 'mostrador']),
  transactions: new Set(['admin_tecnico', 'dueno', 'mostrador']),
  purchases: new Set(['admin_tecnico', 'dueno']),
  settings: new Set(['admin_tecnico']),
  ruijieMachine: new Set(['admin_tecnico', 'operador_laser', 'mostrador']),
  laserParams: new Set(['admin_tecnico', 'operador_laser', 'mostrador']),
  staffMembers: new Set(['admin_tecnico', 'dueno']),
  dynamicRoles: new Set(['admin_tecnico']),
  attendanceRecords: new Set(['admin_tecnico', 'dueno', 'mostrador', 'operador_laser', 'auxiliar_carpinteria']),
  catalogProducts: new Set(['admin_tecnico', 'dueno']),
  notifications: new Set(['admin_tecnico', 'dueno', 'mostrador', 'operador_laser', 'auxiliar_carpinteria']),
  approvalRequests: new Set(['admin_tecnico', 'dueno', 'mostrador', 'operador_laser', 'auxiliar_carpinteria']),
  interCompanyEntries: new Set(['admin_tecnico', 'dueno', 'auxiliar_carpinteria']),
  blindCashCloses: new Set(['admin_tecnico', 'dueno', 'mostrador']),
  scrapReports: new Set(['admin_tecnico', 'dueno', 'operador_laser']),
};

function loadPersistedState(): PersistedWorkshopState {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (isSealedEnvelope(parsed)) {
        const unsealed = cryptoService.openEnvelope<PersistedWorkshopState>(parsed);
        if (unsealed && typeof unsealed === 'object' && unsealed.collections) {
          return unsealed;
        }
      } else if (parsed && typeof parsed === 'object' && parsed.collections) {
        return parsed as PersistedWorkshopState;
      }
    }
  } catch (err) {
    console.warn('Could not read workshop state file, starting fresh:', err);
  }
  return { version: 0, updatedAt: new Date().toISOString(), collections: {} };
}

let workshopState: PersistedWorkshopState = loadPersistedState();
const sseClients = new Set<{ res: Response; role: StationRole }>();

function savePersistedState() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${STATE_FILE}.tmp`;
    const serialized = HAS_PERSISTENT_SESSION_SECRET
      ? JSON.stringify(cryptoService.sealEnvelope(workshopState))
      : JSON.stringify(workshopState);
    fs.writeFileSync(tmpFile, serialized, 'utf-8');
    fs.renameSync(tmpFile, STATE_FILE);
  } catch (err) {
    console.error('Error saving workshop state:', err);
  }
}

function getEffectivePinHashes(): Record<StationRole, PinHashRecord> {
  const stored = workshopState.collections?.settings?.stationPinHashes;
  const merged: Record<StationRole, PinHashRecord> = { ...DEFAULT_PIN_HASHES };
  if (stored && typeof stored === 'object') {
    for (const role of VALID_ROLES) {
      const rec = stored[role];
      if (rec && typeof rec.salt === 'string' && typeof rec.hash === 'string' && /^[0-9a-f]{64}$/.test(rec.hash)) {
        merged[role] = rec;
      }
    }
  }
  return merged;
}

function computeSaltedSha256(role: StationRole, pin: string, salt: string): string {
  return cryptoService.computeSaltedSha256(role, pin, salt);
}

function safeEqualHex(a: string, b: string): boolean {
  return cryptoService.safeEqualString(a, b);
}

function signSessionToken(role: StationRole): { token: string; expiresAt: number } {
  const now = Date.now();
  const payload: SessionPayload = { role, iat: now, exp: now + SESSION_TTL_MS };
  const token = cryptoService.signHybridToken(payload);
  return { token, expiresAt: payload.exp };
}

function verifySessionToken(token?: string | null): SessionPayload | null {
  const parsed = cryptoService.verifyHybridToken<SessionPayload>(token);
  if (!parsed || !VALID_ROLES.has(parsed.role) || typeof parsed.exp !== 'number') {
    return null;
  }
  if (Date.now() > parsed.exp) {
    return null;
  }
  return parsed;
}

// === Rate Limiter en memoria ===
interface RateBucket {
  count: number;
  resetAt: number;
}
const rateBuckets = new Map<string, RateBucket>();

function checkRateLimit(key: string, maxRequests: number, windowMs: number): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const current = rateBuckets.get(key);
  if (!current || current.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (current.count >= maxRequests) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)) };
  }
  current.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

// Bloqueo específico por intentos fallidos de PIN (5 fallos -> 5 min)
const loginLockouts = new Map<string, { attempts: number; lockedUntil: number }>();
const MAX_LOGIN_FAILS = 5;
const LOGIN_LOCKOUT_MS = 5 * 60 * 1000;

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`api:${ip}`, 180, 60_000);
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    return res.status(429).json({ error: 'Demasiadas solicitudes. Intenta nuevamente en unos segundos.' });
  }
  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const session = verifySessionToken(bearerToken);
  if (!session) {
    return res.status(401).json({ error: 'Sesión requerida o expirada. Inicia sesión con tu PIN.' });
  }
  req.session = session;
  return next();
}

// Filtra datos confidenciales antes de entregar el estado al rol autenticado
function redactCollectionsForRole(collections: Record<string, any>, role: StationRole): Record<string, any> {
  const out: Record<string, any> = {};
  const isOperator = role === 'operador_laser' || role === 'auxiliar_carpinteria';
  const canSeeInternalCosts = role === 'dueno' || role === 'admin_tecnico';

  for (const [key, value] of Object.entries(collections || {})) {
    if (isOperator) {
      if (['transactions', 'purchases', 'quotes', 'blindCashCloses', 'interCompanyEntries'].includes(key)) {
        continue;
      }
    }
    if (role === 'mostrador' && ['purchases'].includes(key)) {
      continue;
    }

    if (key === 'workOrders' && Array.isArray(value) && isOperator) {
      out[key] = value.map((order: any) => {
        const sanitized = { ...order };
        sanitized.totalAmount = 0;
        sanitized.depositPaid = 0;
        sanitized.balanceDue = 0;
        delete sanitized.internalTransferRateCop;
        sanitized.paymentRecords = [];
        if (sanitized.carpentryDespiece?.componentsCost) {
          sanitized.carpentryDespiece = {
            ...sanitized.carpentryDespiece,
            componentsCost: undefined,
          };
        }
        if (Array.isArray(sanitized.auditTrail)) {
          sanitized.auditTrail = sanitized.auditTrail.filter(
            (a: any) => !/monto|pago|abono|saldo|precio|descuento/i.test(String(a?.field || ''))
          );
        }
        return sanitized;
      });
      continue;
    }

    if (key === 'materials' && Array.isArray(value) && !canSeeInternalCosts) {
      out[key] = value.map((mat: any) => ({ ...mat, unitCost: 0 }));
      continue;
    }

    if (key === 'staffMembers' && Array.isArray(value) && !canSeeInternalCosts) {
      out[key] = value.map((s: any) => ({
        ...s,
        pinCode: undefined,
        hourlyRate: 0,
        salaryBase: 0,
      }));
      continue;
    }

    if (key === 'transactions' && Array.isArray(value) && role === 'mostrador') {
      out[key] = value.filter((t: any) => t?.ledger === 'sj_creative');
      continue;
    }

    if (key === 'settings' && value && typeof value === 'object') {
      const cloned = { ...value };
      delete cloned.stationPinCode;
      out[key] = cloned;
      continue;
    }

    out[key] = value;
  }
  return out;
}

function broadcastStateChange(collectionKey: string, clientId?: string) {
  const payload = JSON.stringify({
    type: 'collection_updated',
    collection: collectionKey,
    version: workshopState.version,
    updatedAt: workshopState.updatedAt,
    clientId: clientId || '',
  });
  sseClients.forEach((entry) => {
    try {
      entry.res.write(`data: ${payload}\n\n`);
    } catch {
      sseClients.delete(entry);
    }
  });
}

// === Auth Endpoints ===
app.post('/api/auth/station-login', (req: Request, res: Response) => {
  const ip = getClientIp(req);
  const { role, pin } = req.body || {};
  if (!VALID_ROLES.has(role)) {
    return res.status(400).json({ error: 'Estación inválida.' });
  }
  const cleanPin = typeof pin === 'string' ? pin.replace(/\D/g, '') : '';
  const lockKey = `${ip}:${role}`;
  const now = Date.now();
  const lockEntry = loginLockouts.get(lockKey);

  if (lockEntry && lockEntry.lockedUntil > now) {
    const retryAfterSec = Math.max(1, Math.ceil((lockEntry.lockedUntil - now) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    return res.status(429).json({
      error: `Demasiados intentos fallidos. Espera ${Math.ceil(retryAfterSec / 60)} min.`,
      retryAfterSec,
    });
  }

  const hashes = getEffectivePinHashes();
  const record = hashes[role as StationRole];
  const computed = cleanPin.length === 4 ? computeSaltedSha256(role as StationRole, cleanPin, record.salt) : '';
  const valid = cleanPin.length === 4 && safeEqualHex(computed, record.hash);

  if (!valid) {
    const nextAttempts = (lockEntry && lockEntry.lockedUntil <= now ? lockEntry.attempts : 0) + 1;
    if (nextAttempts >= MAX_LOGIN_FAILS) {
      loginLockouts.set(lockKey, { attempts: nextAttempts, lockedUntil: now + LOGIN_LOCKOUT_MS });
      return res.status(429).json({
        error: 'Cuenta bloqueada temporalmente por 5 minutos tras 5 intentos fallidos.',
        retryAfterSec: 300,
      });
    }
    loginLockouts.set(lockKey, { attempts: nextAttempts, lockedUntil: 0 });
    return res.status(401).json({
      error: `PIN incorrecto. Intentos restantes: ${MAX_LOGIN_FAILS - nextAttempts}.`,
    });
  }

  loginLockouts.delete(lockKey);
  const { token, expiresAt } = signSessionToken(role as StationRole);
  return res.json({ ok: true, token, role, expiresAt });
});

app.post('/api/auth/station-pin', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (req.session?.role !== 'admin_tecnico') {
    return res.status(403).json({ error: 'Solo Admin Técnico puede actualizar PINs.' });
  }
  const { role, salt, hash, updatedAt } = req.body || {};
  if (
    !VALID_ROLES.has(role) ||
    typeof salt !== 'string' ||
    salt.length < 8 ||
    typeof hash !== 'string' ||
    !/^[0-9a-f]{64}$/.test(hash)
  ) {
    return res.status(400).json({ error: 'Hash de PIN inválido.' });
  }
  const currentSettings = workshopState.collections.settings || {};
  const nextHashes = {
    ...getEffectivePinHashes(),
    [role]: { salt, hash, updatedAt: updatedAt || new Date().toISOString() },
  };
  workshopState.collections.settings = {
    ...currentSettings,
    stationPinHashes: nextHashes,
  };
  workshopState.version += 1;
  workshopState.updatedAt = new Date().toISOString();
  savePersistedState();
  return res.json({ ok: true, version: workshopState.version });
});

// === Protected Workshop Sync Endpoints ===
app.get('/api/workshop/state', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const role = req.session!.role;
  return res.json({
    version: workshopState.version,
    updatedAt: workshopState.updatedAt,
    collections: redactCollectionsForRole(workshopState.collections, role),
  });
});

app.put('/api/workshop/collection/:name', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const { name } = req.params;
  const role = req.session!.role;

  if (!ALLOWED_COLLECTIONS.has(name)) {
    return res.status(400).json({ error: 'Colección no permitida' });
  }
  const allowedWriters = COLLECTION_WRITE_ROLES[name];
  if (!allowedWriters || !allowedWriters.has(role)) {
    return res.status(403).json({ error: `El perfil "${role}" no tiene permiso para modificar "${name}".` });
  }

  const { data, clientId } = req.body || {};
  if (data === undefined) {
    return res.status(400).json({ error: 'Falta payload data' });
  }

  // Evitar que un rol operativo sobrescriba precios/pagos con objetos redactados
  if (name === 'workOrders' && Array.isArray(data) && (role === 'operador_laser' || role === 'auxiliar_carpinteria')) {
    const existingList = Array.isArray(workshopState.collections.workOrders)
      ? workshopState.collections.workOrders
      : [];
    const existingById = new Map<string, any>(existingList.map((o: any) => [o.id, o]));
    workshopState.collections[name] = data.map((incoming: any) => {
      const prev = existingById.get(incoming.id);
      if (!prev) return incoming;
      return {
        ...incoming,
        totalAmount: prev.totalAmount,
        depositPaid: prev.depositPaid,
        balanceDue: prev.balanceDue,
        internalTransferRateCop: prev.internalTransferRateCop,
        paymentRecords: prev.paymentRecords,
      };
    });
  } else {
    workshopState.collections[name] = data;
  }

  workshopState.version += 1;
  workshopState.updatedAt = new Date().toISOString();
  savePersistedState();
  broadcastStateChange(name, typeof clientId === 'string' ? clientId : undefined);
  return res.json({ ok: true, version: workshopState.version, updatedAt: workshopState.updatedAt });
});

app.get('/api/workshop/events', (req: Request, res: Response) => {
  const authHeader = req.headers.authorization || '';
  const headerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const queryToken = typeof req.query.token === 'string' ? req.query.token : '';
  const session = verifySessionToken(headerToken || queryToken);
  if (!session) {
    return res.status(401).json({ error: 'Token SSE inválido o expirado.' });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(`data: ${JSON.stringify({ type: 'connected', version: workshopState.version })}\n\n`);
  const clientEntry = { res, role: session.role };
  sseClients.add(clientEntry);

  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepAlive);
      sseClients.delete(clientEntry);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    sseClients.delete(clientEntry);
  });
});

// Initialize Google GenAI if key is present
const apiKey = process.env.GEMINI_API_KEY || '';
let aiClient: GoogleGenAI | null = null;
if (apiKey) {
  aiClient = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Endpoint: AI Assistant for Laser & CNC workshop (authenticated + rate-limited)
app.post('/api/gemini/assist', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`gemini:${ip}:${req.session!.role}`, 20, 60_000);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      return res.status(429).json({ error: 'Límite de consultas al asistente alcanzado. Espera 1 minuto.' });
    }

    const { prompt, context } = req.body || {};
    if (!prompt || typeof prompt !== 'string' || prompt.trim().length > 4000) {
      return res.status(400).json({ error: 'Prompt inválido o demasiado largo.' });
    }

    if (!aiClient) {
      return res.json({
        reply: `[Modo Asistente Local de SJ Creative] Recomendación técnica:\n\nPara el trabajo consultado:\n• Material y espesor: Verifique que la cama de apoyo esté nivelada y los espejos/lente limpios.\n• Asistencia de aire: Utilice aire a alta presión (1.5 - 2.5 bar) para corte limpio de MDF sin quemaduras, y aire suave (0.5 bar) para bordes pulidos transparentes en acrílico.\n• En Router CNC: Utilice fresa Downcut de 1 labio helicoidal para acrílico para evitar re-fusión de viruta, o Compresión de 2 labios para cortes de MDF/melamina sin despostillado.\n\n(Para respuestas dinámicas con Gemini, configure GEMINI_API_KEY en el panel de secretos).`,
      });
    }

    const systemInstruction = `Eres el asistente técnico senior para los dos negocios administrados en la plataforma:
1) "SJ Creative" (Almacén y corte/grabado láser en la única máquina activa Ruijie ER-1390 con controlador DSP Ruida y software LightBurn).
2) "El Taller del Artesano" (Carpintería y ebanistería a medida: muebles, espejos, marcos, despiece en SketchCut, tableros RH, maderas nobles, herrajes y lacados).

Responde en español claro, concreto y práctico:
- Para SJ Creative (Ruijie 1390): recomienda potencia %, velocidad mm/s, número de pasadas, presión de asistencia de aire y prevención de quemaduras/rebaba en MDF y acrílico.
- Para El Taller del Artesano: aconseja sobre despiece en SketchCut, orientación de veta, holgura de canto PVC, tiempos de armado y acabado/sellador.
- Para Mostrador: redacta mensajes claros y amables de cotización o seguimiento por WhatsApp en pesos colombianos (COP).`;

    const fullPrompt = context
      ? `Contexto del taller:\n${JSON.stringify(context, null, 2).slice(0, 4000)}\n\nConsulta:\n${prompt}`
      : prompt;

    const response = await aiClient.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: fullPrompt,
      config: {
        systemInstruction,
        temperature: 0.3,
      },
    });

    const reply = response.text || 'Sin respuesta generada';
    return res.json({ reply });
  } catch (error: any) {
    console.error('Error in /api/gemini/assist:', error);
    return res.status(500).json({
      error: 'Error al procesar la consulta con el asistente de IA',
    });
  }
});

async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';
  const httpServer = http.createServer(app);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const disableHmrWs = process.env.DISABLE_HMR === 'true' || !process.env.ENABLE_DEV_HMR;
    const vite = await createViteServer({
      plugins: disableHmrWs
        ? [
            {
              name: 'disable-hmr-websocket-connect',
              transform(code, id) {
                if (id.includes('vite/dist/client/client.mjs')) {
                  return code
                    .replace(
                      'transport.connect(createHMRHandler(handleMessage));',
                      '/* HMR WebSocket disabled in preview environment */'
                    )
                    .replace(
                      'else throw new SendBeforeConnectError("send was called before connect");',
                      'else return;'
                    )
                    .replace(
                      'else throw new SendBeforeConnectError("invoke was called before connect");',
                      'else return undefined;'
                    );
                }
                return null;
              },
            },
          ]
        : [],
      server: {
        middlewareMode: true,
        hmr: disableHmrWs ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SJ Creative Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
