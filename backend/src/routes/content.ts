import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { AuthRequest, UserRole } from '../types/index.js';

const router = Router();
const prisma = new PrismaClient();

// GET /api/content (public — always excludes internal settings/schedules)
router.get('/', async (_req: Request, res: Response): Promise<void> => {
  try {
    const rawContent = await prisma.websiteContent.findMany({
      where: { isVisible: true },
      orderBy: [{ section: 'asc' }, { order: 'asc' }],
    });
    const content = rawContent.filter((c) => !isInternalSection(c.section));

    const gallery = await prisma.galleryImage.findMany({
      where: { isVisible: true },
      orderBy: { order: 'asc' },
    });

    res.json({ content, gallery });
  } catch (error) {
    console.error('Get content error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

const INTERNAL_ONLY_SECTIONS = new Set([
  'role_permissions',
  'email_password_reset',
  'email_backup_notification',
  'email_adopt_application',
  'backup_schedule',
  'app_settings',
  'mobile_app_version',
  'ai_config',
  'ai_audit_logs',
]);

function isInternalSection(section: string): boolean {
  return INTERNAL_ONLY_SECTIONS.has(section) || section.startsWith('shelter_medications_');
}

// GET /api/content/all (admin only; internal security settings restricted to SUPER_ADMIN)
router.get('/all', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const isSuperAdmin = req.user?.role === UserRole.SUPER_ADMIN;
    const allContent = await prisma.websiteContent.findMany({
      orderBy: [{ section: 'asc' }, { order: 'asc' }],
    });
    const content = isSuperAdmin
      ? allContent
      : allContent.filter((c) => !isInternalSection(c.section));

    const gallery = await prisma.galleryImage.findMany({
      orderBy: { order: 'asc' },
    });

    res.json({ content, gallery });
  } catch (error) {
    console.error('Get all content error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/content
router.post('/', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { section, title, content, imageUrl, order, isVisible, type } = req.body;

    if (type === 'gallery') {
      const image = await prisma.galleryImage.create({
        data: {
          id: uuidv4(),
          url: imageUrl || '',
          caption: title,
          order: order || 0,
          isVisible: isVisible !== false,
        },
      });
      res.status(201).json(image);
      return;
    }

    if (!section) {
      res.status(400).json({ error: '섹션은 필수입니다.' });
      return;
    }

    if (isInternalSection(String(section)) && req.user?.role !== UserRole.SUPER_ADMIN) {
      res.status(403).json({ error: '시스템 내부 설정은 최고 관리자만 변경할 수 있습니다.' });
      return;
    }

    const item = await prisma.websiteContent.create({
      data: {
        id: uuidv4(),
        section,
        title,
        content,
        imageUrl,
        order: order || 0,
        isVisible: isInternalSection(String(section)) ? false : isVisible !== false,
      },
    });

    res.status(201).json(item);
  } catch (error) {
    console.error('Create content error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// PUT /api/content/:id
router.put('/:id', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { section, title, content, imageUrl, order, isVisible, type, caption, url } = req.body;

    if (type === 'gallery') {
      const image = await prisma.galleryImage.update({
        where: { id },
        data: {
          url: url || imageUrl,
          caption,
          order,
          isVisible,
        },
      });
      res.json(image);
      return;
    }

    const existing = await prisma.websiteContent.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: '항목을 찾을 수 없습니다.' });
      return;
    }
    if (
      (isInternalSection(existing.section) || (section && isInternalSection(String(section)))) &&
      req.user?.role !== UserRole.SUPER_ADMIN
    ) {
      res.status(403).json({ error: '시스템 내부 설정은 최고 관리자만 변경할 수 있습니다.' });
      return;
    }

    const targetSection = section ? String(section) : existing.section;
    const item = await prisma.websiteContent.update({
      where: { id },
      data: {
        section,
        title,
        content,
        imageUrl,
        order,
        isVisible: isInternalSection(targetSection) ? false : isVisible,
      },
    });

    res.json(item);
  } catch (error) {
    console.error('Update content error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// DELETE /api/content/:id
router.delete('/:id', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { type } = req.query;

    if (type === 'gallery') {
      await prisma.galleryImage.delete({ where: { id } });
    } else {
      const existing = await prisma.websiteContent.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ error: '항목을 찾을 수 없습니다.' });
        return;
      }
      if (isInternalSection(existing.section) && req.user?.role !== UserRole.SUPER_ADMIN) {
        res.status(403).json({ error: '시스템 내부 설정은 최고 관리자만 삭제할 수 있습니다.' });
        return;
      }
      await prisma.websiteContent.delete({ where: { id } });
    }

    res.json({ message: '삭제되었습니다.' });
  } catch (error) {
    console.error('Delete content error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

export default router;
