import * as Flags from "country-flag-icons/react/3x2";
import { hasFlag } from "country-flag-icons";
import { cn } from "@/lib/cn";
import { getCountryName } from "@/lib/countries";

type FlagComponentType = (typeof Flags)["BR"];

const FLAG_MAP = Flags as unknown as Record<string, FlagComponentType | undefined>;

interface CountryFlagProps {
    code: string;
    size?: "sm" | "md" | "lg";
    className?: string;
    decorative?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<CountryFlagProps["size"]>, string> = {
    sm: "h-[11px] w-4 rounded-[2px]",
    md: "h-4 w-6 rounded-[3px]",
    lg: "h-5 w-[30px] rounded-[4px]"
};

export function CountryFlag({
    code,
    size = "md",
    className,
    decorative = true
}: CountryFlagProps) {
    const upper = code.trim().toUpperCase();
    const label = getCountryName(upper);
    const flagKey = upper.replace(/-/g, "_");
    const FlagSvg = hasFlag(upper) ? FLAG_MAP[flagKey] : undefined;

    const sharedClassName = cn(
        "inline-block shrink-0 overflow-hidden shadow-[0_0_0_1px_rgba(0,0,0,0.09)] dark:shadow-[0_0_0_1px_rgba(255,255,255,0.16)]",
        SIZE_CLASSES[size],
        className
    );

    if (typeof FlagSvg === "function") {
        return (
            <FlagSvg
                role={decorative ? undefined : "img"}
                aria-hidden={decorative ? "true" : undefined}
                aria-label={decorative ? undefined : `Bandeira: ${label}`}
                className={sharedClassName}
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
