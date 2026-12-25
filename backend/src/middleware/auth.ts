import { Response, NextFunction } from 'express';
import jwt from 'jwt-simple';
import { PrismaClient } from '@prisma/client';
import { AuthRequest, JWTPayload, UserRole } from '../types/index.js';
import { getEffectivePermissions } from '../constants/permissions.js';

const prisma = new PrismaClient();

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) throw new Error('JWT_SECRET 환경변수가 설정되지 않았습니다.');

function extractToken(req: AuthRequest): string | null {
  const authHeader = req.headers['authorization'];
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim() || null;
  }
  const cookieHeader = req.headers['cookie'];
  if (cookieHeader) {
    for (const part of cookieHeader.split(';')) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      const key = part.slice(0, idx).trim();
      if (key === 'auth_token') {
        const val = part.slice(idx + 1).trim();
        if (!val) return null;
        try {
          return decodeURIComponent(val);
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

export async function authenticateToken(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const token = extractToken(req);

    if (!token) {
      res.status(401).json({ error: '인증 토큰이 필요합니다.' });
      return;
    }

    const payload = jwt.decode(token, JWT_SECRET!, false, 'HS256') as JWTPayload & { exp?: number };
    if (!payload?.id || !payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      res.status(401).json({ error: '토큰이 만료되었거나 유효하지 않습니다.' });
      return;
    }

    // Verify user is still active and sync live role/shelterId from DB
    const dbUser = await prisma.user.findUnique({
      where: { id: payload.id },
      select: { id: true, name: true, email: true, role: true, shelterId: true, isActive: true },
    });

    if (!dbUser || !dbUser.isActive) {
      res.status(401).json({ error: '비활성화되었거나 존재하지 않는 계정입니다.' });
      return;
    }

    req.user = {
      id: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      role: dbUser.role as UserRole,
      shelterId: dbUser.shelterId || undefined,
    };
    next();
  } catch {
    res.status(403).json({ error: '유효하지 않은 토큰입니다.' });
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: '인증이 필요합니다.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: '권한이 없습니다.' });
      return;
    }
    next();
  };
}

export function isShelterScopedRole(role?: string): boolean {
  return role === UserRole.SHELTER_MANAGER || role === UserRole.STAFF;
}

export function hasShelterAccess(
  user: AuthRequest['user'],
  targetShelterId?: string | null
): boolean {
  if (!user) return false;
  if (!isShelterScopedRole(user.role)) return true;
  return Boolean(user.shelterId && targetShelterId && user.shelterId === targetShelterId);
}

export function getScopedShelterId(user: AuthRequest['user']): string | null {
  if (!isShelterScopedRole(user?.role)) return null;
  return user?.shelterId || '__NONE__';
}

export function canAccessShelter(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: '인증이 필요합니다.' });
    return;
  }

  const { role, shelterId } = req.user;

  if (role === UserRole.SUPER_ADMIN || role === UserRole.SHELTER_ADMIN || role === UserRole.ADOPTION_TEAM) {
    next();
    return;
  }

  if (role === UserRole.SHELTER_MANAGER || role === UserRole.STAFF) {
    if (!shelterId) {
      res.status(403).json({ error: '보호소가 배정되지 않은 계정입니다.' });
      return;
    }
    const requestedShelterId = req.params.shelterId || req.query.shelterId as string || req.body.shelterId;
    if (requestedShelterId && shelterId !== requestedShelterId) {
      res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
      return;
    }
    next();
    return;
  }

  // READ_ONLY 및 기타 역할은 보호소별 접근 불가
  res.status(403).json({ error: '권한이 없습니다.' });
}

// Simple in-memory cache for dynamic role defaults (30s TTL)
let _roleDefaultsCache: Record<string, any> | null = null;
let _roleDefaultsCacheTime = 0;

async function getDynamicRoleDefaults(): Promise<Record<string, any>> {
  if (_roleDefaultsCache && Date.now() - _roleDefaultsCacheTime < 30000) {
    return _roleDefaultsCache;
  }
  try {
    const { ROLE_DEFAULT_PERMISSIONS: defaults } = await import('../constants/permissions.js');
    const record = await prisma.websiteContent.findFirst({
      where: { section: 'role_permissions' },
      orderBy: { updatedAt: 'desc' },
    });
    if (record) {
      const parsed = JSON.parse(record.content as string);
      const merged: Record<string, any> = {};
      for (const r of Object.keys(defaults)) {
        merged[r] = { ...(defaults as any)[r], ...(parsed[r] || {}) };
      }
      _roleDefaultsCache = merged;
    } else {
      _roleDefaultsCache = defaults as any;
    }
  } catch {
    const { ROLE_DEFAULT_PERMISSIONS: defaults } = await import('../constants/permissions.js');
    _roleDefaultsCache = defaults as any;
  }
  _roleDefaultsCacheTime = Date.now();
  return _roleDefaultsCache!;
}

export function invalidateRoleDefaultsCache() {
  _roleDefaultsCache = null;
}

// Checks a granular permission key against DB overrides + role defaults
export function checkPermission(permissionKey: string) {
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      res.status(401).json({ error: '인증이 필요합니다.' });
      return;
    }
    const { id, role } = req.user;
    if (role === UserRole.SUPER_ADMIN) {
      next();
      return;
    }
    try {
      const roleDefaults = await getDynamicRoleDefaults();
      const overrides = await prisma.userPermission.findMany({ where: { userId: id } });
      const roleDefault = roleDefaults[role] || {};
      // Merge: role default + user overrides
      const effective: Record<string, boolean> = { ...roleDefault };
      for (const o of overrides) {
        effective[o.permissionKey] = o.value;
      }
      if (effective[permissionKey] === true) {
        next();
      } else {
        res.status(403).json({ error: '권한이 없습니다.' });
      }
    } catch {
      res.status(500).json({ error: '서버 오류가 발생했습니다.' });
    }
  };
}
