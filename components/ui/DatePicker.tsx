"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatDate, getTodayDateString } from "@/lib/utils";

export interface DatePickerProps {
    id?: string;
    value: string; // YYYY-MM-DD ou ""
    onChange: (dateStr: string) => void;
    placeholder?: string;
    ariaLabel?: string;
    disabled?: boolean;
    allowClear?: boolean;
    size?: "sm" | "md";
    className?: string;
}

type PickerPanel = "days" | "months" | "years";

const WEEKDAYS = ["D", "S", "T", "Q", "Q", "S", "S"];
const MONTHS = [
    "Janeiro",
    "Fevereiro",
    "Março",
    "Abril",
    "Maio",
    "Junho",
    "Julho",
    "Agosto",
    "Setembro",
    "Outubro",
    "Novembro",
    "Dezembro"
];
const MONTHS_SHORT = [
    "Jan",
    "Fev",
    "Mar",
    "Abr",
    "Mai",
    "Jun",
    "Jul",
    "Ago",
    "Set",
    "Out",
    "Nov",
    "Dez"
];

const POPOVER_WIDTH = 288;
const POPOVER_ESTIMATED_HEIGHT = 336;

function parseYmd(value: string): { year: number; month: number; day: number } | null {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    if (month < 0 || month > 11 || day < 1 || day > 31) return null;
    return { year, month, day };
}

export function DatePicker({
    id,
    value,
    onChange,
    placeholder = "Selecionar data",
    ariaLabel,
    disabled = false,
    allowClear = false,
    size = "md",
    className
}: DatePickerProps) {
    const todayStr = useMemo(() => getTodayDateString(), []);
    const yesterdayStr = useMemo(() => {
        const d = new Date();
        d.setDate(d.getDate() - 1);
        return getTodayDateString(d);
    }, []);

    const parsedValue = useMemo(() => parseYmd(value), [value]);
    const nowYear = new Date().getFullYear();

    const [open, setOpen] = useState(false);
    const [panel, setPanel] = useState<PickerPanel>("days");
    const [mounted, setMounted] = useState(false);
    const [viewYear, setViewYear] = useState(() => parsedValue?.year ?? nowYear);
    const [viewMonth, setViewMonth] = useState(
        () => parsedValue?.month ?? new Date().getMonth()
    );
    const [coords, setCoords] = useState<{ top: number; left: number; openAbove: boolean }>({
        top: 0,
        left: 0,
        openAbove: false
    });

    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const popoverRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        setMounted(true);
    }, []);

    // Sincroniza o mês/ano exibido e volta para grade de dias ao abrir
    useEffect(() => {
        if (!open) return;
        setPanel("days");
        if (parsedValue) {
            setViewYear(parsedValue.year);
            setViewMonth(parsedValue.month);
        } else {
            const today = new Date();
            setViewYear(today.getFullYear());
            setViewMonth(today.getMonth());
        }
    }, [open, parsedValue]);

    const updatePosition = useCallback(() => {
        const trigger = triggerRef.current;
        if (!trigger) return;
        const rect = trigger.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom;
        const openAbove =
            spaceBelow < POPOVER_ESTIMATED_HEIGHT && rect.top > POPOVER_ESTIMATED_HEIGHT;

        const top = openAbove
            ? Math.max(12, rect.top - POPOVER_ESTIMATED_HEIGHT - 8)
            : Math.min(
                  window.innerHeight - POPOVER_ESTIMATED_HEIGHT - 12,
                  rect.bottom + 8
              );
        const left = Math.max(
            12,
            Math.min(rect.left, window.innerWidth - POPOVER_WIDTH - 12)
        );

        setCoords({ top, left, openAbove });
    }, []);

    useEffect(() => {
        if (!open) return;
        updatePosition();

        const handlePointerDown = (e: MouseEvent) => {
            const target = e.target as Node;
            if (
                triggerRef.current?.contains(target) ||
                popoverRef.current?.contains(target)
            ) {
                return;
            }
            setOpen(false);
        };

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.stopPropagation();
                if (panel !== "days") {
                    setPanel("days");
                } else {
                    setOpen(false);
                    triggerRef.current?.focus();
                }
            }
        };

        window.addEventListener("resize", updatePosition);
        window.addEventListener("scroll", updatePosition, true);
        document.addEventListener("mousedown", handlePointerDown);
        window.addEventListener("keydown", handleKeyDown, true);

        return () => {
            window.removeEventListener("resize", updatePosition);
            window.removeEventListener("scroll", updatePosition, true);
            document.removeEventListener("mousedown", handlePointerDown);
            window.removeEventListener("keydown", handleKeyDown, true);
        };
    }, [open, panel, updatePosition]);

    const yearOptions = useMemo(() => {
        const minYear = Math.min(2000, parsedValue?.year ?? 2000, viewYear);
        const maxYear = Math.max(nowYear + 1, parsedValue?.year ?? nowYear, viewYear);
        const years: number[] = [];
        for (let y = maxYear; y >= minYear; y--) {
            years.push(y);
        }
        return years;
    }, [nowYear, parsedValue?.year, viewYear]);

    const calendarCells = useMemo(() => {
        const firstDay = new Date(viewYear, viewMonth, 1);
        const lastDay = new Date(viewYear, viewMonth + 1, 0);
        const startOffset = firstDay.getDay();
        const totalCells = Math.ceil((startOffset + lastDay.getDate()) / 7) * 7;

        const cells: Array<{ day: number; dateStr: string; inMonth: boolean }> = [];
        for (let i = 0; i < totalCells; i++) {
            const d = new Date(viewYear, viewMonth, i - startOffset + 1);
            cells.push({
                day: d.getDate(),
                dateStr: getTodayDateString(d),
                inMonth: d.getMonth() === viewMonth
            });
        }
        return cells;
    }, [viewYear, viewMonth]);

    const changeMonth = (delta: number) => {
        const d = new Date(viewYear, viewMonth + delta, 1);
        setViewYear(d.getFullYear());
        setViewMonth(d.getMonth());
    };

    const handleSelect = (dateStr: string) => {
        onChange(dateStr);
        setOpen(false);
    };

    const displayLabel = value ? formatDate(value) : "";

    const popover = (
        <AnimatePresence>
            {open && (
                <motion.div
                    ref={popoverRef}
                    role="dialog"
                    aria-label={ariaLabel || "Seletor de data"}
                    initial={{
                        opacity: 0,
                        scale: 0.96,
                        y: coords.openAbove ? 6 : -6
                    }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{
                        opacity: 0,
                        scale: 0.96,
                        y: coords.openAbove ? 4 : -4
                    }}
                    transition={{ duration: 0.16, ease: "easeOut" }}
                    style={{
                        position: "fixed",
                        top: coords.top,
                        left: coords.left,
                        width: POPOVER_WIDTH
                    }}
                    className="z-[120] overflow-hidden rounded-2xl border border-gray-200/90 bg-white/95 p-3.5 shadow-2xl shadow-gray-950/20 backdrop-blur-xl dark:border-white/10 dark:bg-card-dark/95 dark:shadow-black/50"
                >
                    {/* Cabeçalho Mês / Ano (100% customizado, sem <select> nativo) */}
                    <div className="mb-3 flex items-center justify-between gap-1">
                        <button
                            type="button"
                            onClick={() =>
                                panel === "days" ? changeMonth(-1) : setViewYear((y) => y - 1)
                            }
                            aria-label={panel === "days" ? "Mês anterior" : "Ano anterior"}
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white"
                        >
                            <ChevronLeft size={16} />
                        </button>

                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={() =>
                                    setPanel((p) => (p === "months" ? "days" : "months"))
                                }
                                className={cn(
                                    "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold transition-colors",
                                    panel === "months"
                                        ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                                        : "text-gray-900 hover:bg-gray-100 dark:text-white dark:hover:bg-white/10"
                                )}
                            >
                                {MONTHS[viewMonth]}
                                <ChevronDown
                                    size={12}
                                    className={cn(
                                        "text-gray-400 transition-transform",
                                        panel === "months" && "rotate-180 text-indigo-500"
                                    )}
                                />
                            </button>

                            <button
                                type="button"
                                onClick={() =>
                                    setPanel((p) => (p === "years" ? "days" : "years"))
                                }
                                className={cn(
                                    "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold transition-colors",
                                    panel === "years"
                                        ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                                        : "text-gray-900 hover:bg-gray-100 dark:text-white dark:hover:bg-white/10"
                                )}
                            >
                                {viewYear}
                                <ChevronDown
                                    size={12}
                                    className={cn(
                                        "text-gray-400 transition-transform",
                                        panel === "years" && "rotate-180 text-indigo-500"
                                    )}
                                />
                            </button>
                        </div>

                        <button
                            type="button"
                            onClick={() =>
                                panel === "days" ? changeMonth(1) : setViewYear((y) => y + 1)
                            }
                            aria-label={panel === "days" ? "Próximo mês" : "Próximo ano"}
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white"
                        >
                            <ChevronRight size={16} />
                        </button>
                    </div>

                    {panel === "months" ? (
                        <div className="grid grid-cols-3 gap-1.5 py-1">
                            {MONTHS_SHORT.map((label, idx) => (
                                <button
                                    key={label}
                                    type="button"
                                    onClick={() => {
                                        setViewMonth(idx);
                                        setPanel("days");
                                    }}
                                    className={cn(
                                        "rounded-lg py-2 text-xs font-semibold transition-colors",
                                        idx === viewMonth
                                            ? "bg-indigo-600 text-white shadow-sm"
                                            : "text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-white/10"
                                    )}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                    ) : panel === "years" ? (
                        <div className="grid max-h-48 grid-cols-3 gap-1.5 overflow-y-auto py-1 pr-0.5">
                            {yearOptions.map((y) => (
                                <button
                                    key={y}
                                    type="button"
                                    onClick={() => {
                                        setViewYear(y);
                                        setPanel("days");
                                    }}
                                    className={cn(
                                        "rounded-lg py-1.5 text-xs font-semibold transition-colors",
                                        y === viewYear
                                            ? "bg-indigo-600 text-white shadow-sm"
                                            : "text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-white/10"
                                    )}
                                >
                                    {y}
                                </button>
                            ))}
                        </div>
                    ) : (
                        <>
                            {/* Dias da semana */}
                            <div className="mb-1 grid grid-cols-7 text-center">
                                {WEEKDAYS.map((w, idx) => (
                                    <span
                                        key={idx}
                                        className="py-1 text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500"
                                    >
                                        {w}
                                    </span>
                                ))}
                            </div>

                            {/* Grade de dias */}
                            <div className="grid grid-cols-7 gap-1">
                                {calendarCells.map(({ day, dateStr, inMonth }) => {
                                    const isSelected = value === dateStr;
                                    const isToday = dateStr === todayStr;
                                    return (
                                        <button
                                            key={dateStr}
                                            type="button"
                                            onClick={() => handleSelect(dateStr)}
                                            title={formatDate(dateStr)}
                                            className={cn(
                                                "flex h-8 w-full items-center justify-center rounded-lg text-xs font-medium transition-all",
                                                isSelected
                                                    ? "bg-indigo-600 font-semibold text-white shadow-sm shadow-indigo-500/30 hover:bg-indigo-500"
                                                    : isToday
                                                    ? "bg-indigo-50 font-semibold text-indigo-700 ring-1 ring-indigo-300 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-500/40"
                                                    : inMonth
                                                    ? "text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-white/10"
                                                    : "text-gray-300 hover:bg-gray-50 dark:text-gray-600 dark:hover:bg-white/5"
                                            )}
                                        >
                                            {day}
                                        </button>
                                    );
                                })}
                            </div>
                        </>
                    )}

                    {/* Rodapé com atalhos rápidos */}
                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-gray-100 pt-2.5 dark:border-gray-800">
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => handleSelect(todayStr)}
                                className={cn(
                                    "rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors",
                                    value === todayStr
                                        ? "bg-indigo-600 text-white"
                                        : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/25"
                                )}
                            >
                                Hoje
                            </button>
                            <button
                                type="button"
                                onClick={() => handleSelect(yesterdayStr)}
                                className={cn(
                                    "rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors",
                                    value === yesterdayStr
                                        ? "bg-indigo-600 text-white"
                                        : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
                                )}
                            >
                                Ontem
                            </button>
                        </div>

                        {allowClear && value && (
                            <button
                                type="button"
                                onClick={() => handleSelect("")}
                                className="rounded-lg px-2 py-1 text-[11px] font-medium text-gray-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                            >
                                Limpar
                            </button>
                        )}
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );

    const hasCustomWidth = Boolean(className && /\bw-/.test(className));

    return (
        <>
            <div
                className={cn(
                    "relative inline-flex items-center",
                    !hasCustomWidth && "w-full",
                    className
                )}
            >
                <button
                    ref={triggerRef}
                    id={id}
                    type="button"
                    disabled={disabled}
                    aria-label={ariaLabel}
                    aria-haspopup="dialog"
                    aria-expanded={open}
                    onClick={() => !disabled && setOpen((prev) => !prev)}
                    className={cn(
                        "flex w-full items-center justify-between gap-2 border-0 bg-white text-left shadow-sm ring-1 ring-gray-200 transition focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-card-dark dark:ring-gray-700",
                        size === "sm"
                            ? "rounded-lg px-2.5 py-1.5 text-xs"
                            : "rounded-xl px-3.5 py-2.5 text-sm",
                        open && "ring-2 ring-indigo-500 dark:ring-indigo-500",
                        allowClear && value && "pr-8"
                    )}
                >
                    <span className="flex min-w-0 items-center gap-2">
                        <CalendarDays
                            size={size === "sm" ? 13 : 15}
                            className={cn(
                                "shrink-0 transition-colors",
                                open || value
                                    ? "text-indigo-500 dark:text-indigo-400"
                                    : "text-gray-400 dark:text-gray-500"
                            )}
                        />
                        <span
                            className={cn(
                                "truncate font-medium",
                                displayLabel
                                    ? "text-gray-900 dark:text-gray-100"
                                    : "text-gray-400 dark:text-gray-500"
                            )}
                        >
                            {displayLabel || placeholder}
                        </span>
                    </span>
                    {!(allowClear && value) && (
                        <ChevronDown
                            size={size === "sm" ? 13 : 15}
                            className={cn(
                                "shrink-0 text-gray-400 transition-transform duration-200",
                                open && "rotate-180 text-indigo-500"
                            )}
                        />
                    )}
                </button>

                {allowClear && value && !disabled && (
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            onChange("");
                        }}
                        aria-label="Limpar data"
                        title="Limpar data"
                        className="absolute right-2 flex h-5 w-5 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-white/10 dark:hover:text-gray-200"
                    >
                        <X size={12} />
                    </button>
                )}
            </div>

            {mounted && typeof document !== "undefined"
                ? createPortal(popover, document.body)
                : null}
        </>
    );
}
