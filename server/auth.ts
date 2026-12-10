import crypto from 'crypto';
import { AdminPermission, AdminRole, AdminUser, OwnerAccount, StaffAccount } from './types';

// Ephemeral fallback secret per process boot when SESSION_SECRET is not provided in env
const PROCESS_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getTokenSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  return envSecret && envSecret.length >= 16 ? envSecret : PROCESS_FALLBACK_SECRET;
}

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(password: string, expectedHash: string, salt: string): boolean {
  if (!password || !expectedHash || !salt) return false;
  const { hash } = hashPassword(password, salt);
  const bufA = Buffer.from(hash, 'hex');
  const bufB = Buffer.from(expectedHash, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function hashOtpCode(code: string, challengeId: string): string {
  return crypto.createHash('sha256').update(`${challengeId}:${code}:${getTokenSecret()}`).digest('hex');
}

export function generateSixDigitOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export interface SignedTokenPayload {
  kind: 'admin' | 'owner' | 'staff';
  sub: string;
  ownerId?: string;
  email: string;
  roleId?: string;
  roleName?: string;
  exp: number;
  iat: number;
}

export function signAuthToken(payload: Omit<SignedTokenPayload, 'exp' | 'iat'>, ttlHours = 24): string {
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: SignedTokenPayload = {
    ...payload,
    iat: now,
    exp: now + ttlHours * 3600,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', getTokenSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

export function verifyAuthToken(token: string | undefined): SignedTokenPayload | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getTokenSecret())
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SignedTokenPayload;
    if (!parsed || typeof parsed.sub !== 'string' || typeof parsed.exp !== 'number') return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getAdminPermissions(user: AdminUser, roles: AdminRole[]): AdminPermission[] {
  const role = roles.find((r) => r.id === user.roleId || r.name === user.roleName);
  return role ? role.permissions : [];
}

export function hasAdminPermission(
  user: AdminUser,
  roles: AdminRole[],
  required: AdminPermission
): boolean {
  const perms = getAdminPermissions(user, roles);
  return perms.includes(required);
}

export function sanitizeAdminUser(user: AdminUser, roles: AdminRole[]) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    roleId: user.roleId,
    roleName: user.roleName,
    status: user.status,
    permissions: getAdminPermissions(user, roles),
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

export function sanitizeOwnerAccount(owner: OwnerAccount) {
  return {
    id: owner.id,
    fullName: owner.fullName,
    phone: owner.phone,
    email: owner.email,
    phoneVerified: owner.phoneVerified,
    emailVerified: owner.emailVerified,
    phoneVerifiedAt: owner.phoneVerifiedAt,
    emailVerifiedAt: owner.emailVerifiedAt,
    organizationId: owner.organizationId,
    createdAt: owner.createdAt,
  };
}

export function sanitizeStaffAccount(staff: StaffAccount) {
  return {
    id: staff.id,
    ownerId: staff.ownerId,
    businessId: staff.businessId,
    name: staff.name,
    email: staff.email,
    phone: staff.phone,
    role: staff.role,
    branchId: staff.branchId,
    status: staff.status,
    lastLoginAt: staff.lastLoginAt,
    createdAt: staff.createdAt,
    updatedAt: staff.updatedAt,
  };
}

export function extractBearerToken(headerValue: string | undefined): string | undefined {
  if (!headerValue) return undefined;
  const trimmed = headerValue.trim();
  if (!trimmed.toLowerCase().startsWith('bearer ')) return undefined;
  return trimmed.slice(7).trim();
}
