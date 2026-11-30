import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { claimAdminCredentialOnce, getStoredAdminCredential, getTeamById } from './db.ts';

const TOKEN_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

export interface AdminTokenPayload {
  role: 'admin';
  iat: number;
  exp: number;
}

export interface ParticipantTokenPayload {
  role: 'participant';
  sessionId: string;
  teamId: string;
  teamName: string;
  iat: number;
  exp: number;
}

export type AuthTokenPayload = AdminTokenPayload | ParticipantTokenPayload;

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padded = input + '='.repeat((4 - (input.length % 4)) % 4);
  return Buffer.from(padded.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
}

export function signToken(
  payload: Omit<AdminTokenPayload, 'iat' | 'exp'> | Omit<ParticipantTokenPayload, 'iat' | 'exp'>,
): string {
  const now = Date.now();
  const fullPayload = { ...payload, iat: now, exp: now + TOKEN_TTL_MS };
  const encodedPayload = base64UrlEncode(JSON.stringify(fullPayload));
  const signature = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(encodedPayload)
    .digest();
  return `${encodedPayload}.${base64UrlEncode(signature)}`;
}

export function verifyToken(token: string | undefined | null): AuthTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, encodedSig] = parts;
  if (!encodedPayload || !encodedSig) return null;

  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', TOKEN_SECRET).update(encodedPayload).digest(),
  );

  const a = Buffer.from(encodedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(encodedPayload)) as AuthTokenPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    if (parsed.role !== 'admin' && parsed.role !== 'participant') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getEnvAdminPasscode(): string | null {
  const raw = process.env.ADMIN_PASSCODE?.trim();
  return raw && raw.length > 0 ? raw : null;
}

export async function getAdminAuthMode(): Promise<{
  configuredByEnv: boolean;
  needsSetup: boolean;
}> {
  const envPasscode = getEnvAdminPasscode();
  if (envPasscode) {
    return { configuredByEnv: true, needsSetup: false };
  }
  const stored = getStoredAdminCredential();
  return { configuredByEnv: false, needsSetup: stored === null };
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

export async function setupInitialAdminPassword(
  password: string,
): Promise<{ ok: boolean; error?: string }> {
  if (getEnvAdminPasscode()) {
    return { ok: false, error: 'Admin passcode is already managed by environment configuration.' };
  }
  if (typeof password !== 'string' || password.trim().length < 8) {
    return { ok: false, error: 'Passcode must be at least 8 characters long.' };
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(password.trim(), salt);
  const claimed = claimAdminCredentialOnce(hash, salt);
  if (!claimed) {
    return { ok: false, error: 'Admin passcode has already been claimed.' };
  }
  return { ok: true };
}

export async function verifyAdminPasscode(passcode: string): Promise<boolean> {
  if (typeof passcode !== 'string' || passcode.trim().length === 0) return false;
  const candidate = passcode.trim();

  const envPasscode = getEnvAdminPasscode();
  if (envPasscode) {
    const a = crypto.createHash('sha256').update(candidate).digest();
    const b = crypto.createHash('sha256').update(envPasscode).digest();
    return crypto.timingSafeEqual(a, b);
  }

  const stored = getStoredAdminCredential();
  if (!stored) return false;

  const candidateHash = Buffer.from(hashPassword(candidate, stored.salt), 'hex');
  const storedHash = Buffer.from(stored.password_hash, 'hex');
  if (candidateHash.length !== storedHash.length) return false;
  return crypto.timingSafeEqual(candidateHash, storedHash);
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

export interface AuthenticatedRequest extends Request {
  authPayload?: AuthTokenPayload;
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  const payload = verifyToken(token);
  if (!payload || payload.role !== 'admin') {
    res.status(401).json({ error: 'Admin authorization required.' });
    return;
  }
  req.authPayload = payload;
  next();
}

export async function requireParticipant(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = extractBearerToken(req);
    const payload = verifyToken(token);
    if (!payload || payload.role !== 'participant') {
      res.status(401).json({ error: 'Participant team session required.' });
      return;
    }
    const team = getTeamById(payload.teamId);
    if (!team || team.sessionId !== payload.sessionId) {
      res.status(401).json({ error: 'Team session is no longer active.' });
      return;
    }
    req.authPayload = payload;
    next();
  } catch (err) {
    console.error('Participant auth verification failed:', err);
    res.status(500).json({ error: 'Unable to verify participant session.' });
  }
}
