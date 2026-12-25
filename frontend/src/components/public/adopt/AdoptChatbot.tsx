'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  MessageCircleHeart,
  RotateCcw,
  Send,
  Sparkles,
  X,
  ArrowRight,
  PhoneCall,
} from 'lucide-react';
import { PublicAnimal } from './AnimalDetailView';
import { PublicModalMode } from './ApplicationModal';
import {
  CHATBOT_CATEGORIES,
  CHATBOT_SCENARIOS,
  ChatbotActionType,
  ChatbotCategory,
  matchChatbotScenario,
} from '@/lib/adoptChatbotKB';

interface ChatAction {
  label: string;
  variant?: 'primary' | 'secondary';
  onClick: () => void;
}

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  actions?: ChatAction[];
  chips?: string[];
  time: string;
}

interface AdoptChatbotProps {
  animals: PublicAnimal[];
  activeAnimal: PublicAnimal | null;
  onOpenModal: (mode: PublicModalMode, targetAnimal?: PublicAnimal) => void;
  onSelectAnimal: (animal: PublicAnimal) => void;
  onJumpToUrgent: () => void;
}

const WELCOME_CHIPS = [
  '입양 절차는 어떻게 되나요?',
  '임시보호는 어떻게 신청하나요?',
  '입양과 임시보호의 차이가 무엇인가요?',
  '입양 비용(책임비)이 있나요?',
  '지금 긴급 임보 아이 있나요?',
];

function nowTime(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function parseWeightKg(weight?: string | null): number | null {
  if (!weight) return null;
  const m = String(weight).match(/(\d+(\.\d+)?)/);
  return m ? parseFloat(m[1]) : null;
}

export default function AdoptChatbot({
  animals,
  activeAnimal,
  onOpenModal,
  onSelectAnimal,
  onJumpToUrgent,
}: AdoptChatbotProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const createWelcomeMessage = (): ChatMessage => ({
    id: 'welcome',
    sender: 'bot',
    text:
      '안녕하세요! 동물권단체 케어(CARE) 입양·임시보호 도우미입니다 🐾\n\n입양·임시보호와 관련된 **100가지 질문**과 현재 가족을 기다리는 아이들 정보를 바로 안내해 드릴 수 있어요. 위 주제 버튼을 누르거나 궁금한 내용을 편하게 물어보세요!',
    chips: WELCOME_CHIPS,
    time: nowTime(),
  });

  const [messages, setMessages] = useState<ChatMessage[]>([createWelcomeMessage()]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isTyping, isOpen]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 120);
    }
  }, [isOpen]);

  const buildActions = (actionType?: ChatbotActionType): ChatAction[] | undefined => {
    if (!actionType) return undefined;
    if (actionType === 'adopt') {
      return [
        {
          label: '입양 신청서 작성하기',
          variant: 'primary',
          onClick: () => {
            setIsOpen(false);
            onOpenModal('입양');
          },
        },
        {
          label: '담당자 상담 요청',
          variant: 'secondary',
          onClick: () => {
            setIsOpen(false);
            onOpenModal('상담');
          },
        },
      ];
    }
    if (actionType === 'foster') {
      return [
        {
          label: '임시보호 신청서 작성하기',
          variant: 'primary',
          onClick: () => {
            setIsOpen(false);
            onOpenModal('임시보호');
          },
        },
        {
          label: '담당자 상담 요청',
          variant: 'secondary',
          onClick: () => {
            setIsOpen(false);
            onOpenModal('상담');
          },
        },
      ];
    }
    if (actionType === 'urgent') {
      return [
        {
          label: '긴급 임시보호 아이 바로 보기',
          variant: 'primary',
          onClick: () => {
            onJumpToUrgent();
            setIsOpen(false);
          },
        },
      ];
    }
    return [
      {
        label: '담당자 상담 요청하기',
        variant: 'primary',
        onClick: () => {
          setIsOpen(false);
          onOpenModal('상담');
        },
      },
    ];
  };

  const buildBotReply = (rawQuery: string): Omit<ChatMessage, 'id' | 'sender' | 'time'> => {
    const q = rawQuery.trim().toLowerCase();

    // 1. Live animal lookup by name
    const matchedAnimal = animals.find(
      (a) => a.name && a.name.length >= 2 && q.includes(a.name.toLowerCase())
    );
    if (matchedAnimal) {
      const canFoster = ['긴급 임시보호', '임시보호 모집', '임시보호·입양 모집'].includes(
        matchedAnimal.status
      );
      const meta = [matchedAnimal.species, matchedAnimal.sex, matchedAnimal.age, matchedAnimal.weight]
        .filter(Boolean)
        .join(' · ');
      return {
        text: `**${matchedAnimal.name}** 아이에 대해 알려드릴게요 🐶\n\n• 기본 정보: ${meta || '상세 프로필 참고'}\n• 현재 상태: **${matchedAnimal.status}**${
          matchedAnimal.status === '임시보호 중'
            ? '\n• 안내: 현재 임시보호 가정에서 지내고 있어 임시보호 신청은 마감되었고, **평생 가족 입양 신청**이 가능합니다.'
            : ''
        }${matchedAnimal.lead ? `\n• 한줄 소개: ${matchedAnimal.lead}` : ''}`,
        actions: [
          {
            label: `${matchedAnimal.name} 상세 프로필 보기`,
            variant: 'primary',
            onClick: () => {
              onSelectAnimal(matchedAnimal);
              setIsOpen(false);
            },
          },
          {
            label: `${matchedAnimal.name} 입양 신청하기`,
            variant: 'secondary',
            onClick: () => {
              onSelectAnimal(matchedAnimal);
              setIsOpen(false);
              onOpenModal('입양', matchedAnimal);
            },
          },
          ...(canFoster
            ? [
                {
                  label: `${matchedAnimal.name} 임시보호 신청`,
                  variant: 'secondary' as const,
                  onClick: () => {
                    onSelectAnimal(matchedAnimal);
                    setIsOpen(false);
                    onOpenModal('임시보호', matchedAnimal);
                  },
                },
              ]
            : []),
        ],
        chips: ['입양 절차는 어떻게 되나요?', '입양 비용(책임비)이 있나요?'],
      };
    }

    // 2. Live urgent / count query
    if (/지금\s*긴급|긴급\s*임보\s*아이\s*있|몇\s*마리|기다리는\s*아이/.test(q)) {
      const urgentList = animals.filter((a) => a.status === '긴급 임시보호');
      const adoptCount = animals.filter((a) =>
        ['입양 모집', '임시보호·입양 모집', '임시보호 중'].includes(a.status)
      ).length;
      const fosterCount = animals.filter((a) =>
        ['긴급 임시보호', '임시보호 모집', '임시보호·입양 모집'].includes(a.status)
      ).length;

      return {
        text: `지금 케어 입양 포털에는 총 **${animals.length}마리**의 아이들이 가족을 기다리고 있어요 🐾\n\n• 평생 가족(입양) 대기: **${adoptCount}마리**\n• 임시보호 대기: **${fosterCount}마리**\n• 🚨 긴급 임시보호 필요: **${urgentList.length}마리**${
          urgentList.length > 0
            ? ` (${urgentList
                .slice(0, 4)
                .map((a) => a.name)
                .join(', ')})`
            : ''
        }\n\n아이 이름을 입력하시면 바로 프로필을 찾아드릴게요!`,
        actions:
          urgentList.length > 0
            ? [
                {
                  label: '긴급 임시보호 아이 바로 보기',
                  variant: 'primary',
                  onClick: () => {
                    onJumpToUrgent();
                    setIsOpen(false);
                  },
                },
              ]
            : undefined,
        chips: ['소형견 추천해 주세요', '입양 절차는 어떻게 되나요?', '임시보호는 어떻게 신청하나요?'],
      };
    }

    // 3. Live size/species recommendation
    if (/소형견|중형견|대형견|고양이\s*추천|강아지\s*추천/.test(q)) {
      let candidates = [...animals];
      let label = '가족을 기다리는 아이들';

      if (/고양이/.test(q)) {
        candidates = candidates.filter((a) => a.species === '고양이');
        label = '고양이 아이들';
      } else if (/소형/.test(q)) {
        candidates = candidates.filter((a) => {
          const w = parseWeightKg(a.weight);
          return w !== null && w <= 7;
        });
        label = '소형견(7kg 이하)';
      } else if (/중형/.test(q)) {
        candidates = candidates.filter((a) => {
          const w = parseWeightKg(a.weight);
          return w !== null && w > 7 && w <= 15;
        });
        label = '중형견(7~15kg)';
      } else if (/대형/.test(q)) {
        candidates = candidates.filter((a) => {
          const w = parseWeightKg(a.weight);
          return w !== null && w > 15;
        });
        label = '대형견(15kg 초과)';
      }

      if (candidates.length > 0) {
        const top = candidates.slice(0, 3);
        const lines = top
          .map(
            (a) =>
              `• **${a.name}** (${[a.sex, a.age, a.weight].filter(Boolean).join(' · ') || a.species}) — ${a.status}`
          )
          .join('\n');
        return {
          text: `현재 만나보실 수 있는 **${label}**은 총 ${candidates.length}마리예요 🐾\n\n${lines}${
            candidates.length > 3 ? `\n외 ${candidates.length - 3}마리가 더 기다리고 있어요.` : ''
          }`,
          actions: [
            ...top.slice(0, 2).map((a) => ({
              label: `${a.name} 프로필 바로 보기`,
              variant: 'secondary' as const,
              onClick: () => {
                onSelectAnimal(a);
                setIsOpen(false);
              },
            })),
            {
              label: '맞춤 아이 추천 상담 요청',
              variant: 'primary',
              onClick: () => {
                setIsOpen(false);
                onOpenModal('상담');
              },
            },
          ],
          chips: ['입양 절차는 어떻게 되나요?', '임시보호는 어떻게 신청하나요?'],
        };
      }
    }

    // 4. Match against all 100 structured scenarios
    const matched = matchChatbotScenario(rawQuery);
    if (matched) {
      // Pick follow-ups: explicit followUps or 2 related questions from the same category
      const relatedChips =
        matched.followUps && matched.followUps.length > 0
          ? matched.followUps
          : CHATBOT_SCENARIOS.filter((s) => s.category === matched.category && s.id !== matched.id)
              .slice(0, 2)
              .map((s) => s.question);

      return {
        text: matched.answer,
        actions: buildActions(matched.actionType),
        chips: relatedChips,
      };
    }

    // 5. Greetings / thanks
    if (/안녕|하이|hello|hi|반가|감사|고마워|수고|응원/.test(q)) {
      return {
        text: '따뜻한 관심 보내주셔서 정말 감사합니다 😊🐾\n더 궁금하신 점이 있으시면 위 주제를 선택하시거나 편하게 질문해 주세요!',
        chips: WELCOME_CHIPS.slice(0, 4),
      };
    }

    // 6. Helpful fallback
    return {
      text: '질문해 주셔서 감사합니다! 방금 주신 내용은 담당자가 상황을 듣고 직접 안내해 드리는 것이 가장 정확할 것 같아요 😊\n\n위 주제 버튼에서 원하시는 카테고리를 골라보시거나, **담당자 상담 요청**을 남겨주시면 친절하게 답변드리겠습니다.',
      actions: buildActions('consult'),
      chips: WELCOME_CHIPS.slice(0, 4),
    };
  };

  const handleSelectCategory = (cat: ChatbotCategory) => {
    if (isTyping) return;
    const catQuestions = CHATBOT_SCENARIOS.filter((s) => s.category === cat).slice(0, 5);
    const botMsg: ChatMessage = {
      id: `cat-${Date.now()}`,
      sender: 'bot',
      text: `**${cat}** 관련해서 많이 물어보시는 질문들이에요! 궁금한 항목을 눌러보세요 👇`,
      chips: catQuestions.map((q) => q.question),
      time: nowTime(),
    };
    setMessages((prev) => [...prev, botMsg]);
  };

  const sendMessage = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isTyping) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: trimmed,
      time: nowTime(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsTyping(true);

    setTimeout(() => {
      const reply = buildBotReply(trimmed);
      const botMsg: ChatMessage = {
        id: `b-${Date.now()}`,
        sender: 'bot',
        ...reply,
        time: nowTime(),
      };
      setMessages((prev) => [...prev, botMsg]);
      setIsTyping(false);
    }, 240);
  };

  const handleReset = () => {
    setMessages([createWelcomeMessage()]);
    setInput('');
    setIsTyping(false);
  };

  return (
    <>
      {/* Chat Window */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="케어 입양·임보 상담 챗봇"
          className="fixed bottom-20 right-3 sm:bottom-24 sm:right-6 z-40 w-[calc(100vw-1.5rem)] sm:w-[410px] h-[580px] max-h-[80dvh] bg-white rounded-2xl shadow-[0_20px_60px_-15px_rgba(27,27,53,0.35)] border border-[#e6e4f0] flex flex-col overflow-hidden animate-chat-pop"
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-[#242770] to-[#343898] text-white px-4 py-3.5 flex items-center justify-between gap-2 flex-shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative w-9 h-9 rounded-full bg-white/15 ring-1 ring-white/25 flex items-center justify-center flex-shrink-0">
                <Sparkles className="w-4 h-4 text-white" />
                <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#242770]" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-extrabold leading-tight truncate">
                  케어 입양·임보 도우미
                </p>
                <p className="text-[11px] text-indigo-100/85 truncate">
                  100가지 Q&A · 궁금한 점을 바로 안내해 드려요
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 flex-shrink-0">
              <button
                type="button"
                onClick={handleReset}
                title="대화 초기화"
                aria-label="대화 초기화"
                className="w-8 h-8 rounded-lg hover:bg-white/15 flex items-center justify-center transition"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="닫기"
                aria-label="챗봇 닫기"
                className="w-8 h-8 rounded-lg hover:bg-white/15 flex items-center justify-center transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 10-Category Horizontal Browser Bar */}
          <div className="bg-white border-b border-[#eceaf4] px-3 py-2 flex items-center gap-1.5 overflow-x-auto flex-shrink-0">
            {CHATBOT_CATEGORIES.map((cat) => (
              <button
                key={cat.key}
                type="button"
                onClick={() => handleSelectCategory(cat.key)}
                className="px-2.5 py-1 rounded-full bg-[#f4f3fa] hover:bg-[#2d3082] text-[#2d3082] hover:text-white text-[11px] font-bold whitespace-nowrap transition flex-shrink-0"
              >
                {cat.icon} {cat.key}
              </button>
            ))}
          </div>

          {/* Messages */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto px-3.5 py-4 space-y-3.5 bg-[#faf9fc]"
          >
            {messages.map((msg) => {
              const isUser = msg.sender === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-[1.6] whitespace-pre-line ${
                      isUser
                        ? 'bg-[#2d3082] text-white rounded-br-sm shadow-sm'
                        : 'bg-white text-[#24243a] border border-[#e8e6f2] rounded-bl-sm shadow-sm'
                    }`}
                  >
                    {msg.text.split(/(\*\*[^*]+\*\*)/g).map((part, idx) =>
                      part.startsWith('**') && part.endsWith('**') ? (
                        <strong key={idx} className={isUser ? 'font-bold' : 'font-bold text-[#2d3082]'}>
                          {part.slice(2, -2)}
                        </strong>
                      ) : (
                        <React.Fragment key={idx}>{part}</React.Fragment>
                      )
                    )}

                    {/* Action Buttons inside Bot Bubble */}
                    {msg.actions && msg.actions.length > 0 && (
                      <div className="mt-2.5 pt-2.5 border-t border-[#efedf6] flex flex-col gap-1.5">
                        {msg.actions.map((act) => (
                          <button
                            key={act.label}
                            type="button"
                            onClick={act.onClick}
                            className={`w-full px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-between transition ${
                              act.variant === 'primary'
                                ? 'bg-[#2d3082] text-white hover:bg-[#232568]'
                                : 'bg-[#f4f3fa] text-[#2d3082] hover:bg-[#e8e6f5]'
                            }`}
                          >
                            <span>{act.label}</span>
                            <ArrowRight className="w-3.5 h-3.5 flex-shrink-0" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Follow-up Quick-Reply Chips */}
                  {msg.chips && msg.chips.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5 max-w-[95%]">
                      {msg.chips.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => sendMessage(chip)}
                          className="px-2.5 py-1.5 rounded-full bg-white border border-[#dcd9ee] hover:border-[#2d3082] hover:bg-[#f4f3fa] text-[11px] font-semibold text-[#2d3082] transition shadow-sm text-left"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  )}

                  <span className="text-[10px] text-[#8e90a6] mt-1 px-1">{msg.time}</span>
                </div>
              );
            })}

            {isTyping && (
              <div className="flex items-start">
                <div className="bg-white border border-[#e8e6f2] rounded-2xl rounded-bl-sm px-4 py-3 shadow-sm flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#2d3082]/60 animate-bounce" />
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-[#2d3082]/60 animate-bounce"
                    style={{ animationDelay: '0.12s' }}
                  />
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-[#2d3082]/60 animate-bounce"
                    style={{ animationDelay: '0.24s' }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Quick Human Consult Strip + Input Bar */}
          <div className="bg-white border-t border-[#e8e6f2] p-2.5 space-y-2 flex-shrink-0">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] text-[#7a7c92]">아이 이름이나 궁금한 키워드를 입력해 보세요</span>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onOpenModal('상담');
                }}
                className="text-[11px] font-bold text-[#2d3082] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
              >
                <PhoneCall className="w-3 h-3" />
                담당자 상담
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage(input);
              }}
              className="flex items-center gap-1.5"
            >
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="예: 1인가구도 입양 가능한가요?"
                className="flex-1 min-w-0 px-3.5 py-2 rounded-xl bg-[#f4f3f9] border border-transparent focus:border-[#2d3082] focus:bg-white text-base sm:text-sm text-[#24243a] focus:outline-none transition"
              />
              <button
                type="submit"
                disabled={!input.trim() || isTyping}
                aria-label="메시지 전송"
                className="w-10 h-10 rounded-xl bg-[#2d3082] hover:bg-[#232568] disabled:opacity-40 text-white flex items-center justify-center flex-shrink-0 transition"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Floating Bottom-Right Chat Button */}
      <button
        type="button"
        aria-label={isOpen ? '챗봇 닫기' : '입양·임보 챗봇 열기'}
        onClick={() => setIsOpen((v) => !v)}
        className={`fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 h-12 w-12 sm:w-auto sm:h-auto sm:px-5 sm:py-3 rounded-full bg-[#2d3082] text-white font-bold text-sm shadow-[0_10px_28px_rgba(45,48,130,0.38)] items-center justify-center gap-2 hover:bg-[#232568] hover:-translate-y-0.5 active:scale-95 transition-all ${
          activeAnimal && !isOpen ? 'hidden md:inline-flex' : 'inline-flex'
        }`}
      >
        {!isOpen && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-[#2d3082]/60 animate-chat-ring"
          />
        )}
        <span className="relative flex items-center justify-center">
          {isOpen ? (
            <X className="w-5 h-5" />
          ) : (
            <MessageCircleHeart className="w-5 h-5" />
          )}
          {!isOpen && (
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#2d3082]" />
          )}
        </span>
        <span className="hidden sm:inline whitespace-nowrap">
          {isOpen ? '챗봇 닫기' : '입양·임보 챗봇'}
        </span>
      </button>
    </>
  );
}
