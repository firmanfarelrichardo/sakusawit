import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';

interface ThemeToggleProps {
    className?: string;
}

export function ThemeToggle({ className = '' }: ThemeToggleProps) {
    const { resolvedTheme, toggleTheme } = useTheme();
    const isDark = resolvedTheme === 'dark';

    return (
        <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}
            title={isDark ? 'Mode Terang' : 'Mode Gelap'}
            className={`btn-glass-pill inline-flex h-10 w-10 items-center justify-center rounded-full shrink-0 cursor-pointer ${className}`}
        >
            {isDark ? (
                <Sun key="sun" className="h-4 w-4 text-lime-accent animate-icon-pop" strokeWidth={2} />
            ) : (
                <Moon key="moon" className="h-4 w-4 text-ink animate-icon-pop" strokeWidth={1.9} />
            )}
        </button>
    );
}
