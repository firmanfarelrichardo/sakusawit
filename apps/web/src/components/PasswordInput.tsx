import { Eye, EyeOff } from 'lucide-react';
import { type InputHTMLAttributes, useState } from 'react';

interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
    wrapperClassName?: string;
}

export function PasswordInput({
    className = 'glass-input w-full h-11 rounded-2xl px-3.5 text-sm',
    wrapperClassName = 'w-full min-w-0',
    ...props
}: PasswordInputProps) {
    const [visible, setVisible] = useState(false);

    return (
        <div className={`relative ${wrapperClassName}`}>
            <input
                {...props}
                type={visible ? 'text' : 'password'}
                className={`${className} pr-11`}
            />
            <button
                type="button"
                onClick={() => setVisible((v) => !v)}
                aria-label={visible ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                aria-pressed={visible}
                className="absolute inset-y-0 right-1.5 my-auto inline-flex h-9 w-9 items-center justify-center rounded-xl text-ink-muted hover:text-ink hover:bg-surface-muted/70 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
                {visible ? (
                    <EyeOff className="h-4 w-4" strokeWidth={1.9} />
                ) : (
                    <Eye className="h-4 w-4" strokeWidth={1.9} />
                )}
            </button>
        </div>
    );
}
