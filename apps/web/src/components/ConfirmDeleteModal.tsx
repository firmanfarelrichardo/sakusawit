import { AlertTriangle, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export interface ConfirmDeleteModalProps {
    open: boolean;
    title: string;
    description: string;
    confirmLabel?: string;
    onClose: () => void;
    onConfirm: () => Promise<void> | void;
}

export function ConfirmDeleteModal({
    open,
    title,
    description,
    confirmLabel = 'Ya, Hapus',
    onClose,
    onConfirm,
}: ConfirmDeleteModalProps) {
    const [visible, setVisible] = useState(false);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (!open) {
            setVisible(false);
            return;
        }
        const raf = window.requestAnimationFrame(() => setVisible(true));
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !busy) {
                event.stopPropagation();
                onClose();
            }
        };
        document.addEventListener('keydown', onKeyDown, true);
        return () => {
            window.cancelAnimationFrame(raf);
            document.removeEventListener('keydown', onKeyDown, true);
        };
    }, [open, busy, onClose]);

    if (!open) return null;

    const handleConfirm = async () => {
        setBusy(true);
        try {
            await onConfirm();
            onClose();
        } finally {
            setBusy(false);
        }
    };

    return createPortal(
        <div
            className={`fixed inset-0 z-[95] flex items-center justify-center p-4 bg-black/45 backdrop-blur-sm transition-opacity duration-200 ${
                visible ? 'opacity-100' : 'opacity-0'
            }`}
            onClick={() => {
                if (!busy) onClose();
            }}
        >
            <div
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="confirm-delete-title"
                aria-describedby="confirm-delete-desc"
                onClick={(e) => e.stopPropagation()}
                className={`w-full max-w-sm max-h-[90dvh] flex flex-col rounded-3xl border border-line bg-white/98 dark:bg-[#171c26]/98 backdrop-blur-2xl shadow-[0_24px_56px_-12px_rgba(4,6,12,0.6)] overflow-hidden transition-all duration-200 ease-out ${
                    visible ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-3 scale-[0.96]'
                }`}
            >
                <div className="p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                            <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-danger-soft text-danger shrink-0">
                                <AlertTriangle className="h-5 w-5" />
                            </span>
                            <h2 id="confirm-delete-title" className="text-base font-extrabold text-ink leading-snug">
                                {title}
                            </h2>
                        </div>
                        <button
                            type="button"
                            disabled={busy}
                            onClick={onClose}
                            aria-label="Tutup konfirmasi"
                            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-ink-muted hover:text-ink hover:bg-surface-muted/80 transition-colors shrink-0 cursor-pointer"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>

                    <p id="confirm-delete-desc" className="text-xs sm:text-sm text-ink-muted leading-relaxed break-words">
                        {description}
                    </p>

                    <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
                        <button
                            type="button"
                            disabled={busy}
                            onClick={onClose}
                            className="h-11 px-5 rounded-full text-sm font-semibold text-ink-muted hover:text-ink hover:bg-surface-muted/80 transition-colors cursor-pointer"
                        >
                            Batal
                        </button>
                        <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleConfirm()}
                            className="h-11 px-5 rounded-full bg-danger text-white text-sm font-bold hover:opacity-90 active:scale-[0.98] disabled:opacity-50 transition-all cursor-pointer"
                        >
                            {busy ? 'Menghapus...' : confirmLabel}
                        </button>
                    </div>
                </div>
            </div>
        </div>,
        document.body,
    );
}
