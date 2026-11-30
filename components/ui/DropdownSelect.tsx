"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";

export interface DropdownOption<T extends string | number> {
    value: T;
    label: string;
}

interface DropdownSelectProps<T extends string | number> {
    id?: string;
    value: T;
    options: DropdownOption<T>[];
    onChange: (value: T) => void;
    ariaLabel?: string;
    className?: string;
    size?: "sm" | "md";
    disabled?: boolean;
}

const LISTBOX_MAX_HEIGHT = 240;

export function DropdownSelect<T extends string | number>({
    id,
    value,
    options,
    onChange,
    ariaLabel,
    className,
    size = "sm",
    disabled = false
}: DropdownSelectProps<T>) {
    const [open, setOpen] = useState(false);
    const [mounted, setMounted] = useState(false);
    const [coords, setCoords] = useState<{ top: number; left: number; width: number }>({
        top: 0,
        left: 0,
        width: 160
    });

    const triggerRef = useRef<HTMLButtonElement>(null);
    const listboxRef = useRef<HTMLUListElement>(null);
    const selectedOption = options.find((opt) => opt.value === value);

    useEffect(() => {
        setMounted(true);
    }, []);

    const updatePosition = useCallback(() => {
        const trigger = triggerRef.current;
        if (!trigger) return;
        const rect = trigger.getBoundingClientRect();
        const width = Math.max(rect.width, 160);
        const estimatedHeight = Math.min(options.length * 32 + 12, LISTBOX_MAX_HEIGHT);
        const spaceBelow = window.innerHeight - rect.bottom;
        const openAbove = spaceBelow < estimatedHeight + 12 && rect.top > estimatedHeight + 12;

        const top = openAbove
            ? Math.max(8, rect.top - estimatedHeight - 6)
            : Math.min(window.innerHeight - estimatedHeight - 8, rect.bottom + 6);
        const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));

        setCoords({ top, left, width });
    }, [options.length]);

    // Fecha ao clicar fora ou pressionar Escape (captura para não fechar modais pais)
    useEffect(() => {
        if (!open) return;
        updatePosition();

        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target as Node;
            if (
                triggerRef.current?.contains(target) ||
                listboxRef.current?.contains(target)
            ) {
                return;
            }
            setOpen(false);
        };
        const handleEscape = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                event.stopPropagation();
                setOpen(false);
                triggerRef.current?.focus();
            }
        };

        window.addEventListener("resize", updatePosition);
        window.addEventListener("scroll", updatePosition, true);
        document.addEventListener("mousedown", handleClickOutside);
        window.addEventListener("keydown", handleEscape, true);
        return () => {
            window.removeEventListener("resize", updatePosition);
            window.removeEventListener("scroll", updatePosition, true);
            document.removeEventListener("mousedown", handleClickOutside);
            window.removeEventListener("keydown", handleEscape, true);
        };
    }, [open, updatePosition]);

    const listbox = open ? (
        <ul
            ref={listboxRef}
            role="listbox"
            style={{
                position: "fixed",
                top: coords.top,
                left: coords.left,
                width: coords.width
            }}
            className="z-[120] max-h-60 overflow-y-auto rounded-xl border border-gray-200/90 bg-white/95 p-1 shadow-xl shadow-gray-900/10 backdrop-blur-xl dark:border-white/10 dark:bg-card-dark/95 dark:shadow-black/40"
        >
            {options.map((option) => {
                const isSelected = option.value === value;
                return (
                    <li key={String(option.value)} role="option" aria-selected={isSelected}>
                        <button
                            type="button"
                            onClick={() => {
                                onChange(option.value);
                                setOpen(false);
                            }}
                            className={cn(
                                "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left font-medium transition-colors",
                                size === "md" ? "text-sm" : "text-xs",
                                isSelected
                                    ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                                    : "text-gray-600 hover:bg-gray-50 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-white/10 dark:hover:text-white"
                            )}
                        >
                            <span className="truncate">{option.label}</span>
                            {isSelected && <Check size={13} className="shrink-0" />}
                        </button>
                    </li>
                );
            })}
        </ul>
    ) : null;

    return (
        <div className={cn("relative", className)}>
            <button
                ref={triggerRef}
                id={id}
                type="button"
                disabled={disabled}
                role="combobox"
                aria-expanded={open}
                aria-haspopup="listbox"
                aria-label={ariaLabel}
                onClick={() => !disabled && setOpen((prev) => !prev)}
                className={cn(
                    "inline-flex w-full items-center justify-between gap-2 border-0 bg-white font-medium text-gray-700 shadow-sm ring-1 transition-all disabled:cursor-not-allowed disabled:opacity-60",
                    size === "md"
                        ? "rounded-xl px-3.5 py-2.5 text-sm text-gray-900 dark:text-white"
                        : "rounded-lg px-3 py-1.5 text-xs",
                    "hover:ring-gray-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500",
                    open
                        ? "ring-2 ring-indigo-500"
                        : "ring-gray-200 dark:ring-gray-700",
                    "dark:bg-card-dark dark:text-gray-200 dark:hover:ring-gray-600"
                )}
            >
                <span className="truncate">{selectedOption?.label ?? value}</span>
                <ChevronDown
                    size={size === "md" ? 15 : 14}
                    className={cn(
                        "shrink-0 text-gray-400 transition-transform duration-200",
                        open && "rotate-180 text-indigo-500"
                    )}
                />
            </button>

            {mounted && typeof document !== "undefined"
                ? createPortal(listbox, document.body)
                : null}
        </div>
    );
}
