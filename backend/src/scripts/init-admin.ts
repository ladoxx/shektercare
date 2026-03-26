import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';

const prisma = new PrismaClient();

async function main() {
  const email    = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  const name     = process.env.ADMIN_NAME || '관리자';

  if (!email || !password) {
    console.error('오류: ADMIN_EMAIL과 ADMIN_PASSWORD 환경변수가 필요합니다.');
    console.error('예시: ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=강력한비밀번호 npx tsx src/scripts/init-admin.ts');
    process.exit(1);
  }

  if (password.length < 8) {
    console.error('오류: ADMIN_PASSWORD는 최소 8자 이상이어야 합니다.');
    process.exit(1);
  }

  console.log('=== 초기 관리자 계정 생성 ===');

  // 관리자 생성
  const hash = await bcrypt.hash(password, 12);
  const admin = await prisma.user.create({
    data: { id: uuidv4(), name, email, password: hash, role: 'SUPER_ADMIN', isActive: true },
  });
  console.log(`✓ 관리자 생성: ${admin.email}`);

  // 기본 웹사이트 콘텐츠 (샘플 데이터 없음)
  const contents = [
    { section: 'hero',       title: '언제나 동물들의 편으로 남겠습니다', content: '동물권단체 케어는 버려지고 학대받는 동물들을 구조하고 보호하며, 모든 동물이 존중받는 세상을 만들기 위해 활동합니다.', order: 1 },
    { section: 'about',      title: '동물권단체 케어 소개',              content: '우리 단체에 대한 소개를 여기에 입력하세요.',          order: 1 },
    { section: 'contact',    title: '연락처',                           content: '주소: \n전화: \n이메일: \n운영시간: ',               order: 1 },
    { section: 'stats',      title: '통계',                             content: '0|구조된 동물\n0|입양 완료\n0|자원봉사자\n0|활동 연수', order: 1 },
    { section: 'cta',        title: '함께해요',                         content: '자원봉사, 후원, 입양을 통해 동물들에게 희망을 주세요.', order: 1 },
    {
      section: 'header', title: '동물권단체 케어', order: 1,
      content: JSON.stringify({ orgName: '동물권단체 케어', logoUrl: '', slogan: '', volunteerBtnText: '자원봉사 신청' }),
    },
    {
      section: 'footer', title: '동물권단체 케어', order: 1,
      content: JSON.stringify({ orgName: '동물권단체 케어', description: '', registrationNo: '', representative: '', copyright: 'Copyright © 2024' }),
    },
    { section: 'about_page', title: '소개 페이지', content: '단체 소개 내용을 여기에 입력하세요.', order: 1 },
    {
      section: 'login_page', title: '로그인 페이지 설정', order: 1,
      content: JSON.stringify({ title: '동물권단체 케어', subtitle: '로그인하여 보호소를 관리하세요', logoUrl: '' }),
    },
    {
      section: 'app_settings', title: '앱 설정', order: 1,
      content: JSON.stringify({ siteTitle: '동물권단체 케어', sidebarTitle: '보호소 관리', orgShortName: '케어', sidebarLogoUrl: '' }),
    },
  ];

  for (const c of contents) {
    await prisma.websiteContent.create({
      data: { id: uuidv4(), isVisible: true, imageUrl: null, ...c },
    });
    console.log(`✓ ${c.section} 콘텐츠 생성`);
  }

  console.log('');
  console.log('=== 초기화 완료 ===');
  console.log(`이메일: ${email}`);
  console.log('보호소와 강아지는 관리자 패널에서 직접 추가하세요.');
}

main()
  .catch(e => { console.error('오류:', e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
