import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { AuthRequest, UserRole } from '../types/index.js';

const router = Router();
const prisma = new PrismaClient();

// GET /api/users
router.get('/', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN), async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        shelterId: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        shelter: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json(users);
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/users
router.post('/', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, email, password, phone, role, shelterId } = req.body;

    if (!name || !email || !password) {
      res.status(400).json({ error: '이름, 이메일, 비밀번호는 필수입니다.' });
      return;
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      res.status(400).json({ error: '이미 사용 중인 이메일입니다.' });
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        id: uuidv4(),
        name,
        email,
        password: hashedPassword,
        phone,
        role: role || 'READ_ONLY',
        shelterId,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        shelterId: true,
        isActive: true,
        createdAt: true,
        shelter: { select: { id: true, name: true } },
      },
    });

    res.status(201).json(user);
  } catch (error) {
    console.error('Create user error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// GET /api/users/:id
router.get('/:id', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        shelterId: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        shelter: { select: { id: true, name: true } },
      },
    });

    if (!user) {
      res.status(404).json({ error: '사용자를 찾을 수 없습니다.' });
      return;
    }

    res.json(user);
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// PUT /api/users/:id
router.put('/:id', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { name, email, password, phone, role, shelterId, isActive } = req.body;

    const updateData: any = { name, email, phone, role, shelterId, isActive };
    if (password) {
      updateData.password = await bcrypt.hash(password, 10);
    }

    const user = await prisma.user.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        shelterId: true,
        isActive: true,
        createdAt: true,
        shelter: { select: { id: true, name: true } },
      },
    });

    res.json(user);
  } catch (error) {
    console.error('Update user error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// DELETE /api/users/:id (soft delete)
router.delete('/:id', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    await prisma.user.update({
      where: { id },
      data: { isActive: false },
    });

    res.json({ message: '사용자가 비활성화되었습니다.' });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

export default router;
