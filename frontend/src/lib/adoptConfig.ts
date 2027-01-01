export interface AdoptQuestion {
  key: string;
  label: string;
  kind: 'text' | 'tel' | 'email' | 'date' | 'select' | 'radio' | 'checkboxes' | 'area' | 'check';
  opts?: string[];
  req?: boolean;
  allowOther?: boolean;
  requireAgree?: boolean;
  placeholder?: string;
}

export interface AdoptQuestionGroup {
  title: string;
  questions: AdoptQuestion[];
}

export interface AdoptFormConfigData {
  intro?: string;
  groups: AdoptQuestionGroup[];
  updatedAt?: string;
}

export const CORE_PROTECTED_QUESTION_KEYS = new Set(['person', 'phone', 'animalName']);

export const DEFAULT_REQUIRED_AGREE_KEYS = new Set([
  'lifetimeCommitment',
  'neuterAgree',
  'noRehomeAgree',
  'lostReportAgree',
  'pottyTrainingAgree',
  'legalResponsibilityAgree',
  'arrivalPhotoAgree',
  'followupAgree',
  'returnRestrictionAgree',
  'idCopyAgree',
  'idAgreement',
]);

const q = (
  key: string,
  label: string,
  kind: AdoptQuestion['kind'] = 'text',
  opts: string[] = [],
  req = true,
  extra: Partial<Pick<AdoptQuestion, 'allowOther' | 'placeholder' | 'requireAgree'>> = {}
): AdoptQuestion => ({
  key,
  label,
  kind,
  opts,
  req,
  ...(DEFAULT_REQUIRED_AGREE_KEYS.has(key) && kind === 'radio' ? { requireAgree: true } : {}),
  ...extra,
});

export const ADOPT_FORM_INTRO = `케어의 입양 명예 회원 가입에 감사드립니다. 질문 내용에 솔직하게 답변하여 주시고 동의를 묻는 질문에는 체크를 해주십시오. 추가적으로 내용이나 코멘트를 적어주셔도 됩니다. 답할 수 없는 내용은 "해당 없음"으로 적어주세요. 또한 작성해 주신 개인정보는 명예 회원 관리 이외의 용도로는 사용되지 않습니다.

*입양 명예 회원 가입 시 가입비 10만원이 있습니다. 이는 케어 운영 및 동물의 구조, 치료, 보호, 중성화 비용 등으로 사용되며 특별한 사유가 없는 한 가입비는 환불 되지 않습니다. 동의하시는 분은 아래 신청서를 작성 후 제출해 주시길 바랍니다.`;

export const ADOPT_STATUSES = [
  '긴급 임시보호',
  '임시보호 모집',
  '입양 모집',
  '임시보호·입양 모집',
  '임시보호 중',
  '입양 완료',
  '비공개',
] as const;

export const TASK_TYPES = ['전화상담', '재연락', '임시보호 종료', '입양 후 연락', '기타'] as const;

export const HOME_CHECKLIST = [
  '사전 사진과 실제 생활환경 확인',
  '현관·창문 등 안전 상태 확인',
  '아이의 생활 공간 확인',
  '건강·성격 및 주의사항 전달',
  '계약서 작성 확인',
  '동물 인계 완료',
];

export const PROCESS_STEPS = (type: '입양' | '임시보호') => [
  { title: '신청서 접수', desc: '희망하는 아이의 신청서를 작성해요.' },
  { title: '신청서 확인 및 전화상담', desc: '담당자가 생활환경과 돌봄 계획을 확인해요.' },
  { title: '가정환경 사진 제출', desc: '전화상담 후 아이가 생활할 공간의 사진을 보내주세요.' },
  { title: '내부 검토 및 최종 결정', desc: '신청서, 상담 기록, 사진을 함께 검토하고 결과를 안내해요.' },
  { title: '인계 일정 조율', desc: '최종 결정 후 날짜, 시간, 장소를 담당자와 정해요.' },
  { title: '직접 인계 및 가정방문', desc: '활동가가 아이를 직접 데려다주며 실제 생활환경을 확인해요.' },
  {
    title: type === '입양' ? '입양 완료 및 추후 연락' : '임시보호 시작 및 근황 확인',
    desc: '실제 인계일을 기록하고 이후 연락을 진행해요.',
  },
];

export type FaqCategory = '입양' | '임시보호' | '절차 · 적응';

export interface FaqItem {
  category: FaqCategory;
  q: string;
  a: string;
}

export const FAQ_ITEMS: FaqItem[] = [
  {
    category: '임시보호',
    q: '임시보호와 입양은 어떻게 다른가요?',
    a: '임시보호는 새로운 평생 가족을 만날 때까지 일정 기간 가정에서 아이를 안전하게 돌보는 것이고, 입양은 아이의 평생 가족이 되어 끝까지 함께하는 것을 뜻합니다.',
  },
  {
    category: '입양',
    q: '입양 명예회원 가입비(10만 원)는 어디에 쓰이나요?',
    a: '기존 신청서 기준 가입비 10만 원은 전액 케어의 구조·치료·보호·중성화 활동에 사용됩니다. 납부 시점과 세부 조건은 전화상담 시 담당 활동가가 자세히 안내해 드립니다.',
  },
  {
    category: '입양',
    q: '1인 가구·직장인도 입양이나 임시보호가 가능한가요?',
    a: '가능합니다. 다만 아이가 혼자 있어야 하는 시간, 비상시 돌봐줄 수 있는 가족이나 지인 여부, 생활환경의 안전성 등을 전화상담을 통해 함께 확인합니다.',
  },
  {
    category: '임시보호',
    q: '임시보호 시 사료·물품이나 병원비는 지원되나요?',
    a: '기본적인 사료·물품 및 연계 동물병원 치료 지원 범위는 아이의 건강 상태와 상황에 따라 달라지며, 전화상담 시 담당 활동가가 투명하게 안내해 드립니다.',
  },
  {
    category: '임시보호',
    q: '임시보호 중 정이 들면 직접 입양할 수 있나요?',
    a: '네, 가능합니다. 임시보호 기간 동안 아이와 깊은 유대가 생겨 평생 가족이 되고 싶으시다면 담당 활동가에게 말씀해 주세요. 입양 절차를 거쳐 전환할 수 있습니다.',
  },
  {
    category: '절차 · 적응',
    q: '신청서를 제출하면 언제쯤 연락을 받나요?',
    a: '접수 순서대로 담당자가 검토하며, 보통 영업일 기준 2~5일 이내에 남겨주신 연락처로 전화 또는 문자로 연락드립니다. 전화상담과 가정환경 사진 확인 후 최종 결정이 진행됩니다.',
  },
  {
    category: '입양',
    q: '입양 후 6개월 근황 공유와 가정방문은 꼭 필요한가요?',
    a: '네. 구조동물이 새로운 가정에 안전하고 행복하게 적응했는지 확인하기 위한 케어의 기본 약속입니다. 직접 인계 시 가정방문을 진행하며, 이후 6개월마다 간단한 사진과 소식을 나눠주시면 됩니다.',
  },
  {
    category: '절차 · 적응',
    q: '집에 기존 반려동물이 있어도 신청할 수 있나요?',
    a: '가능합니다. 기존 반려동물의 성격, 나이, 접종·중성화 상태 및 초기 공간 분리 가능 여부를 상담 시 함께 확인하여 서로 스트레스를 받지 않도록 매칭을 도와드립니다.',
  },
  {
    category: '절차 · 적응',
    q: '배변 실수나 분리불안 등 적응 문제가 생기면 도움을 받을 수 있나요?',
    a: '네. 구조동물은 낯선 환경에 적응하는 데 시간이 필요할 수 있습니다. 초기 적응 중 어려움이 생기면 케어 담당 활동가가 행동·훈련 상담을 함께 지원해 드립니다.',
  },
];

const FOSTER_GROUPS: AdoptQuestionGroup[] = [
  {
    title: '기본 정보',
    questions: [
      q('animalName', '1. 임시보호를 희망하는 아이 이름', 'text', [], true),
      q('phone', '2. 연락처', 'tel', [], true),
      q('person', '2-1. 성함', 'text', [], true),
      q('age', '2-2. 나이', 'text', [], true),
      q('address', '2-3. 주소 (임보를 하시게 될 주소)', 'area', [], true),
    ],
  },
  {
    title: '직업 및 주거·가족 환경',
    questions: [
      q('job', '3. 임보자님의 직업', 'text', [], true),
      q('housing', '4. 임보자님의 거주 형태 (예: 아파트, 오피스텔 등)', 'text', [], true),
      q('family', '5. 임보자님과 같이 살고 계신 가족 구성원(동거인)', 'area', [], true),
      q(
        'familyAgreeContact',
        '6. 임보자님의 가족 구성원 모두가 임보에 동의하셨나요? 그렇다면 통화가 가능한 가족구성원 한분의 연락처를 기재해주세요',
        'area',
        [],
        true
      ),
    ],
  },
  {
    title: '돌봄 계획 및 경험',
    questions: [
      q('aloneTime', '7. 하루 중 아이가 혼자 있어야하는 시간', 'area', [], true),
      q('reason', '8. 임시보호를 생각하시게 된 계기', 'area', [], true),
      q('duration', '9. 임시보호가 가능하신 기간 (예: 0월0일~0월0일)', 'area', [], true),
      q('volunteerExp', '10. 유기견 봉사 혹은 임시보호 경험 여부', 'area', [], true),
      q('pastPetExp', '11. 과거 반려동물을 키워보신 경험이 있나요?', 'radio', ['네', '아니오'], true),
    ],
  },
  {
    title: '현재 반려동물 및 생활 환경',
    questions: [
      q(
        'currentHousemates',
        '12. 현재 거주지에 함께하는 사람 아이 혹은 반려동물이 있으신가요? 있으시다면 나이, 성별 등 최대한 자세히 작성해주세요.',
        'area',
        [],
        false
      ),
      q(
        'petVaccines',
        '13. 현재 키우고 계신 반려동물의 최근 접종내역 및 내외부 구충 여부',
        'area',
        [],
        false
      ),
      q('vetHospital', '14. 다니고 계신 동물병원의 이름과 위치', 'area', [], false),
      q('walkPlan', '15. 1일 기준 산책 횟수 및 시간', 'area', [], true),
      q('sns', '16. 인스타그램 혹은 페이스북 아이디', 'text', [], false),
    ],
  },
  {
    title: '주의사항 확인 및 동의',
    questions: [
      q('allergy', '17. 본인 및 가족 구성원 중 동물 털 알러지가 있는 분이 있나요?', 'area', [], true),
      q(
        'behaviorUnderstanding',
        '18. 구조동물은 저지레, 배변실수, 입질을 할 수도 있습니다. 이런 부분에 대해 이해해주시고 아이에게 천천히 가르쳐 주실 수 있으실까요?',
        'area',
        [],
        true
      ),
      q(
        'cannotContinuePlan',
        '19. 만약, 부득이한 사정으로 임시보호를 더이상 못하시게 될 경우엔 어떻게 하실 예정이신가요?',
        'area',
        [],
        true
      ),
      q(
        'idAgreement',
        '20. 위의 질문들에 대한 답변과 함께, 임시보호가 확정된다면 임보 신청자님의 신분증 앞면 (주민번호 뒷자리 제외)을 제공해주실 것을 요청드리고 있습니다. 이는 임보자님의 신원 확인을 위한 목적으로만 활용되며, 다른 목적으로 절대 사용되지 아니합니다. 또한 임보 종료 시, 임보자님의 정보는 파기됩니다. 이에 동의하시나요?',
        'radio',
        [
          '네, 동의합니다! 임시보호를 신청합니다.',
          '아니요. 동의하기 어려워 임시보호를 진행하는 것은 조금 어렵습니다.',
        ],
        true
      ),
      q('inquiry', '21. 문의사항이 있으시다면 남겨주세요~', 'area', [], false),
    ],
  },
];

const ADOPT_GROUPS: AdoptQuestionGroup[] = [
  {
    title: '입양 명예 회원 신청 및 기본 정보',
    questions: [
      q(
        'memberType',
        '<케어 입양 명예 회원 신청> 구분 체크 바랍니다.',
        'checkboxes',
        ['강아지 입양명예회원', '고양이 입양명예회원', '기타동물 입양명예회원'],
        true
      ),
      q(
        'paymentMethod',
        '가입비 지불방법',
        'radio',
        ['현금', '계좌 입금 (하나 350-910009-41104 케어)'],
        true
      ),
      q('person', '1. 성함', 'text', [], true),
      q('phone', '2. 연락처', 'tel', [], true),
      q('birthDate', '2-1. 생년월일', 'text', [], true),
      q('address', '2-2. 주소 (실거주지 주소를 적어주세요)', 'area', [], true),
    ],
  },
  {
    title: '신청자 정보 및 입양 희망 동물',
    questions: [
      q('job', '3. 입양신청자님의 직업', 'text', [], true),
      q('email', '4. 이메일', 'email', [], false),
      q('instagram', '4-1. 인스타그램 아이디', 'text', [], false),
      q('careId', '5. 케어 홈페이지 ID (정회원일시)', 'text', [], false),
      q('family', '6. 가족사항 (가족구성원 또는 동거인)', 'area', [], true),
      q('animalName', '7. 입양하고자 하는 동물의 이름', 'text', [], true),
      q('species', '8. 종류', 'radio', ['개', '고양이', '기타동물'], true),
      q('reason', '9. 이 동물을 입양하시려는 이유를 적어주세요', 'area', [], true),
    ],
  },
  {
    title: '입양 규정 동의 및 주거 환경',
    questions: [
      q(
        'familyAgree',
        '10. 구호동물 입양에 대해 가족 모두가 동의하였습니까?',
        'radio',
        ['네, 모두 동의했습니다.', '혼자 거주합니다.', '협의 중입니다.'],
        true
      ),
      q(
        'neuterAgree',
        '11. 입양 보내는 동물은 모두 중성화 수술을 하여 번식할 수 없습니다. 동의하시나요? (단, 입양 보내는 동물이 중성화 수술의 시기가 안 된 어린 동물의 경우, 입양자가 입양 후 케어와 약속한 시기에 직접 또는 케어와 연계하여 중성화 수술을 진행해야 합니다. 이 경우, 케어는 반드시 확인절차를 거칠 것이며, 이에 동의하여야 합니다.)',
        'radio',
        ['네, 동의합니다.', '아니오, 동의하지 않습니다.'],
        true
      ),
      q(
        'noRehomeAgree',
        '12. 만일 기르지 못하는 사정이 발생하였을 경우, 반드시 케어로 통보를 해주어야 하며 본인 임의대로 재 입양을 보내서는 안 됩니다. 동의하시나요?',
        'radio',
        ['네, 동의합니다.', '아니오, 동의하지 않습니다.'],
        true
      ),
      q(
        'lostReportAgree',
        '13. 기르던 중 분실사고가 발생했을 때는 반드시 그날 즉시 케어에 알리고 케어와 함께 찾을 수 있도록 최선을 다해야 합니다. 동의하시나요?',
        'radio',
        ['네, 동의합니다.', '아니오, 동의하지 않습니다.'],
        true
      ),
      q(
        'housing',
        '14. 반려동물을 키우게 될 귀하의 주거형태는 어떻습니까?',
        'radio',
        ['단독주택', '다가구 (다세대)', '아파트', '원룸'],
        true,
        { allowOther: true }
      ),
      q('landlordConsent', '15. 만약 임대한 곳이라면 집 주인의 동의를 증명할 수 있습니까?', 'text', [], false),
      q(
        'landlordContact',
        '16. 그렇다면 어떻게 증명하시겠습니까? (집 주인의 연락처를 기재해 주십시오.)',
        'text',
        [],
        false
      ),
    ],
  },
  {
    title: '책임자 및 일상 돌봄 계획',
    questions: [
      q(
        'mainCarer',
        '17. 입양 후, 이 동물에 대한 주요 책임자는 누구입니까? (주요 책임자의 나이는 20세 이상이어야 함. 18세미만은 부모님의 동의가 필요합니다)',
        'text',
        [],
        true
      ),
      q(
        'coAdopter',
        '18. 입양 신청자의 나이가 70세 이상인 경우, 케어는 공동 입양자가 있어야 입양을 수락합니다. 공동 입양자의 이름, 주소, 전화번호, 귀하와의 관계를 적어 주십시오.',
        'area',
        [],
        false
      ),
      q('aloneTime', '19. 반려동물이 하루에 몇 시간 동안 혼자 있게 되나요?', 'text', [], true),
      q('awayPlan', '20. 며칠 동안 집을 비우는 경우 어떻게 하시겠습니까?', 'area', [], true),
      q(
        'allergy',
        '21. 가족 구성원 중 동물에게 알레르기 증상이 있는 자가 있습니까? 만약 그렇다면 (또는 발생한다면), 어떻게 대처하시겠습니까?',
        'area',
        [],
        true
      ),
      q(
        'lifeChanges',
        '22. 귀하의 환경 및 가족 사항에 변화가 생기면 (이혼, 이별, 이사, 이민, 사망 등), 어떻게 하시겠습니까?',
        'area',
        [],
        true
      ),
      q(
        'untamedUnderstanding',
        '23. 구조된 동물의 경우, 사람과 집 생활에 길들여지지 않은 경우가 있습니다. 이 점에 대해 이해할 수 있으신가요?',
        'radio',
        ['네, 이해합니다.', '아니오'],
        true
      ),
      q(
        'pottyTrainingAgree',
        '24. 새로운 환경에 적응할 때까지 용변을 가리지 못할 수 있습니다. 용변훈련은 입양 후 새로 시작해야 합니다. 동의하시나요?',
        'radio',
        ['네, 동의합니다.', '아니오, 동의하지 않습니다.'],
        true
      ),
    ],
  },
  {
    title: '훈련·운동·식단 및 반려동물 경험',
    questions: [
      q(
        'trainingPlan',
        '25. 어떻게 훈련을 시킬 것인지 구체적으로 설명해 주십시오 (본인이 직접 또는 전문가를 통해서 등)',
        'area',
        [],
        true
      ),
      q('exercisePlan', '26. 어떻게 운동을 시킬 것인지 구체적으로 설명해 주십시오', 'area', [], true),
      q(
        'foodPlan',
        '27. 집에서 정성껏 만든 음식을 먹이시길 추천합니다. 그렇지 못할 경우 어떤 종류의 사료를 먹일 것이며, 선호하는 브랜드가 있다면 설명해 주십시오.',
        'area',
        [],
        true
      ),
      q(
        'currentPets',
        '28. 현재 기르시고 계신 반려동물이 있으신가요? 있다면 반려동물의 종류, 성별, 나이, 중성화 여부를 적어주세요.',
        'area',
        [],
        true
      ),
      q('currentPetsDuration', '28-1. 기존의 반려동물과 함께한 지 얼마나 되었습니까?', 'text', [], false),
      q(
        'vaccineSchedule',
        '28-2. 접종 일정을 잘 따르고 있습니까? “아니오”로 답한 경우, 기타란에 이유를 설명해 주십시오.',
        'radio',
        ['네.', '아니오.'],
        false,
        { allowOther: true }
      ),
      q(
        'pastPetsReason',
        '28-3. 지금은 없는 경우, 이유를 설명해 주십시오. (예 : 질병 또는 나이가 들어서 사망, 분실, 타인에게 입양 등)',
        'area',
        [],
        false
      ),
      q(
        'pastAbandonment',
        '28-4. 과거에 반려동물을 포기하거나, 팔았거나, 안락사한 경우가 있습니까? “네”로 답한 경우, 이유를 설명해 주십시오',
        'area',
        [],
        true
      ),
    ],
  },
  {
    title: '돌봄 책임 및 의료비 계획',
    questions: [
      q(
        'legalResponsibilityAgree',
        '29. 동물에게 폭력을 행사해서는 안 되며, 쾌적한 환경과 먹이, 식수를 제공해 주어야 합니다. 또한, 임의 유기나 방치, 매매, 양도 등은 해서는 안 됩니다. 이 사항들이 이행되지 않았을 경우, 법적으로 책임을 져야 합니다. 동의하시나요?',
        'radio',
        ['네, 동의합니다.', '아니오, 동의하지 않습니다.'],
        true
      ),
      q(
        'lifetimeCommitment',
        '30. 입양한 동물이 생을 다할 때까지 기를 각오가 되어 있으신가요?',
        'radio',
        ['네, 끝까지 책임지겠습니다.', '아니오'],
        true
      ),
      q(
        'vetBudget',
        '31. 반려동물의 병원비는 어느 정도까지 낼 수 있습니까? 그리고 연간 얼마 정도로 예산을 잡고 있습니까?',
        'area',
        [],
        true
      ),
      q(
        'emergencyMedical',
        '31-1. 추가적인 의료비용이나 위급상황이 발생하면 그 비용을 어떻게 감당하시겠습니까?',
        'area',
        [],
        true
      ),
      q('vetHospital', '31-2. 어느 동물병원을 이용하십니까? (또는 향후)', 'text', [], true),
    ],
  },
  {
    title: '입양 후 약속 및 최종 서약',
    questions: [
      q(
        'arrivalPhotoAgree',
        '32. 입양이 확정되어 동물이 가정에 도착하면 가장 먼저 사진을 찍어 입양센터로 보내주시고 도착 소식을 반드시 전해 주셔야 합니다. 이에 동의하시나요?',
        'radio',
        ['네, 동의합니다.', '아니오, 동의하지 않습니다.'],
        true
      ),
      q(
        'followupAgree',
        '33. 입양 후 6개월에 1회씩 입양한 동물의 사진과 이야기를 입양후기에 올려야 하며 입양 후 케어의 가정방문이 있을 수도 있습니다. 이에 동의하시나요?',
        'radio',
        ['네, 동의합니다.', '아니오, 동의하지 않습니다.'],
        true
      ),
      q(
        'returnRestrictionAgree',
        '34. 입양한 아이를 파양할 경우, 앞으로 저희 단체를 통한 다른 동물의 입양은 1년간 제한됩니다. 이에 동의하시나요?',
        'radio',
        ['네, 동의합니다.', '아니오, 동의하지 않습니다.'],
        true
      ),
      q(
        'idCopyAgree',
        '35. 입양이 확정되면 입양명예회원의 정확한 신분 확인을 위하여 신분증 사본을 반드시 제출해야 합니다. 이에 동의하시나요?',
        'radio',
        ['네, 동의합니다.', '아니오, 동의하지 않습니다.'],
        true
      ),
      q(
        'pledgeSignature',
        '본인(          )(은)는 위의 입양명예회원신청서에 답한 모든 사항이 사실이며, 케어가 요구한 사항을 잘 숙지하고 동의하며, 향후 규정 위반 시 행해지는 케어의 모든 조치를 따를 것을 약속합니다.',
        'text',
        [],
        true,
        { placeholder: '본인 성함을 입력해 주세요' }
      ),
    ],
  },
];

export function getFormGroups(type: '입양' | '임시보호'): AdoptQuestionGroup[] {
  return type === '임시보호' ? FOSTER_GROUPS : ADOPT_GROUPS;
}

export function isQuestionVisible(_key: string, _values: Record<string, any>): boolean {
  return true;
}

export function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
