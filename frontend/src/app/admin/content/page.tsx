'use client';

import React, { useEffect, useState } from 'react';
import { contentApi, uploadApi } from '@/lib/api';
import Button from '@/components/ui/Button';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import {
  Save, Camera, Plus, Eye, EyeOff, ExternalLink,
  Type, AlignLeft, BarChart2, Megaphone, X, Check,
  Home, Info, Phone, Settings, Layout, ImageIcon,
  Instagram, Youtube, Globe, Trash2, GripVertical, LogIn, Monitor,
} from 'lucide-react';
import toast from 'react-hot-toast';
import Link from 'next/link';

const TABS = [
  { key: 'main', label: '메인 페이지', icon: Home },
  { key: 'header_footer', label: '헤더 / 푸터', icon: Layout },
  { key: 'contact_about', label: '연락처 / 소개', icon: Phone },
  { key: 'gallery_settings', label: '기타', icon: Settings },
];

// 컴포넌트 외부에 정의해야 렌더링마다 재생성되지 않아 포커스가 유지됨
const inputClass = 'w-full border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-korean-400 focus:border-transparent';

function TextInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <input
      value={value || ''}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      className={inputClass}
    />
  );
}

function TextArea({ value, onChange, placeholder, rows = 4 }: { value: string; onChange: (v: string) => void; placeholder?: string; rows?: number }) {
  return (
    <textarea
      value={value || ''}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      rows={rows}
      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-900 bg-white resize-none focus:outline-none focus:ring-2 focus:ring-korean-400 focus:border-transparent"
    />
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">
        {label}
        {hint && <span className="ml-1 text-gray-400 normal-case font-normal">{hint}</span>}
      </label>
      {children}
    </div>
  );
}

export default function ContentPage() {
  const [activeTab, setActiveTab] = useState('main');
  const [items, setItems] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);

  const load = async () => {
    setIsLoading(true);
    try {
      const data = await contentApi.getAllAuth();
      const raw = data.content || [];
      setItems(raw.map((c: any) => {
        let parsed: any = {};
        if (['header', 'footer', 'login_page', 'app_settings'].includes(c.section)) {
          try { parsed = JSON.parse(c.content || '{}'); } catch {}
        }
        return { ...c, _parsed: parsed, _editing: false };
      }));
    } catch { toast.error('로드 실패'); }
    finally { setIsLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const getSection = (key: string) => items.find(i => i.section === key);

  const updateLocal = (section: string, field: string, value: any) => {
    setItems(prev => prev.map(i => i.section === section ? { ...i, [field]: value } : i));
  };

  const updateParsed = (section: string, field: string, value: any) => {
    setItems(prev => prev.map(i =>
      i.section === section ? { ...i, _parsed: { ...i._parsed, [field]: value } } : i
    ));
  };

  const saveSection = async (section: string) => {
    const item = getSection(section);
    if (!item) return;
    setSaving(section);
    try {
      const content = ['header', 'footer', 'login_page', 'app_settings'].includes(section)
        ? JSON.stringify(item._parsed)
        : item.content;
      await contentApi.update(item.id, { title: item.title, content, imageUrl: item.imageUrl });
      toast.success('저장되었습니다.');
    } catch { toast.error('저장 실패'); }
    finally { setSaving(null); }
  };

  const toggleVisible = async (section: string) => {
    const item = getSection(section);
    if (!item) return;
    try {
      await contentApi.update(item.id, { isVisible: !item.isVisible });
      updateLocal(section, 'isVisible', !item.isVisible);
    } catch { toast.error('처리 실패'); }
  };

  const uploadImage = async (section: string, file: File) => {
    try {
      const result = await uploadApi.uploadImage(file);
      updateLocal(section, 'imageUrl', result.url);
      toast.success('업로드 완료');
    } catch { toast.error('업로드 실패'); }
  };

  const createMissing = async (section: string, defaults: any) => {
    try {
      await contentApi.create({ section, isVisible: true, ...defaults });
      toast.success('생성되었습니다.');
      load();
    } catch { toast.error('생성 실패'); }
  };

  if (isLoading) return <div className="flex items-center justify-center py-20"><LoadingSpinner size="lg" /></div>;

  const hero = getSection('hero');
  const about = getSection('about');
  const stats = getSection('stats');
  const cta = getSection('cta');
  const header = getSection('header');
  const footer = getSection('footer');
  const contact = getSection('contact');
  const aboutPage = getSection('about_page');
  const loginPage = getSection('login_page');
  const appSettings = getSection('app_settings');

  const SaveBtn = ({ section }: { section: string }) => (
    <Button size="sm" loading={saving === section} onClick={() => saveSection(section)}>
      <Save className="w-3.5 h-3.5" /> 저장
    </Button>
  );

  const VisibleBtn = ({ section }: { section: string }) => {
    const item = getSection(section);
    if (!item) return null;
    return (
      <button onClick={() => toggleVisible(section)}
        className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600"
        title={item.isVisible ? '숨기기' : '표시하기'}>
        {item.isVisible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
      </button>
    );
  };

  const SectionCard = ({ title, icon: Icon, iconColor, children, section, previewHref }: any) => (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b border-gray-50 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${iconColor}`}>
            <Icon className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-semibold text-gray-900 text-sm">{title}</h2>
            {previewHref && (
              <Link href={previewHref} target="_blank" className="text-xs text-korean-500 hover:underline flex items-center gap-0.5">
                미리보기 <ExternalLink className="w-3 h-3" />
              </Link>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {section && <VisibleBtn section={section} />}
          {section && <SaveBtn section={section} />}
        </div>
      </div>
      <div className="p-6 space-y-4">{children}</div>
    </div>
  );

  const ImageField = ({ section, label }: { section: string; label: string }) => {
    const item = getSection(section);
    return (
      <Field label={label}>
        <div className="space-y-2">
          <div className="flex gap-2">
            <input value={item?.imageUrl || ''} onChange={e => updateLocal(section, 'imageUrl', e.target.value)}
              placeholder="https://... 또는 파일 업로드"
              className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-korean-400" />
            <label className="cursor-pointer border border-gray-200 rounded-xl px-3 py-2 text-sm hover:bg-gray-50 flex items-center gap-1 whitespace-nowrap text-gray-700">
              <Camera className="w-4 h-4" />
              업로드
              <input type="file" accept="image/*" className="hidden"
                onChange={e => { const f = e.target.files?.[0]; if (f) uploadImage(section, f); }} />
            </label>
          </div>
          {item?.imageUrl && (
            <div className="relative group">
              <img src={item.imageUrl} alt="" className="w-full h-40 object-cover rounded-xl" />
              <button onClick={() => updateLocal(section, 'imageUrl', '')}
                className="absolute top-2 right-2 bg-red-500 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>
      </Field>
    );
  };

  // Stats rows
  const statRows = stats?.content
    ? stats.content.split('\n').filter((r: string) => r.trim()).map((r: string) => {
        const [num, label] = r.split('|');
        return { num: num || '', label: label || '' };
      })
    : [];

  const updateStats = (rows: { num: string; label: string }[]) => {
    updateLocal('stats', 'content', rows.map(r => `${r.num}|${r.label}`).join('\n'));
  };

  // Contact fields
  const parseContact = (content: string) => {
    const lines: Record<string, string> = {};
    (content || '').split('\n').forEach(line => {
      const idx = line.indexOf(':');
      if (idx > -1) {
        lines[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
      }
    });
    return lines;
  };
  const contactFields = parseContact(contact?.content || '');
  const updateContact = (key: string, val: string) => {
    const updated = { ...contactFields, [key]: val };
    updateLocal('contact', 'content',
      Object.entries(updated).map(([k, v]) => `${k}: ${v}`).join('\n')
    );
  };

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Header */}
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">콘텐츠 관리</h1>
          <p className="text-gray-500 text-sm mt-1">웹사이트 전체 내용을 여기서 수정하세요</p>
        </div>
        <Link href="/" target="_blank">
          <Button variant="outline" size="sm">
            <ExternalLink className="w-3.5 h-3.5" /> 사이트 보기
          </Button>
        </Link>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-100 rounded-2xl p-1">
        {TABS.map(tab => {
          const Icon = tab.icon;
          return (
            <button key={tab.key} onClick={() => setActiveTab(tab.key)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-sm font-medium transition-all ${
                activeTab === tab.key
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
              }`}>
              <Icon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ── 메인 페이지 ── */}
      {activeTab === 'main' && (
        <div className="space-y-5">
          {/* Hero */}
          {hero ? (
            <SectionCard title="히어로 섹션 (메인 배너)" icon={ImageIcon} iconColor="bg-purple-100 text-purple-600" section="hero" previewHref="/">
              <Field label="메인 타이틀">
                <TextInput value={hero.title} onChange={(v: string) => updateLocal('hero', 'title', v)}
                  placeholder="예: 언제나 동물들의 편으로 남겠습니다" />
              </Field>
              <Field label="부제목 / 설명">
                <TextArea value={hero.content} onChange={(v: string) => updateLocal('hero', 'content', v)}
                  placeholder="메인 배너 아래 설명 문구..." rows={3} />
              </Field>
              <ImageField section="hero" label="배경 이미지" />
            </SectionCard>
          ) : (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center justify-between">
              <p className="text-sm text-amber-700">히어로 섹션이 없습니다</p>
              <Button size="sm" onClick={() => createMissing('hero', { title: '언제나 동물들의 편으로 남겠습니다', content: '' })}>생성</Button>
            </div>
          )}

          {/* Stats */}
          {stats ? (
            <SectionCard title="통계 수치" icon={BarChart2} iconColor="bg-orange-100 text-orange-600" section="stats" previewHref="/">
              <Field label="통계 항목" hint="(각 행이 하나의 통계)">
                <div className="space-y-2">
                  {statRows.map((row: any, i: number) => (
                    <div key={i} className="flex gap-2 items-center">
                      <input value={row.num} onChange={e => {
                        const updated = [...statRows];
                        updated[i] = { ...updated[i], num: e.target.value };
                        updateStats(updated);
                      }} placeholder="500+" className="w-28 border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-korean-400" />
                      <input value={row.label} onChange={e => {
                        const updated = [...statRows];
                        updated[i] = { ...updated[i], label: e.target.value };
                        updateStats(updated);
                      }} placeholder="구조된 동물" className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-korean-400" />
                      <button onClick={() => updateStats(statRows.filter((_: any, j: number) => j !== i))}
                        className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  <button onClick={() => updateStats([...statRows, { num: '', label: '' }])}
                    className="flex items-center gap-1.5 text-sm text-korean-600 hover:text-korean-700 font-medium px-2 py-1">
                    <Plus className="w-4 h-4" /> 항목 추가
                  </button>
                </div>
              </Field>
            </SectionCard>
          ) : (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center justify-between">
              <p className="text-sm text-amber-700">통계 섹션이 없습니다</p>
              <Button size="sm" onClick={() => createMissing('stats', { title: '통계', content: '500+|구조된 동물\n100+|입양 완료' })}>생성</Button>
            </div>
          )}

          {/* CTA */}
          {cta ? (
            <SectionCard title="CTA 섹션 (하단 배너)" icon={Megaphone} iconColor="bg-pink-100 text-pink-600" section="cta" previewHref="/">
              <Field label="제목">
                <TextInput value={cta.title} onChange={(v: string) => updateLocal('cta', 'title', v)}
                  placeholder="예: 함께 변화를 만들어요" />
              </Field>
              <Field label="설명 문구">
                <TextArea value={cta.content} onChange={(v: string) => updateLocal('cta', 'content', v)}
                  placeholder="하단 CTA 설명..." rows={2} />
              </Field>
            </SectionCard>
          ) : (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center justify-between">
              <p className="text-sm text-amber-700">CTA 섹션이 없습니다</p>
              <Button size="sm" onClick={() => createMissing('cta', { title: '함께 변화를 만들어요', content: '' })}>생성</Button>
            </div>
          )}
        </div>
      )}

      {/* ── 헤더 / 푸터 ── */}
      {activeTab === 'header_footer' && (
        <div className="space-y-5">
          {/* Header */}
          {header ? (
            <SectionCard title="헤더 (상단 네비게이션)" icon={Layout} iconColor="bg-indigo-100 text-indigo-600" section="header" previewHref="/">
              <Field label="단체명 (로고 옆 텍스트)">
                <TextInput value={header._parsed?.orgName} onChange={(v: string) => updateParsed('header', 'orgName', v)}
                  placeholder="동물권단체 케어" />
              </Field>
              <Field label="로고 이미지 URL">
                <div className="flex gap-2">
                  <input value={header._parsed?.logoUrl || ''} onChange={e => updateParsed('header', 'logoUrl', e.target.value)}
                    placeholder="https://..."
                    className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-korean-400" />
                  <label className="cursor-pointer border border-gray-200 rounded-xl px-3 py-2 text-sm hover:bg-gray-50 flex items-center gap-1 text-gray-700">
                    <Camera className="w-4 h-4" /> 업로드
                    <input type="file" accept="image/*" className="hidden"
                      onChange={async e => {
                        const f = e.target.files?.[0]; if (!f) return;
                        const r = await uploadApi.uploadImage(f);
                        updateParsed('header', 'logoUrl', r.url);
                      }} />
                  </label>
                </div>
                {header._parsed?.logoUrl && (
                  <img src={header._parsed.logoUrl} alt="logo" className="h-12 mt-2 object-contain rounded-lg bg-gray-800 p-2" />
                )}
              </Field>
              <Field label="자원봉사 버튼 텍스트">
                <TextInput value={header._parsed?.volunteerBtnText} onChange={(v: string) => updateParsed('header', 'volunteerBtnText', v)}
                  placeholder="자원봉사 신청" />
              </Field>
            </SectionCard>
          ) : (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center justify-between">
              <p className="text-sm text-amber-700">헤더 설정이 없습니다</p>
              <Button size="sm" onClick={() => createMissing('header', { title: '동물권단체 케어', content: '{}' })}>생성</Button>
            </div>
          )}

          {/* Footer */}
          {footer ? (
            <SectionCard title="푸터 (하단 정보 & 소셜미디어)" icon={Globe} iconColor="bg-gray-100 text-gray-600" section="footer">
              <Field label="단체 풀네임">
                <TextInput value={footer._parsed?.orgName} onChange={(v: string) => updateParsed('footer', 'orgName', v)}
                  placeholder="사단법인 동물권단체 케어" />
              </Field>
              <Field label="단체 슬로건 / 소개">
                <TextInput value={footer._parsed?.description} onChange={(v: string) => updateParsed('footer', 'description', v)}
                  placeholder="언제나 동물들의 편으로 남겠습니다." />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="사업자 등록번호">
                  <TextInput value={footer._parsed?.registrationNo} onChange={(v: string) => updateParsed('footer', 'registrationNo', v)}
                    placeholder="234-82-00138" />
                </Field>
                <Field label="대표자">
                  <TextInput value={footer._parsed?.representative} onChange={(v: string) => updateParsed('footer', 'representative', v)}
                    placeholder="이찬" />
                </Field>
              </div>
              <Field label="저작권 문구">
                <TextInput value={footer._parsed?.copyright} onChange={(v: string) => updateParsed('footer', 'copyright', v)}
                  placeholder="Copyright © 2024 사단법인 동물권단체 케어." />
              </Field>

              <div className="border-t border-gray-100 pt-4">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">소셜미디어 링크</p>
                <div className="space-y-2">
                  {[
                    { key: 'instagram', label: 'Instagram', placeholder: 'https://www.instagram.com/...' },
                    { key: 'facebook', label: 'Facebook', placeholder: 'https://www.facebook.com/...' },
                    { key: 'youtube', label: 'YouTube', placeholder: 'https://www.youtube.com/...' },
                    { key: 'naverBlog', label: 'Naver Blog', placeholder: 'https://blog.naver.com/...' },
                  ].map(({ key, label, placeholder }) => (
                    <div key={key} className="flex gap-2 items-center">
                      <span className="text-xs text-gray-500 w-20 shrink-0">{label}</span>
                      <input value={footer._parsed?.[key] || ''} onChange={e => updateParsed('footer', key, e.target.value)}
                        placeholder={placeholder}
                        className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-korean-400" />
                      {footer._parsed?.[key] && (
                        <a href={footer._parsed[key]} target="_blank" rel="noreferrer"
                          className="p-2 text-korean-500 hover:bg-korean-50 rounded-lg shrink-0">
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </SectionCard>
          ) : (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center justify-between">
              <p className="text-sm text-amber-700">푸터 설정이 없습니다</p>
              <Button size="sm" onClick={() => createMissing('footer', { title: '푸터', content: '{}' })}>생성</Button>
            </div>
          )}
        </div>
      )}

      {/* ── 연락처 / 소개 페이지 ── */}
      {activeTab === 'contact_about' && (
        <div className="space-y-5">
          {/* About (메인) */}
          {about ? (
            <SectionCard title="단체 소개 섹션 (메인 페이지)" icon={Info} iconColor="bg-blue-100 text-blue-600" section="about" previewHref="/">
              <Field label="섹션 제목">
                <TextInput value={about.title} onChange={(v: string) => updateLocal('about', 'title', v)} placeholder="단체 소개 제목" />
              </Field>
              <Field label="소개 내용">
                <TextArea value={about.content} onChange={(v: string) => updateLocal('about', 'content', v)}
                  placeholder="단체 소개 내용..." rows={5} />
              </Field>
              <ImageField section="about" label="소개 이미지" />
            </SectionCard>
          ) : (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center justify-between">
              <p className="text-sm text-amber-700">소개 섹션이 없습니다</p>
              <Button size="sm" onClick={() => createMissing('about', { title: '단체 소개', content: '' })}>생성</Button>
            </div>
          )}

          {/* About Page */}
          {aboutPage ? (
            <SectionCard title="소개 페이지 상세 내용" icon={Type} iconColor="bg-teal-100 text-teal-600" section="about_page" previewHref="/about">
              <Field label="페이지 제목">
                <TextInput value={aboutPage.title} onChange={(v: string) => updateLocal('about_page', 'title', v)} placeholder="소개 페이지 제목" />
              </Field>
              <Field label="상세 내용" hint="(단락 구분은 빈 줄)">
                <TextArea value={aboutPage.content} onChange={(v: string) => updateLocal('about_page', 'content', v)}
                  placeholder="소개 페이지 내용..." rows={8} />
              </Field>
            </SectionCard>
          ) : (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center justify-between">
              <p className="text-sm text-amber-700">소개 페이지 섹션이 없습니다</p>
              <Button size="sm" onClick={() => createMissing('about_page', { title: '단체 소개', content: '' })}>생성</Button>
            </div>
          )}

          {/* Contact */}
          {contact ? (
            <SectionCard title="연락처 정보 (문의 페이지)" icon={Phone} iconColor="bg-green-100 text-green-600" section="contact" previewHref="/contact">
              {[
                { key: '주소', placeholder: '서울특별시 마포구 동물보호길 15', label: '주소' },
                { key: '전화', placeholder: '02) 313-8886', label: '전화번호' },
                { key: '이메일', placeholder: 'care@animalrights.or.kr', label: '이메일' },
                { key: '운영시간', placeholder: '평일 09:00-18:00', label: '운영 시간' },
              ].map(({ key, placeholder, label }) => (
                <Field key={key} label={label}>
                  <TextInput
                    value={contactFields[key] || ''}
                    onChange={(v: string) => updateContact(key, v)}
                    placeholder={placeholder}
                  />
                </Field>
              ))}

              <div className="bg-gray-50 rounded-xl p-3 text-xs text-gray-500">
                <p className="font-medium text-gray-600 mb-1">현재 저장 형식 미리보기:</p>
                <pre className="whitespace-pre-wrap text-gray-500">{contact.content}</pre>
              </div>
            </SectionCard>
          ) : (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center justify-between">
              <p className="text-sm text-amber-700">연락처 섹션이 없습니다</p>
              <Button size="sm" onClick={() => createMissing('contact', { title: '연락처', content: '주소: \n전화: \n이메일: \n운영시간: ' })}>생성</Button>
            </div>
          )}
        </div>
      )}

      {/* ── 기타 ── */}
      {activeTab === 'gallery_settings' && (
        <div className="space-y-5">

          {/* App Settings */}
          {appSettings ? (
            <SectionCard title="앱 설정 (사이드바 & 브라우저 탭)" icon={Monitor} iconColor="bg-violet-100 text-violet-600" section="app_settings">
              <Field label="브라우저 탭 제목" hint="(창 상단에 표시되는 제목)">
                <TextInput value={appSettings._parsed?.siteTitle} onChange={(v: string) => updateParsed('app_settings', 'siteTitle', v)}
                  placeholder="Pati Dostları - 동물보호 관리" />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="사이드바 메인 텍스트">
                  <TextInput value={appSettings._parsed?.sidebarTitle} onChange={(v: string) => updateParsed('app_settings', 'sidebarTitle', v)}
                    placeholder="보호소 관리" />
                </Field>
                <Field label="사이드바 서브 텍스트 (도메인 등)">
                  <TextInput value={appSettings._parsed?.orgShortName} onChange={(v: string) => updateParsed('app_settings', 'orgShortName', v)}
                    placeholder="Animal Org" />
                </Field>
              </div>
              <Field label="사이드바 로고 이미지 (선택 — 없으면 발바닥 아이콘)">
                <div className="flex gap-2">
                  <input value={appSettings._parsed?.sidebarLogoUrl || ''} onChange={e => updateParsed('app_settings', 'sidebarLogoUrl', e.target.value)}
                    placeholder="https://... 또는 파일 업로드"
                    className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-korean-400" />
                  <label className="cursor-pointer border border-gray-200 rounded-xl px-3 py-2 text-sm hover:bg-gray-50 flex items-center gap-1 text-gray-700">
                    <Camera className="w-4 h-4" /> 업로드
                    <input type="file" accept="image/*" className="hidden"
                      onChange={async e => {
                        const f = e.target.files?.[0]; if (!f) return;
                        const r = await uploadApi.uploadImage(f);
                        updateParsed('app_settings', 'sidebarLogoUrl', r.url);
                      }} />
                  </label>
                </div>
                {appSettings._parsed?.sidebarLogoUrl && (
                  <div className="flex items-center gap-3 mt-2">
                    <div className="w-10 h-10 bg-gray-800 rounded-xl overflow-hidden flex-shrink-0">
                      <img src={appSettings._parsed.sidebarLogoUrl} alt="logo" className="w-full h-full object-cover" />
                    </div>
                    <button onClick={() => updateParsed('app_settings', 'sidebarLogoUrl', '')}
                      className="text-xs text-red-500 hover:text-red-700">삭제</button>
                  </div>
                )}
              </Field>
            </SectionCard>
          ) : (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center justify-between">
              <p className="text-sm text-amber-700">앱 설정이 없습니다</p>
              <Button size="sm" onClick={() => createMissing('app_settings', {
                title: '앱 설정',
                content: JSON.stringify({
                  siteTitle: '동물보호 관리 시스템',
                  sidebarTitle: '보호소 관리',
                  orgShortName: 'Animal Org',
                  sidebarLogoUrl: '',
                }),
              })}>생성</Button>
            </div>
          )}

          {/* Login Page */}
          {loginPage ? (
            <SectionCard title="로그인 페이지" icon={LogIn} iconColor="bg-korean-100 text-korean-600" section="login_page">
              <Field label="시스템 이름 (로그인 페이지 타이틀)">
                <TextInput value={loginPage._parsed?.title} onChange={(v: string) => updateParsed('login_page', 'title', v)}
                  placeholder="동물보호 관리 시스템" />
              </Field>
              <Field label="부제목">
                <TextInput value={loginPage._parsed?.subtitle} onChange={(v: string) => updateParsed('login_page', 'subtitle', v)}
                  placeholder="로그인하여 보호소를 관리하세요" />
              </Field>
              <Field label="로고 이미지 (선택 — 없으면 발바닥 아이콘 표시)">
                <div className="flex gap-2">
                  <input value={loginPage._parsed?.logoUrl || ''} onChange={e => updateParsed('login_page', 'logoUrl', e.target.value)}
                    placeholder="https://... 또는 파일 업로드"
                    className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-korean-400" />
                  <label className="cursor-pointer border border-gray-200 rounded-xl px-3 py-2 text-sm hover:bg-gray-50 flex items-center gap-1 text-gray-700">
                    <Camera className="w-4 h-4" /> 업로드
                    <input type="file" accept="image/*" className="hidden"
                      onChange={async e => {
                        const f = e.target.files?.[0]; if (!f) return;
                        const r = await uploadApi.uploadImage(f);
                        updateParsed('login_page', 'logoUrl', r.url);
                      }} />
                  </label>
                </div>
                {loginPage._parsed?.logoUrl && (
                  <div className="flex items-center gap-3 mt-2">
                    <div className="w-12 h-12 bg-korean-600 rounded-xl overflow-hidden flex-shrink-0">
                      <img src={loginPage._parsed.logoUrl} alt="logo preview" className="w-full h-full object-cover" />
                    </div>
                    <button onClick={() => updateParsed('login_page', 'logoUrl', '')}
                      className="text-xs text-red-500 hover:text-red-700">삭제</button>
                  </div>
                )}
              </Field>
            </SectionCard>
          ) : (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center justify-between">
              <p className="text-sm text-amber-700">로그인 페이지 설정이 없습니다</p>
              <Button size="sm" onClick={() => createMissing('login_page', {
                title: '로그인 페이지 설정',
                content: JSON.stringify({ title: '동물보호 관리 시스템', subtitle: '로그인하여 보호소를 관리하세요', logoUrl: '' }),
              })}>생성</Button>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <h2 className="font-semibold text-gray-900 mb-4">갤러리 관리</h2>
            <Link href="/admin/gallery">
              <Button variant="outline"><ImageIcon className="w-4 h-4" /> 갤러리 페이지로 이동</Button>
            </Link>
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <h2 className="font-semibold text-gray-900 mb-2">전체 섹션 상태</h2>
            <div className="space-y-2 mt-4">
              {['hero', 'about', 'stats', 'cta', 'contact', 'header', 'footer', 'about_page', 'login_page', 'app_settings'].map(s => {
                const item = getSection(s);
                return (
                  <div key={s} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                    <span className="text-sm text-gray-700 font-medium">{s}</span>
                    {item ? (
                      <span className={`text-xs px-2 py-0.5 rounded-full ${item.isVisible ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
                        {item.isVisible ? '표시 중' : '숨김'}
                      </span>
                    ) : (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">없음</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
