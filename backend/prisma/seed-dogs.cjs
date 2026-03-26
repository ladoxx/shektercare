const { PrismaClient } = require('@prisma/client');
const { v4: uuidv4 } = require('uuid');
const prisma = new PrismaClient();

const BREEDS = [
  '믹스견', '진돗개', '포메라니안', '치와와', '말티즈', '비숑프리제', '푸들', '시바이누',
  '골든리트리버', '래브라도리트리버', '비글', '닥스훈트', '요크셔테리어', '시추', '페키니즈',
  '웰시코기', '사모예드', '허스키', '말라뮤트', '아키타', '스피츠', '보더콜리',
  '셰퍼드', '도베르만', '로트와일러', '불독', '퍼그', '보스턴테리어', '프렌치불독', '샤페이',
];

const MALE_NAMES = [
  '두부', '까미', '코코', '맥스', '루카', '바둑이', '점박이', '흰둥이', '검둥이', '누렁이',
  '보리', '콩이', '해피', '럭키', '찰리', '토토', '뽀삐', '몽이', '구리', '초코',
  '메론', '망고', '호두', '땅콩', '밤이', '단이', '솔이', '달이', '해님', '별이',
  '구름', '바람', '하늘', '봄날', '여름', '가을', '겨울', '눈송이', '빛나', '반짝',
  '기쁨', '사랑', '평화', '희망', '믿음', '용기', '지혜', '슬기', '다온', '온누리',
];

const FEMALE_NAMES = [
  '복실이', '순이', '나비', '소미', '루나', '벨라', '로사', '미미', '리리', '비비',
  '예쁜이', '귀염이', '사랑이', '봄이', '꽃이', '하나', '둘리', '세라', '별빛', '달빛',
  '하늘이', '구름이', '바람이', '햇살이', '이슬이', '새벽이', '노을이', '여명이', '아침이', '저녁이',
  '나라', '다라', '마야', '바야', '사야', '아리', '오리', '우리', '이리', '치리',
  '파파', '가가', '나나', '다다', '라라', '마마', '바바', '사사', '아아', '자자',
];

const STATUSES = ['IN_SHELTER', 'IN_SHELTER', 'IN_SHELTER', 'IN_SHELTER', 'IN_SHELTER', 'IN_SHELTER', 'HOSPITAL', 'TREATMENT', 'QUARANTINE'];
const HEALTH = ['양호', '보통', '치료중', '완치', '관찰필요'];
const VACCINE = ['완료', '미접종', '1차완료', '2차완료', '접종중'];
const COLORS = ['갈색', '흰색', '검정', '황색', '회색', '얼룩', '크림', '베이지', '초코', '골든'];

function rand(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function randInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function randDate(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - randInt(0, daysAgo));
  return d;
}

async function main() {
  console.log('🐕 강아지 데이터 시딩 시작...');

  const shelters = await prisma.shelter.findMany({
    include: { sections: { include: { cages: { orderBy: { number: 'asc' } } } } },
    orderBy: { createdAt: 'asc' },
  });

  let totalAdded = 0;
  let nameIndex = 0;
  const allMaleNames = [...MALE_NAMES, ...MALE_NAMES.map(n => n + '이'), ...MALE_NAMES.map(n => '작은' + n)];
  const allFemaleNames = [...FEMALE_NAMES, ...FEMALE_NAMES.map(n => n + '야'), ...FEMALE_NAMES.map(n => '큰' + n)];

  for (const shelter of shelters) {
    console.log(`\n📍 ${shelter.name} 처리 중...`);

    for (const section of shelter.sections) {
      // Fill 80-95% of cages
      const fillRate = 0.80 + Math.random() * 0.15;
      const cagesToFill = Math.floor(section.cages.length * fillRate);
      const shuffledCages = [...section.cages].sort(() => Math.random() - 0.5).slice(0, cagesToFill);

      for (const cage of shuffledCages) {
        // Skip if cage already has a dog
        const existing = await prisma.dog.findFirst({ where: { cageId: cage.id } });
        if (existing) continue;

        const gender = Math.random() > 0.5 ? 'MALE' : 'FEMALE';
        const namePool = gender === 'MALE' ? allMaleNames : allFemaleNames;
        const name = namePool[nameIndex % namePool.length];
        nameIndex++;

        const status = rand(STATUSES);
        const age = randInt(1, 12);
        const weight = (randInt(15, 250) / 10).toFixed(1);
        const arrivalDate = randDate(365);

        const dog = await prisma.dog.create({
          data: {
            id: uuidv4(),
            name,
            breed: rand(BREEDS),
            gender,
            age,
            weight: parseFloat(weight),
            color: rand(COLORS),
            status,
            healthStatus: rand(HEALTH),
            vaccineStatus: rand(VACCINE),
            neutered: Math.random() > 0.5,
            arrivalDate,
            shelterId: shelter.id,
            sectionId: section.id,
            cageId: cage.id,
          },
        });

        // Update cage status
        await prisma.cage.update({
          where: { id: cage.id },
          data: { status: status === 'IN_SHELTER' || status === 'TREATMENT' || status === 'QUARANTINE' ? 'OCCUPIED' : 'OCCUPIED' },
        });

        totalAdded++;
      }

      console.log(`  ${section.name}: ${cagesToFill}마리 추가`);
    }
  }

  console.log(`\n✅ 완료! 총 ${totalAdded}마리 추가됨`);
  await prisma.$disconnect();
}

main().catch(e => { console.error(e); prisma.$disconnect(); process.exit(1); });
