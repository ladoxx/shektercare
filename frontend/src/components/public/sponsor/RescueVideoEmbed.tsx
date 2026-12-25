'use client';

import React from 'react';
import { ExternalLink, Play } from 'lucide-react';

interface RescueVideoEmbedProps {
  videoUrl: string;
  videoType?: string;
  poster?: string;
  title?: string;
  variant?: 'card' | 'theater';
  chapterLabel?: string;
  subtitle?: string;
}

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

function extractYoutubeInfo(url: string): { id: string; isShorts: boolean } | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    if (!YOUTUBE_HOSTS.has(host)) return null;
    if (host === 'youtu.be' || host === 'www.youtu.be') {
      const id = parsed.pathname.slice(1).split('/')[0];
      return id ? { id, isShorts: false } : null;
    }
    if (parsed.pathname.startsWith('/shorts/')) {
      const id = parsed.pathname.split('/')[2];
      return id ? { id, isShorts: true } : null;
    }
    if (parsed.pathname.startsWith('/live/')) {
      const id = parsed.pathname.split('/')[2];
      return id ? { id, isShorts: false } : null;
    }
    if (parsed.pathname.startsWith('/embed/')) {
      const id = parsed.pathname.split('/')[2];
      return id ? { id, isShorts: false } : null;
    }
    const v = parsed.searchParams.get('v');
    return v ? { id: v, isShorts: false } : null;
  } catch {
    return null;
  }
}

const VIMEO_HOSTS = new Set(['vimeo.com', 'www.vimeo.com', 'player.vimeo.com']);

function isSafeVideoUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/uploads/')) {
    return !trimmed.includes('..') && !trimmed.includes('\\') && !trimmed.includes('\0');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function extractVimeoId(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return null;
    if (!VIMEO_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    const m = parsed.pathname.match(/^\/(?:video\/)?(\d+)/);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

export default function RescueVideoEmbed({
  videoUrl,
  videoType,
  poster,
  title = '구조 영상',
  variant = 'card',
  chapterLabel,
  subtitle,
}: RescueVideoEmbedProps) {
  if (!videoUrl || !isSafeVideoUrl(videoUrl)) return null;

  const isDirectVideo =
    videoType === 'upload' ||
    videoUrl.startsWith('/uploads/') ||
    /\.(mp4|webm|mov)(\?.*)?$/i.test(videoUrl);

  const ytInfo = !isDirectVideo ? extractYoutubeInfo(videoUrl) : null;
  const vimeoId = !isDirectVideo && !ytInfo ? extractVimeoId(videoUrl) : null;

  const player = isDirectVideo ? (
    <div className="relative aspect-video w-full rounded-[12px] overflow-hidden bg-black">
      <video
        controls
        controlsList="nodownload"
        playsInline
        preload="metadata"
        width={1280}
        height={720}
        poster={poster || undefined}
        className="w-full h-full object-contain bg-black"
      >
        <source src={videoUrl} />
        브라우저가 동영상을 지원하지 않습니다.
      </video>
    </div>
  ) : ytInfo ? (
    <div
      className={
        ytInfo.isShorts
          ? 'relative aspect-[9/16] max-w-[360px] mx-auto w-full rounded-[12px] overflow-hidden bg-black'
          : 'relative aspect-video w-full rounded-[12px] overflow-hidden bg-black'
      }
    >
      <iframe
        src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(ytInfo.id)}?rel=0`}
        title={title}
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        className="absolute inset-0 w-full h-full border-0"
      />
    </div>
  ) : vimeoId ? (
    <div className="relative aspect-video w-full rounded-[12px] overflow-hidden bg-black">
      <iframe
        src={`https://player.vimeo.com/video/${encodeURIComponent(vimeoId)}`}
        title={title}
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
        allow="autoplay; fullscreen; picture-in-picture"
        allowFullScreen
        className="absolute inset-0 w-full h-full border-0"
      />
    </div>
  ) : (
    <a
      href={videoUrl}
      target="_blank"
      rel="noopener noreferrer"
      className={`flex items-center justify-between gap-4 p-4 rounded-[12px] border transition-colors ${
        variant === 'theater'
          ? 'bg-white/10 border-white/15 hover:bg-white/15 text-white'
          : 'bg-[#faf9f6] border-[#e8e6ee] hover:border-[#2d3082]/40 text-[#24243a]'
      }`}
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-[#2d3082] text-white flex items-center justify-center flex-shrink-0">
          <Play className="w-4 h-4 fill-current" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold">구조 현장 영상 보기</p>
          <p className="text-xs opacity-70 truncate mt-0.5">{videoUrl}</p>
        </div>
      </div>
      <ExternalLink className="w-4 h-4 flex-shrink-0" />
    </a>
  );

  // Frameless dark-theater mode (fixes bright white card clash inside #121428!)
  if (variant === 'theater') {
    return <div className="w-full">{player}</div>;
  }

  return (
    <section className="bg-white border border-[#e8e6ee] rounded-2xl p-6 sm:p-9 space-y-4">
      <div className="space-y-1">
        <div className="flex items-center gap-2.5">
          {chapterLabel && (
            <>
              <span className="text-xs font-bold text-[#2d3082] tracking-[0.12em]">{chapterLabel}</span>
              <span className="w-6 h-px bg-[#2d3082]/35" aria-hidden="true" />
            </>
          )}
          <h2 className="text-base sm:text-lg font-bold text-[#24243a]">현장 영상 기록</h2>
        </div>
        {subtitle && <p className="text-xs sm:text-sm text-[#676877]">{subtitle}</p>}
      </div>
      {player}
    </section>
  );
}
