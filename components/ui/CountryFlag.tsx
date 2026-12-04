"use client";

import { useState } from "react";
import { hasFlag } from "country-flag-icons";
import { cn } from "@/lib/cn";
import { getCountryName } from "@/lib/countries";

interface CountryFlagProps {
    code: string;
    size?: "sm" | "md" | "lg";
    className?: string;
    decorative?: boolean;
}

const SIZE_CONFIG: Record<
    NonNullable<CountryFlagProps["size"]>,
    { className: string; width: number; height: number }
> = {
    sm: { className: "h-[11px] w-4 rounded-[2px]", width: 16, height: 11 },
    md: { className: "h-4 w-6 rounded-[3px]", width: 24, height: 16 },
    lg: { className: "h-5 w-[30px] rounded-[4px]", width: 30, height: 20 }
};

export function CountryFlag({
    code,
    size = "md",
    className,
    decorative = true
}: CountryFlagProps) {
    const upper = code.trim().toUpperCase();
    const label = getCountryName(upper);
    const [failedCode, setFailedCode] = useState<string | null>(null);
    const canLoadFlag = Boolean(upper) && hasFlag(upper) && failedCode !== upper;
    const dims = SIZE_CONFIG[size];

    const sharedClassName = cn(
        "inline-block shrink-0 overflow-hidden shadow-[0_0_0_1px_rgba(0,0,0,0.09)] dark:shadow-[0_0_0_1px_rgba(255,255,255,0.16)]",
        dims.className,
        className
    );

    if (canLoadFlag) {
        return (
            // eslint-disable-next-line @next/next/no-img-element
            <img
                src={`/api/flags/${encodeURIComponent(upper)}`}
                alt={decorative ? "" : `Bandeira: ${label}`}
                aria-hidden={decorative ? "true" : undefined}
                width={dims.width}
                height={dims.height}
                loading="lazy"
                decoding="async"
                onError={() => setFailedCode(upper)}
                className={cn(sharedClassName, "object-cover")}
            />
        );
    }

    return (
        <svg
            viewBox="0 0 24 16"
            role={decorative ? undefined : "img"}
            aria-hidden={decorative ? "true" : undefined}
            aria-label={decorative ? undefined : `Bandeira: ${label}`}
            className={sharedClassName}
        >
            <rect width="24" height="16" fill="#EEF2FF" />
            <text
                x="12"
                y="11"
                textAnchor="middle"
                fontSize="8.2"
                fontWeight="700"
                fontFamily="ui-sans-serif, system-ui, sans-serif"
                fill="#4338CA"
            >
                {upper.slice(0, 2) || "??"}
            </text>
        </svg>
    );
}
