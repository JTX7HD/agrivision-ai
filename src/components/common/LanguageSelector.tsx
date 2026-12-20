import React, { useState, useRef, useEffect } from 'react';
import { Globe, Check, Search, X } from 'lucide-react';
import { useTranslation } from '../../i18n/i18nContext';
import type { LanguageMeta, Locale } from '../../i18n/types';

interface LanguageSelectorProps {
  className?: string;
  compact?: boolean;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({ className = '', compact = false }) => {
  const { locale, setLocale, currentLanguage, supportedLanguages } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      // Auto-focus search input
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // Handle ESC key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const filteredLanguages = supportedLanguages.filter((lang) => {
    const query = searchQuery.toLowerCase().trim();
    if (!query) return true;
    return (
      lang.name.toLowerCase().includes(query) ||
      lang.nativeName.toLowerCase().includes(query) ||
      lang.script.toLowerCase().includes(query) ||
      lang.code.toLowerCase().includes(query)
    );
  });

  const handleSelectLanguage = (code: Locale) => {
    setLocale(code);
    setIsOpen(false);
    setSearchQuery('');
  };

  return (
    <div className={`relative inline-block ${className}`} ref={dropdownRef}>
      <button
        type="button"
        id="agrivision-language-selector-btn"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`Select interface language. Currently selected: ${currentLanguage.name}`}
        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full border border-line bg-surface text-[13px] font-medium text-ink hover:border-brand/30 transition-colors"
      >
        <Globe className="w-4 h-4 text-ink-2 shrink-0" />
        <span className="max-w-[88px] truncate">{currentLanguage.nativeName}</span>
        {!compact && <span className="text-ink-3 hidden sm:inline">· {currentLanguage.name}</span>}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Select Language"
          className="fixed sm:absolute inset-x-3 sm:inset-x-auto top-[72px] sm:top-auto sm:right-0 sm:mt-2 sm:w-[360px] max-h-[min(480px,calc(100vh-160px))] bg-surface border border-line rounded-3xl shadow-lift z-50 overflow-hidden flex flex-col text-ink animate-fade-up"
        >
          <div className="p-3 border-b border-line space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <span className="text-sm font-semibold">Language</span>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-8 h-8 rounded-full text-ink-3 hover:text-ink hover:bg-subtle flex items-center justify-center"
                aria-label="Close language selector"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search languages"
                className="w-full h-10 bg-subtle rounded-xl pl-9 pr-3 text-sm text-ink placeholder:text-ink-3 outline-none focus:ring-2 focus:ring-brand/30"
              />
            </div>
          </div>

          <div className="overflow-y-auto flex-1 p-1.5">
            {filteredLanguages.length === 0 ? (
              <div className="py-8 text-center text-sm text-ink-3">No language matches "{searchQuery}".</div>
            ) : (
              filteredLanguages.map((lang: LanguageMeta) => {
                const isSelected = lang.code === locale;
                const isRtl = lang.dir === 'rtl';
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => handleSelectLanguage(lang.code)}
                    className={`w-full flex items-center justify-between gap-3 px-3 h-12 rounded-xl text-left transition-colors ${
                      isSelected ? 'bg-brand-soft' : 'hover:bg-subtle'
                    }`}
                  >
                    <span className="flex items-baseline gap-2 min-w-0">
                      <span dir={isRtl ? 'rtl' : 'ltr'} className="text-[15px] font-semibold text-ink truncate">
                        {lang.nativeName}
                      </span>
                      <span className="text-[13px] text-ink-3 truncate">{lang.name}</span>
                    </span>
                    {isSelected ? <Check className="w-4 h-4 text-brand shrink-0" /> : <span className="text-[11px] text-ink-3 shrink-0">{lang.script}</span>}
                  </button>
                );
              })
            )}
          </div>

          <div className="px-4 py-2.5 border-t border-line text-[11.5px] text-ink-3">
            22 scheduled Indian languages + English
          </div>
        </div>
      )}
    </div>
  );
};
