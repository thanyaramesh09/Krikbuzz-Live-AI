import crypto from 'crypto';
import { promisify } from 'util';
import type { Request, Response, NextFunction } from 'express';
import { SignJWT, jwtVerify } from 'jose';
import type { AuthUser, Role } from '../src/shared/types.js';
import { getUserById, upsertEnvAdmin } from './db.js';

const scryptAsync = promisify(crypto.scrypt) as (password: string, salt: string, keylen: number) => Promise<Buffer>;

// Signing key from env with secure in-memory random fallback (never hardcoded)
const rawSecret = process.env.JWT_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const SECRET_KEY = new TextEncoder().encode(rawSecret);
const TOKEN_TTL = '24h';

export function hashPasswordSync(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, salt, 64)).toString('hex');
  return `${salt}:${derived}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const derived = await scryptAsync(password, salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

export async function signToken(user: AuthUser): Promise<string> {
  return new SignJWT({ sub: user.id, role: user.role, email: user.email, name: user.name })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(TOKEN_TTL)
    .sign(SECRET_KEY);
}

export async function verifyToken(token: string): Promise<AuthUser | null> {
  try {
    const { payload } = await jwtVerify(token, SECRET_KEY);
    const userId = typeof payload.sub === 'string' ? payload.sub : null;
    if (!userId) return null;
    // Always re-read role from DB so revoked/changed roles take effect immediately
    const dbUser = getUserById(userId);
    return dbUser;
  } catch {
    return null;
  }
}

export function seedAdminFromEnv() {
  const email = process.env.ADMIN_EMAIL?.trim();
  const password = process.env.ADMIN_PASSWORD?.trim();
  if (email && password) {
    upsertEnvAdmin(crypto.randomUUID(), email, hashPasswordSync(password));
  }
}

// Express request typing
export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

export function requireRole(...roles: Role[]) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const token = extractBearer(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const user = await verifyToken(token);
    if (!user) {
      res.status(401).json({ error: 'Invalid or expired token' });
      return;
    }
    if (!roles.includes(user.role)) {
      res.status(403).json({ error: 'Forbidden: insufficient role permissions' });
      return;
    }
    req.user = user;
    next();
  };
}

// Login brute-force protection: max 12 attempts per 60s per IP+email
const loginBuckets = new Map<string, number[]>();
export function checkLoginRateLimit(key: string): boolean {
  const now = Date.now();
  const windowStart = now - 60_000;
  const arr = (loginBuckets.get(key) || []).filter((t) => t > windowStart);
  if (arr.length >= 12) {
    loginBuckets.set(key, arr);
    return false;
  }
  arr.push(now);
  loginBuckets.set(key, arr);
  return true;
}

// Chat sliding-window rate limit: 5 messages per 10 seconds per user
const chatBuckets = new Map<string, number[]>();
export function checkChatRateLimit(userId: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const windowMs = 10_000;
  const windowStart = now - windowMs;
  const arr = (chatBuckets.get(userId) || []).filter((t) => t > windowStart);
  if (arr.length >= 5) {
    const oldest = arr[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    chatBuckets.set(userId, arr);
    return { allowed: false, retryAfterSec };
  }
  arr.push(now);
  chatBuckets.set(userId, arr);
  return { allowed: true, retryAfterSec: 0 };
}
