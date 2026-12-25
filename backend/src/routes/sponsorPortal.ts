import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import multer from 'multer';
import sharp from 'sharp';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';
import { authenticateToken, checkPermission } from '../middleware/auth.js';
import { AuthRequest, UserRole } from '../types/index.js';
import { getEffectivePermissions, ROLE_DEFAULT_PERMISSIONS } from '../constants/permissions.js';

const router = Router();
const prisma = new PrismaClient();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SPONSOR_UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads', 'sponsor');
const SETTINGS_SECTION = 'sponsor_portal_settings';
const PROTECTED_MEDIA_FILES = new Set(['sponsor-hero.mp4', 'sponsor-hero-poster.jpg']);

if (!fs.existsSync(SPONSOR_UPLOAD_DIR)) {
  fs.mkdirSync(SPONSOR_UPLOAD_DIR, { recursive: true });
}

const VALID_STATUSES = ['긴급 구조 · 치료', '치료 · 회복 중', '장기 보호'] as const;
const GLOBAL_SPONSOR_ROLES = new Set<string>([
  UserRole.SUPER_ADMIN,
  UserRole.SHELTER_ADMIN,
  UserRole.ADOPTION_TEAM,
]);

export interface SponsorPortalSettings {
  defaultSponsorUrl: string;
  bankName: string;
  bankAccount: string;
  bankHolder: string;
  bankDepositNote: string;
  heroHeadline: string;
  heroDescription: string;
}

const DEFAULT_SETTINGS: SponsorPortalSettings = {
  defaultSponsorUrl: 'https://link.inpock.co.kr/carekorea',
  bankName: '하나은행',
  bankAccount: '350-910009-45704',
  bankHolder: '사단법인 동물권단체케어',
  bankDepositNote: '입금 시 *구조예금* 또는 아이 이름으로 표기해 주세요',
  heroHeadline: '구조는 끝이 아니라, 긴 기다림의 시작입니다',
  heroDescription:
    '차가운 철장과 어두운 현장에서 가까스로 목숨을 건졌지만, 아픈 몸과 깊은 상처 때문에 쉽게 가족을 만나지 못하는 아이들이 있습니다.\n당장 집으로 데려오지 못하더라도, 평생의 가족을 만나는 그날까지 한 사람의 이름으로 곁을 지켜주는 대모, 대부가 되어주세요.',
};

function safeJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function sanitizeMediaUrl(raw?: string, allowLocalUploads = true): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (allowLocalUploads && trimmed.startsWith('/uploads/')) {
    const normalized = path.posix.normalize(trimmed.replace(/\\/g, '/'));
    if (!normalized.startsWith('/uploads/') || normalized.includes('..') || normalized.includes('\0')) {
      return '';
    }
    return normalized;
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

function isValidVideoBuffer(buf: Buffer, mimetype: string): boolean {
  if (!buf || buf.length < 12) return false;
  if (mimetype === 'video/webm') {
    // EBML header: 1A 45 DF A3
    return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
  }
  // MP4 / QuickTime MOV: ISO Base Media File Format ('ftyp' at offset 4, or 'moov'/'mdat'/'wide'/'free')
  const box = buf.subarray(4, 8).toString('ascii');
  return box === 'ftyp' || box === 'moov' || box === 'mdat' || box === 'wide' || box === 'free';
}

function detectVideoType(url: string): string {
  if (!url) return '';
  if (url.startsWith('/uploads/')) return 'upload';
  const lower = url.toLowerCase();
  if (lower.includes('youtube.com/') || lower.includes('youtu.be/')) return 'youtube';
  if (lower.includes('vimeo.com/')) return 'vimeo';
  if (lower.includes('instagram.com/')) return 'instagram';
  if (/\.(mp4|webm|mov)(\?.*)?$/i.test(lower)) return 'upload';
  return 'link';
}

async function readSettings(): Promise<SponsorPortalSettings> {
  const row = await prisma.websiteContent.findFirst({
    where: { section: SETTINGS_SECTION },
    orderBy: { updatedAt: 'desc' },
  });
  if (!row?.content) return { ...DEFAULT_SETTINGS };
  const parsed = safeJson<Partial<SponsorPortalSettings>>(row.content, {});
  const cleanUrl = sanitizeMediaUrl(parsed.defaultSponsorUrl, false);
  return {
    defaultSponsorUrl: cleanUrl || DEFAULT_SETTINGS.defaultSponsorUrl,
    bankName:
      typeof parsed.bankName === 'string' && parsed.bankName.trim()
        ? parsed.bankName.trim()
        : DEFAULT_SETTINGS.bankName,
    bankAccount:
      typeof parsed.bankAccount === 'string' && parsed.bankAccount.trim()
        ? parsed.bankAccount.trim()
        : DEFAULT_SETTINGS.bankAccount,
    bankHolder:
      typeof parsed.bankHolder === 'string' && parsed.bankHolder.trim()
        ? parsed.bankHolder.trim()
        : DEFAULT_SETTINGS.bankHolder,
    bankDepositNote:
      typeof parsed.bankDepositNote === 'string' && parsed.bankDepositNote.trim()
        ? parsed.bankDepositNote.trim()
        : DEFAULT_SETTINGS.bankDepositNote,
    heroHeadline:
      typeof parsed.heroHeadline === 'string' && parsed.heroHeadline.trim()
        ? parsed.heroHeadline.trim()
        : DEFAULT_SETTINGS.heroHeadline,
    heroDescription:
      typeof parsed.heroDescription === 'string' && parsed.heroDescription.trim()
        ? parsed.heroDescription.trim()
        : DEFAULT_SETTINGS.heroDescription,
  };
}

function parseDogPhotos(raw: string | null | undefined, fallbackPhoto?: string | null): string[] {
  const parsed = safeJson<unknown[]>(raw, []);
  const clean = Array.from(
    new Set((Array.isArray(parsed) ? parsed : []).map((u) => sanitizeMediaUrl(String(u))).filter(Boolean))
  ).slice(0, 15);
  if (clean.length === 0 && fallbackPhoto) {
    const fb = sanitizeMediaUrl(fallbackPhoto);
    if (fb) return [fb];
  }
  return clean;
}

function formatPost(
  p: any,
  defaultSponsorUrl = '',
  linkedDog?: { status: string; adopted: boolean; shelterName?: string },
  isPublic = false
) {
  const parsedVideos = safeJson<string[]>(p.videos, p.videoUrl ? [p.videoUrl] : []);
  const rawVideos = Array.isArray(parsedVideos) && parsedVideos.length > 0
    ? parsedVideos
    : (p.videoUrl ? [p.videoUrl] : []);
  const videos = rawVideos
    .map((u) => sanitizeMediaUrl(typeof u === 'string' ? u : ''))
    .filter(Boolean);
  const primaryVideo = videos[0] || sanitizeMediaUrl(typeof p.videoUrl === 'string' ? p.videoUrl : '') || '';
  const base = {
    id: p.id,
    title: p.title,
    dogName: p.dogName || '',
    species: p.species || '강아지',
    sex: p.sex || '확인 필요',
    age: p.age || '',
    weight: p.weight || '',
    status: p.status || '긴급 구조 · 치료',
    summary: p.summary || '',
    rescueStory: p.rescueStory || '',
    supportPlea: p.supportPlea || '',
    sponsorUrl: p.sponsorUrl || defaultSponsorUrl || '',
    photos: safeJson<string[]>(p.photos, []),
    videos,
    videoUrl: primaryVideo,
    videoType: p.videoType || detectVideoType(primaryVideo),
    isVisible: Boolean(p.isVisible),
    order: p.order ?? 0,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
  if (isPublic) {
    return base;
  }
  return {
    ...base,
    dogId: p.dogId || null,
    ownSponsorUrl: p.sponsorUrl || '',
    createdBy: p.createdBy || '',
    ...(linkedDog ? { linkedDog } : {}),
  };
}

async function cleanupSponsorFiles(urls: string[]): Promise<void> {
  let realUploadDir: string;
  try {
    realUploadDir = fs.realpathSync(SPONSOR_UPLOAD_DIR);
  } catch {
    return;
  }
  const uniqueUrls = Array.from(new Set(urls.filter(Boolean)));
  for (const url of uniqueUrls) {
    if (!url || !url.startsWith('/uploads/sponsor/')) continue;
    const filename = path.basename(url);
    if (!filename || PROTECTED_MEDIA_FILES.has(filename)) continue;
    const full = path.join(SPONSOR_UPLOAD_DIR, filename);
    try {
      if (!fs.existsSync(full)) continue;
      const realFull = fs.realpathSync(full);
      if (!realFull.startsWith(realUploadDir + path.sep)) continue;
      const count = await prisma.sponsorPost.count({
        where: {
          OR: [
            { photos: { contains: url } },
            { videos: { contains: url } },
            { videoUrl: url },
          ],
        },
      });
      if (count === 0) {
        fs.unlinkSync(realFull);
      }
    } catch {
      // non-fatal
    }
  }
}

async function hasViewOrManagePerm(user: NonNullable<AuthRequest['user']>): Promise<boolean> {
  if (user.role === UserRole.SUPER_ADMIN) return true;
  const overrides = await prisma.userPermission.findMany({ where: { userId: user.id } });
  let roleDefaults = ROLE_DEFAULT_PERMISSIONS[user.role] || ROLE_DEFAULT_PERMISSIONS.READ_ONLY;
  try {
    const row = await prisma.websiteContent.findFirst({ where: { section: 'role_permissions' } });
    if (row?.content) {
      const parsed = JSON.parse(row.content);
      if (parsed?.[user.role]) roleDefaults = { ...roleDefaults, ...parsed[user.role] };
    }
  } catch {}
  const effective = getEffectivePermissions(user.role, overrides);
  for (const k of ['sponsor_portal_view', 'sponsor_portal_manage'] as const) {
    if (!overrides.some((o) => o.permissionKey === k)) effective[k] = roleDefaults[k];
  }
  return Boolean(effective.sponsor_portal_view || effective.sponsor_portal_manage);
}

// Multer for sponsor photos (<=5MB) and videos (<=20MB)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowedImages = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    const allowedVideos = ['video/mp4', 'video/webm', 'video/quicktime'];
    if (allowedImages.includes(file.mimetype) || allowedVideos.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('지원하지 않는 파일 형식입니다. (JPG, PNG, WEBP, MP4, WEBM, MOV만 허용)'));
    }
  },
});

// ── PUBLIC ROUTES (No auth required) ───────────────────────────────────────────

router.get('/public/posts', async (_req: Request, res: Response): Promise<void> => {
  try {
    const [posts, settings] = await Promise.all([
      prisma.sponsorPost.findMany({
        where: { isVisible: true },
        orderBy: [{ order: 'asc' }, { createdAt: 'desc' }],
      }),
      readSettings(),
    ]);
    res.json({
      posts: posts.map((p) => formatPost(p, settings.defaultSponsorUrl, undefined, true)),
      settings,
    });
  } catch (error) {
    console.error('Get public sponsor posts error:', error);
    res.status(500).json({ error: '대모·대부 게시글을 불러오지 못했습니다.' });
  }
});

router.get('/public/posts/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const [post, settings] = await Promise.all([
      prisma.sponsorPost.findUnique({ where: { id: req.params.id } }),
      readSettings(),
    ]);
    if (!post || !post.isVisible) {
      res.status(404).json({ error: '게시글을 찾을 수 없습니다.' });
      return;
    }
    res.json({ post: formatPost(post, settings.defaultSponsorUrl, undefined, true), settings });
  } catch (error) {
    console.error('Get public sponsor post error:', error);
    res.status(500).json({ error: '게시글을 불러오지 못했습니다.' });
  }
});

// ── AUTHENTICATED ADMIN ROUTES ─────────────────────────────────────────────────

router.get('/settings', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!(await hasViewOrManagePerm(req.user!))) {
      res.status(403).json({ error: '대모·대부 조회 권한이 없습니다.' });
      return;
    }
    res.json({ settings: await readSettings() });
  } catch (error) {
    console.error('Get sponsor settings error:', error);
    res.status(500).json({ error: '포털 설정을 불러오지 못했습니다.' });
  }
});

router.put(
  '/settings',
  authenticateToken,
  checkPermission('sponsor_portal_manage'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      if (!req.user?.role || !GLOBAL_SPONSOR_ROLES.has(req.user.role)) {
        res.status(403).json({ error: '포털 설정은 관리자 또는 입양팀만 변경할 수 있습니다.' });
        return;
      }
      const prev = await readSettings();
      const b = req.body || {};
      const next: SponsorPortalSettings = {
        defaultSponsorUrl:
          typeof b.defaultSponsorUrl === 'string' ? sanitizeMediaUrl(b.defaultSponsorUrl, false) : prev.defaultSponsorUrl,
        bankName:
          typeof b.bankName === 'string' ? b.bankName.trim().slice(0, 40) : prev.bankName,
        bankAccount:
          typeof b.bankAccount === 'string' ? b.bankAccount.trim().slice(0, 60) : prev.bankAccount,
        bankHolder:
          typeof b.bankHolder === 'string' ? b.bankHolder.trim().slice(0, 60) : prev.bankHolder,
        bankDepositNote:
          typeof b.bankDepositNote === 'string' ? b.bankDepositNote.trim().slice(0, 140) : prev.bankDepositNote,
        heroHeadline:
          typeof b.heroHeadline === 'string' && b.heroHeadline.trim()
            ? b.heroHeadline.trim().slice(0, 120)
            : prev.heroHeadline,
        heroDescription:
          typeof b.heroDescription === 'string' && b.heroDescription.trim()
            ? b.heroDescription.trim().slice(0, 600)
            : prev.heroDescription,
      };

      const existing = await prisma.websiteContent.findMany({
        where: { section: SETTINGS_SECTION },
        orderBy: { updatedAt: 'desc' },
      });
      if (existing.length > 0) {
        const [primary, ...dups] = existing;
        await prisma.websiteContent.update({
          where: { id: primary.id },
          data: { title: 'Sponsor Portal Settings', content: JSON.stringify(next), isVisible: false },
        });
        if (dups.length > 0) {
          await prisma.websiteContent.deleteMany({ where: { id: { in: dups.map((d) => d.id) } } });
        }
      } else {
        await prisma.websiteContent.create({
          data: {
            id: uuidv4(),
            section: SETTINGS_SECTION,
            title: 'Sponsor Portal Settings',
            content: JSON.stringify(next),
            isVisible: false,
            order: 0,
          },
        });
      }
      res.json({ settings: next });
    } catch (error) {
      console.error('Update sponsor settings error:', error);
      res.status(500).json({ error: '포털 설정 저장에 실패했습니다.' });
    }
  }
);

router.get('/posts', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!(await hasViewOrManagePerm(req.user!))) {
      res.status(403).json({ error: '대모·대부 조회 권한이 없습니다.' });
      return;
    }
    const [posts, settings] = await Promise.all([
      prisma.sponsorPost.findMany({ orderBy: [{ order: 'asc' }, { createdAt: 'desc' }] }),
      readSettings(),
    ]);

    const dogIds = posts.map((p) => p.dogId).filter((id): id is string => Boolean(id));
    const linkedDogsMap = new Map<string, { status: string; adopted: boolean; shelterName?: string }>();
    if (dogIds.length > 0) {
      const dogs = await prisma.dog.findMany({
        where: { id: { in: dogIds } },
        select: { id: true, status: true, adopted: true, shelter: { select: { name: true } } },
      });
      for (const d of dogs) {
        linkedDogsMap.set(d.id, { status: d.status, adopted: d.adopted, shelterName: d.shelter?.name });
      }
    }

    res.json({
      posts: posts.map((p) =>
        formatPost(p, settings.defaultSponsorUrl, p.dogId ? linkedDogsMap.get(p.dogId) : undefined)
      ),
      settings,
    });
  } catch (error) {
    console.error('Get admin sponsor posts error:', error);
    res.status(500).json({ error: '대모·대부 목록을 불러오지 못했습니다.' });
  }
});

router.post(
  '/upload',
  authenticateToken,
  checkPermission('sponsor_portal_manage'),
  upload.single('file'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      if (!req.file) {
        res.status(400).json({ error: '업로드할 파일이 없습니다.' });
        return;
      }
      const isVideo = req.file.mimetype.startsWith('video/');
      if (isVideo) {
        if (!isValidVideoBuffer(req.file.buffer, req.file.mimetype)) {
          res.status(400).json({ error: '유효한 동영상 파일(MP4, WEBM, MOV)이 아닙니다.' });
          return;
        }
        const extMap: Record<string, string> = {
          'video/mp4': '.mp4',
          'video/webm': '.webm',
          'video/quicktime': '.mov',
        };
        const ext = extMap[req.file.mimetype] || '.mp4';
        const filename = `${uuidv4()}${ext}`;
        fs.writeFileSync(path.join(SPONSOR_UPLOAD_DIR, filename), req.file.buffer);
        res.json({ url: `/uploads/sponsor/${filename}`, mediaType: 'video' });
        return;
      }

      if (req.file.size > 15 * 1024 * 1024) {
        res.status(400).json({ error: '사진 파일은 15MB 이하만 업로드할 수 있습니다.' });
        return;
      }
      const filename = `${uuidv4()}.webp`;
      await sharp(req.file.buffer, { limitInputPixels: 40_000_000 })
        .rotate()
        .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 84 })
        .toFile(path.join(SPONSOR_UPLOAD_DIR, filename));
      res.json({ url: `/uploads/sponsor/${filename}`, mediaType: 'image' });
    } catch (error) {
      console.error('Sponsor media upload error:', error);
      res.status(500).json({ error: '미디어 업로드에 실패했습니다.' });
    }
  }
);

router.post(
  '/posts',
  authenticateToken,
  checkPermission('sponsor_portal_manage'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const b = req.body || {};
      const dogName = typeof b.dogName === 'string' ? b.dogName.trim() : '';
      const title =
        typeof b.title === 'string' && b.title.trim()
          ? b.title.trim()
          : dogName
          ? `${dogName}의 대모·대부가 되어주세요`
          : '';
      if (!title) {
        res.status(400).json({ error: '제목 또는 아이 이름을 입력해 주세요.' });
        return;
      }

      const cleanDogId = typeof b.dogId === 'string' && b.dogId.trim() ? b.dogId.trim() : null;
      if (
        cleanDogId &&
        (req.user?.role === UserRole.SHELTER_MANAGER || req.user?.role === UserRole.STAFF)
      ) {
        if (!req.user.shelterId) {
          res.status(403).json({ error: '담당 보호소 정보가 없어 강아지를 연결할 수 없습니다.' });
          return;
        }
        const linkedDog = await prisma.dog.findUnique({
          where: { id: cleanDogId },
          select: { shelterId: true },
        });
        if (!linkedDog || linkedDog.shelterId !== req.user.shelterId) {
          res.status(403).json({ error: '담당 보호소의 강아지만 연결할 수 있습니다.' });
          return;
        }
      }

      const status = VALID_STATUSES.includes(b.status) ? b.status : '긴급 구조 · 치료';
      const photos = Array.isArray(b.photos)
        ? b.photos.map((u: unknown) => sanitizeMediaUrl(String(u))).filter(Boolean).slice(0, 15)
        : [];
      const rawVideos: unknown[] = Array.isArray(b.videos) ? b.videos : (b.videoUrl ? [b.videoUrl] : []);
      const cleanVideos: string[] = Array.from(
        new Set(rawVideos.map((u: unknown) => sanitizeMediaUrl(String(u))).filter(Boolean))
      ).slice(0, 2);
      const videoUrl = cleanVideos[0] || '';
      const sponsorUrl = sanitizeMediaUrl(b.sponsorUrl, false);

      // Default order to end of list so new posts don't hijack Lead Story accidentally
      const maxOrderRow = await prisma.sponsorPost.findFirst({ orderBy: { order: 'desc' }, select: { order: true } });
      const defaultOrder = (maxOrderRow?.order ?? -1) + 1;

      const created = await prisma.sponsorPost.create({
        data: {
          id: uuidv4(),
          dogId: cleanDogId,
          title,
          dogName: dogName || title,
          species: typeof b.species === 'string' && b.species.trim() ? b.species.trim() : '믹스견',
          sex: typeof b.sex === 'string' && b.sex.trim() ? b.sex.trim() : '추정 중',
          age: typeof b.age === 'string' ? b.age.trim() : '',
          weight: typeof b.weight === 'string' ? b.weight.trim() : '',
          status,
          summary: typeof b.summary === 'string' ? b.summary.trim() : '',
          rescueStory: typeof b.rescueStory === 'string' ? b.rescueStory.trim() : '',
          supportPlea: typeof b.supportPlea === 'string' ? b.supportPlea.trim() : '',
          sponsorUrl,
          photos: JSON.stringify(photos),
          videos: JSON.stringify(cleanVideos),
          videoUrl,
          videoType: detectVideoType(videoUrl),
          isVisible: typeof b.isVisible === 'boolean' ? b.isVisible : false,
          order: Number.isInteger(b.order) && b.order >= 0 ? b.order : defaultOrder,
          createdById: req.user?.id || null,
          createdBy: req.user?.name || '',
        },
      });

      res.status(201).json({ post: formatPost(created) });
    } catch (error) {
      console.error('Create sponsor post error:', error);
      res.status(500).json({ error: '게시글 등록에 실패했습니다.' });
    }
  }
);

router.post(
  '/posts/import-dog',
  authenticateToken,
  checkPermission('sponsor_portal_manage'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const dogId = typeof req.body?.dogId === 'string' ? req.body.dogId.trim() : '';
      if (!dogId) {
        res.status(400).json({ error: '가져올 강아지를 선택해 주세요.' });
        return;
      }

      const dog = await prisma.dog.findUnique({
        where: { id: dogId },
        include: { shelter: { select: { name: true } } },
      });
      if (!dog) {
        res.status(404).json({ error: '해당 강아지를 찾을 수 없습니다.' });
        return;
      }
      if (
        (req.user?.role === UserRole.SHELTER_MANAGER || req.user?.role === UserRole.STAFF) &&
        (!req.user.shelterId || dog.shelterId !== req.user.shelterId)
      ) {
        res.status(403).json({ error: '담당 보호소의 강아지만 가져올 수 있습니다.' });
        return;
      }

      const duplicate = await prisma.sponsorPost.findFirst({ where: { dogId } });
      if (duplicate) {
        res.status(409).json({ error: `"${duplicate.dogName}" 아이는 이미 대모·대부 목록에 등록되어 있습니다.` });
        return;
      }

      if (dog.status === 'DECEASED') {
        res.status(400).json({ error: '사망 처리된 개체는 등록할 수 없습니다.' });
        return;
      }

      const maxOrderRow = await prisma.sponsorPost.findFirst({ orderBy: { order: 'desc' }, select: { order: true } });
      const sexLabel = `${dog.gender === 'FEMALE' ? '암컷' : '수컷'}${dog.neutered ? ' (중성화 완료)' : ''}`;
      const status =
        dog.status === 'HOSPITAL' || dog.status === 'TREATMENT'
          ? '긴급 구조 · 치료'
          : '장기 보호';

      const dogPhotos = parseDogPhotos(dog.photos, dog.photo);
      const allowedSet = new Set(dogPhotos);
      const selectedPhotos = req.body?.selectedPhotos;
      const importedPhotos = Array.isArray(selectedPhotos)
        ? Array.from(
            new Set(
              selectedPhotos
                .map((u: unknown) => sanitizeMediaUrl(String(u)))
                .filter((u): u is string => Boolean(u) && allowedSet.has(u))
            )
          ).slice(0, 15)
        : dogPhotos;

      const created = await prisma.sponsorPost.create({
        data: {
          id: uuidv4(),
          dogId: dog.id,
          title: `${dog.name}의 대모·대부가 되어주세요`,
          dogName: dog.name,
          species: dog.breed || '믹스견',
          sex: sexLabel,
          age: dog.age != null ? `${dog.age}살 추정` : '',
          weight: dog.weight != null ? `${dog.weight}kg` : '',
          status,
          summary: `${dog.shelter?.name || '케어'} 보호소에서 치료와 돌봄을 받으며 내일을 기다리고 있는 ${dog.name}의 이야기입니다.`,
          rescueStory:
            dog.notes ||
            `${dog.name}는 힘든 시간을 견뎌내고 구조되어 현재 ${dog.shelter?.name || '케어'} 보호소에서 안전하게 보호받고 있습니다.`,
          supportPlea: `${dog.name}가 평생 가족을 만나거나 건강을 회복할 때까지, 따뜻한 1:1 대모·대부로 함께해 주세요.`,
          sponsorUrl: '',
          photos: JSON.stringify(importedPhotos),
          videos: '[]',
          videoUrl: '',
          videoType: '',
          isVisible: false,
          order: (maxOrderRow?.order ?? -1) + 1,
          createdById: req.user?.id || null,
          createdBy: req.user?.name || '',
        },
      });

      res.status(201).json({ post: formatPost(created) });
    } catch (error) {
      console.error('Import dog to sponsor post error:', error);
      res.status(500).json({ error: '강아지 불러오기에 실패했습니다.' });
    }
  }
);

// PUT /api/sponsor-portal/posts/:id/pin (1-click pin as Lead Featured Story)
router.put(
  '/posts/:id/pin',
  authenticateToken,
  checkPermission('sponsor_portal_manage'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      if (!req.user?.role || !GLOBAL_SPONSOR_ROLES.has(req.user.role)) {
        res.status(403).json({ error: '대표 스토리 지정은 관리자 또는 입양팀만 변경할 수 있습니다.' });
        return;
      }
      const target = await prisma.sponsorPost.findUnique({ where: { id: req.params.id } });
      if (!target) {
        res.status(404).json({ error: '게시글을 찾을 수 없습니다.' });
        return;
      }
      const all = await prisma.sponsorPost.findMany({ orderBy: [{ order: 'asc' }, { createdAt: 'desc' }] });
      const reordered = [target, ...all.filter((p) => p.id !== target.id)];
      await prisma.$transaction(
        reordered.map((p, idx) =>
          prisma.sponsorPost.update({ where: { id: p.id }, data: { order: idx } })
        )
      );
      res.json({ success: true });
    } catch (error) {
      console.error('Pin sponsor post error:', error);
      res.status(500).json({ error: '대표 스토리 지정에 실패했습니다.' });
    }
  }
);

router.put(
  '/posts/:id',
  authenticateToken,
  checkPermission('sponsor_portal_manage'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const prev = await prisma.sponsorPost.findUnique({ where: { id: req.params.id } });
      if (!prev) {
        res.status(404).json({ error: '게시글을 찾을 수 없습니다.' });
        return;
      }

      const b = req.body || {};
      const data: any = {};

      if (typeof b.title === 'string' && b.title.trim()) data.title = b.title.trim();
      if (typeof b.dogName === 'string' && b.dogName.trim()) data.dogName = b.dogName.trim();
      if (typeof b.species === 'string') data.species = b.species.trim();
      if (typeof b.sex === 'string') data.sex = b.sex.trim();
      if (typeof b.age === 'string') data.age = b.age.trim();
      if (typeof b.weight === 'string') data.weight = b.weight.trim();
      if (typeof b.status === 'string' && VALID_STATUSES.includes(b.status as any)) {
        data.status = b.status;
      }
      if (typeof b.summary === 'string') data.summary = b.summary.trim();
      if (typeof b.rescueStory === 'string') data.rescueStory = b.rescueStory.trim();
      if (typeof b.supportPlea === 'string') data.supportPlea = b.supportPlea.trim();
      if (typeof b.sponsorUrl === 'string') data.sponsorUrl = sanitizeMediaUrl(b.sponsorUrl, false);
      if (Array.isArray(b.photos)) {
        const cleanPhotos = b.photos
          .map((u: unknown) => sanitizeMediaUrl(String(u)))
          .filter(Boolean)
          .slice(0, 15);
        data.photos = JSON.stringify(cleanPhotos);
      }
      if (Array.isArray(b.videos)) {
        const cleanVideos: string[] = Array.from(
          new Set((b.videos as unknown[]).map((u: unknown) => sanitizeMediaUrl(String(u))).filter(Boolean))
        ).slice(0, 2);
        data.videos = JSON.stringify(cleanVideos);
        data.videoUrl = cleanVideos[0] || '';
        data.videoType = detectVideoType(data.videoUrl);
      } else if (typeof b.videoUrl === 'string') {
        const cleanVideo = sanitizeMediaUrl(b.videoUrl);
        const cleanVideos = cleanVideo ? [cleanVideo] : [];
        data.videos = JSON.stringify(cleanVideos);
        data.videoUrl = cleanVideo;
        data.videoType = detectVideoType(cleanVideo);
      }
      if (typeof b.isVisible === 'boolean') data.isVisible = b.isVisible;
      if (Number.isInteger(b.order) && b.order >= 0) data.order = b.order;

      const updated = await prisma.sponsorPost.update({
        where: { id: req.params.id },
        data,
      });

      const prevUrls = [
        ...safeJson<string[]>(prev.photos, []),
        ...safeJson<string[]>(prev.videos, []),
        prev.videoUrl || '',
      ].filter(Boolean);
      const nextSet = new Set([
        ...safeJson<string[]>(updated.photos, []),
        ...safeJson<string[]>(updated.videos, []),
        updated.videoUrl || '',
      ].filter(Boolean));
      const removed = prevUrls.filter((u) => !nextSet.has(u));
      if (removed.length > 0) {
        await cleanupSponsorFiles(removed);
      }

      res.json({ post: formatPost(updated) });
    } catch (error: any) {
      if (error?.code === 'P2025') {
        res.status(404).json({ error: '게시글을 찾을 수 없습니다.' });
        return;
      }
      console.error('Update sponsor post error:', error);
      res.status(500).json({ error: '게시글 수정에 실패했습니다.' });
    }
  }
);

router.delete(
  '/posts/:id',
  authenticateToken,
  checkPermission('sponsor_portal_manage'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const deleted = await prisma.sponsorPost.delete({ where: { id: req.params.id } });
      const oldPhotos = safeJson<string[]>(deleted.photos, []);
      const oldVideos = safeJson<string[]>(deleted.videos, []);
      await cleanupSponsorFiles([...oldPhotos, ...oldVideos, deleted.videoUrl || '']);
      res.json({ message: '삭제되었습니다.' });
    } catch (error: any) {
      if (error?.code === 'P2025') {
        res.status(404).json({ error: '게시글을 찾을 수 없습니다.' });
        return;
      }
      console.error('Delete sponsor post error:', error);
      res.status(500).json({ error: '게시글 삭제에 실패했습니다.' });
    }
  }
);

export default router;
