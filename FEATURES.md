# ShelterCare — Sistem Özellikleri / 시스템 기능 명세

---

## 🌐 Genel Mimari / 전체 아키텍처

| | Türkçe | 한국어 |
|---|---|---|
| Frontend | Next.js 15, TypeScript, Tailwind CSS | Next.js 15, TypeScript, Tailwind CSS |
| Backend | Express.js, TypeScript, Prisma ORM | Express.js, TypeScript, Prisma ORM |
| Veritabanı | SQLite (Docker named volume) | SQLite (Docker 명명 볼륨) |
| Kimlik Doğrulama | JWT (HS256) | JWT (HS256) |
| Güvenlik | Helmet, CORS whitelist, Rate Limiting | Helmet, CORS 화이트리스트, Rate Limiting |
| Container | Docker, Docker Compose | Docker, Docker Compose |
| Zamanlayıcı | node-cron (haftalık otomatik yedek) | node-cron (주간 자동 백업) |
| Excel | ExcelJS (A4 köpek kartı + liste) | ExcelJS (A4 견사 카드 + 명단) |

---

## 👥 Kullanıcı Rolleri / 사용자 역할

| Rol / 역할 | Türkçe Yetki | 한국어 권한 |
|---|---|---|
| `SUPER_ADMIN` | Tüm özelliklere tam erişim | 모든 기능 전체 접근 |
| `SHELTER_ADMIN` | Tüm barınaklar + kullanıcı yönetimi | 전체 보호소 + 사용자 관리 |
| `SHELTER_MANAGER` | Sadece atanan barınak | 배정된 보호소만 관리 |
| `ADOPTION_TEAM` | Tüm barınakları görüntüle + evlat edinme | 전체 보호소 조회 + 입양 관리 |
| `READ_ONLY` | Yalnızca okuma | 읽기 전용 |

---

## 🏠 Barınak Yönetimi / 보호소 관리 시스템 (`/shelter`)

### Genel Bakış Paneli / 대시보드
- Toplam barınak, köpek, kafes sayısı anlık gösterge kartları (tıklanabilir bağlantılı)
  실시간 보호소·강아지·케이지 통계 카드 (링크 연결)
- Son kayıt edilen köpekler tablosu (kayıt yapan kişi dahil)
  최근 등록 강아지 표 (등록자 포함)
- Son aktivite akışı (kim, ne yaptı, ne zaman)
  최근 활동 피드 (담당자·행동·시간 표시)
- Barınak bazında doluluk oranı ve progress bar
  보호소별 점유율 및 진행 바

### Barınak Yönetimi / 보호소 관리
- Barınak → Bölüm → Kafes hiyerarşisi
  보호소 → 구역 → 케이지 계층 구조
- Kafes durumu: BOŞ / DOLU / HASTANE
  케이지 상태: EMPTY / OCCUPIED / HOSPITAL
- Barınak detay sayfası (köpek listesi, kafes haritası)
  보호소 상세 페이지 (강아지 목록, 케이지 현황)

### Köpek Yönetimi / 강아지 관리
- Kayıt: isim, cins, cinsiyet, yaş, kilo, renk, fotoğraf, sağlık durumu
  등록: 이름·품종·성별·나이·몸무게·색상·사진·건강 상태
- Durum geçişleri: Barınakta → Hastane → Evlat Edinildi
  상태 전환: 보호 중 → 병원 → 입양 완료
- Kafes atama / transfer
  케이지 배정 / 이송
- Özel bakım işareti, geçici yuva uygunluk işareti
  특별 케어 표시, 임시 보호 가능 표시
- A4 Excel köpek kartı (fotoğraf gömülü)
  A4 엑셀 견사 카드 (사진 포함)

### Hastane Yönetimi / 병원 관리
- Yatış / taburculuk kaydı
  입원 / 퇴원 기록
- Hastane adı, bölüm, neden, notlar
  병원명·담당과·사유·메모
- Sorumlu personel görüntüleme
  담당자 표시

### Evlat Edinme Yönetimi / 입양 관리
- Geçici yuva uygunluğu filtreleme sekmesi
  임시 보호 가능 필터 탭
- Geçici yuva işlemi (isim, iletişim, adres, tarih)
  임시 보호 처리 (이름·연락처·주소·날짜)
- Belge yükleme (sözleşme vb.)
  서류 업로드 (계약서 등)
- Evlat edinme işlemi ve geri alma
  입양 처리 및 취소

### Gönüllü Başvuruları / 자원봉사 신청
- Başvuru onaylama / reddetme
  신청 승인 / 거절
- Notlar ile durum güncelleme
  메모와 함께 상태 업데이트

### Raporlar / 보고서
- Barınak bazında köpek listesi Excel çıktısı
  보호소별 강아지 명단 엑셀 내보내기
- Kafes durum raporu
  케이지 현황 보고서

### Kullanıcı Yönetimi / 사용자 관리
- Kullanıcı oluşturma, düzenleme, silme
  사용자 생성·수정·삭제
- Rol atama, barınak atama
  역할 배정, 보호소 배정
- Aktif / pasif durum kontrolü
  활성 / 비활성 상태 관리

---

## ⚙️ Yönetici Paneli / 관리자 패널 (`/admin`)

### İçerik Yönetimi / 콘텐츠 관리
- Hero bölümü (başlık, açıklama, arka plan görseli)
  히어로 섹션 (제목·설명·배경 이미지)
- Hakkımızda, iletişim, istatistikler, CTA bölümleri
  소개·연락처·통계·CTA 섹션
- Başlık ve alt bilgi ayarları (logo, slogan, telif hakkı)
  헤더·푸터 설정 (로고·슬로건·저작권)
- Giriş sayfası özelleştirme
  로그인 페이지 커스터마이징

### Uygulama Ayarları / 앱 설정
- Yan menü adı, logosu, tarayıcı sekme başlığı
  사이드바 이름·로고·브라우저 탭 제목
- Kurum kısa adı
  단체 약칭

### Galeri Yönetimi / 갤러리 관리
- Görsel yükleme ve sıralama
  이미지 업로드 및 순서 관리
- Görsel silme
  이미지 삭제

### Sistem Güncellemesi / 시스템 업데이트
- GitHub'dan tek tıkla güncelleme + Docker rebuild
  GitHub에서 원클릭 업데이트 + Docker 재빌드
- Güncelleme öncesi otomatik yedek
  업데이트 전 자동 백업

### Veritabanı Yedekleme / 데이터베이스 백업
- Manuel yedek oluşturma ve indirme
  수동 백업 생성 및 다운로드
- `.db` dosyası yükleyerek geri yükleme
  `.db` 파일 업로드로 복원
- Her Pazartesi saat 03:00 otomatik yedek
  매주 월요일 03:00 자동 백업
- Son 12 haftalık yedek saklanır
  최근 12개 주간 백업 보관

---

## 🌍 Halka Açık Web Sitesi / 공개 웹사이트

- Ana sayfa (hero, hakkımızda, istatistikler, galeri, CTA)
  메인 페이지 (히어로·소개·통계·갤러리·CTA)
- Hakkımızda sayfası
  단체 소개 페이지
- Galeri sayfası
  갤러리 페이지
- İletişim sayfası
  문의하기 페이지
- Gönüllü başvuru formu
  자원봉사 신청 폼
- Tüm içerik admin panelden düzenlenebilir
  모든 콘텐츠 관리자 패널에서 편집 가능

---

## 🔒 Güvenlik / 보안

- JWT secret minimum 32 karakter zorunluluğu, sunucu başlamaz
  JWT 시크릿 최소 32자 필수, 미설정 시 서버 미실행
- CORS tam eşleşme (subdomain bypass koruması)
  CORS 정확한 도메인 일치 (서브도메인 우회 차단)
- Login için rate limiting: 15 dakikada 20 istek
  로그인 Rate Limiting: 15분 20회
- Yedek/sistem işlemleri için rate limiting: 15 dakikada 10 istek
  백업·시스템 작업 Rate Limiting: 15분 10회
- Token yalnızca Authorization header'ında (URL'de yok)
  토큰은 Authorization 헤더 전용 (URL 노출 없음)
- SHELTER_MANAGER başka barınağa erişemez
  SHELTER_MANAGER 타 보호소 접근 불가
- Dosya yükleme: yalnızca resim formatları kabul edilir
  파일 업로드: 이미지 형식만 허용

---

## 🚀 Kurulum ve Operasyon / 설치 및 운영 (`install.sh`)

| Seçenek / 선택 | Türkçe | 한국어 |
|---|---|---|
| **1) Yeni kurulum** | IP, admin e-posta/şifre sorar, JWT otomatik üretir, Docker build | 서버 IP·관리자 정보 입력, JWT 자동 생성, Docker 빌드 |
| **2) Sistem güncellemesi** | Güncelleme öncesi otomatik yedek, git fetch + reset, Docker rebuild | 업데이트 전 자동 백업, git fetch + reset, Docker 재빌드 |
| **3) Yedek al** | DB + upload dosyaları `./backups/` klasörüne kopyalar | DB + 업로드 파일을 `./backups/`에 저장 |
| **4) Yedekten geri yükle** | Yedek listesi gösterir, seçilen yedeğe döner | 백업 목록 표시, 선택한 시점으로 복원 |

- Docker yoksa otomatik kurulum teklif eder
  Docker 미설치 시 자동 설치 제안
- Admin şifresi `.env`'de geçici saklanır, sunucu başlayınca silinir
  관리자 비밀번호 `.env`에 임시 저장, 서버 기동 후 자동 삭제
- Docker volume'lar hiçbir zaman silinmez — veri güvende
  Docker 볼륨은 절대 삭제되지 않음 — 데이터 안전 보장

---

## 🌐 Port Bilgisi / 포트 정보

| Servis / 서비스 | Port |
|---|---|
| Frontend (Next.js) | 3000 |
| Backend (Express.js) | 3001 |
