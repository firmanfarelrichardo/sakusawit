import type { LucideIcon } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

export interface LiquidNavItem {
    to: string;
    label: string;
    mobileLabel: string;
    icon: LucideIcon;
}

interface LiquidNavBarProps {
    items: LiquidNavItem[];
    activeIndex: number;
    variant: 'desktop' | 'mobile';
    ariaLabel: string;
}

interface LensRect {
    left: number;
    width: number;
    ready: boolean;
}

export function LiquidNavBar({ items, activeIndex, variant, ariaLabel }: LiquidNavBarProps) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const itemRefs = useRef<(HTMLAnchorElement | null)[]>([]);
    const activeIndexRef = useRef<number>(activeIndex);
    const prevActiveRef = useRef<number>(activeIndex);
    const hasInitialMeasureRef = useRef<boolean>(false);
    const glideTimerRef = useRef<number | null>(null);

    const [lens, setLens] = useState<LensRect>({ left: 0, width: 0, ready: false });
    const [animateLens, setAnimateLens] = useState(false);
    const [gliding, setGliding] = useState(false);

    activeIndexRef.current = activeIndex;

    const measure = useCallback((shouldAnimate: boolean) => {
        const container = containerRef.current;
        const idx = activeIndexRef.current;
        const activeEl = idx >= 0 ? itemRefs.current[idx] : null;
        if (!container || !activeEl) {
            setLens((prev) => (prev.ready ? { ...prev, ready: false } : prev));
            return false;
        }

        const width = activeEl.offsetWidth;
        const left = activeEl.offsetLeft;
        if (width <= 0) return false;

        setAnimateLens(shouldAnimate);
        setLens((prev) => (prev.left === left && prev.width === width && prev.ready ? prev : { left, width, ready: true }));
        hasInitialMeasureRef.current = true;
        return true;
    }, []);

    useLayoutEffect(() => {
        const indexChanged = prevActiveRef.current !== activeIndex;
        prevActiveRef.current = activeIndex;

        const canAnimate = indexChanged && hasInitialMeasureRef.current;
        const measured = measure(canAnimate);

        if (canAnimate && measured) {
            setGliding(true);
            if (glideTimerRef.current !== null) {
                window.clearTimeout(glideTimerRef.current);
            }
            glideTimerRef.current = window.setTimeout(() => {
                setGliding(false);
                glideTimerRef.current = null;
            }, 410);
        }
    }, [activeIndex, items.length, measure]);

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        let lastContainerWidth = container.offsetWidth;
        const ro = new ResizeObserver(() => {
            const currentWidth = container.offsetWidth;
            if (currentWidth <= 0) return;
            if (!hasInitialMeasureRef.current) {
                lastContainerWidth = currentWidth;
                measure(false);
            } else if (currentWidth !== lastContainerWidth) {
                lastContainerWidth = currentWidth;
                measure(true);
            }
        });
        ro.observe(container);

        let cancelled = false;
        if (document.fonts?.ready) {
            void document.fonts.ready.then(() => {
                if (!cancelled && container.offsetWidth > 0) {
                    measure(false);
                }
            });
        }

        return () => {
            cancelled = true;
            ro.disconnect();
            if (glideTimerRef.current !== null) {
                window.clearTimeout(glideTimerRef.current);
            }
        };
    }, [measure]);

    const isDesktop = variant === 'desktop';

    return (
        <nav
            aria-label={ariaLabel}
            className={
                isDesktop
                    ? 'glass-pill rounded-full p-1.5'
                    : 'pointer-events-auto glass-pill rounded-full p-1.5 w-full max-w-[430px]'
            }
        >
            <div
                ref={containerRef}
                className={
                    isDesktop
                        ? 'relative flex items-center gap-1'
                        : `relative grid gap-0.5 ${items.length === 5 ? 'grid-cols-5' : 'grid-cols-4'}`
                }
            >
                {/* Sliding Apple Liquid Glass Lens */}
                {lens.ready && (
                    <div
                        aria-hidden="true"
                        data-gliding={gliding ? 'true' : 'false'}
                        className={`liquid-nav-lens ${animateLens ? 'liquid-nav-lens-animated' : ''}`}
                        style={{
                            top: 0,
                            bottom: 0,
                            width: `${lens.width}px`,
                            transform: `translate3d(${lens.left}px, 0, 0)`,
                        }}
                    >
                        <div className="liquid-nav-lens-surface" />
                    </div>
                )}

                {items.map((item, idx) => {
                    const Icon = item.icon;
                    const active = idx === activeIndex;
                    return (
                        <Link
                            key={item.to}
                            ref={(el) => {
                                itemRefs.current[idx] = el;
                            }}
                            to={item.to}
                            className={
                                isDesktop
                                    ? `nav-item-tactile relative z-10 inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold ${
                                          active ? 'text-ink' : 'text-ink-muted hover:text-ink'
                                      }`
                                    : `nav-item-tactile relative z-10 flex flex-col items-center justify-center gap-0.5 py-2 px-1 min-h-[50px] rounded-full text-[10px] font-bold ${
                                          active ? 'text-ink' : 'text-ink-muted hover:text-ink'
                                      }`
                            }
                        >
                            <Icon
                                key={active ? `${item.to}-active` : item.to}
                                className={
                                    isDesktop
                                        ? `h-4 w-4 shrink-0 transition-colors ${active ? 'text-palm animate-icon-pop' : ''}`
                                        : `h-[19px] w-[19px] shrink-0 transition-colors ${active ? 'text-palm animate-icon-pop' : ''}`
                                }
                                strokeWidth={active ? 2.15 : 1.75}
                            />
                            <span
                                className={
                                    isDesktop
                                        ? 'whitespace-nowrap'
                                        : 'truncate max-w-full leading-tight'
                                }
                            >
                                {isDesktop ? item.label : item.mobileLabel}
                            </span>
                        </Link>
                    );
                })}
            </div>
        </nav>
    );
}
