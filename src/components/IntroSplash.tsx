import React, { useEffect, useState } from 'react';
import { isTauriDesktopOrMobile } from '../services/tauriBridge';

const INTRO_SESSION_KEY = 'formatflow_intro_played_v1';

interface IntroSplashProps {
  forceShow?: boolean;
  onComplete?: () => void;
}

function shouldShowIntro(forceShow?: boolean): boolean {
  if (forceShow) return true;
  if (typeof window === 'undefined') return false;
  if (window.location.search.includes('intro=1')) return true;
  if (!isTauriDesktopOrMobile()) return false;
  try {
    return sessionStorage.getItem(INTRO_SESSION_KEY) !== '1';
  } catch {
    return true;
  }
}

export const IntroSplash: React.FC<IntroSplashProps> = ({ forceShow, onComplete }) => {
  const [visible, setVisible] = useState<boolean>(() => shouldShowIntro(forceShow));
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    if (!visible) return;
    try {
      sessionStorage.setItem(INTRO_SESSION_KEY, '1');
    } catch {
      // ignore storage access errors
    }

    const fadeTimer = window.setTimeout(() => setFadingOut(true), 1350);
    const doneTimer = window.setTimeout(() => {
      setVisible(false);
      onComplete?.();
    }, 1720);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        setFadingOut(true);
        window.setTimeout(() => {
          setVisible(false);
          onComplete?.();
        }, 220);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [visible, onComplete]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-label="FormatFlow starting"
      onClick={() => {
        setFadingOut(true);
        window.setTimeout(() => {
          setVisible(false);
          onComplete?.();
        }, 220);
      }}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#09090b] studio-dot-grid select-none transition-all duration-350 ${
        fadingOut ? 'opacity-0 scale-[1.015] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      <div className="flex flex-col items-center gap-5">
        <div className="flex items-center gap-4">
          {/* Animated FormatFlow geometric logo mark */}
          <svg
            width="56"
            height="56"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="text-zinc-100 drop-shadow-[0_10px_28px_rgba(0,0,0,0.65)]"
          >
            <rect
              x="2.5"
              y="2.5"
              width="19"
              height="19"
              rx="4.5"
              fill="#111114"
              stroke="currentColor"
              strokeOpacity="0.32"
              strokeWidth="1.25"
              className="ff-anim-frame"
            />
            <path
              d="M7.5 8.5H16.5"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              className="ff-anim-line-1"
            />
            <path
              d="M7.5 12H13.5"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              className="ff-anim-line-2"
            />
            <path
              d="M7.5 15.5H11"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              className="ff-anim-line-3"
            />
            <circle cx="16.5" cy="15.5" r="2.1" fill="#3b82f6" className="ff-anim-dot" />
          </svg>

          <div className="flex flex-col">
            <span className="ff-anim-word text-3xl font-semibold text-zinc-100 sm:text-4xl">
              FormatFlow
            </span>
            <span className="ff-anim-sub mt-1 font-mono text-[10px] uppercase tracking-[0.26em] text-zinc-500">
              Document &amp; Image Studio
            </span>
          </div>
        </div>

        {/* Minimal 1px progress rule */}
        <div className="h-[1px] w-48 overflow-hidden rounded-full bg-zinc-800/80">
          <div className="ff-anim-bar h-full w-full bg-gradient-to-r from-zinc-400 via-blue-500 to-zinc-100" />
        </div>
      </div>
    </div>
  );
};
