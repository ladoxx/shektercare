import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';

const prisma = new PrismaClient();

async function main() {
  console.log('시드 데이터 생성 시작...');

  // Clean existing data
  await prisma.adoptionRecord.deleteMany();
  await prisma.hospitalRecord.deleteMany();
  await prisma.dogStatusLog.deleteMany();
  await prisma.dog.deleteMany();
  await prisma.cage.deleteMany();
  await prisma.shelterSection.deleteMany();
  await prisma.shelter.deleteMany();
  await prisma.user.deleteMany();
  await prisma.websiteContent.deleteMany();
  await prisma.galleryImage.deleteMany();

  // Create admin user
  const adminPassword = await bcrypt.hash('admin123', 10);
  const admin = await prisma.user.create({
    data: {
      id: uuidv4(),
      name: '관리자',
      email: 'admin@example.com',
      password: adminPassword,
      role: 'SUPER_ADMIN',
      isActive: true,
    },
  });
  console.log('관리자 생성:', admin.email);

  // Create shelter managers
  const managerPassword = await bcrypt.hash('manager123', 10);
  const manager1 = await prisma.user.create({
    data: {
      id: uuidv4(),
      name: '김서울',
      email: 'manager1@example.com',
      password: managerPassword,
      role: 'SHELTER_MANAGER',
      isActive: true,
    },
  });

  const manager2 = await prisma.user.create({
    data: {
      id: uuidv4(),
      name: '이부산',
      email: 'manager2@example.com',
      password: managerPassword,
      role: 'SHELTER_MANAGER',
      isActive: true,
    },
  });
  console.log('매니저 생성:', manager1.email, manager2.email);

  // Create shelters
  const shelter1 = await prisma.shelter.create({
    data: {
      id: uuidv4(),
      name: '서울 보호소',
      address: '서울특별시 마포구 월드컵로 10길 5',
      description: '서울 지역 유기동물 보호소입니다.',
      managerId: manager1.id,
      isActive: true,
    },
  });

  const shelter2 = await prisma.shelter.create({
    data: {
      id: uuidv4(),
      name: '부산 보호소',
      address: '부산광역시 해운대구 해운대로 456',
      description: '부산 지역 유기동물 보호소입니다.',
      managerId: manager2.id,
      isActive: true,
    },
  });

  // Update manager shelter associations
  await prisma.user.update({ where: { id: manager1.id }, data: { shelterId: shelter1.id } });
  await prisma.user.update({ where: { id: manager2.id }, data: { shelterId: shelter2.id } });

  console.log('보호소 생성:', shelter1.name, shelter2.name);

  const sectionNames = [
    { name: 'A동', description: 'A동 구역 - 소형견 주로 수용' },
    { name: 'B동', description: 'B동 구역 - 중형견 주로 수용' },
    { name: 'C동', description: 'C동 구역 - 대형견 주로 수용' },
    { name: 'D동', description: 'D동 구역 - 노령견 특별 관리' },
    { name: 'E동', description: 'E동 구역 - 임시 격리 구역' },
    { name: 'F동', description: 'F동 구역 - 치료 후 회복 구역' },
  ];

  const shelter1Sections: any[] = [];
  const shelter2Sections: any[] = [];

  for (let i = 0; i < sectionNames.length; i++) {
    const s1 = await prisma.shelterSection.create({
      data: {
        id: uuidv4(),
        shelterId: shelter1.id,
        name: sectionNames[i].name,
        description: sectionNames[i].description,
        order: i,
      },
    });
    shelter1Sections.push(s1);

    const s2 = await prisma.shelterSection.create({
      data: {
        id: uuidv4(),
        shelterId: shelter2.id,
        name: sectionNames[i].name,
        description: sectionNames[i].description,
        order: i,
      },
    });
    shelter2Sections.push(s2);
  }

  console.log('구역 생성 완료 (각 보호소 6개 구역)');

  // Create 35 cages for each section
  for (const section of [...shelter1Sections, ...shelter2Sections]) {
    for (let n = 1; n <= 35; n++) {
      await prisma.cage.create({
        data: {
          id: uuidv4(),
          sectionId: section.id,
          number: n,
          status: 'EMPTY',
        },
      });
    }
  }

  console.log('케이지 생성 완료 (각 구역 35개)');

  // Get cages for shelter1 A동
  const aDongSection = shelter1Sections[0];
  const aDongCages = await prisma.cage.findMany({
    where: { sectionId: aDongSection.id },
    orderBy: { number: 'asc' },
    take: 5,
  });

  // Create sample dogs
  const dog1 = await prisma.dog.create({
    data: {
      id: uuidv4(),
      name: '멍이',
      breed: '진돗개',
      gender: 'MALE',
      age: 3,
      weight: 15.5,
      color: '흰색',
      character: '활발하고 친근한 성격',
      healthStatus: '건강',
      vaccineStatus: '완료',
      neutered: true,
      arrivalDate: new Date('2024-01-15'),
      shelterId: shelter1.id,
      sectionId: aDongSection.id,
      cageId: aDongCages[0].id,
      status: 'IN_SHELTER',
      specialCare: false,
      notes: '입소 당시 영양 부족 상태, 현재 회복 완료',
    },
  });
  await prisma.cage.update({ where: { id: aDongCages[0].id }, data: { status: 'OCCUPIED' } });

  const dog2 = await prisma.dog.create({
    data: {
      id: uuidv4(),
      name: '초코',
      breed: '말티즈',
      gender: 'FEMALE',
      age: 2,
      weight: 3.2,
      color: '흰색',
      character: '온순하고 애교 많음',
      healthStatus: '건강',
      vaccineStatus: '완료',
      neutered: false,
      arrivalDate: new Date('2024-02-10'),
      shelterId: shelter1.id,
      sectionId: aDongSection.id,
      cageId: aDongCages[1].id,
      status: 'IN_SHELTER',
      specialCare: false,
    },
  });
  await prisma.cage.update({ where: { id: aDongCages[1].id }, data: { status: 'OCCUPIED' } });

  const dog3 = await prisma.dog.create({
    data: {
      id: uuidv4(),
      name: '하늘이',
      breed: '믹스견',
      gender: 'MALE',
      age: 5,
      weight: 8.0,
      color: '갈색',
      character: '차분하고 인내심 있음',
      healthStatus: '치료 중',
      vaccineStatus: '부분 완료',
      neutered: true,
      arrivalDate: new Date('2023-11-20'),
      shelterId: shelter1.id,
      sectionId: aDongSection.id,
      status: 'HOSPITAL',
      isHospital: true,
      hospitalDate: new Date('2024-03-01'),
      specialCare: true,
      notes: '슬개골 수술 후 회복 중',
    },
  });

  const dog4 = await prisma.dog.create({
    data: {
      id: uuidv4(),
      name: '봄이',
      breed: '시바이누',
      gender: 'FEMALE',
      age: 1,
      weight: 7.5,
      color: '주황색',
      character: '독립적이고 영리함',
      healthStatus: '건강',
      vaccineStatus: '완료',
      neutered: false,
      arrivalDate: new Date('2024-03-01'),
      shelterId: shelter1.id,
      sectionId: aDongSection.id,
      cageId: aDongCages[2].id,
      status: 'IN_SHELTER',
      specialCare: false,
    },
  });
  await prisma.cage.update({ where: { id: aDongCages[2].id }, data: { status: 'OCCUPIED' } });

  const dog5 = await prisma.dog.create({
    data: {
      id: uuidv4(),
      name: '구름이',
      breed: '포메라니안',
      gender: 'MALE',
      age: 4,
      weight: 2.8,
      color: '크림색',
      character: '밝고 사교적인 성격',
      healthStatus: '건강',
      vaccineStatus: '완료',
      neutered: true,
      arrivalDate: new Date('2023-08-10'),
      shelterId: shelter1.id,
      sectionId: aDongSection.id,
      status: 'ADOPTED',
      adopted: true,
      adoptionDate: new Date('2024-01-20'),
    },
  });

  console.log('강아지 생성 완료 (5마리)');

  // Create hospital record for 하늘이
  await prisma.hospitalRecord.create({
    data: {
      id: uuidv4(),
      dogId: dog3.id,
      hospitalDate: new Date('2024-03-01'),
      reason: '슬개골 탈구 수술',
      notes: '수술 후 재활 치료 진행 중, 약 4주 회복 예상',
    },
  });

  // Create adoption record for 구름이
  await prisma.adoptionRecord.create({
    data: {
      id: uuidv4(),
      dogId: dog5.id,
      adopterName: '박민준',
      adopterContact: '010-1234-5678',
      adoptionDate: new Date('2024-01-20'),
      notes: '2인 가족, 아파트 거주. 입양 전 교육 완료',
    },
  });

  // Create status logs
  const statusLogsData = [
    { dogId: dog1.id, status: 'IN_SHELTER', notes: '최초 등록', userId: admin.id },
    { dogId: dog2.id, status: 'IN_SHELTER', notes: '최초 등록', userId: admin.id },
    { dogId: dog3.id, status: 'IN_SHELTER', notes: '최초 등록', userId: admin.id },
    { dogId: dog3.id, status: 'HOSPITAL', notes: '슬개골 수술을 위해 동물병원 이송', userId: admin.id },
    { dogId: dog4.id, status: 'IN_SHELTER', notes: '최초 등록', userId: admin.id },
    { dogId: dog5.id, status: 'IN_SHELTER', notes: '최초 등록', userId: admin.id },
    { dogId: dog5.id, status: 'ADOPTED', notes: '입양 완료 - 박민준 가족', userId: admin.id },
  ];

  for (const log of statusLogsData) {
    await prisma.dogStatusLog.create({
      data: {
        id: uuidv4(),
        ...log,
      },
    });
  }

  // Create website content
  await prisma.websiteContent.create({
    data: {
      id: uuidv4(),
      section: 'hero',
      title: '언제나 동물들의 편으로 남겠습니다',
      content: '동물권단체 케어는 버려지고 학대받는 동물들을 구조하고 보호하며, 모든 동물이 존중받는 세상을 만들기 위해 활동합니다.',
      imageUrl: 'https://animalrights.or.kr/images/main-middle-1-1.jpg',
      order: 1,
      isVisible: true,
    },
  });

  await prisma.websiteContent.create({
    data: {
      id: uuidv4(),
      section: 'about',
      title: '동물권단체 케어 소개',
      content: '사단법인 동물권단체 케어는 동물 구조 및 보호, 입양, 동물권 법안 개정 캠페인을 통해 모든 동물이 존중받는 사회를 만들어 가고 있습니다. 전문 연구원 12명, 패널리스트 11명, 자문위원 33명이 함께합니다.',
      imageUrl: 'https://animalrights.or.kr/images/main-middle-2-1.jpg',
      order: 1,
      isVisible: true,
    },
  });

  await prisma.websiteContent.create({
    data: {
      id: uuidv4(),
      section: 'contact',
      title: '연락처',
      content: '주소: 경기도 용인시 수지구 광교중앙로 298, 903호\n전화: 02) 313-8886\n이메일: care@animalrights.or.kr\n운영시간: 평일 09:00-18:00',
      order: 1,
      isVisible: true,
    },
  });

  await prisma.websiteContent.create({
    data: {
      id: uuidv4(),
      section: 'stats',
      title: '통계',
      content: '500+|구조된 동물\n100+|입양 완료\n50+|자원봉사자\n8+|활동 연수',
      order: 1,
      isVisible: true,
    },
  });

  await prisma.websiteContent.create({
    data: {
      id: uuidv4(),
      section: 'cta',
      title: '함께 변화를 만들어요',
      content: '자원봉사, 후원, 입양을 통해 동물들에게 새로운 희망을 선물하세요.',
      order: 1,
      isVisible: true,
    },
  });

  // Create gallery images
  const galleryImages = [
    { url: 'https://animalrights.or.kr/images/main-middle-1-1.jpg', caption: '구조된 동물들' },
    { url: 'https://animalrights.or.kr/images/main-middle-2-1.jpg', caption: '케어와 함께하는 동물들' },
    { url: 'https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=800&q=80', caption: '새로운 가족을 기다리는 친구' },
    { url: 'https://images.unsplash.com/photo-1544568100-847a948585b9?w=800&q=80', caption: '행복한 동물들' },
    { url: 'https://images.unsplash.com/photo-1518882174711-1de40238921b?w=800&q=80', caption: '케어 타임' },
    { url: 'https://images.unsplash.com/photo-1537151625747-768eb6cf92b2?w=800&q=80', caption: '즐거운 시간' },
  ];

  for (let i = 0; i < galleryImages.length; i++) {
    await prisma.galleryImage.create({
      data: {
        id: uuidv4(),
        url: galleryImages[i].url,
        caption: galleryImages[i].caption,
        order: i + 1,
        isVisible: true,
      },
    });
  }

  // app_settings — sidebar & tab title
  await prisma.websiteContent.create({
    data: {
      id: uuidv4(),
      section: 'app_settings',
      title: '앱 설정',
      content: JSON.stringify({
        siteTitle: '동물보호 관리 시스템',
        sidebarTitle: '보호소 관리',
        orgShortName: 'Animal Org',
        sidebarLogoUrl: '',
      }),
      order: 1,
      isVisible: true,
    },
  });

  console.log('웹사이트 콘텐츠 및 갤러리 생성 완료');
  console.log('');
  console.log('=== 시드 완료 ===');
  console.log('관리자: admin@example.com / admin123');
  console.log('매니저1: manager1@example.com / manager123');
  console.log('매니저2: manager2@example.com / manager123');
  console.log('');
  console.log('보호소: 서울 보호소, 부산 보호소');
  console.log('각 보호소: 6개 구역, 각 구역 35개 케이지');
  console.log('강아지: 5마리 (멍이, 초코, 하늘이, 봄이, 구름이)');
}

main()
  .catch(e => {
    console.error('시드 오류:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
