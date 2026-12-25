import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { authenticateToken, checkPermission, requireRole, isShelterScopedRole } from '../middleware/auth.js';
import { AuthRequest, UserRole } from '../types/index.js';

const router = Router();
const prisma = new PrismaClient();

// Role hierarchy: lower number = higher authority
const ROLE_RANK: Record<string, number> = {
  [UserRole.SUPER_ADMIN]: 1,
  [UserRole.SHELTER_ADMIN]: 2,
  [UserRole.SHELTER_MANAGER]: 3,
  [UserRole.ADOPTION_TEAM]: 4,
  [UserRole.READ_ONLY]: 5,
  [UserRole.STAFF]: 5,
};

const USER_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  shelterId: true,
  isActive: true,
  createdByName: true,
  createdAt: true,
  updatedAt: true,
  shelter: { select: { id: true, name: true } },
};

// GET /api/users
router.get('/', authenticateToken, checkPermission('user_view'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const where: any = {};
    if (req.user?.role === UserRole.SHELTER_MANAGER) {
      where.role = UserRole.STAFF;
      where.shelterId = req.user.shelterId || '__NONE__';
    }

    const users = await (prisma.user as any).findMany({
      where,
      select: USER_SELECT,
      orderBy: { createdAt: 'desc' },
    });

    res.json(users);
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/users
router.post('/', authenticateToken, checkPermission('user_create'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, email, password, phone, role, shelterId } = req.body;

    if (!name || !email || !password) {
      res.status(400).json({ error: '이름, 이메일, 비밀번호는 필수입니다.' });
      return;
    }
    if (String(password).length < 8) {
      res.status(400).json({ error: '비밀번호는 최소 8자 이상이어야 합니다.' });
      return;
    }
    const normalizedEmail = String(email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      res.status(400).json({ error: '유효하지 않은 이메일 형식입니다.' });
      return;
    }
    const validRoles = Object.values(UserRole) as string[];
    if (role && !validRoles.includes(String(role))) {
      res.status(400).json({ error: '유효하지 않은 역할입니다.' });
      return;
    }

    const managerAllowedRoles = [UserRole.READ_ONLY, UserRole.STAFF];
    const resolvedRole = role
      ? String(role)
      : req.user?.role === UserRole.SHELTER_MANAGER
        ? UserRole.STAFF
        : UserRole.READ_ONLY;

    if (req.user?.role !== UserRole.SUPER_ADMIN) {
      const myRank = ROLE_RANK[req.user?.role || ''] ?? 99;
      const requestedRank = ROLE_RANK[resolvedRole] ?? 99;
      if (requestedRank <= myRank) {
        res.status(403).json({ error: '동일하거나 상위 역할의 사용자는 생성할 수 없습니다.' });
        return;
      }
      if (req.user?.role === UserRole.SHELTER_MANAGER && !managerAllowedRoles.includes(resolvedRole as UserRole)) {
        res.status(403).json({ error: '보호소 담당자는 읽기 전용 또는 케어 직원 역할만 생성할 수 있습니다.' });
        return;
      }
    }

    let resolvedShelterId = shelterId;
    if (isShelterScopedRole(req.user?.role)) {
      if (!req.user?.shelterId) {
        res.status(403).json({ error: '보호소가 배정되지 않은 계정입니다.' });
        return;
      }
      resolvedShelterId = req.user.shelterId;
    }

    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      res.status(400).json({ error: '이미 사용 중인 이메일입니다.' });
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await (prisma.user as any).create({
      data: {
        id: uuidv4(),
        name,
        email: normalizedEmail,
        password: hashedPassword,
        phone,
        role: resolvedRole,
        shelterId: resolvedShelterId,
        createdByName: req.user?.name || null,
      },
      select: USER_SELECT,
    });

    res.status(201).json(user);
  } catch (error: any) {
    if (error?.code === 'P2002') {
      res.status(400).json({ error: '이미 사용 중인 이메일입니다.' });
      return;
    }
    console.error('Create user error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// GET /api/users/:id
router.get('/:id', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const user = await (prisma.user as any).findUnique({
      where: { id },
      select: USER_SELECT,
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
router.put('/:id', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN, UserRole.SHELTER_MANAGER), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { name, email, password, phone, role, shelterId, isActive } = req.body;

    // Hierarchy check for non-self edits
    const targetForEdit = await prisma.user.findUnique({ where: { id }, select: { role: true, shelterId: true } });
    if (!targetForEdit) { res.status(404).json({ error: '사용자를 찾을 수 없습니다.' }); return; }
    if (req.user?.id !== id && req.user?.role !== UserRole.SUPER_ADMIN) {
      const myRank = ROLE_RANK[req.user?.role || ''] ?? 99;
      const targetRank = ROLE_RANK[targetForEdit.role] ?? 99;
      if (targetRank <= myRank) {
        res.status(403).json({ error: '동일하거나 상위 역할의 사용자는 수정할 수 없습니다.' });
        return;
      }
    }

    // SHELTER_MANAGER can only toggle isActive of their STAFF
    if (req.user?.role === UserRole.SHELTER_MANAGER) {
      const target = targetForEdit;
      if (!req.user.shelterId || !target || target.role !== UserRole.STAFF || target.shelterId !== req.user.shelterId) {
        res.status(403).json({ error: '권한이 없습니다.' });
        return;
      }
      if (typeof isActive !== 'boolean') {
        res.status(400).json({ error: 'isActive 값은 boolean이어야 합니다.' });
        return;
      }
      await prisma.user.update({ where: { id }, data: { isActive } });
      const updated = await (prisma.user as any).findUnique({ where: { id }, select: USER_SELECT });
      res.json(updated);
      return;
    }

    const updateData: any = {};
    if (name !== undefined) updateData.name = name;
    if (email !== undefined) {
      const normalizedEmail = String(email).trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        res.status(400).json({ error: '유효하지 않은 이메일 형식입니다.' });
        return;
      }
      updateData.email = normalizedEmail;
    }
    if (phone !== undefined) updateData.phone = phone;
    if (isActive !== undefined) updateData.isActive = isActive;
    if (password) {
      if (String(password).length < 8) {
        res.status(400).json({ error: '비밀번호는 최소 8자 이상이어야 합니다.' });
        return;
      }
      updateData.password = await bcrypt.hash(password, 12);
    }

    // SHELTER_ADMIN은 role/shelterId 변경 불가 (SUPER_ADMIN만 가능)
    if (req.user?.role === UserRole.SUPER_ADMIN) {
      if (role !== undefined) {
        const validRoles = Object.values(UserRole) as string[];
        if (!validRoles.includes(String(role))) {
          res.status(400).json({ error: '유효하지 않은 역할입니다.' });
          return;
        }
        updateData.role = role;
      }
      if (shelterId !== undefined) updateData.shelterId = shelterId;
    }

    const user = await (prisma.user as any).update({
      where: { id },
      data: updateData,
      select: USER_SELECT,
    });

    res.json(user);
  } catch (error: any) {
    if (error?.code === 'P2002') {
      res.status(400).json({ error: '이미 사용 중인 이메일입니다.' });
      return;
    }
    console.error('Update user error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// DELETE /api/users/:id (hard delete)
router.delete('/:id', authenticateToken, checkPermission('user_delete'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    // Prevent self-deletion
    if (req.user?.id === id) {
      res.status(400).json({ error: '자기 자신은 삭제할 수 없습니다.' });
      return;
    }

    // SUPER_ADMIN can delete any user (except self)
    // Others: can only delete users with a strictly lower rank
    const target = await prisma.user.findUnique({ where: { id }, select: { role: true, shelterId: true } });
    if (!target) { res.status(404).json({ error: '사용자를 찾을 수 없습니다.' }); return; }
    if (req.user?.role !== UserRole.SUPER_ADMIN) {
      const myRank = ROLE_RANK[req.user?.role || ''] ?? 99;
      const targetRank = ROLE_RANK[target.role] ?? 99;
      if (targetRank <= myRank) {
        res.status(403).json({ error: '동일하거나 상위 역할의 사용자는 삭제할 수 없습니다.' });
        return;
      }
      if (isShelterScopedRole(req.user?.role)) {
        if (!req.user?.shelterId || target.shelterId !== req.user.shelterId || target.role !== UserRole.STAFF) {
          res.status(403).json({ error: '권한이 없습니다.' });
          return;
        }
      }
    }

    // Unlink dogStatusLogs to avoid FK constraint
    await prisma.dogStatusLog.updateMany({ where: { userId: id }, data: { userId: null } });

    await prisma.user.delete({ where: { id } });

    res.json({ message: '사용자가 삭제되었습니다.' });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

export default router;
