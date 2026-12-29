import React, { useState, useEffect, useMemo } from 'react';
import { RefreshCw, Volume2, Square } from 'lucide-react';
import type { CuratedQuote } from '../data/quotes';

interface QuoteBannerProps {
  quote: CuratedQuote;
  onNext: () => void;
  className?: string;
}

interface VoiceOption {
  id: string;
  label: string;
  voice: SpeechSynthesisVoice | null;
  pitch: number;
  rate: number;
}

const NATURAL_NAME_REGEX =
  /natural|neural|online|google|aria|guy|jenny|andrew|ava|emma|brian|sonia|ryan|libby|neerja|prabhat|samantha|daniel|karen|moira|tessa/i;

const FALLBACK_PERSONAS: Array<{ label: string; pitch: number; rate: number }> = [
  { label: 'Calm Narrator', pitch: 0.96, rate: 0.92 },
  { label: 'Warm Studio', pitch: 1.04, rate: 0.94 },
  { label: 'Deep Sage', pitch: 0.86, rate: 0.89 },
  { label: 'Crisp Editorial', pitch: 1.0, rate: 0.98 },
  { label: 'Gentle Mentor', pitch: 1.08, rate: 0.91 },
  { label: 'Steady Anchor', pitch: 0.91, rate: 0.95 },
];

/**
 * Eye-catching editorial quote pill/card without category clutter.
 * Clicking the card advances to the next quote; the speaker icon reads it aloud.
 */
export const QuoteBanner: React.FC<QuoteBannerProps> = ({
  quote,
  onNext,
  className = '',
}) => {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(() => {
    try {
      return localStorage.getItem('quote_voice_pref') || '';
    } catch {
      return '';
    }
  });

  // Load available browser voices (async in Chrome/Edge)
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    const loadVoices = () => {
      const all = window.speechSynthesis.getVoices();
      if (all.length > 0) setVoices(all);
    };

    loadVoices();
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
    };
  }, []);

  // Build 6–8 human-sounding voice options
  const voiceOptions: VoiceOption[] = useMemo(() => {
    const englishVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
    const pool = englishVoices.length > 0 ? englishVoices : voices;

    // Prioritize Natural/Neural/Google voices first for human-like cadence
    const sorted = [...pool].sort((a, b) => {
      const aNat = NATURAL_NAME_REGEX.test(a.name) ? 1 : 0;
      const bNat = NATURAL_NAME_REGEX.test(b.name) ? 1 : 0;
      return bNat - aNat;
    });

    const unique: VoiceOption[] = [];
    const seen = new Set<string>();

    for (const v of sorted) {
      if (unique.length >= 8) break;
      const cleanName = v.name
        .replace(/Microsoft |Google |Apple |Online \(Natural\) - |Natural |Desktop /gi, '')
        .replace(/\s*\([^)]*\)/g, '')
        .trim();
      const shortLabel = cleanName.split(' ').slice(0, 2).join(' ') || 'Voice';
      if (seen.has(shortLabel)) continue;
      seen.add(shortLabel);
      unique.push({
        id: v.voiceURI,
        label: shortLabel,
        voice: v,
        pitch: 1.0,
        rate: 0.94,
      });
    }

    // Ensure at least 6 distinct options even on minimal systems
    let idx = 0;
    while (unique.length < 6 && idx < FALLBACK_PERSONAS.length) {
      const p = FALLBACK_PERSONAS[idx++];
      unique.push({
        id: `persona-${idx}`,
        label: p.label,
        voice: sorted[0] || null,
        pitch: p.pitch,
        rate: p.rate,
      });
    }

    return unique.slice(0, 8);
  }, [voices]);

  const activeOption = useMemo(
    () => voiceOptions.find((o) => o.id === selectedVoiceId) || voiceOptions[0],
    [voiceOptions, selectedVoiceId]
  );

  // Stop speaking if quote changes or component unmounts
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setIsSpeaking(false);
    };
  }, [quote.text, quote.author]);

  const handleToggleSpeak = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    window.speechSynthesis.cancel();

    // Natural phrasing: quote followed by brief pause and "by Author"
    const spokenText = `${quote.text} ... by ${quote.author}`;
    const utterance = new SpeechSynthesisUtterance(spokenText);

    if (activeOption?.voice) {
      utterance.voice = activeOption.voice;
    }
    utterance.pitch = activeOption?.pitch ?? 1.0;
    utterance.rate = activeOption?.rate ?? 0.94;
    utterance.volume = 1.0;

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const handleVoiceChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextId = e.target.value;
    setSelectedVoiceId(nextId);
    try {
      localStorage.setItem('quote_voice_pref', nextId);
    } catch {
      // ignore
    }
    if (isSpeaking && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onNext}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onNext();
        }
      }}
      title="Click for next quote"
      className={`group relative text-left cursor-pointer rounded-xl px-4 py-2.5 quote-paper border border-[var(--gold-border)] border-l-2 border-l-[var(--gold-ink)] hover:border-[var(--gold-ink)] shadow-sm hover:shadow-md transition-all focus:outline-none ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="font-serif italic font-medium text-sm sm:text-[15px] text-ink-primary leading-snug">
          <span className="text-[var(--gold-ink)] font-bold mr-1">“</span>
          {quote.text}
          <span className="text-[var(--gold-ink)] font-bold ml-0.5">”</span>
        </p>
        <RefreshCw className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-[var(--gold-ink)] group-hover:rotate-90 transition-all duration-300" />
      </div>

      <div className="mt-1.5 flex items-center justify-between gap-2">
        <span className="text-xs font-sans font-semibold tracking-wide text-[var(--gold-ink)]">
          — {quote.author}
        </span>

        {/* Compact Voice Selector + Speaker Button */}
        <div
          className="flex items-center gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          <select
            value={activeOption?.id || ''}
            onChange={handleVoiceChange}
            title="Select reader voice"
            aria-label="Select reader voice"
            className="text-[11px] font-sans font-medium bg-paper-inset text-[var(--gold-ink)] border border-[var(--gold-border)] rounded-md px-1.5 py-0.5 focus:outline-none cursor-pointer max-w-[110px] truncate"
          >
            {voiceOptions.map((opt) => (
              <option
                key={opt.id}
                value={opt.id}
                className="bg-paper-card text-ink-primary"
              >
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleToggleSpeak}
            title={isSpeaking ? 'Stop reading' : 'Read quote aloud'}
            aria-label={isSpeaking ? 'Stop reading' : 'Read quote aloud'}
            className={`p-1 rounded-md border transition-all ${
              isSpeaking
                ? 'bg-[var(--gold-ink)] text-[var(--card-paper)] border-transparent animate-pulse'
                : 'bg-paper-inset text-[var(--gold-ink)] border-[var(--gold-border)] hover:bg-paper-hover'
            }`}
          >
            {isSpeaking ? (
              <Square className="w-3 h-3 fill-current" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
