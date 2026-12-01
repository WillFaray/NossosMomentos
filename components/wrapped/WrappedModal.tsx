"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
    Award,
    Calendar,
    Check,
    ChevronLeft,
    ChevronRight,
    Clock,
    Download,
    Film,
    Flame,
    Heart,
    Loader2,
    MessageCircleHeart,
    RotateCcw,
    Smartphone,
    Sparkles,
    Square,
    Star,
    Ticket
} from "lucide-react";
import type { HistoryEntry, User } from "@/types";
import {
    computeWrappedStats,
    getAffinityPersona,
    getCozyTimeNote,
    getGenreStoryHeadline,
    getWarmPeriodHeadline,
    getWarmPodiumHeading
} from "@/lib/wrapped";
import {
    exportWrappedCardPng,
    WRAPPED_CARD_THEMES,
    type WrappedCardThemeId
} from "@/lib/card-export";
import { getPosterUrl } from "@/lib/utils";
import { Avatar } from "@/components/ui/Avatar";
import { Modal } from "@/components/ui/Modal";
import { PosterImage } from "@/components/ui/PosterImage";
import { cn } from "@/lib/cn";

interface WrappedModalProps {
    open: boolean;
    onClose: () => void;
    entries: HistoryEntry[];
    user1: User;
    user2: User;
    initialPeriod?: string; // "all" ou "YYYY"
}

const SLIDE_META = [
    {
        label: "Abertura",
        bg: "from-[#1D1318] via-[#171014] to-[#231715]",
        glowTop: "bg-amber-400/22",
        glowBottom: "bg-rose-400/18"
    },
    {
        label: "Favoritos",
        bg: "from-[#1A1216] via-[#150F13] to-[#221614]",
        glowTop: "bg-amber-300/25",
        glowBottom: "bg-orange-400/16"
    },
    {
        label: "Sintonia",
        bg: "from-[#21121A] via-[#181015] to-[#241618]",
        glowTop: "bg-rose-400/25",
        glowBottom: "bg-amber-400/18"
    },
    {
        label: "Nosso Gosto",
        bg: "from-[#1E1412] via-[#161011] to-[#221814]",
        glowTop: "bg-amber-500/22",
        glowBottom: "bg-rose-500/16"
    },
    {
        label: "Indicações",
        bg: "from-[#1D131C] via-[#161016] to-[#241816]",
        glowTop: "bg-amber-400/20",
        glowBottom: "bg-rose-400/20"
    },
    {
        label: "Lembrança",
        bg: "from-[#1A1216] via-[#140E12] to-[#211614]",
        glowTop: "bg-amber-400/22",
        glowBottom: "bg-rose-400/16"
    }
] as const;

const TOTAL_SLIDES = SLIDE_META.length;
const CARD_THEME_ORDER: WrappedCardThemeId[] = ["cinema", "sofa", "ingresso"];

const slideVariants = {
    enter: (dir: number) => ({
        x: dir >= 0 ? 32 : -32,
        opacity: 0
    }),
    center: {
        x: 0,
        opacity: 1
    },
    exit: (dir: number) => ({
        x: dir >= 0 ? -32 : 32,
        opacity: 0
    })
};

export function WrappedModal({
    open,
    onClose,
    entries,
    user1,
    user2,
    initialPeriod = "all"
}: WrappedModalProps) {
    const [period, setPeriod] = useState<string>(initialPeriod);
    const [slideIndex, setSlideIndex] = useState(0);
    const [direction, setDirection] = useState(1);
    const [cardTheme, setCardTheme] = useState<WrappedCardThemeId>("cinema");
    const [exporting, setExporting] = useState<"story" | "square" | null>(null);
    const [exportFeedback, setExportFeedback] = useState<string | null>(null);
    const [exportError, setExportError] = useState<string | null>(null);

    useEffect(() => {
        if (open) {
            setPeriod(initialPeriod);
            setSlideIndex(0);
            setDirection(1);
            setExporting(null);
            setExportFeedback(null);
            setExportError(null);
        }
    }, [open, initialPeriod]);

    const availableYears = useMemo(() => {
        const set = new Set<string>();
        for (const e of entries) {
            const y = e.review.dateWatched.slice(0, 4);
            if (/^\d{4}$/.test(y)) set.add(y);
        }
        return Array.from(set).sort((a, b) => b.localeCompare(a));
    }, [entries]);

    const stats = useMemo(
        () => computeWrappedStats(entries, user1, user2, period),
        [entries, user1, user2, period]
    );

    const user1First = user1.name.split(" ")[0];
    const user2First = user2.name.split(" ")[0];
    const persona = getAffinityPersona(stats.affinityPercentage);
    const activeSlide = SLIDE_META[slideIndex];
    const activePreviewTheme = WRAPPED_CARD_THEMES[cardTheme];

    // Pôster ambiente sutil do slide atual para criar sensação de luz de cinema
    const ambientPosterPath = useMemo(() => {
        if (slideIndex === 1) return stats.top3[0]?.entry.movie.poster_path ?? null;
        if (slideIndex === 2) return stats.bestAgreement?.entry.movie.poster_path ?? null;
        if (slideIndex === 4) {
            return (
                stats.bestRecUser1?.entry.movie.poster_path ??
                stats.bestRecUser2?.entry.movie.poster_path ??
                null
            );
        }
        return stats.top3[0]?.entry.movie.poster_path ?? null;
    }, [slideIndex, stats]);

    const goToSlide = useCallback(
        (target: number) => {
            const clamped = Math.max(0, Math.min(TOTAL_SLIDES - 1, target));
            setDirection(clamped >= slideIndex ? 1 : -1);
            setSlideIndex(clamped);
        },
        [slideIndex]
    );

    const goNext = useCallback(() => {
        if (slideIndex < TOTAL_SLIDES - 1) {
            setDirection(1);
            setSlideIndex((i) => i + 1);
        } else {
            setDirection(-1);
            setSlideIndex(0);
        }
    }, [slideIndex]);

    const goPrev = useCallback(() => {
        if (slideIndex > 0) {
            setDirection(-1);
            setSlideIndex((i) => i - 1);
        }
    }, [slideIndex]);

    useEffect(() => {
        if (!open || stats.totalSessions === 0) return;
        const handleKey = (e: KeyboardEvent) => {
            if (e.key === "ArrowRight") {
                e.preventDefault();
                goNext();
            } else if (e.key === "ArrowLeft") {
                e.preventDefault();
                goPrev();
            }
        };
        window.addEventListener("keydown", handleKey);
        return () => window.removeEventListener("keydown", handleKey);
    }, [open, stats.totalSessions, goNext, goPrev]);

    const handlePeriodChange = (nextPeriod: string) => {
        setPeriod(nextPeriod);
        setSlideIndex(0);
        setDirection(1);
        setExportFeedback(null);
        setExportError(null);
    };

    const handleExport = async (format: "story" | "square") => {
        if (exporting || stats.totalSessions === 0) return;
        setExporting(format);
        setExportError(null);
        setExportFeedback(null);
        try {
            await exportWrappedCardPng(stats, user1, user2, format, cardTheme);
            setExportFeedback(
                format === "story"
                    ? "Card Stories (9:16) salvo com sucesso!"
                    : "Card Quadrado (1:1) salvo com sucesso!"
            );
            window.setTimeout(() => setExportFeedback(null), 3500);
        } catch (err) {
            console.error("Erro ao exportar Retrospectiva PNG:", err);
            setExportError("Não foi possível gerar o card PNG. Tente novamente.");
        } finally {
            setExporting(null);
        }
    };

    const maxGenreCount = stats.topGenres[0]?.count ?? 1;

    // Organiza o pódio visual como [#2 (esq), #1 (centro elevado), #3 (dir)] quando há 3 títulos
    const podiumSlots = useMemo(() => {
        if (stats.top3.length === 3) {
            return [
                { ...stats.top3[1], rank: 2, tilt: "-rotate-2 translate-y-3" },
                { ...stats.top3[0], rank: 1, tilt: "z-10 -translate-y-1 scale-[1.04]" },
                { ...stats.top3[2], rank: 3, tilt: "rotate-2 translate-y-3" }
            ];
        }
        return stats.top3.map((item, idx) => ({
            ...item,
            rank: idx + 1,
            tilt: ""
        }));
    }, [stats.top3]);

    return (
        <Modal
            open={open}
            onClose={onClose}
            ariaLabel={`Nossa Retrospectiva ${stats.periodLabel}`}
            maxWidthClass="max-w-lg"
            panelClassName="!border-amber-200/20 !bg-[#161014] !shadow-[0_28px_90px_-12px_rgba(0,0,0,0.72)]"
            closeButtonClassName="!border-amber-200/15 !bg-[#281C22]/85 !text-amber-100/80 hover:!bg-[#3A2830] hover:!text-white"
        >
            <div
                className={cn(
                    "relative flex max-h-[90vh] flex-col overflow-hidden bg-gradient-to-b text-[#FFF7EC] transition-colors duration-500",
                    activeSlide.bg
                )}
            >
                {/* Pôster borrado ambiente como luz suave de sala de cinema */}
                {ambientPosterPath && (
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 opacity-[0.14] mix-blend-screen transition-opacity duration-700"
                        style={{
                            backgroundImage: `url(${getPosterUrl(ambientPosterPath, "w342")})`,
                            backgroundSize: "cover",
                            backgroundPosition: "center",
                            filter: "blur(42px) saturate(1.2)",
                            transform: "scale(1.18)"
                        }}
                    />
                )}

                {/* Glows quentes de projetor */}
                <div
                    aria-hidden="true"
                    className={cn(
                        "pointer-events-none absolute -left-20 -top-24 h-72 w-72 rounded-full blur-3xl transition-colors duration-700",
                        activeSlide.glowTop
                    )}
                />
                <div
                    aria-hidden="true"
                    className={cn(
                        "pointer-events-none absolute -bottom-24 -right-20 h-72 w-72 rounded-full blur-3xl transition-colors duration-700",
                        activeSlide.glowBottom
                    )}
                />

                {/* Moldura interna sutil de pôster */}
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-2.5 rounded-[20px] border border-amber-200/[0.09]"
                />

                {/* Topo: barras de capítulo + marca e seletor de ano */}
                <div className="relative z-10 px-6 pb-3 pt-5">
                    {stats.totalSessions > 0 && (
                        <div
                            className="mb-3.5 flex items-center gap-1.5 pr-9"
                            role="tablist"
                            aria-label="Capítulos da retrospectiva"
                        >
                            {SLIDE_META.map((item, idx) => (
                                <button
                                    key={item.label}
                                    type="button"
                                    role="tab"
                                    aria-selected={idx === slideIndex}
                                    aria-label={`Capítulo ${idx + 1}: ${item.label}`}
                                    onClick={() => goToSlide(idx)}
                                    className="group relative h-2.5 flex-1 rounded-full py-1 focus:outline-none"
                                    title={`${idx + 1}. ${item.label}`}
                                >
                                    <span
                                        className={cn(
                                            "block h-1 w-full rounded-full transition-all duration-300",
                                            idx < slideIndex
                                                ? "bg-amber-300/90"
                                                : idx === slideIndex
                                                ? "bg-gradient-to-r from-rose-300 via-amber-300 to-amber-200"
                                                : "bg-amber-100/15 group-hover:bg-amber-100/30"
                                        )}
                                    />
                                </button>
                            ))}
                        </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pr-9">
                        <div className="flex items-center gap-2">
                            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-300/15 text-amber-300 ring-1 ring-amber-300/25">
                                <Ticket size={14} />
                            </span>
                            <div>
                                <p className="font-serif text-xs font-semibold tracking-tight text-[#FFF7EC]">
                                    Nossos<span className="text-amber-300">Momentos</span>
                                </p>
                                <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-amber-200/65">
                                    Retrospectiva · {stats.periodLabel}
                                </p>
                            </div>
                        </div>

                        <div className="flex max-w-full items-center gap-1 overflow-x-auto pb-0.5">
                            <button
                                type="button"
                                onClick={() => handlePeriodChange("all")}
                                className={cn(
                                    "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all",
                                    period === "all"
                                        ? "bg-[#FFF7EC] text-[#1B1317] shadow-sm"
                                        : "bg-amber-100/[0.08] text-amber-100/75 hover:bg-amber-100/15 hover:text-white"
                                )}
                            >
                                Geral
                            </button>
                            {availableYears.map((yr) => (
                                <button
                                    key={yr}
                                    type="button"
                                    onClick={() => handlePeriodChange(yr)}
                                    className={cn(
                                        "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all",
                                        period === yr
                                            ? "bg-amber-300 text-[#1B1317] shadow-sm"
                                            : "bg-amber-100/[0.08] text-amber-100/75 hover:bg-amber-100/15 hover:text-white"
                                    )}
                                >
                                    {yr}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Palco do Capítulo */}
                <div className="relative z-10 flex-1 overflow-y-auto px-6 pb-5">
                    {stats.totalSessions === 0 ? (
                        <div className="flex min-h-[380px] flex-col items-center justify-center text-center">
                            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-300/10 text-amber-300 ring-1 ring-amber-300/20">
                                <Film size={24} />
                            </span>
                            <h3 className="mt-4 font-serif text-xl font-semibold text-[#FFF7EC]">
                                Ainda sem sessões em {stats.periodLabel}
                            </h3>
                            <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-amber-100/65">
                                Escolha outro período acima ou registre o próximo filme juntos para começar esse capítulo.
                            </p>
                        </div>
                    ) : (
                        <div className="min-h-[410px] sm:min-h-[430px]">
                            <AnimatePresence mode="wait" custom={direction}>
                                <motion.div
                                    key={`${period}-${slideIndex}`}
                                    custom={direction}
                                    variants={slideVariants}
                                    initial="enter"
                                    animate="center"
                                    exit="exit"
                                    transition={{ duration: 0.25, ease: "easeOut" }}
                                    className="flex min-h-[410px] flex-col justify-between sm:min-h-[430px]"
                                >
                                    {/* SLIDE 0: Abertura Afetiva */}
                                    {slideIndex === 0 && (
                                        <div className="flex flex-1 flex-col items-center justify-center py-2 text-center">
                                            {/* Avatares abraçados com coração */}
                                            <div className="relative flex items-center justify-center -space-x-3">
                                                <div className="rounded-full ring-2 ring-amber-300/60 shadow-lg">
                                                    <Avatar src={user1.avatar} name={user1.name} size="lg" />
                                                </div>
                                                <div className="rounded-full ring-2 ring-rose-300/60 shadow-lg">
                                                    <Avatar src={user2.avatar} name={user2.name} size="lg" />
                                                </div>
                                                <span className="absolute -bottom-1.5 left-1/2 flex h-6 w-6 -translate-x-1/2 items-center justify-center rounded-full bg-gradient-to-br from-rose-400 to-amber-300 text-[#1A1216] shadow-md ring-2 ring-[#1A1216]">
                                                    <Heart size={11} className="fill-current" />
                                                </span>
                                            </div>

                                            <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-200/80">
                                                {user1First} &amp; {user2First}
                                            </p>
                                            <h2 className="mt-1 font-serif text-3xl font-semibold italic tracking-tight text-[#FFF7EC]">
                                                {getWarmPeriodHeadline(stats.period)}
                                            </h2>
                                            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-amber-100/70">
                                                {getCozyTimeNote(stats.totalMinutes, stats.totalSessions)}
                                            </p>

                                            {/* Destaque editorial de sessões */}
                                            <div className="mt-6 flex flex-col items-center">
                                                <span className="font-serif text-6xl font-bold leading-none tracking-tight text-transparent bg-clip-text bg-gradient-to-b from-[#FFF5E4] via-amber-200 to-amber-400">
                                                    {stats.totalSessions}
                                                </span>
                                                <span className="mt-1.5 text-xs font-semibold text-amber-100/90">
                                                    {stats.totalSessions === 1
                                                        ? "sessão vivida lado a lado"
                                                        : "sessões vividas lado a lado"}
                                                    {stats.seriesCount > 0 && (
                                                        <span className="text-amber-200/60">
                                                            {" "}
                                                            ({stats.moviesCount}F · {stats.seriesCount}S)
                                                        </span>
                                                    )}
                                                </span>
                                            </div>

                                            {/* Faixa-bilhete com filetes sutis (sem caixinhas cinzas) */}
                                            <div className="mt-6 grid w-full grid-cols-3 divide-x divide-amber-200/15 rounded-2xl border border-amber-200/15 bg-amber-100/[0.04] py-3.5 backdrop-blur-sm">
                                                <div className="px-2">
                                                    <p className="flex items-center justify-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-amber-200/65">
                                                        <Clock size={11} className="text-amber-300" />
                                                        Juntos
                                                    </p>
                                                    <p className="mt-1 font-serif text-lg font-semibold text-[#FFF7EC]">
                                                        {stats.formattedTime}
                                                    </p>
                                                </div>
                                                <div className="px-2">
                                                    <p className="flex items-center justify-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-amber-200/65">
                                                        <Star size={11} className="fill-amber-300 text-amber-300" />
                                                        Média
                                                    </p>
                                                    <p className="mt-1 font-serif text-lg font-semibold text-[#FFF7EC]">
                                                        {stats.avgCoupleRating.toFixed(1)}
                                                    </p>
                                                </div>
                                                <div className="px-2">
                                                    <p className="flex items-center justify-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-amber-200/65">
                                                        <Calendar size={11} className="text-rose-300" />
                                                        Mês auge
                                                    </p>
                                                    <p className="mt-1 truncate font-serif text-base font-semibold text-[#FFF7EC]">
                                                        {stats.busiestMonth ? stats.busiestMonth.label : "—"}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* SLIDE 1: Pódio Assimétrico de Cinema */}
                                    {slideIndex === 1 && (
                                        <div className="flex flex-1 flex-col justify-center py-2">
                                            <div className="text-center">
                                                <p className="text-[10.5px] font-bold uppercase tracking-[0.2em] text-amber-300/85">
                                                    ★ Pódio do Casal ★
                                                </p>
                                                <h2 className="mt-1 font-serif text-2xl font-semibold italic text-[#FFF7EC]">
                                                    {getWarmPodiumHeading(stats.period)}
                                                </h2>
                                            </div>

                                            <div
                                                className={cn(
                                                    "mt-6 grid items-end gap-3 pb-3",
                                                    podiumSlots.length === 1
                                                        ? "mx-auto w-44 grid-cols-1"
                                                        : podiumSlots.length === 2
                                                        ? "mx-auto max-w-xs grid-cols-2"
                                                        : "grid-cols-3"
                                                )}
                                            >
                                                {podiumSlots.map(({ entry, combinedRating, rank, tilt }) => {
                                                    const isFirst = rank === 1;
                                                    const isTv =
                                                        entry.review.mediaType === "tv" ||
                                                        entry.movie.mediaType === "tv";
                                                    return (
                                                        <div
                                                            key={entry.review.id}
                                                            className={cn("flex flex-col transition-transform", tilt)}
                                                        >
                                                            <div
                                                                className={cn(
                                                                    "relative aspect-[2/3] w-full overflow-hidden rounded-2xl bg-[#251A20] shadow-xl ring-2",
                                                                    isFirst
                                                                        ? "ring-amber-300/90 shadow-amber-500/20"
                                                                        : "ring-amber-100/20"
                                                                )}
                                                            >
                                                                <PosterImage
                                                                    posterPath={entry.movie.poster_path}
                                                                    alt={entry.movie.title}
                                                                    sizes="170px"
                                                                    quality="w342"
                                                                    priority
                                                                    isTv={isTv}
                                                                />
                                                                <span
                                                                    className={cn(
                                                                        "absolute left-2 top-2 rounded-lg px-2 py-0.5 text-[11px] font-extrabold shadow",
                                                                        isFirst
                                                                            ? "bg-amber-300 text-[#1B1214]"
                                                                            : "bg-[#161014]/85 text-[#FFF7EC] backdrop-blur-sm"
                                                                    )}
                                                                >
                                                                    {isFirst ? "★ #1" : `#${rank}`}
                                                                </span>
                                                                <span className="absolute bottom-2 right-2 inline-flex items-center gap-0.5 rounded-lg bg-[#161014]/85 px-1.5 py-0.5 text-[11px] font-bold text-amber-300 backdrop-blur-sm">
                                                                    <Star size={10} className="fill-amber-300 text-amber-300" />
                                                                    {combinedRating.toFixed(1)}
                                                                </span>
                                                            </div>
                                                            <h3 className="mt-2.5 line-clamp-1 text-center font-serif text-xs font-semibold text-[#FFF7EC]">
                                                                {entry.movie.title}
                                                            </h3>
                                                            <p className="mt-0.5 text-center text-[10px] text-amber-100/60">
                                                                {user1First} {entry.review.ratingUser1}★ · {user2First}{" "}
                                                                {entry.review.ratingUser2}★
                                                            </p>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}

                                    {/* SLIDE 2: Sintonia & Papo Pós-Filme */}
                                    {slideIndex === 2 && (
                                        <div className="flex flex-1 flex-col justify-center gap-4 py-2">
                                            <div className="text-center">
                                                <p className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.2em] text-rose-300/90">
                                                    <Heart size={11} className="fill-current" />
                                                    Sintonia do Casal
                                                </p>
                                                <p className="mt-1 font-serif text-5xl font-bold leading-none text-transparent bg-clip-text bg-gradient-to-r from-rose-200 via-amber-200 to-amber-300">
                                                    {stats.affinityPercentage}%
                                                </p>
                                                <h2 className="mt-1.5 font-serif text-xl font-semibold italic text-[#FFF7EC]">
                                                    “{persona.title}”
                                                </h2>
                                                <p className="mx-auto mt-1 max-w-xs text-xs text-amber-100/70">
                                                    {persona.subtitle}
                                                </p>

                                                <div className="mt-3 flex items-center justify-center gap-2.5">
                                                    {[
                                                        { u: user1, avg: stats.avgUser1 },
                                                        { u: user2, avg: stats.avgUser2 }
                                                    ].map(({ u, avg }) => (
                                                        <span
                                                            key={u.id}
                                                            className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/15 bg-amber-100/[0.06] py-1 pl-1 pr-2.5 text-[11px] font-medium text-amber-50"
                                                        >
                                                            <Avatar
                                                                src={u.avatar}
                                                                name={u.name}
                                                                size="sm"
                                                                className="h-4 w-4 text-[7px]"
                                                            />
                                                            {u.name.split(" ")[0]}: {avg.toFixed(1)}★
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                                {/* Coração igual */}
                                                <div className="rounded-2xl border border-emerald-300/20 bg-emerald-950/35 p-3.5">
                                                    <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-emerald-300">
                                                        <MessageCircleHeart size={12} />
                                                        Coração igual
                                                    </p>
                                                    {stats.bestAgreement ? (
                                                        <div className="mt-2.5 flex items-center gap-3">
                                                            <div className="relative aspect-[2/3] w-12 shrink-0 overflow-hidden rounded-lg bg-[#251A20] ring-1 ring-emerald-200/20">
                                                                <PosterImage
                                                                    posterPath={stats.bestAgreement.entry.movie.poster_path}
                                                                    alt={stats.bestAgreement.entry.movie.title}
                                                                    sizes="48px"
                                                                    quality="w185"
                                                                    priority
                                                                    compactFallback
                                                                />
                                                            </div>
                                                            <div className="min-w-0">
                                                                <p className="line-clamp-2 font-serif text-sm font-semibold leading-snug text-[#FFF7EC]">
                                                                    {stats.bestAgreement.entry.movie.title}
                                                                </p>
                                                                <p className="mt-1 text-[11px] text-emerald-200/85">
                                                                    {user1First} {stats.bestAgreement.entry.review.ratingUser1}★ ·{" "}
                                                                    {user2First} {stats.bestAgreement.entry.review.ratingUser2}★
                                                                </p>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <p className="mt-2 text-xs text-amber-100/55">Sem dados</p>
                                                    )}
                                                </div>

                                                {/* Papo pós-filme */}
                                                <div className="rounded-2xl border border-amber-300/20 bg-amber-950/30 p-3.5">
                                                    <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-amber-300">
                                                        <Flame size={12} />
                                                        Papo pós-filme
                                                    </p>
                                                    {stats.mostDivergent ? (
                                                        <div className="mt-2.5 flex items-center gap-3">
                                                            <div className="relative aspect-[2/3] w-12 shrink-0 overflow-hidden rounded-lg bg-[#251A20] ring-1 ring-amber-200/20">
                                                                <PosterImage
                                                                    posterPath={stats.mostDivergent.entry.movie.poster_path}
                                                                    alt={stats.mostDivergent.entry.movie.title}
                                                                    sizes="48px"
                                                                    quality="w185"
                                                                    priority
                                                                    compactFallback
                                                                />
                                                            </div>
                                                            <div className="min-w-0">
                                                                <p className="line-clamp-2 font-serif text-sm font-semibold leading-snug text-[#FFF7EC]">
                                                                    {stats.mostDivergent.entry.movie.title}
                                                                </p>
                                                                <p className="mt-1 text-[11px] text-amber-200/85">
                                                                    {user1First} {stats.mostDivergent.entry.review.ratingUser1}★ ·{" "}
                                                                    {user2First} {stats.mostDivergent.entry.review.ratingUser2}★
                                                                </p>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <p className="mt-2.5 text-xs leading-relaxed text-amber-100/80">
                                                            Sintonia total — zero divergências nesse capítulo!
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* SLIDE 3: DNA & Gosto da Dupla */}
                                    {slideIndex === 3 && (
                                        <div className="flex flex-1 flex-col justify-center gap-4 py-2">
                                            <div className="text-center">
                                                <p className="text-[10.5px] font-bold uppercase tracking-[0.2em] text-amber-300/85">
                                                    Nosso Clima de Cinema
                                                </p>
                                                <h2 className="mx-auto mt-1 max-w-sm font-serif text-2xl font-semibold italic leading-snug text-[#FFF7EC]">
                                                    {getGenreStoryHeadline(stats.topGenres)}
                                                </h2>
                                            </div>

                                            <div className="space-y-3.5 rounded-2xl border border-amber-200/15 bg-amber-100/[0.04] p-4">
                                                {stats.topGenres.length > 0 ? (
                                                    stats.topGenres.map((g, idx) => {
                                                        const pct = Math.max(
                                                            20,
                                                            Math.round((g.count / maxGenreCount) * 100)
                                                        );
                                                        return (
                                                            <div key={g.genre}>
                                                                <div className="mb-1.5 flex items-baseline justify-between text-xs">
                                                                    <span className="font-serif text-sm font-semibold text-[#FFF7EC]">
                                                                        {idx === 0 ? "★ " : `${idx + 1}. `}
                                                                        {g.genre}
                                                                    </span>
                                                                    <span className="text-[11px] text-amber-100/70">
                                                                        {g.count}{" "}
                                                                        {g.count === 1 ? "título" : "títulos"} ·{" "}
                                                                        <span className="font-semibold text-amber-300">
                                                                            ★ {g.avgRating.toFixed(1)}
                                                                        </span>
                                                                    </span>
                                                                </div>
                                                                <div className="h-2.5 w-full overflow-hidden rounded-full bg-amber-100/10">
                                                                    <div
                                                                        className={cn(
                                                                            "h-full rounded-full transition-all duration-500",
                                                                            idx === 0
                                                                                ? "bg-gradient-to-r from-amber-300 via-amber-400 to-rose-300"
                                                                                : idx === 1
                                                                                ? "bg-gradient-to-r from-rose-300/90 to-rose-400/80"
                                                                                : "bg-amber-200/55"
                                                                        )}
                                                                        style={{ width: `${pct}%` }}
                                                                    />
                                                                </div>
                                                            </div>
                                                        );
                                                    })
                                                ) : (
                                                    <p className="text-xs text-amber-100/60">
                                                        Nenhum gênero registrado nesse período.
                                                    </p>
                                                )}
                                            </div>

                                            <div className="grid grid-cols-2 divide-x divide-amber-200/15 rounded-2xl border border-amber-200/15 bg-amber-100/[0.04] py-3.5 text-center">
                                                <div className="px-3">
                                                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-amber-200/65">
                                                        Nossa época favorita
                                                    </p>
                                                    <p className="mt-1 font-serif text-xl font-semibold text-[#FFF7EC]">
                                                        {stats.topDecade ? stats.topDecade.label : "—"}
                                                    </p>
                                                    <p className="text-[11px] text-amber-100/60">
                                                        {stats.topDecade
                                                            ? `${stats.topDecade.count} ${
                                                                  stats.topDecade.count === 1 ? "título" : "títulos"
                                                              }`
                                                            : "Sem dados"}
                                                    </p>
                                                </div>
                                                <div className="px-3">
                                                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-rose-200/75">
                                                        Mês mais maratonado
                                                    </p>
                                                    <p className="mt-1 font-serif text-xl font-semibold text-[#FFF7EC]">
                                                        {stats.busiestMonth ? stats.busiestMonth.label : "—"}
                                                    </p>
                                                    <p className="text-[11px] text-amber-100/60">
                                                        {stats.busiestMonth
                                                            ? `${stats.busiestMonth.count} ${
                                                                  stats.busiestMonth.count === 1 ? "sessão" : "sessões"
                                                              }`
                                                            : "Sem dados"}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* SLIDE 4: Mestres da Indicação */}
                                    {slideIndex === 4 && (
                                        <div className="flex flex-1 flex-col justify-center gap-3.5 py-2">
                                            <div className="text-center">
                                                <p className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.2em] text-amber-300/85">
                                                    <Award size={12} />
                                                    Prêmio Melhor Curadoria
                                                </p>
                                                <h2 className="mt-1 font-serif text-2xl font-semibold italic text-[#FFF7EC]">
                                                    Quem acertou em cheio?
                                                </h2>
                                            </div>

                                            {[
                                                {
                                                    recommender: user1,
                                                    partnerFirst: user2First,
                                                    rec: stats.bestRecUser1,
                                                    accentRing: "ring-amber-300/35"
                                                },
                                                {
                                                    recommender: user2,
                                                    partnerFirst: user1First,
                                                    rec: stats.bestRecUser2,
                                                    accentRing: "ring-rose-300/35"
                                                }
                                            ].map(({ recommender, partnerFirst, rec, accentRing }) => {
                                                const recFirst = recommender.name.split(" ")[0];
                                                const praise =
                                                    rec && rec.partnerRating >= 4.5
                                                        ? `${partnerFirst} se apaixonou`
                                                        : `${partnerFirst} curtiu muito`;
                                                return (
                                                    <div
                                                        key={recommender.id}
                                                        className="rounded-2xl border border-amber-200/15 bg-amber-100/[0.045] p-4"
                                                    >
                                                        {rec ? (
                                                            <div className="flex items-center gap-3.5">
                                                                <div className="relative aspect-[2/3] w-14 shrink-0 overflow-hidden rounded-xl bg-[#251A20] shadow-md ring-1 ring-amber-200/25">
                                                                    <PosterImage
                                                                        posterPath={rec.entry.movie.poster_path}
                                                                        alt={rec.entry.movie.title}
                                                                        sizes="56px"
                                                                        quality="w185"
                                                                        priority
                                                                        compactFallback
                                                                    />
                                                                </div>
                                                                <div className="min-w-0 flex-1">
                                                                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-200/80">
                                                                        <span
                                                                            className={cn(
                                                                                "rounded-full ring-1",
                                                                                accentRing
                                                                            )}
                                                                        >
                                                                            <Avatar
                                                                                src={recommender.avatar}
                                                                                name={recommender.name}
                                                                                size="sm"
                                                                                className="h-5 w-5 text-[8px]"
                                                                            />
                                                                        </span>
                                                                        <span>Escolha de {recFirst}</span>
                                                                    </div>
                                                                    <p className="mt-1 truncate font-serif text-base font-semibold text-[#FFF7EC]">
                                                                        {rec.entry.movie.title}
                                                                    </p>
                                                                    <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-amber-300/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
                                                                        <span>{praise}</span>
                                                                        <span className="font-bold text-amber-300">
                                                                            ★ {rec.partnerRating.toFixed(1)}
                                                                        </span>
                                                                    </p>
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <div className="flex items-center gap-2.5 text-xs text-amber-100/60">
                                                                <Avatar
                                                                    src={recommender.avatar}
                                                                    name={recommender.name}
                                                                    size="sm"
                                                                    className="h-6 w-6 text-[8px]"
                                                                />
                                                                <span>
                                                                    {recFirst} ainda não indicou títulos nesse período.
                                                                </span>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}

                                    {/* SLIDE 5: Lembrança Colecionável & Download PNG */}
                                    {slideIndex === 5 && (
                                        <div className="flex flex-1 flex-col justify-center gap-3.5 py-1">
                                            {/* Seletor de 3 temas aconchegantes do card */}
                                            <div className="flex flex-wrap items-center justify-center gap-1.5">
                                                {CARD_THEME_ORDER.map((id) => {
                                                    const t = WRAPPED_CARD_THEMES[id];
                                                    const active = cardTheme === id;
                                                    return (
                                                        <button
                                                            key={id}
                                                            type="button"
                                                            onClick={() => setCardTheme(id)}
                                                            className={cn(
                                                                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all",
                                                                active
                                                                    ? "bg-[#FFF7EC] text-[#1B1317] shadow-sm"
                                                                    : "bg-amber-100/[0.08] text-amber-100/80 hover:bg-amber-100/15"
                                                            )}
                                                        >
                                                            <span
                                                                className="h-3 w-3 rounded-full ring-1 ring-black/20"
                                                                style={{
                                                                    background: `linear-gradient(135deg, ${t.swatch[0]} 50%, ${t.swatch[1]} 50%)`
                                                                }}
                                                            />
                                                            {t.label}
                                                        </button>
                                                    );
                                                })}
                                            </div>

                                            {/* Prévia fiel em estilo Ingresso Colecionável */}
                                            <div
                                                className="relative overflow-hidden rounded-2xl border p-4 shadow-lg transition-colors duration-300"
                                                style={{
                                                    backgroundColor: activePreviewTheme.bgBase,
                                                    borderColor: activePreviewTheme.frameStroke,
                                                    color: activePreviewTheme.textPrimary
                                                }}
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-2.5">
                                                        <div className="flex -space-x-2">
                                                            <Avatar
                                                                src={user1.avatar}
                                                                name={user1.name}
                                                                size="sm"
                                                                className="h-7 w-7 ring-2 ring-amber-300/60"
                                                            />
                                                            <Avatar
                                                                src={user2.avatar}
                                                                name={user2.name}
                                                                size="sm"
                                                                className="h-7 w-7 ring-2 ring-rose-300/60"
                                                            />
                                                        </div>
                                                        <div>
                                                            <p className="font-serif text-sm font-semibold leading-tight">
                                                                {user1First} &amp; {user2First}
                                                            </p>
                                                            <p
                                                                className="text-[9.5px] font-bold uppercase tracking-[0.14em]"
                                                                style={{ color: activePreviewTheme.accentText }}
                                                            >
                                                                {stats.period === "all"
                                                                    ? "EDIÇÃO DE COLECIONADOR"
                                                                    : `RETROSPECTIVA ${stats.period}`}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <span
                                                        className="rounded-full px-2.5 py-0.5 text-[10.5px] font-bold"
                                                        style={{
                                                            backgroundColor: activePreviewTheme.accentSoft,
                                                            color: activePreviewTheme.accentText
                                                        }}
                                                    >
                                                        {stats.affinityPercentage}% sintonia
                                                    </span>
                                                </div>

                                                {/* Mini pódio elevado */}
                                                {podiumSlots.length > 0 && (
                                                    <div className="mt-3.5 flex items-end justify-center gap-2.5 pb-1">
                                                        {podiumSlots.map(({ entry, rank }) => {
                                                            const isFirst = rank === 1;
                                                            return (
                                                                <div
                                                                    key={entry.review.id}
                                                                    className={cn(
                                                                        "relative aspect-[2/3] overflow-hidden rounded-lg shadow-md ring-1",
                                                                        isFirst
                                                                            ? "z-10 w-[70px] ring-amber-300"
                                                                            : rank === 2
                                                                            ? "w-14 -rotate-2 ring-black/15"
                                                                            : "w-14 rotate-2 ring-black/15"
                                                                    )}
                                                                >
                                                                    <PosterImage
                                                                        posterPath={entry.movie.poster_path}
                                                                        alt={entry.movie.title}
                                                                        sizes="72px"
                                                                        quality="w185"
                                                                        priority
                                                                        compactFallback
                                                                    />
                                                                    <span className="absolute left-1 top-1 rounded bg-black/75 px-1 text-[8.5px] font-bold text-amber-300">
                                                                        #{rank}
                                                                    </span>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                )}

                                                {/* Canhoto de ingresso picotado */}
                                                <div
                                                    className="mt-3 flex items-center justify-between border-t border-dashed pt-2.5 text-[10.5px] font-semibold"
                                                    style={{ borderColor: activePreviewTheme.ticketBorder }}
                                                >
                                                    <span>
                                                        {stats.totalSessions} sessões · {stats.formattedTime}
                                                    </span>
                                                    <span
                                                        className="text-[9.5px] font-bold uppercase tracking-[0.12em]"
                                                        style={{ color: activePreviewTheme.textMuted }}
                                                    >
                                                        ADMIT TWO
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Botões de Download PNG */}
                                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                                <button
                                                    type="button"
                                                    onClick={() => handleExport("story")}
                                                    disabled={exporting !== null}
                                                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-300 via-amber-400 to-rose-300 px-4 py-2.5 text-xs font-bold text-[#1B1214] shadow-md transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
                                                >
                                                    {exporting === "story" ? (
                                                        <Loader2 size={14} className="animate-spin" />
                                                    ) : (
                                                        <Smartphone size={14} />
                                                    )}
                                                    Salvar Stories (9:16)
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleExport("square")}
                                                    disabled={exporting !== null}
                                                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-200/20 bg-amber-100/[0.08] px-4 py-2.5 text-xs font-bold text-[#FFF7EC] transition-all hover:bg-amber-100/15 disabled:cursor-not-allowed disabled:opacity-60"
                                                >
                                                    {exporting === "square" ? (
                                                        <Loader2 size={14} className="animate-spin" />
                                                    ) : (
                                                        <Square size={14} />
                                                    )}
                                                    Salvar Quadrado (1:1)
                                                </button>
                                            </div>

                                            {exportFeedback && (
                                                <p className="flex items-center justify-center gap-1.5 text-center text-xs font-semibold text-emerald-300">
                                                    <Check size={14} />
                                                    {exportFeedback}
                                                </p>
                                            )}
                                            {exportError && (
                                                <p className="text-center text-xs font-medium text-rose-300">
                                                    {exportError}
                                                </p>
                                            )}
                                            <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-amber-100/50">
                                                <Sparkles size={11} className="text-amber-300/70" />
                                                Gera ingresso PNG em alta definição (1080px)
                                                <Download size={11} className="opacity-70" />
                                            </p>
                                        </div>
                                    )}
                                </motion.div>
                            </AnimatePresence>
                        </div>
                    )}
                </div>

                {/* Rodapé de Navegação */}
                {stats.totalSessions > 0 && (
                    <div className="relative z-10 flex items-center justify-between border-t border-amber-200/10 bg-black/25 px-6 py-3">
                        <button
                            type="button"
                            onClick={goPrev}
                            disabled={slideIndex === 0}
                            className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-amber-100/75 transition-colors hover:bg-amber-100/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                        >
                            <ChevronLeft size={15} />
                            Anterior
                        </button>

                        <span className="font-serif text-xs italic text-amber-200/70">
                            {activeSlide.label} · {slideIndex + 1}/{TOTAL_SLIDES}
                        </span>

                        <button
                            type="button"
                            onClick={goNext}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-200/15 bg-amber-100/10 px-3 py-1.5 text-xs font-semibold text-[#FFF7EC] transition-colors hover:bg-amber-100/20"
                        >
                            {slideIndex === TOTAL_SLIDES - 1 ? (
                                <>
                                    <RotateCcw size={13} />
                                    Rever
                                </>
                            ) : (
                                <>
                                    Próximo
                                    <ChevronRight size={15} />
                                </>
                            )}
                        </button>
                    </div>
                )}
            </div>
        </Modal>
    );
}
