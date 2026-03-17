import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';

const prisma = new PrismaClient();

async function main() {
  console.log('웹사이트 콘텐츠 업데이트 시작...');

  // 기존 웹사이트 콘텐츠만 삭제 (보호소/강아지 데이터는 유지)
  await prisma.websiteContent.deleteMany();
  await prisma.galleryImage.deleteMany();

  const contents = [
    {
      section: 'hero',
      title: '언제나 동물들의 편으로 남겠습니다',
      content: '동물권단체 케어는 버려지고 학대받는 동물들을 구조하고 보호하며, 모든 동물이 존중받는 세상을 만들기 위해 활동합니다.',
      imageUrl: 'https://animalrights.or.kr/images/main-middle-1-1.jpg',
      order: 1,
    },
    {
      section: 'about',
      title: '동물권단체 케어 소개',
      content: '사단법인 동물권단체 케어는 동물 구조 및 보호, 입양, 동물권 법안 개정 캠페인을 통해 모든 동물이 존중받는 사회를 만들어 가고 있습니다. 전문 연구원 12명, 패널리스트 11명, 자문위원 33명이 함께합니다.',
      imageUrl: 'https://animalrights.or.kr/images/main-middle-2-1.jpg',
      order: 1,
    },
    {
      section: 'contact',
      title: '연락처',
      content: '주소: 경기도 용인시 수지구 광교중앙로 298, 903호\n전화: 02) 313-8886\n이메일: care@animalrights.or.kr\n운영시간: 평일 09:00-18:00',
      order: 1,
    },
    {
      section: 'stats',
      title: '통계',
      content: '500+|구조된 동물\n100+|입양 완료\n50+|자원봉사자\n8+|활동 연수',
      order: 1,
    },
    {
      section: 'cta',
      title: '함께 변화를 만들어요',
      content: '자원봉사, 후원, 입양을 통해 동물들에게 새로운 희망을 선물하세요.',
      order: 1,
    },
    {
      section: 'header',
      title: '동물권단체 케어',
      content: JSON.stringify({
        orgName: '동물권단체 케어',
        logoUrl: 'https://animalrights.or.kr/images/carekorean_white_1.png',
        slogan: '언제나 동물들의 편으로',
        volunteerBtnText: '자원봉사 신청',
      }),
      order: 1,
    },
    {
      section: 'footer',
      title: '동물권단체 케어',
      content: JSON.stringify({
        orgName: '사단법인 동물권단체 케어',
        description: '언제나 동물들의 편으로 남겠습니다.',
        registrationNo: '234-82-00138',
        representative: '이찬',
        instagram: 'https://www.instagram.com/care_korea_official/',
        facebook: 'https://www.facebook.com/CAREanimalKorea',
        youtube: 'https://www.youtube.com/channel/UC3xG8UBi0oj4NzF5uk2ey-A',
        naverBlog: 'https://blog.naver.com/story_fromcare',
        copyright: 'Copyright © 2024 사단법인 동물권단체 케어. All Rights Reserved.',
      }),
      order: 1,
    },
    {
      section: 'about_page',
      title: '동물권단체 케어 소개',
      content: '사단법인 동물권단체 케어는 2002년 설립된 비영리 동물보호 단체입니다.\n\n동물 구조와 보호, 입양 활동 및 동물권 법안 개정 캠페인을 통해 모든 동물이 존중받는 세상을 만들어 나가고 있습니다.\n\n전문 연구원 12명, 패널리스트 11명, 자문위원 33명이 함께 활동하고 있으며 동물 복지법 개정 5단계 로드맵의 40%를 달성했습니다.',
      order: 1,
    },
    {
      section: 'login_page',
      title: '로그인 페이지 설정',
      content: JSON.stringify({
        title: '동물보호 관리 시스템',
        subtitle: '로그인하여 보호소를 관리하세요',
        logoUrl: '',
      }),
      order: 1,
    },
    {
      section: 'app_settings',
      title: '앱 설정',
      content: JSON.stringify({
        siteTitle: '동물보호 관리 시스템',
        sidebarTitle: '보호소 관리',
        orgShortName: 'Animal Org',
        sidebarLogoUrl: '',
      }),
      order: 1,
    },
  ];

  for (const c of contents) {
    await prisma.websiteContent.create({
      data: { id: uuidv4(), isVisible: true, imageUrl: null, ...c },
    });
    console.log(`✓ ${c.section} 섹션 생성`);
  }

  const gallery = [
    { url: 'https://animalrights.or.kr/images/main-middle-1-1.jpg', caption: '구조된 동물들' },
    { url: 'https://animalrights.or.kr/images/main-middle-2-1.jpg', caption: '케어와 함께하는 동물들' },
    { url: 'https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=800&q=80', caption: '새로운 가족을 기다리는 친구' },
    { url: 'https://images.unsplash.com/photo-1544568100-847a948585b9?w=800&q=80', caption: '행복한 동물들' },
    { url: 'https://images.unsplash.com/photo-1518882174711-1de40238921b?w=800&q=80', caption: '케어 타임' },
    { url: 'https://images.unsplash.com/photo-1537151625747-768eb6cf92b2?w=800&q=80', caption: '즐거운 시간' },
  ];

  for (let i = 0; i < gallery.length; i++) {
    await prisma.galleryImage.create({
      data: { id: uuidv4(), url: gallery[i].url, caption: gallery[i].caption, order: i + 1, isVisible: true },
    });
  }

  console.log('✓ 갤러리 이미지 6개 생성');
  console.log('');
  console.log('=== 콘텐츠 업데이트 완료 ===');
  console.log('보호소/강아지 데이터는 그대로 유지됩니다.');
}

main()
  .catch(e => { console.error('오류:', e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
