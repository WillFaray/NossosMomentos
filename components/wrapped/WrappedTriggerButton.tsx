"use client";

import { ArrowRight, Heart } from "lucide-react";
import type { User } from "@/types";
import { Avatar } from "@/components/ui/Avatar";
import { cn } from "@/lib/cn";

interface WrappedTriggerButtonProps {
    user1: User;
    user2: User;
    onClick: () => void;
    disabled?: boolean;
    variant?: "featured" | "compact";
    kicker?: string;
    title?: string;
    subtitle?: string;
    className?: string;
}

export function WrappedTriggerButton({
    user1,
    user2,
    onClick,
    disabled = false,
    variant = "featured",
    kicker = "SESSÃO ESPECIAL",
    title = "Nossa Retrospectiva",
    subtitle,
    className
}: WrappedTriggerButtonProps) {
    const isFeatured = variant === "featured";

    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            className={cn(
                "group relative isolate inline-flex items-center overflow-hidden text-left transition-all duration-300",
                "bg-gradient-to-br from-[#231920] via-[#1B1319] to-[#2C1D1B] text-[#FFF8EE]",
                "ring-1 ring-amber-300/35 hover:-translate-y-0.5 hover:ring-amber-300/65",
                "shadow-[0_10px_28px_-10px_rgba(35,20,25,0.55)] hover:shadow-[0_14px_34px_-10px_rgba(217,155,78,0.35)]",
                "focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:cursor-not-allowed disabled:opacity-50",
                isFeatured ? "gap-3.5 rounded-2xl py-2.5 pl-3 pr-3.5" : "gap-2.5 rounded-xl py-2 pl-2.5 pr-3",
                className
            )}
        >
            {/* Luz quente de projetor no hover */}
            <span
                aria-hidden="true"
                className="pointer-events-none absolute -left-8 -top-8 h-24 w-24 rounded-full bg-amber-400/20 blur-2xl transition-opacity duration-500 group-hover:opacity-100 opacity-70"
            />
            <span
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-8 -right-6 h-24 w-24 rounded-full bg-rose-400/20 blur-2xl transition-opacity duration-500 group-hover:opacity-100 opacity-60"
            />

            {/* Avatares abraçados do casal */}
            <span className="relative flex shrink-0 items-center -space-x-2">
                <span className="rounded-full ring-2 ring-[#231920]">
                    <Avatar
                        src={user1.avatar}
                        name={user1.name}
                        size="sm"
                        className={isFeatured ? "h-8 w-8 text-[10px]" : "h-6 w-6 text-[8px]"}
                    />
                </span>
                <span className="rounded-full ring-2 ring-[#231920]">
                    <Avatar
                        src={user2.avatar}
                        name={user2.name}
                        size="sm"
                        className={isFeatured ? "h-8 w-8 text-[10px]" : "h-6 w-6 text-[8px]"}
                    />
                </span>
                <span
                    aria-hidden="true"
                    className={cn(
                        "absolute -bottom-0.5 left-1/2 flex -translate-x-1/2 items-center justify-center rounded-full bg-gradient-to-br from-rose-400 to-amber-400 text-[#1B1319] shadow-sm ring-2 ring-[#1F161D]",
                        isFeatured ? "h-4 w-4" : "h-3.5 w-3.5"
                    )}
                >
                    <Heart size={isFeatured ? 8 : 7} className="fill-current" />
                </span>
            </span>

            {/* Texto editorial */}
            <span className="relative flex min-w-0 flex-1 flex-col">
                {isFeatured && (
                    <span className="text-[9.5px] font-bold uppercase tracking-[0.18em] text-amber-300/90">
                        {kicker}
                    </span>
                )}
                <span
                    className={cn(
                        "font-serif font-semibold leading-tight tracking-tight text-[#FFF8EE]",
                        isFeatured ? "text-[15.5px]" : "text-[13.5px]"
                    )}
                >
                    {title}
                </span>
                {isFeatured && subtitle && (
                    <span className="mt-0.5 text-[11px] font-medium text-amber-100/60">
                        {subtitle}
                    </span>
                )}
            </span>

            {/* Seta circular dourada */}
            <span
                aria-hidden="true"
                className={cn(
                    "relative ml-1 flex shrink-0 items-center justify-center rounded-full bg-amber-300/25 text-amber-200 ring-1 ring-amber-300/45 transition-all duration-300 group-hover:bg-amber-300 group-hover:text-[#1B1319]",
                    isFeatured ? "h-7 w-7" : "h-6 w-6"
                )}
            >
                <ArrowRight
                    size={isFeatured ? 14 : 12}
                    className="transition-transform duration-300 group-hover:translate-x-0.5"
                />
            </span>
        </button>
    );
}
