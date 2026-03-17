import { Response, NextFunction } from 'express';
import jwt from 'jwt-simple';
import { AuthRequest, JWTPayload, UserRole } from '../types/index.js';

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) throw new Error('JWT_SECRET 환경변수가 설정되지 않았습니다.');

export function authenticateToken(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers['authorization'];
  // URL 쿼리 파라미터에서도 토큰 허용 (Excel export용)
  const token = (authHeader && authHeader.split(' ')[1]) || (req.query.token as string);

  if (!token) {
    res.status(401).json({ error: '인증 토큰이 필요합니다.' });
    return;
  }

  try {
    const payload = jwt.decode(token, JWT_SECRET!) as JWTPayload;
    req.user = payload;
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

  if (role === UserRole.SHELTER_MANAGER) {
    const requestedShelterId = req.params.shelterId || req.query.shelterId as string || req.body.shelterId;
    if (shelterId && requestedShelterId && shelterId !== requestedShelterId) {
      res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
      return;
    }
    next();
    return;
  }

  next();
}
