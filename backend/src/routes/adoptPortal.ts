import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import rateLimit from 'express-rate-limit';
import { authenticateToken, requireRole, checkPermission } from '../middleware/auth.js';
import { AuthRequest, UserRole } from '../types/index.js';
import { sendAdoptApplicationNotification } from '../utils/adoptNotificationMail.js';
import { buildAdoptPdfFilename, generateAdoptApplicationPdf } from '../utils/adoptApplicationPdf.js';

const router = Router();
const prisma = new PrismaClient();

const isScoped = (role?: string) => role === UserRole.SHELTER_MANAGER || role === UserRole.STAFF;

async function canScopedUserAccessAnimal(
  req: AuthRequest,
  animalId: string | null | undefined
): Promise<boolean> {
  if (!isScoped(req.user?.role)) return true;
  if (!req.user?.shelterId || !animalId) return false;
  const animal = await prisma.adoptAnimal.findUnique({
    where: { id: animalId },
    select: { dogId: true },
  });
  if (!animal?.dogId) return false;
  const dog = await prisma.dog.findUnique({
    where: { id: animal.dogId },
    select: { shelterId: true },
  });
  return Boolean(dog && dog.shelterId === req.user.shelterId);
}

const ALLOWED_APP_STATUSES = new Set([
  '신규 접수',
  '전화상담 중',
  '전화상담 완료',
  '부재중',
  '재연락 필요',
  '추가 상담 필요',
  '사진 확인 중',
  '내부 검토 중',
  '최종 승인',
  '최종 확정',
  '승인',
  '확정',
  '보류',
  '불가',
  '거절',
  '취소',
  '인계 예정',
  '인계 완료',
]);

const ALLOWED_APP_DECISIONS = new Set([
  '',
  '내부 검토 중',
  '승인',
  '확정',
  '보류',
  '불가',
  '거절',
  '미선정',
  '취소',
]);

const publicApplyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { error: '신청 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.' },
  standardHeaders: false,
  legacyHeaders: false,
});

function sanitizeUrl(raw?: unknown, allowLocalUploads = true): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (allowLocalUploads && trimmed.startsWith('/uploads/')) {
    if (trimmed.includes('..') || trimmed.includes('\\') || trimmed.includes('\0')) return '';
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

function safeJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function parseDogPhotos(raw: string | null | undefined, fallbackPhoto?: string | null): string[] {
  const parsed = safeJson<unknown[]>(raw, []);
  const clean = Array.from(
    new Set((Array.isArray(parsed) ? parsed : []).map((u) => sanitizeUrl(u)).filter(Boolean))
  ).slice(0, 15);
  if (clean.length === 0 && fallbackPhoto) {
    const fb = sanitizeUrl(fallbackPhoto);
    if (fb) return [fb];
  }
  return clean;
}

function formatAnimal(a: any) {
  const parsedVideos = safeJson<string[]>(a.videos, a.video ? [a.video] : []);
  const videos = Array.isArray(parsedVideos) && parsedVideos.length > 0
    ? parsedVideos
    : (a.video ? [a.video] : []);
  return {
    ...a,
    photos: safeJson<string[]>(a.photos, []),
    videos,
    video: videos[0] || a.video || '',
  };
}

function formatApplication(a: any) {
  return {
    ...a,
    answers: safeJson<any[]>(a.answers, []),
    values: safeJson<Record<string, any>>(a.values, {}),
    homePhotos: safeJson<string[]>(a.homePhotos, []),
    reviewNotes: safeJson<any[]>(a.reviewNotes, []),
    visit: safeJson<Record<string, any>>(a.visit, {}),
  };
}

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dateAdd(date: string, days = 0, months = 0): string {
  const [y, m, d] = date.split('-').map(Number);
  const x = new Date(Date.UTC(y, m - 1 + months, 1));
  const max = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate();
  x.setUTCDate(Math.min(d, max) + days);
  return x.toISOString().slice(0, 10);
}

const FOLLOWUP_PERIODS: [string, number, number][] = [
  ['당일', 0, 0],
  ['7일 후', 7, 0],
  ['1개월 후', 0, 1],
  ['3개월 후', 0, 3],
  ['6개월 후', 0, 6],
  ['1년 후', 0, 12],
];

async function ensureSampleAnimal() {
  const count = await prisma.adoptAnimal.count();
  if (count > 0) return;

  await prisma.adoptAnimal.create({
    data: {
      id: uuidv4(),
      name: '찐빵',
      species: '강아지',
      sex: '여아',
      age: '2살 추정',
      weight: '17kg',
      status: '긴급 임시보호',
      lead: '사람 곁에 있을 때 가장 행복한 아이',
      traits: [
        '사람을 정말 좋아해요.',
        '다른 강아지들과 대체로 잘 지내요.',
        '눈치가 빠르고 새로운 것을 잘 배워요.',
        '낯선 환경에서는 조금 겁을 낼 수 있어요.',
        '친구들과 노는 것보다 사람 곁에 있는 것을 좋아해요.',
      ].join('\n'),
      health: '중성화 · 예방접종 · 산책 및 배변 습관 · 고양이와의 관계: 확인 필요',
      story: [
        '비를 피할 집도 없이 폭우를 맞고, 썩은 음식물을 먹으며 살아가던 찐빵이. 한여름 뜨거운 햇볕을 견디며 하루하루 버티던 중 케어에 구조되었어요.',
        '힘든 시간을 보냈지만 이름을 부르면 반갑게 달려와 납작 엎드려 애교를 부리는 아이예요. 아직 세상을 많이 경험하지 못해 겁을 낼 때도 있지만, 가족과 함께 하나씩 배워갈 수 있는 똑똑한 아이랍니다.',
      ].join('\n'),
      family: '찐빵이가 새로운 환경에 익숙해질 때까지 천천히 기다려주고, 사람의 따뜻한 손길과 함께 일상을 나눌 가족을 기다려요.',
      video: 'https://www.instagram.com/share/BAF20k3kqk',
      photos: JSON.stringify([
        '/uploads/care-adopt/jjimbang-1.jpg',
        '/uploads/care-adopt/jjimbang-2.jpg',
        '/uploads/care-adopt/jjimbang-3.jpg',
      ]),
    },
  });
}

// ═══════════════════════════════════════════════════════════════
// PUBLIC ENDPOINTS (No login required)
// ═══════════════════════════════════════════════════════════════

// GET /api/adopt-portal/public/form-config
router.get('/public/form-config', async (_req, res: Response): Promise<void> => {
  try {
    const rows = await prisma.websiteContent.findMany({
      where: { section: 'adopt_form_config' },
    });
    const adoptRow = rows.find((r) => r.title === 'adopt');
    const fosterRow = rows.find((r) => r.title === 'foster');
    res.json({
      adopt: adoptRow?.content ? safeJson<any>(adoptRow.content, null) : null,
      foster: fosterRow?.content ? safeJson<any>(fosterRow.content, null) : null,
    });
  } catch (error) {
    console.error('Public form-config error:', error);
    res.status(500).json({ error: '신청서 질문 구성을 불러오지 못했습니다.' });
  }
});

// GET /api/adopt-portal/public/animals
router.get('/public/animals', async (_req, res: Response): Promise<void> => {
  try {
    await ensureSampleAnimal();
    const animals = await prisma.adoptAnimal.findMany({
      where: {
        status: { notIn: ['비공개', '입양 완료'] },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ animals: animals.map(formatAnimal) });
  } catch (error) {
    console.error('Public adopt animals error:', error);
    res.status(500).json({ error: '동물 목록을 불러오지 못했습니다.' });
  }
});

// GET /api/adopt-portal/public/form-config
router.get('/public/form-config', async (_req, res: Response): Promise<void> => {
  try {
    const rows = await prisma.websiteContent.findMany({
      where: { section: 'adopt_form_config' },
    });
    const adoptRow = rows.find((r) => r.title === 'adopt');
    const fosterRow = rows.find((r) => r.title === 'foster');
    res.json({
      adopt: adoptRow?.content ? safeJson<any>(adoptRow.content, null) : null,
      foster: fosterRow?.content ? safeJson<any>(fosterRow.content, null) : null,
    });
  } catch (error) {
    console.error('Public form-config error:', error);
    res.status(500).json({ error: '신청서 질문 구성을 불러오지 못했습니다.' });
  }
});

// GET /api/adopt-portal/public/animals/:id
router.get('/public/animals/:id', async (req, res: Response): Promise<void> => {
  try {
    const animal = await prisma.adoptAnimal.findUnique({ where: { id: req.params.id } });
    if (!animal || animal.status === '비공개') {
      res.status(404).json({ error: '등록된 동물을 찾을 수 없습니다.' });
      return;
    }
    res.json({ animal: formatAnimal(animal) });
  } catch (error) {
    console.error('Public adopt animal detail error:', error);
    res.status(500).json({ error: '동물 정보를 불러오지 못했습니다.' });
  }
});

// POST /api/adopt-portal/public/applications
router.post('/public/applications', publicApplyLimiter, async (req, res: Response): Promise<void> => {
  try {
    const { animalId, type, person, phone, time, duration, reason, answers, values } = req.body;
    if (!person || !String(person).trim()) {
      res.status(400).json({ error: '신청자 이름은 필수입니다.' });
      return;
    }
    if (!phone || !String(phone).trim()) {
      res.status(400).json({ error: '연락처는 필수입니다.' });
      return;
    }

    const allowedTypes = new Set(['입양', '임시보호', '상담']);
    const resolvedType = allowedTypes.has(type) ? type : '입양';

    let validAnimalId: string | null = null;
    let resolvedAnimalName = '';
    if (animalId) {
      const target = await prisma.adoptAnimal.findUnique({ where: { id: animalId }, select: { id: true, name: true, status: true } });
      if (!target || target.status === '비공개' || target.status === '입양 완료') {
        res.status(400).json({ error: '현재 신청할 수 없는 동물입니다.' });
        return;
      }
      if (target.status === '임시보호 중' && resolvedType === '임시보호') {
        res.status(400).json({ error: '현재 임시보호 중인 아이입니다. 입양 신청 또는 상담을 이용해 주세요.' });
        return;
      }
      validAnimalId = target.id;
      resolvedAnimalName = target.name;
    } else if (values && typeof values === 'object' && values.animalName) {
      resolvedAnimalName = String(values.animalName).trim().slice(0, 80);
    }

    const sanitizedAnswers = (Array.isArray(answers) ? answers : [])
      .slice(0, 60)
      .map((item: any) => ({
        label: String(item?.label || '').trim().slice(0, 200),
        value: String(item?.value || '').trim().slice(0, 1000),
      }))
      .filter((item) => item.label || item.value);

    const serializedAnswers = JSON.stringify(sanitizedAnswers);
    const serializedValues = JSON.stringify(values && typeof values === 'object' ? values : {});
    if (serializedAnswers.length > 32768 || serializedValues.length > 32768) {
      res.status(400).json({ error: '신청서 데이터 크기가 허용 한도를 초과했습니다.' });
      return;
    }

    const created = await prisma.adoptApplication.create({
      data: {
        id: uuidv4(),
        animalId: validAnimalId,
        type: resolvedType,
        person: String(person).trim().slice(0, 60),
        phone: String(phone).trim().slice(0, 40),
        time: String(time || '').trim().slice(0, 40),
        duration: String(duration || '').trim().slice(0, 60),
        reason: String(reason || '').trim().slice(0, 2000),
        status: '신규 접수',
        answers: serializedAnswers,
        values: serializedValues,
      },
    });

    // Fire-and-forget SMTP notification email (with PDF attachment) to selected recipients
    sendAdoptApplicationNotification({
      applicationId: created.id,
      type: resolvedType,
      animalName: resolvedAnimalName || '미지정',
      person: created.person,
      phone: created.phone,
      time: created.time || undefined,
      duration: created.duration || undefined,
      reason: created.reason || undefined,
      answers: sanitizedAnswers,
      createdAt: created.createdAt,
    }).catch((mailErr) => {
      console.error('[AdoptNotificationMail] Failed to send:', mailErr);
    });

    res.status(201).json({ application: formatApplication(created) });
  } catch (error) {
    console.error('Public adopt application error:', error);
    res.status(500).json({ error: '신청 접수 중 오류가 발생했습니다.' });
  }
});

// ═══════════════════════════════════════════════════════════════
// WORKSPACE ADMIN ENDPOINTS (Login + Role protected)
// ═══════════════════════════════════════════════════════════════

// GET /api/adopt-portal/workspace
router.get(
  '/workspace',
  authenticateToken,
  checkPermission('adopt_portal_view'),
  async (_req: AuthRequest, res: Response): Promise<void> => {
    try {
      await ensureSampleAnimal();
      const [animals, applications, notes, tasks] = await Promise.all([
        prisma.adoptAnimal.findMany({ orderBy: { createdAt: 'desc' } }),
        prisma.adoptApplication.findMany({ orderBy: { createdAt: 'desc' } }),
        prisma.adoptNote.findMany({ orderBy: { createdAt: 'desc' } }),
        prisma.adoptTask.findMany({ orderBy: [{ done: 'asc' }, { date: 'asc' }] }),
      ]);
      res.json({
        animals: animals.map(formatAnimal),
        applications: applications.map(formatApplication),
        notes,
        tasks,
      });
    } catch (error) {
      console.error('Workspace load error:', error);
      res.status(500).json({ error: '워크스페이스 데이터를 불러오지 못했습니다.' });
    }
  }
);

// POST /api/adopt-portal/animals
router.post(
  '/animals',
  authenticateToken,
  checkPermission('adopt_portal_manage'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { name, species, sex, age, weight, status, lead, traits, health, story, family, video, videos, photos, dogId } = req.body;
      if (!name || !String(name).trim()) {
        res.status(400).json({ error: '동물 이름은 필수입니다.' });
        return;
      }

      const cleanDogId = typeof dogId === 'string' && dogId.trim() ? dogId.trim() : null;
      if (isScoped(req.user?.role)) {
        if (!req.user?.shelterId) {
          res.status(403).json({ error: '담당 보호소 정보가 없어 등록할 수 없습니다.' });
          return;
        }
        if (cleanDogId) {
          const linkedDog = await prisma.dog.findUnique({
            where: { id: cleanDogId },
            select: { shelterId: true },
          });
          if (!linkedDog || linkedDog.shelterId !== req.user.shelterId) {
            res.status(403).json({ error: '자신의 보호소 강아지만 연결할 수 있습니다.' });
            return;
          }
        }
      }

      const rawVideos = Array.isArray(videos) ? videos : (video ? [video] : []);
      const cleanVideos = Array.from(
        new Set(rawVideos.map((u: unknown) => sanitizeUrl(u)).filter(Boolean))
      ).slice(0, 2);

      const created = await prisma.adoptAnimal.create({
        data: {
          id: uuidv4(),
          dogId: cleanDogId,
          name: String(name).trim(),
          species: species || '강아지',
          sex: sex || '확인 필요',
          age: age || '',
          weight: weight || '',
          status: status || '임시보호·입양 모집',
          lead: lead || '',
          traits: traits || '',
          health: health || '',
          story: story || '',
          family: family || '',
          video: cleanVideos[0] || '',
          videos: JSON.stringify(cleanVideos),
          photos: JSON.stringify(
            (Array.isArray(photos) ? photos : []).map((u: unknown) => sanitizeUrl(u)).filter(Boolean).slice(0, 15)
          ),
        },
      });
      res.status(201).json({ animal: formatAnimal(created) });
    } catch (error) {
      console.error('Create adopt animal error:', error);
      res.status(500).json({ error: '동물 등록에 실패했습니다.' });
    }
  }
);

// POST /api/adopt-portal/animals/import-dog - 기존 보호소 강아지를 공개 입양 프로필로 1클릭 가져오기
router.post(
  '/animals/import-dog',
  authenticateToken,
  checkPermission('adopt_portal_manage'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { dogId, selectedPhotos } = req.body;
      if (!dogId) {
        res.status(400).json({ error: '강아지 ID가 필요합니다.' });
        return;
      }

      const dog = await prisma.dog.findUnique({
        where: { id: dogId },
        include: { shelter: { select: { name: true } } },
      });
      if (!dog) {
        res.status(404).json({ error: '보호소 강아지를 찾을 수 없습니다.' });
        return;
      }
      if (isScoped(req.user?.role) && (!req.user?.shelterId || dog.shelterId !== req.user.shelterId)) {
        res.status(403).json({ error: '자신의 보호소 강아지만 가져올 수 있습니다.' });
        return;
      }

      const existing = await prisma.adoptAnimal.findFirst({ where: { dogId } });
      if (existing) {
        res.status(409).json({ error: `"${existing.name}"은(는) 이미 입양 포털에 등록되어 있습니다.` });
        return;
      }

      if (dog.status === 'ADOPTED' || dog.status === 'DECEASED') {
        res.status(400).json({ error: '입양 완료되었거나 사망 처리된 강아지는 공개 포털로 가져올 수 없습니다.' });
        return;
      }

      const healthParts = [
        `중성화: ${dog.neutered ? '완료' : '미완료'}`,
        dog.vaccineStatus ? `예방접종: ${dog.vaccineStatus}` : null,
        dog.healthStatus ? `건강상태: ${dog.healthStatus}` : null,
      ].filter(Boolean);

      const dogPhotos = parseDogPhotos(dog.photos, dog.photo);
      const allowedSet = new Set(dogPhotos);
      const importedPhotos = Array.isArray(selectedPhotos)
        ? Array.from(
            new Set(
              selectedPhotos
                .map((u: unknown) => sanitizeUrl(u))
                .filter((u): u is string => Boolean(u) && allowedSet.has(u))
            )
          ).slice(0, 15)
        : dogPhotos;

      const created = await prisma.adoptAnimal.create({
        data: {
          id: uuidv4(),
          dogId: dog.id,
          name: dog.name,
          species: '강아지',
          sex: dog.gender === 'FEMALE' ? '여아' : '남아',
          age: dog.age != null ? `${dog.age}살` : '확인 필요',
          weight: dog.weight != null ? `${dog.weight}kg` : '',
          status: dog.status === 'FOSTER' ? '임시보호 중' : dog.fosterEligible ? '임시보호·입양 모집' : '입양 모집',
          lead: dog.breed ? `${dog.breed} · 따뜻한 가족을 기다리고 있어요.` : '따뜻한 가족을 기다리고 있어요.',
          traits: dog.character || '성격 정보를 업데이트해 주세요.',
          health: healthParts.join(' · ') || '확인 필요',
          story: dog.notes || `${dog.shelter?.name || '보호소'}에서 보호 중인 아이입니다.`,
          family: '아이의 속도에 맞춰 천천히 기다려줄 가족을 기다려요.',
          video: '',
          videos: '[]',
          photos: JSON.stringify(importedPhotos),
        },
      });

      res.status(201).json({ animal: formatAnimal(created) });
    } catch (error) {
      console.error('Import dog error:', error);
      res.status(500).json({ error: '보호소 강아지 가져오기에 실패했습니다.' });
    }
  }
);

// PUT /api/adopt-portal/animals/:id
router.put(
  '/animals/:id',
  authenticateToken,
  checkPermission('adopt_portal_manage'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const existingAnimal = await prisma.adoptAnimal.findUnique({
        where: { id: req.params.id },
        select: { id: true, dogId: true },
      });
      if (!existingAnimal) {
        res.status(404).json({ error: '동물을 찾을 수 없습니다.' });
        return;
      }
      if (isScoped(req.user?.role)) {
        if (!req.user?.shelterId || !existingAnimal.dogId) {
          res.status(403).json({ error: '담당 보호소의 동물만 수정할 수 있습니다.' });
          return;
        }
        const linkedDog = await prisma.dog.findUnique({
          where: { id: existingAnimal.dogId },
          select: { shelterId: true },
        });
        if (!linkedDog || linkedDog.shelterId !== req.user.shelterId) {
          res.status(403).json({ error: '담당 보호소의 동물만 수정할 수 있습니다.' });
          return;
        }
      }

      const { name, species, sex, age, weight, status, lead, traits, health, story, family, video, videos, photos } = req.body;

      let videoFields: { video?: string; videos?: string } = {};
      if (videos !== undefined) {
        const cleanVideos = Array.from(
          new Set((Array.isArray(videos) ? videos : []).map((u: unknown) => sanitizeUrl(u)).filter(Boolean))
        ).slice(0, 2);
        videoFields = {
          videos: JSON.stringify(cleanVideos),
          video: cleanVideos[0] || '',
        };
      } else if (video !== undefined) {
        const cleanVideo = sanitizeUrl(video);
        const cleanVideos = cleanVideo ? [cleanVideo] : [];
        videoFields = {
          videos: JSON.stringify(cleanVideos),
          video: cleanVideo,
        };
      }

      const updated = await prisma.adoptAnimal.update({
        where: { id: req.params.id },
        data: {
          ...(name !== undefined && { name: String(name).trim() }),
          ...(species !== undefined && { species }),
          ...(sex !== undefined && { sex }),
          ...(age !== undefined && { age }),
          ...(weight !== undefined && { weight }),
          ...(status !== undefined && { status }),
          ...(lead !== undefined && { lead }),
          ...(traits !== undefined && { traits }),
          ...(health !== undefined && { health }),
          ...(story !== undefined && { story }),
          ...(family !== undefined && { family }),
          ...videoFields,
          ...(photos !== undefined && {
            photos: JSON.stringify(
              (Array.isArray(photos) ? photos : []).map((u: unknown) => sanitizeUrl(u)).filter(Boolean).slice(0, 15)
            ),
          }),
        },
      });
      res.json({ animal: formatAnimal(updated) });
    } catch (error: any) {
      if (error?.code === 'P2025') {
        res.status(404).json({ error: '동물을 찾을 수 없습니다.' });
        return;
      }
      console.error('Update adopt animal error:', error);
      res.status(500).json({ error: '동물 정보 수정에 실패했습니다.' });
    }
  }
);

// DELETE /api/adopt-portal/animals/:id
router.delete(
  '/animals/:id',
  authenticateToken,
  requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      await prisma.adoptAnimal.delete({ where: { id: req.params.id } });
      res.json({ message: '삭제되었습니다.' });
    } catch (error: any) {
      if (error?.code === 'P2025') {
        res.status(404).json({ error: '동물을 찾을 수 없습니다.' });
        return;
      }
      console.error('Delete adopt animal error:', error);
      res.status(500).json({ error: '삭제에 실패했습니다.' });
    }
  }
);

// DELETE /api/adopt-portal/applications/:id (스팸/테스트 신청 삭제 — 관리자)
router.delete(
  '/applications/:id',
  authenticateToken,
  requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      await prisma.adoptApplication.delete({ where: { id: req.params.id } });
      res.json({ message: '신청서가 삭제되었습니다.' });
    } catch (error: any) {
      if (error?.code === 'P2025') {
        res.status(404).json({ error: '신청서를 찾을 수 없습니다.' });
        return;
      }
      console.error('Delete application error:', error);
      res.status(500).json({ error: '신청서 삭제에 실패했습니다.' });
    }
  }
);

// PUT /api/adopt-portal/applications/:id
router.put(
  '/applications/:id',
  authenticateToken,
  checkPermission('adopt_portal_manage'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { status, homePhotos, photosReviewed, reviewNotes, decision, decisionReason, visit } = req.body;
      const existing = await prisma.adoptApplication.findUnique({ where: { id: req.params.id } });
      if (!existing) {
        res.status(404).json({ error: '신청서를 찾을 수 없습니다.' });
        return;
      }
      if (!(await canScopedUserAccessAnimal(req, existing.animalId))) {
        res.status(403).json({ error: '담당 보호소의 신청서만 수정할 수 있습니다.' });
        return;
      }

      const data: any = {};
      if (status !== undefined) {
        if (typeof status !== 'string' || !ALLOWED_APP_STATUSES.has(status)) {
          res.status(400).json({ error: '허용되지 않는 신청 상태입니다.' });
          return;
        }
        data.status = status;
      }
      if (homePhotos !== undefined) {
        data.homePhotos = JSON.stringify(
          (Array.isArray(homePhotos) ? homePhotos : [])
            .map((u: unknown) => sanitizeUrl(u))
            .filter(Boolean)
            .slice(0, 12)
        );
      }
      if (photosReviewed !== undefined) data.photosReviewed = Boolean(photosReviewed);
      if (reviewNotes !== undefined) data.reviewNotes = JSON.stringify(Array.isArray(reviewNotes) ? reviewNotes : []);
      if (decision !== undefined) {
        if (typeof decision !== 'string' || !ALLOWED_APP_DECISIONS.has(decision)) {
          res.status(400).json({ error: '허용되지 않는 결정 값입니다.' });
          return;
        }
        data.decision = decision;
      }
      if (decisionReason !== undefined) data.decisionReason = decisionReason;
      if (visit !== undefined) data.visit = JSON.stringify(visit && typeof visit === 'object' ? visit : {});

      const updated = await prisma.adoptApplication.update({
        where: { id: req.params.id },
        data,
      });

      // If visit date scheduled, sync handoff task
      if (visit && visit.date) {
        await prisma.adoptTask.deleteMany({
          where: { applicationId: updated.id, type: '직접 인계 및 가정방문', done: false },
        });
        await prisma.adoptTask.create({
          data: {
            id: uuidv4(),
            applicationId: updated.id,
            animalId: updated.animalId,
            type: '직접 인계 및 가정방문',
            title: `${updated.person} · ${visit.time || ''} · ${visit.staff || req.user?.name || ''}`.trim(),
            date: visit.date,
            done: false,
          },
        });
      }

      // If decision changed away from 확정/승인, cancel pending handoff task
      if (decision !== undefined && decision !== '확정' && decision !== '승인') {
        await prisma.adoptTask.deleteMany({
          where: { applicationId: updated.id, type: '직접 인계 및 가정방문', done: false },
        });
      }

      res.json({ application: formatApplication(updated) });
    } catch (error) {
      console.error('Update application error:', error);
      res.status(500).json({ error: '신청서 업데이트에 실패했습니다.' });
    }
  }
);

// POST /api/adopt-portal/applications/:id/finish-handoff
router.post(
  '/applications/:id/finish-handoff',
  authenticateToken,
  checkPermission('adopt_portal_manage'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { actual, note, checks } = req.body;
      const appRecord = await prisma.adoptApplication.findUnique({ where: { id: req.params.id } });
      if (!appRecord) {
        res.status(404).json({ error: '신청서를 찾을 수 없습니다.' });
        return;
      }
      if (appRecord.status === '인계 완료') {
        res.status(400).json({ error: '이미 인계 완료 처리된 신청서입니다.' });
        return;
      }
      if (appRecord.type === '상담') {
        res.status(400).json({ error: '상담 신청은 인계 완료 처리할 수 없습니다.' });
        return;
      }
      if (!appRecord.animalId) {
        res.status(400).json({ error: '동물이 지정되지 않은 신청서입니다.' });
        return;
      }
      if (appRecord.decision !== '확정' && appRecord.decision !== '승인') {
        res.status(400).json({ error: '내부 최종 확정 후 인계 완료할 수 있습니다.' });
        return;
      }
      if (!actual || !/^\d{4}-\d{2}-\d{2}$/.test(String(actual))) {
        res.status(400).json({ error: '실제 인계일을 YYYY-MM-DD 형식으로 입력해 주세요.' });
        return;
      }

      const animal = await prisma.adoptAnimal.findUnique({ where: { id: appRecord.animalId } });
      if (!animal) {
        res.status(404).json({ error: '대상 동물을 찾을 수 없습니다.' });
        return;
      }

      if (isScoped(req.user?.role)) {
        if (!req.user?.shelterId || !animal.dogId) {
          res.status(403).json({ error: '담당 보호소의 동물만 인계 완료 처리할 수 있습니다.' });
          return;
        }
        const targetDog = await prisma.dog.findUnique({
          where: { id: animal.dogId },
          select: { shelterId: true },
        });
        if (!targetDog || targetDog.shelterId !== req.user.shelterId) {
          res.status(403).json({ error: '담당 보호소의 동물만 인계 완료 처리할 수 있습니다.' });
          return;
        }
      }

      const prevVisit = safeJson<Record<string, any>>(appRecord.visit, {});
      const nextVisit = { ...prevVisit, actual, note: note || '', checks: checks || [] };
      const values = safeJson<Record<string, any>>(appRecord.values, {});
      const actualDateObj = new Date(`${actual}T00:00:00.000Z`);

      await prisma.$transaction(async (tx) => {
        await tx.adoptApplication.update({
          where: { id: appRecord.id },
          data: { status: '인계 완료', visit: JSON.stringify(nextVisit) },
        });

        await tx.adoptTask.updateMany({
          where: { applicationId: appRecord.id, type: '직접 인계 및 가정방문' },
          data: { done: true },
        });

        if (appRecord.type === '입양') {
          await tx.adoptAnimal.update({
            where: { id: animal.id },
            data: { status: '입양 완료', adoptDate: actual, adopter: appRecord.person, recurring: true },
          });
          await tx.adoptTask.deleteMany({
            where: { animalId: animal.id, auto: true, done: false },
          });
          for (let i = 0; i < FOLLOWUP_PERIODS.length; i++) {
            const [label, d, m] = FOLLOWUP_PERIODS[i];
            await tx.adoptTask.create({
              data: {
                id: uuidv4(),
                applicationId: appRecord.id,
                animalId: animal.id,
                type: '입양 후 연락',
                title: `${label} 근황 확인`,
                date: dateAdd(actual, d, m),
                done: false,
                auto: true,
                repeat: i === FOLLOWUP_PERIODS.length - 1,
              },
            });
          }

          // 양방향 동기화: 연결된 보호소 Dog 레코드도 입양 완료 처리
          if (animal.dogId) {
            const linkedDog = await tx.dog.findUnique({ where: { id: animal.dogId } });
            if (linkedDog) {
              const prevCageId = linkedDog.cageId;
              await tx.dog.update({
                where: { id: linkedDog.id },
                data: { status: 'ADOPTED', adopted: true, adoptionDate: actualDateObj, cageId: null },
              });
              if (prevCageId) {
                const remainingCount = await tx.dog.count({ where: { cageId: prevCageId } });
                await tx.cage.update({
                  where: { id: prevCageId },
                  data: { status: remainingCount > 0 ? 'OCCUPIED' : 'EMPTY', lastUpdated: new Date() },
                });
              }
              await tx.adoptionRecord.upsert({
                where: { dogId: linkedDog.id },
                create: {
                  id: uuidv4(),
                  dogId: linkedDog.id,
                  adopterName: appRecord.person,
                  adopterContact: appRecord.phone || null,
                  adoptionDate: actualDateObj,
                  notes: note || 'CARE ADOPT 포털 인계 완료',
                },
                update: {
                  adopterName: appRecord.person,
                  adopterContact: appRecord.phone || null,
                  adoptionDate: actualDateObj,
                  notes: note || 'CARE ADOPT 포털 인계 완료',
                },
              });
              await tx.fosterRecord.updateMany({
                where: { dogId: linkedDog.id, status: 'ACTIVE' },
                data: { status: 'ENDED', endDate: actualDateObj },
              });
              await tx.dogStatusLog.create({
                data: {
                  id: uuidv4(),
                  dogId: linkedDog.id,
                  status: 'ADOPTED',
                  notes: `CARE ADOPT 입양 인계: ${appRecord.person}`,
                  userId: req.user?.id,
                },
              });
            }
          }
        } else {
          await tx.adoptAnimal.update({
            where: { id: animal.id },
            data: { status: '임시보호 중' },
          });
          if (values?.endType === '종료일 지정' && values?.end && values.end >= actual) {
            await tx.adoptTask.create({
              data: {
                id: uuidv4(),
                applicationId: appRecord.id,
                animalId: animal.id,
                type: '임시보호 종료',
                title: '임시보호 종료 확인',
                date: values.end,
                done: false,
              },
            });
          }

          // 양방향 동기화: 연결된 보호소 Dog 레코드도 임시보호 처리
          if (animal.dogId) {
            const linkedDog = await tx.dog.findUnique({ where: { id: animal.dogId } });
            if (linkedDog) {
              const prevCageId = linkedDog.cageId;
              await tx.dog.update({
                where: { id: linkedDog.id },
                data: { status: 'FOSTER', cageId: null },
              });
              if (prevCageId) {
                const remainingCount = await tx.dog.count({ where: { cageId: prevCageId } });
                await tx.cage.update({
                  where: { id: prevCageId },
                  data: { status: remainingCount > 0 ? 'OCCUPIED' : 'EMPTY', lastUpdated: new Date() },
                });
              }
              await tx.fosterRecord.updateMany({
                where: { dogId: linkedDog.id, status: 'ACTIVE' },
                data: { status: 'ENDED', endDate: actualDateObj },
              });
              await tx.fosterRecord.create({
                data: {
                  id: uuidv4(),
                  dogId: linkedDog.id,
                  fosterName: appRecord.person,
                  fosterContact: appRecord.phone || null,
                  fosterAddress: prevVisit?.address || null,
                  startDate: actualDateObj,
                  notes: note || 'CARE ADOPT 포털 임시보호 인계',
                  status: 'ACTIVE',
                },
              });
              await tx.dogStatusLog.create({
                data: {
                  id: uuidv4(),
                  dogId: linkedDog.id,
                  status: 'FOSTER',
                  notes: `CARE ADOPT 임시보호 인계: ${appRecord.person}`,
                  userId: req.user?.id,
                },
              });
            }
          }
        }

        await tx.adoptNote.create({
          data: {
            id: uuidv4(),
            applicationId: appRecord.id,
            animalId: animal.id,
            person: appRecord.person,
            date: actual,
            method: '대면',
            content: `직접 인계 및 가정방문 완료. ${note || ''}`.trim(),
            staff: req.user?.name || '활동가',
          },
        });
      });

      res.json({ success: true });
    } catch (error) {
      console.error('Finish handoff error:', error);
      res.status(500).json({ error: '인계 완료 처리 중 오류가 발생했습니다.' });
    }
  }
);

// POST /api/adopt-portal/notes
router.post(
  '/notes',
  authenticateToken,
  checkPermission('adopt_portal_manage'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { animalId, applicationId, person, date, method, content, followup, nextDate, result } = req.body;
      if (!content || !String(content).trim()) {
        res.status(400).json({ error: '상담 내용을 입력해 주세요.' });
        return;
      }

      const resolvedMethod = result && result !== '상담 완료' ? `${method || '전화'} (${result})` : (method || '전화');
      const created = await prisma.adoptNote.create({
        data: {
          id: uuidv4(),
          animalId: animalId || null,
          applicationId: applicationId || null,
          person: person || '',
          date: date || todayStr(),
          method: resolvedMethod,
          content: String(content).trim(),
          followup: followup || '',
          staff: req.user?.name || '활동가',
        },
      });

      if (nextDate) {
        await prisma.adoptTask.create({
          data: {
            id: uuidv4(),
            animalId: animalId || null,
            applicationId: applicationId || null,
            type: '재연락',
            title: `${person || '신청자'} 상담 재연락`,
            date: nextDate,
            done: false,
          },
        });
      }

      if (applicationId && result) {
        const app = await prisma.adoptApplication.findUnique({ where: { id: applicationId } });
        if (app && app.decision !== '확정' && app.decision !== '승인' && app.status !== '인계 완료') {
          await prisma.adoptApplication.update({
            where: { id: applicationId },
            data: { status: result === '상담 완료' ? '전화상담 완료' : result },
          });
        }
      }

      res.status(201).json({ note: created });
    } catch (error) {
      console.error('Create note error:', error);
      res.status(500).json({ error: '상담 기록 저장에 실패했습니다.' });
    }
  }
);

// POST /api/adopt-portal/tasks
router.post(
  '/tasks',
  authenticateToken,
  checkPermission('adopt_portal_manage'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { animalId, applicationId, type, title, date } = req.body;
      if (!title || !date) {
        res.status(400).json({ error: '일정 이름과 날짜는 필수입니다.' });
        return;
      }
      const created = await prisma.adoptTask.create({
        data: {
          id: uuidv4(),
          animalId: animalId || null,
          applicationId: applicationId || null,
          type: type || '전화상담',
          title: String(title).trim(),
          date,
          done: false,
        },
      });
      res.status(201).json({ task: created });
    } catch (error) {
      console.error('Create task error:', error);
      res.status(500).json({ error: '일정 등록에 실패했습니다.' });
    }
  }
);

// POST /api/adopt-portal/tasks/:id/complete
router.post(
  '/tasks/:id/complete',
  authenticateToken,
  checkPermission('adopt_portal_manage'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { result, nextDate, note, received } = req.body;
      const task = await prisma.adoptTask.findUnique({ where: { id: req.params.id } });
      if (!task) {
        res.status(404).json({ error: '일정을 찾을 수 없습니다.' });
        return;
      }

      const retry = ['부재중', '재연락 필요', '추가 상담 필요'].includes(result);
      if (retry && !nextDate) {
        res.status(400).json({ error: '재연락 날짜를 선택해 주세요.' });
        return;
      }

      const animal = task.animalId ? await prisma.adoptAnimal.findUnique({ where: { id: task.animalId } }) : null;

      await prisma.$transaction(async (tx) => {
        await tx.adoptTask.update({ where: { id: task.id }, data: { done: true } });

        await tx.adoptNote.create({
          data: {
            id: uuidv4(),
            animalId: task.animalId,
            applicationId: task.applicationId,
            person: animal?.adopter || '',
            date: todayStr(),
            method: task.type,
            content: `${result || '업무 완료'}${note ? ' · ' + note : ''}${received ? ' · 사진·영상 수신 완료' : ''}`,
            followup: nextDate ? `재연락: ${nextDate}` : '',
            staff: req.user?.name || '활동가',
          },
        });

        if (retry && nextDate) {
          await tx.adoptTask.create({
            data: {
              id: uuidv4(),
              animalId: task.animalId,
              applicationId: task.applicationId,
              type: task.type,
              title: `${task.title} (재연락)`,
              date: nextDate,
              done: false,
            },
          });
        } else {
          if (nextDate) {
            await tx.adoptTask.create({
              data: {
                id: uuidv4(),
                animalId: task.animalId,
                applicationId: task.applicationId,
                type: '재연락',
                title: '추가 연락',
                date: nextDate,
                done: false,
              },
            });
          }
          if (task.repeat && animal?.recurring) {
            await tx.adoptTask.create({
              data: {
                id: uuidv4(),
                animalId: task.animalId,
                applicationId: task.applicationId,
                type: task.type,
                title: '6개월 정기 근황 확인',
                date: dateAdd(task.date, 0, 6),
                done: false,
                auto: true,
                repeat: true,
              },
            });
          }
        }
      });

      res.json({ success: true });
    } catch (error) {
      console.error('Complete task error:', error);
      res.status(500).json({ error: '일정 완료 처리에 실패했습니다.' });
    }
  }
);

// DELETE /api/adopt-portal/tasks/:id
router.delete(
  '/tasks/:id',
  authenticateToken,
  checkPermission('adopt_portal_manage'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      await prisma.adoptTask.delete({ where: { id: req.params.id } });
      res.json({ message: '일정이 삭제되었습니다.' });
    } catch (error: any) {
      if (error?.code === 'P2025') {
        res.status(404).json({ error: '일정을 찾을 수 없습니다.' });
        return;
      }
      console.error('Delete task error:', error);
      res.status(500).json({ error: '일정 삭제에 실패했습니다.' });
    }
  }
);

// GET /api/adopt-portal/applications/:id/pdf — 신청서 PDF 다운로드
router.get(
  '/applications/:id/pdf',
  authenticateToken,
  checkPermission('adopt_portal_view'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const appRecord = await prisma.adoptApplication.findUnique({
        where: { id: req.params.id },
      });
      if (!appRecord) {
        res.status(404).json({ error: '신청서를 찾을 수 없습니다.' });
        return;
      }
      if (!(await canScopedUserAccessAnimal(req, appRecord.animalId))) {
        res.status(403).json({ error: '담당 보호소의 신청서만 다운로드할 수 있습니다.' });
        return;
      }

      let animalName = '미지정';
      if (appRecord.animalId) {
        const animal = await prisma.adoptAnimal.findUnique({
          where: { id: appRecord.animalId },
          select: { name: true },
        });
        if (animal?.name) animalName = animal.name;
      } else {
        const vals = safeJson<Record<string, any>>(appRecord.values, {});
        if (vals.animalName) animalName = String(vals.animalName);
      }

      const answers = safeJson<{ label?: string; value?: string }[]>(appRecord.answers, []);
      const pdfBuffer = await generateAdoptApplicationPdf({
        applicationId: appRecord.id,
        type: appRecord.type,
        animalName,
        person: appRecord.person,
        phone: appRecord.phone,
        time: appRecord.time || undefined,
        duration: appRecord.duration || undefined,
        reason: appRecord.reason || undefined,
        answers,
        createdAt: appRecord.createdAt,
      });

      const filename = buildAdoptPdfFilename({
        type: appRecord.type,
        animalName,
        person: appRecord.person,
        createdAt: appRecord.createdAt,
      });

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="application.pdf"; filename*=UTF-8''${encodeURIComponent(filename)}`
      );
      res.send(pdfBuffer);
    } catch (error) {
      console.error('Download application PDF error:', error);
      res.status(500).json({ error: 'PDF 생성 중 오류가 발생했습니다.' });
    }
  }
);

// ═══════════════════════════════════════════════════════════════
// FORM CONFIG MANAGEMENT (입양 / 임시보호 신청서 질문 관리)
// ═══════════════════════════════════════════════════════════════

const ALLOWED_QUESTION_KINDS = new Set([
  'text',
  'tel',
  'email',
  'date',
  'select',
  'radio',
  'checkboxes',
  'area',
  'check',
]);

const CORE_REQUIRED_KEYS = ['person', 'phone', 'animalName'];

function sanitizeFormConfigPayload(body: any): {
  error?: string;
  config?: { intro: string; groups: any[]; updatedAt: string };
} {
  const intro = typeof body?.intro === 'string' ? body.intro.slice(0, 4000) : '';
  const rawGroups = body?.groups;
  if (!Array.isArray(rawGroups) || rawGroups.length === 0) {
    return { error: '최소 1개 이상의 질문 섹션이 필요합니다.' };
  }
  if (rawGroups.length > 15) {
    return { error: '질문 섹션은 최대 15개까지 설정할 수 있습니다.' };
  }

  const seenKeys = new Set<string>();
  let totalQuestions = 0;
  const groups: any[] = [];

  for (let gi = 0; gi < rawGroups.length; gi++) {
    const rawGroup = rawGroups[gi];
    const title = typeof rawGroup?.title === 'string' ? rawGroup.title.trim().slice(0, 120) : '';
    if (!title) {
      return { error: `${gi + 1}번째 섹션의 제목을 입력해 주세요.` };
    }
    const rawQuestions = Array.isArray(rawGroup?.questions) ? rawGroup.questions : [];
    const questions: any[] = [];

    for (let qi = 0; qi < rawQuestions.length; qi++) {
      const rq = rawQuestions[qi];
      totalQuestions += 1;
      if (totalQuestions > 100) {
        return { error: '질문은 최대 100개까지 등록할 수 있습니다.' };
      }

      const label = typeof rq?.label === 'string' ? rq.label.trim().slice(0, 600) : '';
      if (!label) {
        return { error: `"${title}" 섹션의 ${qi + 1}번째 질문 내용을 입력해 주세요.` };
      }

      let key = typeof rq?.key === 'string' ? rq.key.trim().replace(/[^a-zA-Z0-9_-]/g, '') : '';
      if (!key) key = `q_${uuidv4().slice(0, 8)}`;
      if (seenKeys.has(key)) {
        key = `${key}_${qi + 1}`;
      }
      seenKeys.add(key);

      const kind = ALLOWED_QUESTION_KINDS.has(rq?.kind) ? rq.kind : 'text';
      const rawOpts = Array.isArray(rq?.opts) ? rq.opts : [];
      const opts = rawOpts
        .map((o: unknown) => String(o ?? '').trim().slice(0, 200))
        .filter(Boolean)
        .slice(0, 30);

      if (['radio', 'checkboxes', 'select'].includes(kind) && opts.length === 0) {
        return { error: `"${label.slice(0, 30)}" 질문의 선택 항목을 1개 이상 입력해 주세요.` };
      }

      const reqFlag = CORE_REQUIRED_KEYS.includes(key) ? true : Boolean(rq?.req);
      const allowOther = kind === 'radio' ? Boolean(rq?.allowOther) : false;
      const requireAgree = kind === 'radio' ? Boolean(rq?.requireAgree) : false;
      const placeholder =
        typeof rq?.placeholder === 'string' ? rq.placeholder.trim().slice(0, 200) : '';

      questions.push({
        key,
        label,
        kind,
        opts,
        req: reqFlag,
        ...(allowOther ? { allowOther: true } : {}),
        ...(requireAgree ? { requireAgree: true } : {}),
        ...(placeholder ? { placeholder } : {}),
      });
    }

    if (questions.length === 0) {
      return { error: `"${title}" 섹션에 최소 1개 이상의 질문이 필요합니다.` };
    }
    groups.push({ title, questions });
  }

  for (const coreKey of CORE_REQUIRED_KEYS) {
    if (!seenKeys.has(coreKey)) {
      return { error: `기본 필수 항목(${coreKey})은 삭제할 수 없습니다.` };
    }
  }

  return {
    config: {
      intro,
      groups,
      updatedAt: new Date().toISOString(),
    },
  };
}

// PUT /api/adopt-portal/form-config/:type ('adopt' | 'foster')
router.put(
  '/form-config/:type',
  authenticateToken,
  checkPermission('adopt_portal_manage'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const formType = req.params.type;
      if (formType !== 'adopt' && formType !== 'foster') {
        res.status(400).json({ error: '지원하지 않는 신청서 유형입니다.' });
        return;
      }

      const { error, config } = sanitizeFormConfigPayload(req.body);
      if (error || !config) {
        res.status(400).json({ error: error || '잘못된 질문 구성입니다.' });
        return;
      }

      const existing = await prisma.websiteContent.findFirst({
        where: { section: 'adopt_form_config', title: formType },
      });

      if (existing) {
        await prisma.websiteContent.update({
          where: { id: existing.id },
          data: {
            content: JSON.stringify(config),
            isVisible: false,
          },
        });
      } else {
        await prisma.websiteContent.create({
          data: {
            section: 'adopt_form_config',
            title: formType,
            content: JSON.stringify(config),
            order: formType === 'adopt' ? 1 : 2,
            isVisible: false,
          },
        });
      }

      res.json({ type: formType, config });
    } catch (error) {
      console.error('Save adopt form-config error:', error);
      res.status(500).json({ error: '신청서 질문 구성을 저장하지 못했습니다.' });
    }
  }
);

// DELETE /api/adopt-portal/form-config/:type (reset to built-in default)
router.delete(
  '/form-config/:type',
  authenticateToken,
  checkPermission('adopt_portal_manage'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const formType = req.params.type;
      if (formType !== 'adopt' && formType !== 'foster') {
        res.status(400).json({ error: '지원하지 않는 신청서 유형입니다.' });
        return;
      }

      await prisma.websiteContent.deleteMany({
        where: { section: 'adopt_form_config', title: formType },
      });

      res.json({ message: '기본 질문 구성으로 초기화되었습니다.' });
    } catch (error) {
      console.error('Reset adopt form-config error:', error);
      res.status(500).json({ error: '초기화 중 오류가 발생했습니다.' });
    }
  }
);

export default router;
