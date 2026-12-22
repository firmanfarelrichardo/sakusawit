import { useId } from 'react';

export function SakuLogo({ className = 'h-9 w-9' }: { className?: string }) {
    const rawId = useId();
    const gradId = `saku-tbs-grad-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

    return (
        <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 512 512"
            fill="none"
            role="img"
            aria-label="Logo SAKU"
            focusable="false"
            className={`shrink-0 ${className}`}
        >
            <defs>
                <linearGradient id={gradId} x1="250" y1="220" x2="430" y2="430" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#FBBF24" />
                    <stop offset="55%" stopColor="#F59E0B" />
                    <stop offset="100%" stopColor="#D95D24" />
                </linearGradient>
            </defs>
            <path d="M126 174L306 86C318 80 332 85 338 97L366 154L142 184L126 174Z" fill="#10B981" />
            <path d="M138 176L362 126C375 123 388 131 391 144L398 178L138 184V176Z" fill="#F59E0B" />
            <path
                d="M84 148C84 128 100 112 120 112H346C355 112 362 119 362 128C362 136 355 142 346 142H128C117 142 108 150 108 160C108 170 117 178 128 178H392C413 178 430 195 430 216V242C416 236 398 238 384 246C356 260 326 286 304 328C280 374 252 418 192 418H124C102 418 84 400 84 378V148Z"
                fill="#064E3B"
            />
            <g fill={`url(#${gradId})`}>
                <path d="M366 254L362 214L380 246L406 218L392 254L426 244L396 268Z" />
                <ellipse cx="332" cy="272" rx="18" ry="15" transform="rotate(-18 332 272)" />
                <ellipse cx="368" cy="274" rx="17" ry="19" transform="rotate(14 368 274)" />
                <ellipse cx="404" cy="294" rx="16" ry="19" transform="rotate(24 404 294)" />
                <ellipse cx="308" cy="306" rx="19" ry="15" transform="rotate(-12 308 306)" />
                <ellipse cx="348" cy="312" rx="19" ry="16" transform="rotate(-16 348 312)" />
                <ellipse cx="386" cy="332" rx="17" ry="20" transform="rotate(18 386 332)" />
                <ellipse cx="294" cy="346" rx="18" ry="15" transform="rotate(-8 294 346)" />
                <ellipse cx="336" cy="354" rx="19" ry="16" transform="rotate(-14 336 354)" />
                <ellipse cx="364" cy="382" rx="17" ry="19" transform="rotate(12 364 382)" />
                <ellipse cx="300" cy="386" rx="18" ry="16" transform="rotate(-10 300 386)" />
                <ellipse cx="330" cy="404" rx="17" ry="15" transform="rotate(-8 330 404)" />
            </g>
        </svg>
    );
}
