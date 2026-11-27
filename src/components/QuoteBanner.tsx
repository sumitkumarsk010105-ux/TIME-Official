import React from 'react';
import { RefreshCw } from 'lucide-react';
import type { CuratedQuote } from '../data/quotes';

interface QuoteBannerProps {
  quote: CuratedQuote;
  onNext: () => void;
  className?: string;
}

/**
 * Eye-catching editorial quote pill/card without category clutter.
 * Clicking advances to the next quote in the offline curated collection.
 */
export const QuoteBanner: React.FC<QuoteBannerProps> = ({
  quote,
  onNext,
  className = '',
}) => {
  return (
    <button
      type="button"
      onClick={onNext}
      title="Click for next quote"
      className={`group relative text-left rounded-xl px-4 py-2.5 bg-gradient-to-r from-[#E5D7BE]/65 via-[#EDE3D0]/55 to-[#F2ECE0]/55 dark:from-[#FAD591]/[0.10] dark:via-[#FAD591]/[0.03] dark:to-white/[0.02] border border-amber-700/20 dark:border-[#FAD591]/25 border-l-2 border-l-amber-700 dark:border-l-[#FAD591] hover:border-amber-700/40 dark:hover:border-[#FAD591]/50 shadow-sm hover:shadow-md transition-all focus:outline-none ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="font-serif italic font-medium text-sm sm:text-[15px] text-stone-900 dark:text-[#F5F2EB] leading-snug">
          <span className="text-amber-600 dark:text-[#FAD591] font-bold mr-1">“</span>
          {quote.text}
          <span className="text-amber-600 dark:text-[#FAD591] font-bold ml-0.5">”</span>
        </p>
        <RefreshCw className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-amber-600/60 dark:text-[#FAD591]/60 group-hover:text-amber-600 dark:group-hover:text-[#FAD591] group-hover:rotate-90 transition-all duration-300" />
      </div>
      <div className="mt-1 flex items-center gap-1.5 text-xs font-sans font-semibold tracking-wide text-amber-700 dark:text-[#FAD591]">
        <span>— {quote.author}</span>
      </div>
    </button>
  );
};
