import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { AuthRequest, UserRole } from '../types/index.js';

const router = Router();
const prisma = new PrismaClient();

// 공개 - 자원봉사 신청 제출
router.post('/', async (req, res) => {
  try {
    const { name, email, phone, age, shelterId, availability, visitType, groupSize, visitDate, motivation } = req.body;
    if (!name || !email || !phone || !shelterId) {
      return res.status(400).json({ error: '이름, 이메일, 전화번호, 보호소는 필수입니다.' });
    }

    const shelter = await prisma.shelter.findUnique({ where: { id: shelterId } });
    if (!shelter) return res.status(404).json({ error: '보호소를 찾을 수 없습니다.' });

    const application = await prisma.volunteerApplication.create({
      data: {
        id: uuidv4(),
        name,
        email,
        phone,
        age: age ? parseInt(age) : null,
        shelterId,
        availability: availability || '상관없음',
        visitType: visitType || '개인',
        groupSize: groupSize ? parseInt(groupSize) : null,
        visitDate: visitDate || null,
        motivation,
      },
      include: { shelter: { select: { id: true, name: true } } },
    });

    res.status(201).json({ message: '자원봉사 신청이 완료되었습니다.', application });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: '신청 처리 중 오류가 발생했습니다.' });
  }
});

// 인증 필요 - 신청 목록 조회
router.get('/', authenticateToken, requireRole(
  UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN, UserRole.SHELTER_MANAGER
), async (req: any, res) => {
  try {
    const { status } = req.query;
    const where: any = {};

    if (req.user.role === UserRole.SHELTER_MANAGER) {
      if (!req.user.shelterId) {
        return res.status(403).json({ error: '보호소가 배정되지 않은 계정입니다.' });
      }
      where.shelterId = req.user.shelterId;
    } else if (req.user.role === UserRole.SHELTER_ADMIN && req.user.shelterId) {
      where.shelterId = req.user.shelterId;
    }

    if (status) where.status = (status as string).toUpperCase();

    const applications = await prisma.volunteerApplication.findMany({
      where,
      include: { shelter: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ applications });
  } catch (error) {
    res.status(500).json({ error: '조회 중 오류가 발생했습니다.' });
  }
});

// 상태 변경 (승인/거절/메모)
router.patch('/:id', authenticateToken, requireRole(
  UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN, UserRole.SHELTER_MANAGER
), async (req: any, res) => {
  try {
    const { id } = req.params;
    const { status, notes } = req.body;

    // SHELTER_MANAGER는 자신의 보호소 신청만 수정 가능 (fail-closed)
    if (req.user.role === UserRole.SHELTER_MANAGER) {
      if (!req.user.shelterId) {
        res.status(403).json({ error: '보호소가 배정되지 않은 계정입니다.' });
        return;
      }
      const application = await prisma.volunteerApplication.findUnique({ where: { id } });
      if (!application || application.shelterId !== req.user.shelterId) {
        res.status(403).json({ error: '권한이 없습니다.' });
        return;
      }
    }

    const updateData: any = {};
    if (status !== undefined) updateData.status = status;
    if (notes !== undefined) updateData.notes = notes;

    const application = await prisma.volunteerApplication.update({
      where: { id },
      data: updateData,
      include: { shelter: { select: { id: true, name: true } } },
    });

    res.json({ application });
  } catch (error: any) {
    console.error('volunteer patch error:', error);
    res.status(500).json({ error: '업데이트 중 오류가 발생했습니다.' });
  }
});

// 삭제
router.delete('/:id', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN), async (req, res) => {
  try {
    await prisma.volunteerApplication.delete({ where: { id: req.params.id } });
    res.json({ message: '삭제되었습니다.' });
  } catch (error) {
    res.status(500).json({ error: '삭제 중 오류가 발생했습니다.' });
  }
});

export default router;
