import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { AuthRequest, UserRole } from '../types/index.js';

const router = Router();
const prisma = new PrismaClient();

// GET /api/content (public)
router.get('/', async (_req: Request, res: Response): Promise<void> => {
  try {
    const content = await prisma.websiteContent.findMany({
      where: { isVisible: true },
      orderBy: [{ section: 'asc' }, { order: 'asc' }],
    });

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

// GET /api/content/all (authenticated, includes hidden)
router.get('/all', authenticateToken, async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const content = await prisma.websiteContent.findMany({
      orderBy: [{ section: 'asc' }, { order: 'asc' }],
    });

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

    const item = await prisma.websiteContent.create({
      data: {
        id: uuidv4(),
        section,
        title,
        content,
        imageUrl,
        order: order || 0,
        isVisible: isVisible !== false,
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

    const item = await prisma.websiteContent.update({
      where: { id },
      data: { section, title, content, imageUrl, order, isVisible },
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
      await prisma.websiteContent.delete({ where: { id } });
    }

    res.json({ message: '삭제되었습니다.' });
  } catch (error) {
    console.error('Delete content error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

export default router;
