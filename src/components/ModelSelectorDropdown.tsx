import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, Lock } from 'lucide-react';
import type { AIModelRecord } from '../../shared/types';
import { dropdownMenuVariants, popoverVariants } from '../lib/motionConfig';
import {
  buildModelOptionMeta,
  formatModelTriggerLabel,
  getNextDropdownIndex,
} from '../lib/modelDropdownUtils';

interface ModelSelectorDropdownProps {
  models: AIModelRecord[];
  selectedModelId: string;
  onSelectModel: (modelId: string) => void;
  isGuest?: boolean;
  /** Compact header, inline chat composer, or form field styling */
  variant?: 'header' | 'composer' | 'field';
  /** Direction the dropdown menu opens relative to trigger */
  placement?: 'bottom' | 'top';
  /** Optional small brand mark rendered before the model title */
  leadingIcon?: ReactNode;
  label?: string;
  emptyText?: string;
  testId?: string;
}

export function ModelSelectorDropdown({
  models,
  selectedModelId,
  onSelectModel,
  isGuest = false,
  variant = 'header',
  placement = 'bottom',
  leadingIcon,
  label = 'Select AI model',
  emptyText = 'No models available',
  testId,
}: ModelSelectorDropdownProps) {
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const listboxId = useId();

  const activeIndex = models.findIndex((m) => m.id === selectedModelId);
  const activeModel = (activeIndex >= 0 ? models[activeIndex] : models[0]) || null;

  useEffect(() => {
    if (!open) return;
    setHighlightedIndex(activeIndex >= 0 ? activeIndex : 0);

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, activeIndex]);

  const handleSelect = (modelId: string) => {
    onSelectModel(modelId);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (models.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setHighlightedIndex(activeIndex >= 0 ? activeIndex : 0);
      } else {
        setHighlightedIndex((prev) => getNextDropdownIndex(prev, 'next', models.length));
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setHighlightedIndex(activeIndex >= 0 ? activeIndex : models.length - 1);
      } else {
        setHighlightedIndex((prev) => getNextDropdownIndex(prev, 'prev', models.length));
      }
    } else if (event.key === 'Home' && open) {
      event.preventDefault();
      setHighlightedIndex(getNextDropdownIndex(highlightedIndex, 'first', models.length));
    } else if (event.key === 'End' && open) {
      event.preventDefault();
      setHighlightedIndex(getNextDropdownIndex(highlightedIndex, 'last', models.length));
    } else if ((event.key === 'Enter' || event.key === ' ') && open) {
      event.preventDefault();
      const target = models[highlightedIndex];
      if (target) handleSelect(target.id);
    }
  };

  const isHeader = variant === 'header';
  const isComposer = variant === 'composer';
  const isTopPlacement = placement === 'top';

  const triggerClassName = isHeader
    ? `group inline-flex items-center gap-1.5 min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-full text-[14.5px] sm:text-[15px] font-semibold tracking-[-0.01em] text-[#0D0D0D] dark:text-[#ECECEC] transition-all duration-200 max-w-full min-w-0 cursor-pointer select-none active:scale-[0.98] ${
        open ? 'bg-[#F2F2F2] dark:bg-[#2F2F2F]' : 'hover:bg-[#F4F4F4] dark:hover:bg-[#2C2C2C]'
      }`
    : isComposer
    ? `group inline-flex items-center gap-1.5 h-9 px-2.5 rounded-full text-[12.5px] sm:text-[13px] font-medium tracking-[-0.005em] text-[#262626] dark:text-[#E5E5E5] transition-all duration-150 max-w-[185px] sm:max-w-[260px] min-w-0 cursor-pointer select-none active:scale-[0.98] disabled:opacity-50 disabled:cursor-default ${
        open
          ? 'bg-[#EFEFEF] dark:bg-[#3A3A3A] text-[#0D0D0D] dark:text-white'
          : 'hover:bg-[#F3F3F3] dark:hover:bg-[#383838]'
      }`
    : `w-full min-h-[42px] flex items-center justify-between gap-2 rounded-xl border border-[#DCDCDC] dark:border-[#3A3A3A] bg-white dark:bg-[#262626] px-3.5 py-2 text-[13.5px] font-medium text-[#0D0D0D] dark:text-[#ECECEC] hover:border-[#BDBDBD] dark:hover:border-[#525252] focus:outline-none focus:ring-2 focus:ring-[#0D0D0D]/15 dark:focus:ring-white/20 transition-all duration-200 cursor-pointer text-left`;

  const popoverPositionClass = isTopPlacement
    ? 'bottom-full mb-2.5 origin-bottom-left'
    : 'top-full mt-2 origin-top-left';

  const popoverWidthClass =
    isHeader || isComposer
      ? 'left-0 w-[min(292px,calc(100vw-2.5rem))] sm:w-[320px]'
      : 'left-0 right-0 w-full';

  return (
    <div
      ref={containerRef}
      className={`relative ${isHeader || isComposer ? 'inline-flex min-w-0 max-w-full' : 'w-full'}`}
    >
      <button
        ref={triggerRef}
        type="button"
        data-testid={testId}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        disabled={models.length === 0}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleTriggerKeyDown}
        className={triggerClassName}
      >
        {leadingIcon && (
          <span className="inline-flex items-center justify-center shrink-0" aria-hidden="true">
            {leadingIcon}
          </span>
        )}
        <span className="truncate">
          {formatModelTriggerLabel(activeModel, emptyText)}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 text-[#737373] dark:text-[#A1A1AA] transition-transform duration-200 ease-out ${
            open ? 'rotate-180 text-[#0D0D0D] dark:text-white' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {open && models.length > 0 && (
          <motion.div
            id={listboxId}
            role="listbox"
            aria-label={label}
            variants={isTopPlacement ? popoverVariants : dropdownMenuVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className={`absolute ${popoverPositionClass} z-50 rounded-2xl border border-[#E6E6E6] dark:border-[#363636] bg-white/95 dark:bg-[#252525]/95 backdrop-blur-xl shadow-[0_14px_40px_rgba(0,0,0,0.14)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.48)] p-1.5 overflow-hidden ${popoverWidthClass}`}
          >
            <div className="max-h-[min(320px,50vh)] overflow-y-auto overscroll-contain space-y-0.5 pr-0.5">
              {models.map((model, idx) => {
                const meta = buildModelOptionMeta(model, isGuest);
                const isSelected = activeModel?.id === model.id;
                const isHighlighted = idx === highlightedIndex;

                return (
                  <button
                    key={model.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => handleSelect(model.id)}
                    className={`w-full min-h-[46px] px-3 py-2 rounded-xl flex items-center justify-between gap-3 text-left transition-colors duration-150 cursor-pointer ${
                      isSelected
                        ? 'bg-[#F2F4F8] dark:bg-[#323232]'
                        : isHighlighted
                        ? 'bg-[#F7F7F7] dark:bg-[#2D2D2D]'
                        : 'hover:bg-[#F7F7F7] dark:hover:bg-[#2D2D2D]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[13.5px] truncate ${
                            isSelected
                              ? 'font-semibold text-[#0D0D0D] dark:text-white'
                              : 'font-medium text-[#1F1F1F] dark:text-[#ECECEC]'
                          }`}
                        >
                          {meta.title}
                        </span>
                        {meta.requiresUpgrade && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] dark:text-[#7AB3FF] shrink-0">
                            <Lock className="w-3 h-3" />
                            <span>Upgrade</span>
                          </span>
                        )}
                      </div>
                      <p className="text-[11.5px] text-[#6B6B6B] dark:text-[#9A9A9A] truncate mt-0.5">
                        {meta.subtitle}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] font-mono tabular-nums text-[#737373] dark:text-[#A1A1AA]">
                        {meta.creditLabel}
                      </span>
                      <span className="w-4 h-4 inline-flex items-center justify-center">
                        {isSelected && (
                          <Check className="w-4 h-4 text-[#0D0D0D] dark:text-white stroke-[2.25]" />
                        )}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
