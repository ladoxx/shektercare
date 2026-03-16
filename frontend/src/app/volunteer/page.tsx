'use client';

import React, { useState, useEffect } from 'react';
import Header from '@/components/public/Header';
import Footer from '@/components/public/Footer';
import { sheltersApi, volunteersApi } from '@/lib/api';
import { Heart, User, Phone, Mail, Calendar, Building2, MessageSquare, CheckCircle, Users } from 'lucide-react';

export default function VolunteerPage() {
  const [shelters, setShelters] = useState<any[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    age: '',
    shelterId: '',
    availability: '상관없음',
    visitType: '개인',
    groupSize: '',
    visitDate: '',
    motivation: '',
  });

  useEffect(() => {
    // 공개 endpoint 사용 (로그인 불필요)
    fetch(`${typeof window !== 'undefined' ? `http://${window.location.hostname}:3001` : ''}/api/shelters/public`)
      .then(r => r.json())
      .then((data: any) => setShelters(data.shelters || []))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.email || !form.phone || !form.shelterId) {
      setError('이름, 이메일, 전화번호, 보호소를 모두 입력해주세요.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await volunteersApi.submit(form);
      setSubmitted(true);
    } catch (err: any) {
      setError(err.response?.data?.error || '신청 중 오류가 발생했습니다. 다시 시도해주세요.');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      <main className="pt-20">
        {/* Hero */}
        <section className="bg-gradient-to-br from-green-700 to-green-500 text-white py-16 px-4 text-center">
          <div className="max-w-2xl mx-auto">
            <div className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Heart className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-3xl md:text-4xl font-bold mb-3">자원봉사 신청</h1>
            <p className="text-green-100 text-lg">동물들과 함께하며 소중한 인연을 만들어보세요.<br />여러분의 따뜻한 손길이 필요합니다.</p>
          </div>
        </section>

        {/* Form */}
        <section className="max-w-2xl mx-auto px-4 py-12">
          {submitted ? (
            <div className="bg-white rounded-2xl shadow-sm p-10 text-center">
              <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-5">
                <CheckCircle className="w-10 h-10 text-green-600" />
              </div>
              <h2 className="text-2xl font-bold text-gray-800 mb-3">신청이 완료되었습니다!</h2>
              <p className="text-gray-600 mb-2">자원봉사 신청을 해주셔서 감사합니다.</p>
              <p className="text-gray-500 text-sm mb-8">담당자가 확인 후 이메일 또는 전화로 연락드리겠습니다.</p>
              <button
                onClick={() => { setSubmitted(false); setForm({ name: '', email: '', phone: '', age: '', shelterId: '', availability: '상관없음', visitType: '개인', groupSize: '', visitDate: '', motivation: '' }); }}
                className="bg-green-600 text-white px-6 py-3 rounded-xl font-medium hover:bg-green-700 transition-colors"
              >
                다시 신청하기
              </button>
            </div>
          ) : (
            <div className="bg-white rounded-2xl shadow-sm p-8">
              <h2 className="text-xl font-bold text-gray-800 mb-6">신청 정보 입력</h2>

              {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl mb-5 text-sm">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-5">
                {/* 이름 + 나이 */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      <span className="flex items-center gap-1.5"><User className="w-4 h-4" />이름 <span className="text-red-500">*</span></span>
                    </label>
                    <input
                      type="text" name="name" value={form.name} onChange={handleChange}
                      placeholder="홍길동"
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      <span className="flex items-center gap-1.5"><Calendar className="w-4 h-4" />나이</span>
                    </label>
                    <input
                      type="number" name="age" value={form.age} onChange={handleChange}
                      placeholder="25"
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    />
                  </div>
                </div>

                {/* 이메일 */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    <span className="flex items-center gap-1.5"><Mail className="w-4 h-4" />이메일 <span className="text-red-500">*</span></span>
                  </label>
                  <input
                    type="email" name="email" value={form.email} onChange={handleChange}
                    placeholder="email@example.com"
                    className="w-full px-4 py-3 border border-gray-300 rounded-xl text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  />
                </div>

                {/* 전화번호 */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    <span className="flex items-center gap-1.5"><Phone className="w-4 h-4" />전화번호 <span className="text-red-500">*</span></span>
                  </label>
                  <input
                    type="tel" name="phone" value={form.phone} onChange={handleChange}
                    placeholder="010-0000-0000"
                    className="w-full px-4 py-3 border border-gray-300 rounded-xl text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  />
                </div>

                {/* 보호소 선택 */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    <span className="flex items-center gap-1.5"><Building2 className="w-4 h-4" />방문하고 싶은 보호소 <span className="text-red-500">*</span></span>
                  </label>
                  <select
                    name="shelterId" value={form.shelterId} onChange={handleChange}
                    className="w-full px-4 py-3 border border-gray-300 rounded-xl text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  >
                    <option value="">보호소를 선택해주세요</option>
                    {shelters.map((s: any) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>

                {/* 개인 / 단체 */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    <span className="flex items-center gap-1.5"><Users className="w-4 h-4" />방문 유형</span>
                  </label>
                  <div className="flex gap-2 mb-3">
                    {['개인', '단체'].map(opt => (
                      <button
                        key={opt} type="button"
                        onClick={() => setForm(prev => ({ ...prev, visitType: opt, groupSize: '' }))}
                        className={`px-5 py-2.5 rounded-xl text-sm font-medium border transition-colors ${form.visitType === opt ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-600 border-gray-300 hover:border-green-400'}`}
                      >
                        {opt === '개인' ? '👤 개인' : '👥 단체/그룹'}
                      </button>
                    ))}
                  </div>
                  {form.visitType === '단체' && (
                    <input
                      type="number" name="groupSize" value={form.groupSize} onChange={handleChange}
                      placeholder="참가 인원 수"
                      min="2"
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    />
                  )}
                </div>

                {/* 방문 희망 날짜 */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    <span className="flex items-center gap-1.5"><Calendar className="w-4 h-4" />방문 희망 날짜</span>
                  </label>
                  <input
                    type="date" name="visitDate" value={form.visitDate} onChange={handleChange}
                    min={new Date().toISOString().split('T')[0]}
                    className="w-full px-4 py-3 border border-gray-300 rounded-xl text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  />
                </div>

                {/* 활동 가능 요일 */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">활동 가능 시간</label>
                  <div className="flex flex-wrap gap-2">
                    {['주말', '평일', '상관없음'].map(opt => (
                      <button
                        key={opt} type="button"
                        onClick={() => setForm(prev => ({ ...prev, availability: opt }))}
                        className={`px-4 py-2 rounded-xl text-sm font-medium border transition-colors ${form.availability === opt ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-600 border-gray-300 hover:border-green-400'}`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 지원 동기 */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    <span className="flex items-center gap-1.5"><MessageSquare className="w-4 h-4" />지원 동기 (선택)</span>
                  </label>
                  <textarea
                    name="motivation" value={form.motivation} onChange={handleChange}
                    rows={4}
                    placeholder="자원봉사를 신청하게 된 동기나 하고 싶은 말을 자유롭게 적어주세요..."
                    className="w-full px-4 py-3 border border-gray-300 rounded-xl text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent resize-none"
                  />
                </div>

                <button
                  type="submit" disabled={loading}
                  className="w-full bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white py-4 rounded-xl font-semibold text-lg transition-colors flex items-center justify-center gap-2"
                >
                  {loading ? (
                    <><span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />처리 중...</>
                  ) : (
                    <><Heart className="w-5 h-5" />자원봉사 신청하기</>
                  )}
                </button>
              </form>
            </div>
          )}
        </section>
      </main>
      <Footer />
    </div>
  );
}
