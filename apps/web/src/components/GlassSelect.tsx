import { Check, ChevronDown } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface GlassSelectOption<T extends string = string> {
    value: T;
    label: string;
    description?: string;
}

interface GlassSelectProps<T extends string = string> {
    id?: string;
    value: T;
    options: Array<GlassSelectOption<T>>;
    onChange: (value: T) => void;
    placeholder?: string;
    className?: string;
}

export function GlassSelect<T extends string = string>({
    id,
    value,
    options,
    onChange,
    placeholder = 'Pilih opsi',
    className = 'h-11 rounded-2xl',
}: GlassSelectProps<T>) {
    const triggerRef = useRef<HTMLButtonElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const [open, setOpen] = useState(false);
    const [coords, setCoords] = useState<{ top: number; left: number; width: number }>({
        top: 0,
        left: 0,
        width: 240,
    });

    const selected = useMemo(
        () => options.find((opt) => opt.value === value) ?? null,
        [options, value],
    );

    const updatePosition = useCallback(() => {
        const el = triggerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const panelWidth = Math.min(Math.max(rect.width, 200), window.innerWidth - 24);
        const left = Math.min(Math.max(12, rect.left), window.innerWidth - panelWidth - 12);
        const estimatedHeight = Math.min(280, options.length * 46 + 16);
        const spaceBelow = window.innerHeight - rect.bottom - 16;
        const top =
            spaceBelow < estimatedHeight && rect.top > estimatedHeight
                ? Math.max(12, rect.top - estimatedHeight - 8)
                : rect.bottom + 8;
        setCoords({ top, left, width: panelWidth });
    }, [options.length]);

    useEffect(() => {
        if (!open) return;
        updatePosition();
        const onPointerDown = (event: MouseEvent) => {
            const target = event.target as Node;
            if (
                triggerRef.current &&
                !triggerRef.current.contains(target) &&
                panelRef.current &&
                !panelRef.current.contains(target)
            ) {
                setOpen(false);
            }
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setOpen(false);
        };
        window.addEventListener('resize', updatePosition);
        window.addEventListener('scroll', updatePosition, true);
        document.addEventListener('mousedown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            window.removeEventListener('resize', updatePosition);
            window.removeEventListener('scroll', updatePosition, true);
            document.removeEventListener('mousedown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [open, updatePosition]);

    return (
        <div className="relative min-w-0">
            <button
                ref={triggerRef}
                id={id}
                type="button"
                aria-haspopup="listbox"
                aria-expanded={open}
                onClick={() => {
                    updatePosition();
                    setOpen((v) => !v);
                }}
                className={`glass-input w-full px-3.5 flex items-center justify-between gap-2 text-left text-sm font-medium cursor-pointer ${className}`}
            >
                <span className={`truncate ${selected ? 'text-ink' : 'text-ink-muted'}`}>
                    {selected ? selected.label : placeholder}
                </span>
                <ChevronDown
                    className={`h-4 w-4 text-ink-muted shrink-0 transition-transform duration-200 ${
                        open ? 'rotate-180' : ''
                    }`}
                />
            </button>

            {open &&
                createPortal(
                    <div
                        ref={panelRef}
                        role="listbox"
                        style={{
                            position: 'fixed',
                            top: `${coords.top}px`,
                            left: `${coords.left}px`,
                            width: `${coords.width}px`,
                        }}
                        className="animate-pop-in z-[80] max-h-64 overflow-y-auto rounded-2xl border border-line bg-white/98 dark:bg-[#171c26]/98 backdrop-blur-2xl p-1.5 shadow-[0_24px_56px_-12px_rgba(4,6,12,0.52)] space-y-0.5"
                    >
                        {options.map((opt) => {
                            const isSelected = opt.value === value;
                            return (
                                <button
                                    key={opt.value}
                                    type="button"
                                    role="option"
                                    aria-selected={isSelected}
                                    onClick={() => {
                                        onChange(opt.value);
                                        setOpen(false);
                                    }}
                                    className={`w-full rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                                        isSelected
                                            ? 'bg-palm-soft/85 text-palm dark:bg-white/12 dark:text-ink'
                                            : 'text-ink hover:bg-surface-muted/80 dark:hover:bg-white/6'
                                    }`}
                                >
                                    <div className="min-w-0 flex-1">
                                        <p className="text-xs sm:text-sm font-semibold truncate leading-snug">
                                            {opt.label}
                                        </p>
                                        {opt.description && (
                                            <p className="text-[11px] text-ink-muted truncate leading-snug mt-0.5">
                                                {opt.description}
                                            </p>
                                        )}
                                    </div>
                                    {isSelected && <Check className="h-4 w-4 text-palm shrink-0" strokeWidth={2.4} />}
                                </button>
                            );
                        })}
                    </div>,
                    document.body,
                )}
        </div>
    );
}
