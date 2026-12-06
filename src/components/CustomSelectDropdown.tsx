import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown } from 'lucide-react';
import { dropdownMenuVariants } from '../lib/motionConfig';
import { getNextDropdownIndex } from '../lib/modelDropdownUtils';
import { computeFloatingPopoverPosition } from '../lib/videoStudioUtils';

export interface CustomSelectOption {
  value: string;
  label: string;
  description?: string;
}

interface CustomSelectDropdownProps {
  id?: string;
  value: string;
  options: CustomSelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  ariaLabel?: string;
  placeholder?: string;
  /** 'compact' for inline toolbar controls, 'field' for form inputs */
  variant?: 'compact' | 'field';
  className?: string;
  minMenuWidth?: number;
}

export function CustomSelectDropdown({
  id,
  value,
  options,
  onChange,
  disabled = false,
  ariaLabel,
  placeholder = 'Select an option',
  variant = 'field',
  className = '',
  minMenuWidth,
}: CustomSelectDropdownProps) {
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [menuPos, setMenuPos] = useState<{
    top: number;
    left: number;
    width: number;
    openUpward: boolean;
  } | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();

  const activeIndex = options.findIndex((o) => o.value === value);
  const activeOption = activeIndex >= 0 ? options[activeIndex] : options[0] ?? null;

  const updateMenuPosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const preferredWidth = Math.max(
      rect.width,
      minMenuWidth ?? (variant === 'compact' ? 210 : 220)
    );
    const pos = computeFloatingPopoverPosition({
      triggerRect: {
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
        width: rect.width,
      },
      menuWidth: preferredWidth,
      menuMaxHeight: 280,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    });
    setMenuPos(pos);
  }, [minMenuWidth, variant]);

  useEffect(() => {
    if (!open) return;
    setHighlightedIndex(activeIndex >= 0 ? activeIndex : 0);
    updateMenuPosition();

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleReposition = () => {
      updateMenuPosition();
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, activeIndex, updateMenuPosition]);

  const handleSelect = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled || options.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setHighlightedIndex(activeIndex >= 0 ? activeIndex : 0);
      } else {
        setHighlightedIndex((prev) => getNextDropdownIndex(prev, 'next', options.length));
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setHighlightedIndex(activeIndex >= 0 ? activeIndex : options.length - 1);
      } else {
        setHighlightedIndex((prev) => getNextDropdownIndex(prev, 'prev', options.length));
      }
    } else if (event.key === 'Home' && open) {
      event.preventDefault();
      setHighlightedIndex(getNextDropdownIndex(highlightedIndex, 'first', options.length));
    } else if (event.key === 'End' && open) {
      event.preventDefault();
      setHighlightedIndex(getNextDropdownIndex(highlightedIndex, 'last', options.length));
    } else if ((event.key === 'Enter' || event.key === ' ') && open) {
      event.preventDefault();
      const target = options[highlightedIndex];
      if (target) handleSelect(target.value);
    }
  };

  const isCompact = variant === 'compact';

  const triggerClass = isCompact
    ? `inline-flex items-center justify-between gap-1.5 min-h-[32px] rounded-lg border border-[#E0E0E0] dark:border-[#383838] bg-white dark:bg-[#262626] px-2.5 py-1 text-[13px] sm:text-xs font-medium text-[#0D0D0D] dark:text-[#ECECEC] hover:border-[#BDBDBD] dark:hover:border-[#525252] focus:outline-none focus:ring-2 focus:ring-[#0D0D0D]/15 dark:focus:ring-white/20 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap ${className}`
    : `w-full min-h-[40px] flex items-center justify-between gap-2 rounded-lg border border-slate-300 dark:border-[#242B3E] bg-white dark:bg-[#0B0E17] px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 hover:border-slate-400 dark:hover:border-[#384360] focus:outline-none focus:ring-2 focus:ring-[#4F6BFF]/30 disabled:opacity-50 transition-colors cursor-pointer text-left ${className}`;

  const menuContent =
    typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {open && menuPos && options.length > 0 && (
              <motion.div
                ref={menuRef}
                id={listboxId}
                role="listbox"
                aria-label={ariaLabel || placeholder}
                variants={dropdownMenuVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                style={{
                  position: 'fixed',
                  top: menuPos.top,
                  left: menuPos.left,
                  width: menuPos.width,
                  zIndex: 80,
                }}
                className={`${
                  menuPos.openUpward ? 'origin-bottom' : 'origin-top'
                } rounded-2xl border border-[#E6E6E6] dark:border-[#363636] bg-white/95 dark:bg-[#222226]/95 backdrop-blur-xl shadow-[0_14px_40px_rgba(0,0,0,0.16)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.52)] p-1.5 overflow-hidden`}
              >
                <div className="max-h-[260px] overflow-y-auto overscroll-contain space-y-0.5 pr-0.5">
                  {options.map((option, idx) => {
                    const isSelected = option.value === value;
                    const isHighlighted = idx === highlightedIndex;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setHighlightedIndex(idx)}
                        onClick={() => handleSelect(option.value)}
                        className={`w-full min-h-[40px] px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 text-left transition-colors duration-150 cursor-pointer ${
                          isSelected
                            ? 'bg-[#F2F4F8] dark:bg-[#313138]'
                            : isHighlighted
                            ? 'bg-[#F7F7F7] dark:bg-[#2B2B31]'
                            : 'hover:bg-[#F7F7F7] dark:hover:bg-[#2B2B31]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <span
                            className={`block text-[13px] truncate ${
                              isSelected
                                ? 'font-semibold text-[#0D0D0D] dark:text-white'
                                : 'font-medium text-[#1F1F1F] dark:text-[#ECECEC]'
                            }`}
                          >
                            {option.label}
                          </span>
                          {option.description && (
                            <span className="block text-[11px] text-[#6B6B6B] dark:text-[#9A9A9A] truncate mt-0.5">
                              {option.description}
                            </span>
                          )}
                        </div>
                        <span className="w-4 h-4 inline-flex items-center justify-center shrink-0">
                          {isSelected && (
                            <Check className="w-3.5 h-3.5 text-[#0D0D0D] dark:text-white stroke-[2.25]" />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled || options.length === 0}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        onClick={() => {
          if (disabled) return;
          setOpen((prev) => !prev);
        }}
        onKeyDown={handleTriggerKeyDown}
        className={triggerClass}
      >
        <span className="truncate">{activeOption?.label ?? placeholder}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 text-[#737373] dark:text-[#A1A1AA] transition-transform duration-200 ${
            open ? 'rotate-180 text-[#0D0D0D] dark:text-white' : ''
          }`}
        />
      </button>
      {menuContent}
    </>
  );
}
