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
  'sponsor_portal_settings',
  'adopt_form_config',
  'email_password_reset',
  'email_backup_notification',
  'email_adopt_application',
  'backup_schedule',
  'app_settings',
  'mobile_app_version',
]);

function isInternalSection(section: string): boolean {
  const s = section.trim();
  return INTERNAL_ONLY_SECTIONS.has(s) || s.startsWith('shelter_medications_');
}

function sanitizeContentUrl(raw: unknown, allowLocalUploads = true): string | undefined {
  if (raw === undefined) return undefined;
  if (raw === null) return '';
  const trimmed = String(raw).trim();
  if (!trimmed) return '';
  if (allowLocalUploads && trimmed.startsWith('/uploads/')) {
    if (trimmed.includes('\\') || trimmed.includes('..') || trimmed.includes('\0')) {
      return '';
    }
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    // invalid URL
  }
  return '';
}

function sanitizeFooterContent(section: string, content: unknown): unknown {
  if (section !== 'footer' || typeof content !== 'string' || !content.trim()) return content;
  try {
    const parsed = JSON.parse(content);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      for (const key of ['facebook', 'instagram', 'youtube', 'naverBlog'] as const) {
        if (typeof parsed[key] === 'string') {
          parsed[key] = sanitizeContentUrl(parsed[key], false) ?? '';
        }
      }
      return JSON.stringify(parsed);
    }
  } catch {
    // non-JSON footer content
  }
  return content;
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
          url: sanitizeContentUrl(imageUrl) ?? '',
          caption: title,
          order: order || 0,
          isVisible: isVisible !== false,
        },
      });
      res.status(201).json(image);
      return;
    }

    const trimmedSection = typeof section === 'string' ? section.trim() : String(section ?? '').trim();
    if (!trimmedSection) {
      res.status(400).json({ error: '섹션은 필수입니다.' });
      return;
    }

    if (isInternalSection(trimmedSection) && req.user?.role !== UserRole.SUPER_ADMIN) {
      res.status(403).json({ error: '시스템 내부 설정은 최고 관리자만 변경할 수 있습니다.' });
      return;
    }

    const sanitizedContent = sanitizeFooterContent(trimmedSection, content) as string | undefined;
    const sanitizedImageUrl = imageUrl !== undefined ? sanitizeContentUrl(imageUrl) : undefined;

    const item = await prisma.websiteContent.create({
      data: {
        id: uuidv4(),
        section: trimmedSection,
        title,
        content: sanitizedContent,
        imageUrl: sanitizedImageUrl,
        order: order || 0,
        isVisible: isInternalSection(trimmedSection) ? false : isVisible !== false,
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
      const sanitizedGalleryUrl =
        url !== undefined || imageUrl !== undefined
          ? sanitizeContentUrl(url ?? imageUrl)
          : undefined;
      const image = await prisma.galleryImage.update({
        where: { id },
        data: {
          url: sanitizedGalleryUrl,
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
    const trimmedSection = section !== undefined ? String(section).trim() : undefined;
    if (trimmedSection !== undefined && !trimmedSection) {
      res.status(400).json({ error: '섹션은 비워둘 수 없습니다.' });
      return;
    }
    if (
      (isInternalSection(existing.section) || (trimmedSection && isInternalSection(trimmedSection))) &&
      req.user?.role !== UserRole.SUPER_ADMIN
    ) {
      res.status(403).json({ error: '시스템 내부 설정은 최고 관리자만 변경할 수 있습니다.' });
      return;
    }

    const targetSection = trimmedSection || existing.section.trim();
    const sanitizedContent =
      content !== undefined
        ? (sanitizeFooterContent(targetSection, content) as string)
        : undefined;
    const sanitizedImageUrl = imageUrl !== undefined ? sanitizeContentUrl(imageUrl) : undefined;

    const item = await prisma.websiteContent.update({
      where: { id },
      data: {
        ...(trimmedSection !== undefined && { section: trimmedSection }),
        title,
        content: sanitizedContent,
        imageUrl: sanitizedImageUrl,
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
