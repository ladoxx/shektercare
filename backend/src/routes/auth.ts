import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jwt-simple';
import crypto from 'crypto';
import { PrismaClient } from '@prisma/client';
import { authenticateToken } from '../middleware/auth.js';
import { AuthRequest } from '../types/index.js';
import { sendMail } from '../utils/mailer.js';

const router = Router();
const prisma = new PrismaClient();
const JWT_SECRET = process.env.JWT_SECRET!;

const DUMMY_HASH = '$2a$12$C6UzMDM.H6dfI/f/IKxGhu6S3s2qW9H6wE3d1jO9a2q4t7F1x5Z8G';

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hashResetToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// POST /api/auth/login
router.post('/login', async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      res.status(400).json({ error: '이메일과 비밀번호를 입력해주세요.' });
      return;
    }
    if (typeof password !== 'string' || password.length > 128) {
      res.status(400).json({ error: '비밀번호 형식이 올바르지 않습니다.' });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: { shelter: true },
    });

    if (!user || !user.isActive) {
      // Constant-time mitigation against timing-based account enumeration
      await bcrypt.compare(password, DUMMY_HASH);
      res.status(401).json({ error: '이메일 또는 비밀번호가 올바르지 않습니다.' });
      return;
    }

    const isValidPassword = await bcrypt.compare(password, user.password);
    if (!isValidPassword) {
      res.status(401).json({ error: '이메일 또는 비밀번호가 올바르지 않습니다.' });
      return;
    }

    const payload = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      shelterId: user.shelterId,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7, // 7일
    };

    const token = jwt.encode(payload, JWT_SECRET);

    const isSecure =
      req.secure ||
      req.headers['x-forwarded-proto'] === 'https' ||
      (process.env.FRONTEND_URL || '').startsWith('https://');

    res.cookie('auth_token', token, {
      httpOnly: true,
      secure: isSecure,
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        shelterId: user.shelterId,
        shelter: user.shelter,
        isActive: user.isActive,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// GET /api/auth/me
router.get('/me', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      include: { shelter: true },
    });

    if (!user || !user.isActive) {
      res.status(404).json({ error: '사용자를 찾을 수 없습니다.' });
      return;
    }

    res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      shelterId: user.shelterId,
      shelter: user.shelter,
      isActive: user.isActive,
    });
  } catch (error) {
    console.error('Get me error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/auth/logout
router.post('/logout', (req: Request, res: Response): void => {
  const isSecure =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    (process.env.FRONTEND_URL || '').startsWith('https://');
  res.clearCookie('auth_token', {
    httpOnly: true,
    secure: isSecure,
    sameSite: 'lax',
    path: '/',
  });
  res.json({ message: '로그아웃되었습니다.' });
});

// POST /api/auth/forgot-password
router.post('/forgot-password', async (req: Request, res: Response): Promise<void> => {
  try {
    const { email } = req.body;
    if (!email) {
      res.status(400).json({ error: '이메일을 입력해주세요.' });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();

    // Always return 200 to prevent email enumeration attacks
    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (user && user.isActive) {
      // Delete previous unused tokens for this user (prevents token accumulation)
      await (prisma as any).passwordResetToken.deleteMany({
        where: { userId: user.id, used: false },
      });

      const token = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashResetToken(token);
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

      await (prisma as any).passwordResetToken.create({
        data: { id: crypto.randomUUID(), userId: user.id, token: tokenHash, expiresAt },
      });

      const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
      const resetLink = `${frontendUrl}/reset-password?token=${token}`;

      const DEFAULT_RESET_BODY = `<p>안녕하세요 <b>{{name}}</b>님,</p><p>비밀번호 재설정을 요청하셨습니다. 아래 링크를 클릭하여 새 비밀번호를 설정해 주세요.</p><p><a href="{{resetLink}}">{{resetLink}}</a></p><p>이 링크는 <b>1시간</b> 동안만 유효합니다.</p><p>본인이 요청하지 않으셨다면 이 이메일을 무시해 주세요.</p>`;
      const tmpl = await prisma.websiteContent.findFirst({ where: { section: 'email_password_reset' } });
      const tData = tmpl?.content ? (() => { try { return JSON.parse(tmpl.content!); } catch { return {}; } })() : {};
      const subject = String((tData.subject as string) || '[ShelterCare] 비밀번호 재설정').replace(/[\r\n]+/g, ' ');
      const html = ((tData.body as string) || DEFAULT_RESET_BODY)
        .replace(/\{\{name\}\}/g, escapeHtml(user.name))
        .replace(/\{\{resetLink\}\}/g, escapeHtml(resetLink));

      sendMail({ to: normalizedEmail, subject, html }).catch((e) => {
        console.error('Forgot password mail error:', e);
      });
    }

    res.json({ message: '이메일을 확인해주세요. 계정이 존재하면 재설정 링크가 발송됩니다.' });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/auth/reset-password
router.post('/reset-password', async (req: Request, res: Response): Promise<void> => {
  try {
    const { token, password } = req.body;
    if (!token || !password) {
      res.status(400).json({ error: '토큰과 새 비밀번호를 입력해주세요.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      res.status(400).json({ error: '비밀번호는 8자 이상 128자 이하여야 합니다.' });
      return;
    }

    const tokenHash = hashResetToken(String(token));
    const resetToken = await (prisma as any).passwordResetToken.findUnique({ where: { token: tokenHash } });
    if (!resetToken) {
      res.status(400).json({ error: '유효하지 않거나 만료된 링크입니다.' });
      return;
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: resetToken.userId },
      select: { id: true, isActive: true },
    });
    if (!targetUser || !targetUser.isActive) {
      res.status(400).json({ error: '유효하지 않거나 만료된 링크입니다.' });
      return;
    }

    const result = await (prisma as any).passwordResetToken.updateMany({
      where: { token: tokenHash, used: false, expiresAt: { gt: new Date() } },
      data: { used: true },
    });
    if (result.count !== 1) {
      res.status(400).json({ error: '유효하지 않거나 만료된 링크입니다.' });
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    await prisma.user.update({ where: { id: targetUser.id }, data: { password: hashedPassword } });

    res.json({ message: '비밀번호가 성공적으로 변경되었습니다.' });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// PUT /api/auth/profile — 본인 이름/이메일 변경 (모든 인증된 사용자)
router.put('/profile', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, email } = req.body;
    if (!name || !email) {
      res.status(400).json({ error: '이름과 이메일은 필수입니다.' });
      return;
    }
    const normalizedEmail = String(email).trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(normalizedEmail)) {
      res.status(400).json({ error: '유효하지 않은 이메일 형식입니다.' });
      return;
    }

    // 이메일 중복 확인 (본인 제외)
    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing && existing.id !== req.user!.id) {
      res.status(400).json({ error: '이미 사용 중인 이메일입니다.' });
      return;
    }

    const updated = await prisma.user.update({
      where: { id: req.user!.id },
      data: { name: name.trim(), email: normalizedEmail },
      select: { id: true, name: true, email: true, phone: true, role: true, shelterId: true, shelter: { select: { id: true, name: true } } },
    });

    res.json(updated);
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// PUT /api/auth/change-password (requires authentication)
router.put('/change-password', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      res.status(400).json({ error: '현재 비밀번호와 새 비밀번호를 입력해주세요.' });
      return;
    }
    if (typeof currentPassword !== 'string' || currentPassword.length > 128) {
      res.status(400).json({ error: '현재 비밀번호 형식이 올바르지 않습니다.' });
      return;
    }
    if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: '새 비밀번호는 8자 이상 128자 이하여야 합니다.' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) {
      res.status(404).json({ error: '사용자를 찾을 수 없습니다.' });
      return;
    }

    const isValid = await bcrypt.compare(currentPassword, user.password);
    if (!isValid) {
      res.status(400).json({ error: '현재 비밀번호가 올바르지 않습니다.' });
      return;
    }

    const hashedPassword = await bcrypt.hash(newPassword, 12);
    await prisma.user.update({ where: { id: user.id }, data: { password: hashedPassword } });

    res.json({ message: '비밀번호가 성공적으로 변경되었습니다.' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

export default router;
