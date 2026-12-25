import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { authenticateToken, requireRole, invalidateRoleDefaultsCache } from '../middleware/auth.js';
import { AuthRequest, UserRole } from '../types/index.js';
import { PERMISSION_KEYS, ROLE_DEFAULT_PERMISSIONS, PermissionMap } from '../constants/permissions.js';

const router = Router();
const prisma = new PrismaClient();

// ── Fixed paths FIRST (must come before /:userId) ─────────────────

// Helper: get role defaults from DB, fallback to hardcoded constants
async function getDynamicRoleDefaults(): Promise<Record<string, any>> {
  const record = await prisma.websiteContent.findFirst({
    where: { section: 'role_permissions' },
    orderBy: { updatedAt: 'desc' },
  });
  if (record) {
    try {
      const parsed = JSON.parse(record.content as string);
      // Merge with hardcoded defaults (DB wins)
      const merged: Record<string, any> = {};
      for (const role of Object.keys(ROLE_DEFAULT_PERMISSIONS)) {
        merged[role] = { ...ROLE_DEFAULT_PERMISSIONS[role], ...(parsed[role] || {}) };
      }
      return merged;
    } catch {}
  }
  return ROLE_DEFAULT_PERMISSIONS;
}

function sanitizeTemplatePermissions(raw: unknown): Record<string, boolean> {
  const sanitized: Record<string, boolean> = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const key of PERMISSION_KEYS) {
      if (typeof (raw as Record<string, unknown>)[key] === 'boolean') {
        sanitized[key] = (raw as Record<string, boolean>)[key];
      }
    }
  }
  return sanitized;
}

// GET /api/permissions/role-defaults
router.get('/role-defaults', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const defaults = await getDynamicRoleDefaults();
    res.json(defaults);
  } catch {
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// PUT /api/permissions/role-defaults
router.put('/role-defaults', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const raw = req.body?.rolePermissions;
    if (!raw || typeof raw !== 'object') {
      res.status(400).json({ error: '유효하지 않은 권한 데이터입니다.' });
      return;
    }

    // Sanitize: allow only known roles & known PERMISSION_KEYS, and keep SUPER_ADMIN locked to true
    const sanitized: Record<string, Record<string, boolean>> = {};
    for (const role of Object.keys(ROLE_DEFAULT_PERMISSIONS)) {
      const roleObj: Record<string, boolean> = {};
      for (const key of PERMISSION_KEYS) {
        if (role === UserRole.SUPER_ADMIN) {
          roleObj[key] = true;
        } else {
          const incoming = raw[role]?.[key];
          roleObj[key] = typeof incoming === 'boolean' ? incoming : ROLE_DEFAULT_PERMISSIONS[role][key];
        }
      }
      sanitized[role] = roleObj;
    }

    const existingRows = await prisma.websiteContent.findMany({
      where: { section: 'role_permissions' },
      orderBy: { updatedAt: 'desc' },
    });
    if (existingRows.length > 0) {
      const [primary, ...duplicates] = existingRows;
      await prisma.websiteContent.update({
        where: { id: primary.id },
        data: { content: JSON.stringify(sanitized), isVisible: false },
      });
      if (duplicates.length > 0) {
        await prisma.websiteContent.deleteMany({ where: { id: { in: duplicates.map((d) => d.id) } } });
      }
    } else {
      await prisma.websiteContent.create({
        data: { id: uuidv4(), section: 'role_permissions', title: 'Role Permissions', content: JSON.stringify(sanitized), isVisible: false },
      });
    }
    invalidateRoleDefaultsCache();
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/permissions/templates/:id/apply-bulk — apply template to multiple users or a whole role
router.post('/templates/:id/apply-bulk', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id: templateId } = req.params;
    const { userIds, role: targetRole } = req.body as { userIds?: string[]; role?: string };
    const changedById = req.user!.id;

    const template = await prisma.permissionTemplate.findUnique({ where: { id: templateId } });
    if (!template) { res.status(404).json({ error: '템플릿을 찾을 수 없습니다.' }); return; }

    // Resolve target user IDs
    let targets: string[] = userIds || [];
    if (targetRole) {
      const roleUsers = await prisma.user.findMany({ where: { role: targetRole as any }, select: { id: true } });
      targets = [...new Set([...targets, ...roleUsers.map(u => u.id)])];
    }
    if (targets.length === 0) { res.status(400).json({ error: '적용할 사용자가 없습니다.' }); return; }

    const templatePerms: Record<string, boolean> = JSON.parse(template.permissions);
    const roleDefaults = await getDynamicRoleDefaults();
    let appliedCount = 0;

    for (const userId of targets) {
      const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
      if (!user || user.role === UserRole.SUPER_ADMIN) continue;

      const defaults = roleDefaults[user.role] || ROLE_DEFAULT_PERMISSIONS[user.role] || {};
      const existingOverrides = await prisma.userPermission.findMany({ where: { userId } });
      const existingMap: Record<string, boolean> = {};
      existingOverrides.forEach(o => { existingMap[o.permissionKey] = o.value; });

      for (const key of PERMISSION_KEYS) {
        const newValue = templatePerms[key] ?? (defaults as any)[key] ?? false;
        const defaultValue = (defaults as any)[key] ?? false;
        const oldValue = existingMap[key] ?? defaultValue;

        if (newValue === defaultValue) {
          await prisma.userPermission.deleteMany({ where: { userId, permissionKey: key } });
        } else {
          await prisma.userPermission.upsert({
            where: { userId_permissionKey: { userId, permissionKey: key } },
            create: { id: uuidv4(), userId, permissionKey: key, value: newValue, updatedById: changedById },
            update: { value: newValue, updatedById: changedById },
          });
        }

        if (oldValue !== newValue) {
          await prisma.permissionLog.create({
            data: { id: uuidv4(), targetUserId: userId, changedById, permissionKey: key, oldValue, newValue, note: `템플릿 일괄 적용: ${template.name}` },
          });
        }
      }
      appliedCount++;
    }

    res.json({ success: true, appliedCount });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// GET /api/permissions/me
router.get('/me', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id, role } = req.user!;
    if (role === UserRole.SUPER_ADMIN) {
      res.json({ permissions: { ...ROLE_DEFAULT_PERMISSIONS.SUPER_ADMIN } });
      return;
    }
    const overrides = await prisma.userPermission.findMany({ where: { userId: id } });
    const roleDefaults = await getDynamicRoleDefaults();
    const defaultsForRole = roleDefaults[role] || {};
    const effective: Record<string, boolean> = { ...defaultsForRole };
    for (const o of overrides) {
      effective[o.permissionKey] = o.value;
    }
    res.json({ permissions: effective });
  } catch {
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// GET /api/permissions/users
router.get('/users', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const users = await prisma.user.findMany({
      select: { id: true, name: true, email: true, role: true, shelterId: true, isActive: true, createdAt: true, shelter: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json(users);
  } catch {
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// GET /api/permissions/logs/all
router.get('/logs/all', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { userId, from, to, permissionKey } = req.query;
    const where: any = {};
    if (userId) where.targetUserId = userId as string;
    if (permissionKey) where.permissionKey = permissionKey as string;
    if (from || to) {
      where.createdAt = {};
      if (from) where.createdAt.gte = new Date(from as string);
      if (to) {
        const toStr = String(to);
        where.createdAt.lte = /^\d{4}-\d{2}-\d{2}$/.test(toStr)
          ? new Date(`${toStr}T23:59:59.999Z`)
          : new Date(toStr);
      }
    }

    const logs = await prisma.permissionLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: {
        targetUser: { select: { id: true, name: true, role: true } },
        changedBy: { select: { id: true, name: true } },
      },
    });
    res.json(logs);
  } catch {
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// GET /api/permissions/templates/list
router.get('/templates/list', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const templates = await prisma.permissionTemplate.findMany({
      orderBy: { createdAt: 'asc' },
      include: { createdBy: { select: { id: true, name: true } } },
    });
    res.json(templates.map(t => ({ ...t, permissions: JSON.parse(t.permissions) })));
  } catch {
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/permissions/templates
router.post('/templates', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, description, permissions } = req.body;
    if (!name || !permissions || typeof permissions !== 'object' || Array.isArray(permissions)) {
      res.status(400).json({ error: '이름과 권한은 필수입니다.' });
      return;
    }
    const sanitizedPermissions = sanitizeTemplatePermissions(permissions);
    const template = await prisma.permissionTemplate.create({
      data: { id: uuidv4(), name, description, permissions: JSON.stringify(sanitizedPermissions), createdById: req.user!.id },
    });
    res.status(201).json({ ...template, permissions: sanitizedPermissions });
  } catch (error: any) {
    if (error.code === 'P2002') { res.status(400).json({ error: '같은 이름의 템플릿이 이미 존재합니다.' }); return; }
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// PUT /api/permissions/templates/:id
router.put('/templates/:id', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { name, description, permissions } = req.body;
    if (permissions !== undefined && (typeof permissions !== 'object' || permissions === null || Array.isArray(permissions))) {
      res.status(400).json({ error: '유효하지 않은 권한 데이터입니다.' });
      return;
    }
    const sanitizedPermissions = permissions !== undefined ? sanitizeTemplatePermissions(permissions) : undefined;
    const template = await prisma.permissionTemplate.update({
      where: { id },
      data: { name, description, ...(sanitizedPermissions !== undefined && { permissions: JSON.stringify(sanitizedPermissions) }) },
    });
    res.json({ ...template, permissions: JSON.parse(template.permissions) });
  } catch (error: any) {
    if (error.code === 'P2002') { res.status(400).json({ error: '같은 이름의 템플릿이 이미 존재합니다.' }); return; }
    if (error.code === 'P2025') { res.status(404).json({ error: '템플릿을 찾을 수 없습니다.' }); return; }
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// DELETE /api/permissions/templates/:id
router.delete('/templates/:id', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    await prisma.permissionTemplate.delete({ where: { id: req.params.id } });
    res.json({ message: '삭제되었습니다.' });
  } catch {
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// ── Parameterized paths ────────────────────────────────────────────

// GET /api/permissions/:userId
router.get('/:userId', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { userId } = req.params;
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, role: true } });
    if (!user) { res.status(404).json({ error: '사용자를 찾을 수 없습니다.' }); return; }

    const overrides = await prisma.userPermission.findMany({ where: { userId } });
    const roleDefaults = await getDynamicRoleDefaults();
    const defaultsForRole = roleDefaults[user.role] || {};
    const effective: Record<string, boolean> = { ...defaultsForRole };
    const overrideMap: Record<string, boolean> = {};
    overrides.forEach(o => { overrideMap[o.permissionKey] = o.value; effective[o.permissionKey] = o.value; });

    res.json({ user, permissions: effective, overrides: overrideMap, roleDefaults: defaultsForRole });
  } catch {
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// PUT /api/permissions/:userId
router.put('/:userId', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { userId } = req.params;
    const { permissions, note } = req.body as { permissions: Record<string, boolean>; note?: string };
    const changedById = req.user!.id;

    const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (!user) { res.status(404).json({ error: '사용자를 찾을 수 없습니다.' }); return; }
    if (user.role === UserRole.SUPER_ADMIN) {
      res.status(400).json({ error: '시스템 관리자의 권한은 변경할 수 없습니다.' });
      return;
    }

    const dynamicDefaults = await getDynamicRoleDefaults();
    const roleDefaults = dynamicDefaults[user.role] || {};
    const existingOverrides = await prisma.userPermission.findMany({ where: { userId } });
    const existingMap: Record<string, boolean> = {};
    existingOverrides.forEach(o => { existingMap[o.permissionKey] = o.value; });

    for (const key of PERMISSION_KEYS) {
      if (!(key in permissions)) continue;
      const newValue = permissions[key];
      const defaultValue = (roleDefaults as any)[key] ?? false;
      const oldValue = existingMap[key] ?? defaultValue;

      if (newValue === defaultValue) {
        await prisma.userPermission.deleteMany({ where: { userId, permissionKey: key } });
      } else {
        await prisma.userPermission.upsert({
          where: { userId_permissionKey: { userId, permissionKey: key } },
          create: { id: uuidv4(), userId, permissionKey: key, value: newValue, updatedById: changedById },
          update: { value: newValue, updatedById: changedById },
        });
      }

      if (oldValue !== newValue) {
        await prisma.permissionLog.create({
          data: {
            id: uuidv4(),
            targetUserId: userId,
            changedById,
            permissionKey: key,
            oldValue,
            newValue,
            note: note || null,
          },
        });
      }
    }

    const updatedOverrides = await prisma.userPermission.findMany({ where: { userId } });
    const updatedDynamic = await getDynamicRoleDefaults();
    const updatedEffective: Record<string, boolean> = { ...(updatedDynamic[user.role] || {}) };
    updatedOverrides.forEach(o => { updatedEffective[o.permissionKey] = o.value; });
    res.json({ permissions: updatedEffective });
  } catch (error) {
    console.error('Update permissions error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/permissions/:userId/reset
router.post('/:userId/reset', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { userId } = req.params;
    const changedById = req.user!.id;

    const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (!user) { res.status(404).json({ error: '사용자를 찾을 수 없습니다.' }); return; }
    if (user.role === UserRole.SUPER_ADMIN) {
      res.status(400).json({ error: '시스템 관리자의 권한은 변경할 수 없습니다.' });
      return;
    }

    const existing = await prisma.userPermission.findMany({ where: { userId } });
    const resetDynamic = await getDynamicRoleDefaults();
    const roleDefaults = resetDynamic[user.role] || {};

    for (const o of existing) {
      const defaultValue = (roleDefaults as any)[o.permissionKey] ?? false;
      if (o.value !== defaultValue) {
        await prisma.permissionLog.create({
          data: {
            id: uuidv4(),
            targetUserId: userId,
            changedById,
            permissionKey: o.permissionKey,
            oldValue: o.value,
            newValue: defaultValue,
            note: '역할 기본값으로 초기화',
          },
        });
      }
    }

    await prisma.userPermission.deleteMany({ where: { userId } });
    res.json({ message: '역할 기본값으로 초기화되었습니다.', permissions: roleDefaults });
  } catch {
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/permissions/:userId/apply-template
router.post('/:userId/apply-template', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { userId } = req.params;
    const { templateId } = req.body;
    const changedById = req.user!.id;

    const [user, template] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: { role: true } }),
      prisma.permissionTemplate.findUnique({ where: { id: templateId } }),
    ]);
    if (!user || !template) { res.status(404).json({ error: '찾을 수 없습니다.' }); return; }
    if (user.role === UserRole.SUPER_ADMIN) {
      res.status(400).json({ error: '시스템 관리자의 권한은 변경할 수 없습니다.' });
      return;
    }

    const templatePerms: Record<string, boolean> = JSON.parse(template.permissions);
    const applyDynamic = await getDynamicRoleDefaults();
    const roleDefaults = applyDynamic[user.role] || {};
    const existingOverrides = await prisma.userPermission.findMany({ where: { userId } });
    const existingMap: Record<string, boolean> = {};
    existingOverrides.forEach(o => { existingMap[o.permissionKey] = o.value; });

    for (const key of PERMISSION_KEYS) {
      const newValue = templatePerms[key] ?? (roleDefaults as any)[key] ?? false;
      const defaultValue = (roleDefaults as any)[key] ?? false;
      const oldValue = existingMap[key] ?? defaultValue;

      if (newValue === defaultValue) {
        await prisma.userPermission.deleteMany({ where: { userId, permissionKey: key } });
      } else {
        await prisma.userPermission.upsert({
          where: { userId_permissionKey: { userId, permissionKey: key } },
          create: { id: uuidv4(), userId, permissionKey: key, value: newValue, updatedById: changedById },
          update: { value: newValue, updatedById: changedById },
        });
      }

      if (oldValue !== newValue) {
        await prisma.permissionLog.create({
          data: {
            id: uuidv4(), targetUserId: userId, changedById,
            permissionKey: key, oldValue, newValue,
            note: `템플릿 적용: ${template.name}`,
          },
        });
      }
    }

    const updatedOverrides2 = await prisma.userPermission.findMany({ where: { userId } });
    const applyDynamic2 = await getDynamicRoleDefaults();
    const finalEffective: Record<string, boolean> = { ...(applyDynamic2[user.role] || {}) };
    updatedOverrides2.forEach(o => { finalEffective[o.permissionKey] = o.value; });
    res.json({ permissions: finalEffective });
  } catch {
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

export default router;
