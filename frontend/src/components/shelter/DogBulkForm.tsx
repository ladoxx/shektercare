'use client';

import React, { useEffect, useState } from 'react';
import Button from '@/components/ui/Button';
import { sheltersApi, dogsApi } from '@/lib/api';
import { Shelter } from '@/types';
import toast from 'react-hot-toast';
import { Plus, Trash2, ClipboardPaste, Check } from 'lucide-react';

interface BulkDogRow {
  key: string;
  name: string;
  breed: string;
  gender: 'MALE' | 'FEMALE';
  age: string;
  weight: string;
  color: string;
  registrationNumber: string;
  neutered: boolean;
  specialCare: boolean;
  notes: string;
}

function createEmptyRow(): BulkDogRow {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: '',
    breed: '',
    gender: 'MALE',
    age: '',
    weight: '',
    color: '',
    registrationNumber: '',
    neutered: false,
    specialCare: false,
    notes: '',
  };
}

function parseGender(val?: string): 'MALE' | 'FEMALE' {
  const v = (val || '').trim().toLowerCase();
  if (v === 'female' || v === 'f' || v === '암컷' || v === '여' || v === '여아') {
    return 'FEMALE';
  }
  return 'MALE';
}

interface DogBulkFormProps {
  onSuccess: () => void;
  onCancel: () => void;
  defaultShelterId?: string;
}

export default function DogBulkForm({ onSuccess, onCancel, defaultShelterId }: DogBulkFormProps) {
  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [shelterId, setShelterId] = useState(defaultShelterId || '');
  const [arrivalDate, setArrivalDate] = useState(new Date().toISOString().split('T')[0]);
  const [rows, setRows] = useState<BulkDogRow[]>(() => [
    createEmptyRow(),
    createEmptyRow(),
    createEmptyRow(),
  ]);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    sheltersApi.getAll().then((data: Shelter[]) => {
      setShelters(data);
      if (!defaultShelterId && data.length === 1) {
        setShelterId(data[0].id);
      }
    }).catch(console.error);
  }, [defaultShelterId]);

  const updateRow = <K extends keyof BulkDogRow>(index: number, field: K, value: BulkDogRow[K]) => {
    setRows(prev => prev.map((r, i) => (i === index ? { ...r, [field]: value } : r)));
  };

  const addRows = (count: number) => {
    setRows(prev => [...prev, ...Array.from({ length: count }, () => createEmptyRow())]);
  };

  const removeRow = (index: number) => {
    setRows(prev => {
      if (prev.length <= 1) return [createEmptyRow()];
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleApplyPaste = () => {
    const lines = pasteText
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      toast.error('붙여넣을 내용이 없습니다.');
      return;
    }

    // 엑셀/CSV 헤더 행 자동 감지 후 건너뛰기
    const firstCols = lines[0].split(lines[0].includes('\t') ? '\t' : ',').map(c => c.trim().toLowerCase());
    const HEADER_TOKENS = new Set(['이름', '이름*', '이름 *', '강아지이름', '강아지 이름', '견명', 'name']);
    const dataLines = HEADER_TOKENS.has(firstCols[0]) ? lines.slice(1) : lines;

    const parsed: BulkDogRow[] = dataLines.map(line => {
      const delimiter = line.includes('\t') ? '\t' : ',';
      const cols = line.split(delimiter).map(c => c.trim());
      return {
        ...createEmptyRow(),
        name: cols[0] || '',
        breed: cols[1] || '',
        gender: parseGender(cols[2]),
        age: cols[3] ? cols[3].replace(/[^0-9]/g, '') : '',
        weight: cols[4] ? cols[4].replace(/[^0-9.]/g, '') : '',
        color: cols[5] || '',
        registrationNumber: cols[6] || '',
        notes: cols[7] || '',
      };
    }).filter(r => r.name);

    if (parsed.length === 0) {
      toast.error('유효한 강아지 이름이 없습니다.');
      return;
    }

    setRows(prev => {
      const nonEmpty = prev.filter(r => r.name.trim() || r.breed.trim() || r.registrationNumber.trim());
      return [...nonEmpty, ...parsed];
    });
    setPasteText('');
    setShowPasteBox(false);
    toast.success(`${parsed.length}개 행이 목록에 추가되었습니다.`);
  };

  const validRows = rows.filter(r => r.name.trim().length > 0);

  // 목록 내 등록번호 중복 사전 감지
  const duplicateRegNums = (() => {
    const seen = new Set<string>();
    const dups = new Set<string>();
    for (const r of validRows) {
      const reg = r.registrationNumber.trim();
      if (!reg) continue;
      if (seen.has(reg)) dups.add(reg);
      seen.add(reg);
    }
    return Array.from(dups);
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shelterId) {
      toast.error('보호소를 선택하세요.');
      return;
    }
    if (validRows.length === 0) {
      toast.error('최소 1마리 이상의 강아지 이름을 입력하세요.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = validRows.map(r => ({
        name: r.name.trim(),
        breed: r.breed.trim() || undefined,
        gender: r.gender,
        age: r.age ? parseInt(r.age, 10) : undefined,
        weight: r.weight ? parseFloat(r.weight) : undefined,
        color: r.color.trim() || undefined,
        registrationNumber: r.registrationNumber.trim() || undefined,
        neutered: r.neutered,
        specialCare: r.specialCare,
        notes: r.notes.trim() || undefined,
        arrivalDate: arrivalDate || undefined,
      }));

      const res = await dogsApi.bulkCreate({ shelterId, dogs: payload });
      toast.success(`${res.createdCount || payload.length}마리의 강아지가 등록되었습니다.`);
      onSuccess();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '일괄 등록에 실패했습니다.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Top Bar: Shelter + Arrival Date + Paste toggle */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">보호소 *</label>
          <select
            className="w-full border border-gray-300 rounded-xl px-3 py-2.5 text-base sm:text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-korean-500 disabled:bg-gray-100"
            value={shelterId}
            onChange={e => setShelterId(e.target.value)}
            disabled={Boolean(defaultShelterId)}
          >
            <option value="">보호소 선택</option>
            {shelters.map(s => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">공통 입소일</label>
          <input
            type="date"
            className="w-full border border-gray-300 rounded-xl px-3 py-2.5 text-base sm:text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
            value={arrivalDate}
            onChange={e => setArrivalDate(e.target.value)}
          />
        </div>
        <div className="flex sm:justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full sm:w-auto justify-center py-2.5 sm:py-2"
            onClick={() => setShowPasteBox(v => !v)}
          >
            <ClipboardPaste className="w-4 h-4" />
            {showPasteBox ? '붙여넣기 닫기' : '목록 붙여넣기'}
          </Button>
        </div>
      </div>

      {/* Quick Paste Box */}
      {showPasteBox && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 space-y-2">
          <p className="text-xs text-blue-800 font-medium">
            한 줄에 한 마리씩 입력하거나 엑셀에서 복사해 붙여넣으세요.
          </p>
          <p className="text-xs text-blue-600 leading-relaxed">
            형식: <code>이름</code> 또는 <code>이름, 품종, 성별(수컷/암컷), 나이, 체중, 색상, 등록번호, 비고</code>
          </p>
          <textarea
            rows={4}
            className="w-full border border-blue-200 rounded-lg px-3 py-2 text-base sm:text-xs text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-400"
            placeholder={"초코, 믹스, 수컷, 3, 8.5, 갈색\n보리, 진도믹스, 암컷, 2, 12, 흰색\n해피"}
            value={pasteText}
            onChange={e => setPasteText(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => { setShowPasteBox(false); setPasteText(''); }}>
              취소
            </Button>
            <Button type="button" size="sm" onClick={handleApplyPaste}>
              <Check className="w-3.5 h-3.5" />
              목록에 적용
            </Button>
          </div>
        </div>
      )}

      {/* Mobile Stacked Cards (< md) */}
      <div className="md:hidden space-y-3 max-h-[52vh] overflow-y-auto pr-0.5">
        {rows.map((row, idx) => (
          <div key={row.key} className="border border-gray-200 rounded-xl p-3 bg-gray-50/60 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-gray-500">#{idx + 1}</span>
              <button
                type="button"
                onClick={() => removeRow(idx)}
                className="p-1.5 text-gray-400 hover:text-red-500 rounded-lg hover:bg-red-50"
                title="행 삭제"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="이름 *"
                value={row.name}
                onChange={e => updateRow(idx, 'name', e.target.value)}
                className="col-span-2 w-full border border-gray-300 rounded-lg px-3 py-2 text-base bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
              />
              <input
                type="text"
                placeholder="품종 (예: 믹스)"
                value={row.breed}
                onChange={e => updateRow(idx, 'breed', e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-base bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
              />
              <select
                value={row.gender}
                onChange={e => updateRow(idx, 'gender', e.target.value as 'MALE' | 'FEMALE')}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-base bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
              >
                <option value="MALE">수컷</option>
                <option value="FEMALE">암컷</option>
              </select>
              <input
                type="number"
                min="0"
                placeholder="나이 (살)"
                value={row.age}
                onChange={e => updateRow(idx, 'age', e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-base bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
              />
              <input
                type="number"
                step="0.1"
                min="0"
                placeholder="체중 (kg)"
                value={row.weight}
                onChange={e => updateRow(idx, 'weight', e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-base bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
              />
              <input
                type="text"
                placeholder="색상"
                value={row.color}
                onChange={e => updateRow(idx, 'color', e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-base bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
              />
              <input
                type="text"
                placeholder="등록번호"
                value={row.registrationNumber}
                onChange={e => updateRow(idx, 'registrationNumber', e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-base bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
              />
              <input
                type="text"
                placeholder="비고 / 메모"
                value={row.notes}
                onChange={e => updateRow(idx, 'notes', e.target.value)}
                className="col-span-2 w-full border border-gray-300 rounded-lg px-3 py-2 text-base bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
              />
            </div>
            <div className="flex items-center gap-5 pt-0.5">
              <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={row.neutered}
                  onChange={e => updateRow(idx, 'neutered', e.target.checked)}
                  className="w-4 h-4 rounded accent-korean-600"
                />
                중성화
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={row.specialCare}
                  onChange={e => updateRow(idx, 'specialCare', e.target.checked)}
                  className="w-4 h-4 rounded accent-korean-600"
                />
                특별 관리
              </label>
            </div>
          </div>
        ))}
      </div>

      {/* Desktop Editable Table (>= md) */}
      <div className="hidden md:block border border-gray-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="bg-gray-50 border-b border-gray-200 sticky top-0 z-10">
              <tr>
                <th className="px-2 py-2 text-center font-medium text-gray-500 w-8">#</th>
                <th className="px-2 py-2 text-left font-medium text-gray-600 min-w-[110px]">이름 *</th>
                <th className="px-2 py-2 text-left font-medium text-gray-600 min-w-[100px]">품종</th>
                <th className="px-2 py-2 text-left font-medium text-gray-600 w-20">성별</th>
                <th className="px-2 py-2 text-left font-medium text-gray-600 w-16">나이</th>
                <th className="px-2 py-2 text-left font-medium text-gray-600 w-20">체중(kg)</th>
                <th className="px-2 py-2 text-left font-medium text-gray-600 min-w-[80px]">색상</th>
                <th className="px-2 py-2 text-left font-medium text-gray-600 min-w-[110px]">등록번호</th>
                <th className="px-2 py-2 text-center font-medium text-gray-600 w-14">중성화</th>
                <th className="px-2 py-2 text-center font-medium text-gray-600 w-14">특별</th>
                <th className="px-2 py-2 text-left font-medium text-gray-600 min-w-[120px]">비고</th>
                <th className="px-2 py-2 w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((row, idx) => (
                <tr key={row.key} className="hover:bg-gray-50/60">
                  <td className="px-2 py-1.5 text-center text-gray-400">{idx + 1}</td>
                  <td className="px-1.5 py-1.5">
                    <input
                      type="text"
                      placeholder="이름"
                      value={row.name}
                      onChange={e => updateRow(idx, 'name', e.target.value)}
                      className="w-full border border-gray-200 rounded-md px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-korean-500"
                    />
                  </td>
                  <td className="px-1.5 py-1.5">
                    <input
                      type="text"
                      placeholder="믹스"
                      value={row.breed}
                      onChange={e => updateRow(idx, 'breed', e.target.value)}
                      className="w-full border border-gray-200 rounded-md px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-korean-500"
                    />
                  </td>
                  <td className="px-1.5 py-1.5">
                    <select
                      value={row.gender}
                      onChange={e => updateRow(idx, 'gender', e.target.value as 'MALE' | 'FEMALE')}
                      className="w-full border border-gray-200 rounded-md px-1.5 py-1 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-korean-500"
                    >
                      <option value="MALE">수컷</option>
                      <option value="FEMALE">암컷</option>
                    </select>
                  </td>
                  <td className="px-1.5 py-1.5">
                    <input
                      type="number"
                      min="0"
                      placeholder="나이"
                      value={row.age}
                      onChange={e => updateRow(idx, 'age', e.target.value)}
                      className="w-full border border-gray-200 rounded-md px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-korean-500"
                    />
                  </td>
                  <td className="px-1.5 py-1.5">
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      placeholder="kg"
                      value={row.weight}
                      onChange={e => updateRow(idx, 'weight', e.target.value)}
                      className="w-full border border-gray-200 rounded-md px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-korean-500"
                    />
                  </td>
                  <td className="px-1.5 py-1.5">
                    <input
                      type="text"
                      placeholder="색상"
                      value={row.color}
                      onChange={e => updateRow(idx, 'color', e.target.value)}
                      className="w-full border border-gray-200 rounded-md px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-korean-500"
                    />
                  </td>
                  <td className="px-1.5 py-1.5">
                    <input
                      type="text"
                      placeholder="칩/등록번호"
                      value={row.registrationNumber}
                      onChange={e => updateRow(idx, 'registrationNumber', e.target.value)}
                      className="w-full border border-gray-200 rounded-md px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-korean-500"
                    />
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    <input
                      type="checkbox"
                      checked={row.neutered}
                      onChange={e => updateRow(idx, 'neutered', e.target.checked)}
                      className="w-3.5 h-3.5 rounded accent-korean-600"
                    />
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    <input
                      type="checkbox"
                      checked={row.specialCare}
                      onChange={e => updateRow(idx, 'specialCare', e.target.checked)}
                      className="w-3.5 h-3.5 rounded accent-korean-600"
                    />
                  </td>
                  <td className="px-1.5 py-1.5">
                    <input
                      type="text"
                      placeholder="메모"
                      value={row.notes}
                      onChange={e => updateRow(idx, 'notes', e.target.value)}
                      className="w-full border border-gray-200 rounded-md px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-korean-500"
                    />
                  </td>
                  <td className="px-1.5 py-1.5 text-center">
                    <button
                      type="button"
                      onClick={() => removeRow(idx)}
                      className="p-1 text-gray-400 hover:text-red-500 rounded"
                      title="행 삭제"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add row buttons + summary */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="grid grid-cols-2 sm:flex gap-2">
          <Button type="button" variant="outline" size="sm" className="justify-center" onClick={() => addRows(1)}>
            <Plus className="w-3.5 h-3.5" />
            행 추가
          </Button>
          <Button type="button" variant="outline" size="sm" className="justify-center" onClick={() => addRows(5)}>
            <Plus className="w-3.5 h-3.5" />
            5행 추가
          </Button>
        </div>
        <p className="text-xs text-gray-500 text-right sm:text-left">
          등록 예정: <span className="font-semibold text-korean-600">{validRows.length}마리</span> (빈 행은 자동 제외)
        </p>
      </div>

      {/* Duplicate registration warning */}
      {duplicateRegNums.length > 0 && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-3 py-2 text-xs">
          목록 내 중복된 등록번호가 있습니다: <span className="font-semibold">{duplicateRegNums.join(', ')}</span>
        </div>
      )}

      {/* Footer actions */}
      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-gray-100">
        <Button variant="ghost" type="button" className="w-full sm:w-auto justify-center" onClick={onCancel}>취소</Button>
        <Button type="submit" loading={isSubmitting} disabled={validRows.length === 0 || !shelterId || duplicateRegNums.length > 0} className="w-full sm:w-auto justify-center">
          {validRows.length > 0 ? `${validRows.length}마리 일괄 등록` : '일괄 등록'}
        </Button>
      </div>
    </form>
  );
}
