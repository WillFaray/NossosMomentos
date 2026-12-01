"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
    Award,
    Calendar,
    Check,
    CheckCheck,
    ChevronLeft,
    ChevronRight,
    Clock,
    Download,
    Film,
    Flame,
    HeartHandshake,
    Loader2,
    RotateCcw,
    Smartphone,
    Sparkles,
    Square,
    Star,
    Trophy,
    UserCheck
} from "lucide-react";
import type { HistoryEntry, User } from "@/types";
import { computeWrappedStats } from "@/lib/wrapped";
import { exportWrappedCardPng } from "@/lib/card-export";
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

const SLIDE_LABELS = [
    "Abertura",
    "Pódio",
    "Sintonia",
    "DNA",
    "Indicações",
    "Compartilhar"
] as const;

const TOTAL_SLIDES = SLIDE_LABELS.length;

const slideVariants = {
    enter: (dir: number) => ({
        x: dir >= 0 ? 36 : -36,
        opacity: 0
    }),
    center: {
        x: 0,
        opacity: 1
    },
    exit: (dir: number) => ({
        x: dir >= 0 ? -36 : 36,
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
    const [exporting, setExporting] = useState<"story" | "square" | null>(null);
    const [exportFeedback, setExportFeedback] = useState<string | null>(null);
    const [exportError, setExportError] = useState<string | null>(null);

    // Sincroniza período inicial e reseta estado ao abrir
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

    // Anos disponíveis em ordem decrescente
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

    // Navegação por teclado (ArrowLeft / ArrowRight)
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
            await exportWrappedCardPng(stats, user1, user2, format);
            setExportFeedback(
                format === "story"
                    ? "Card Stories (9:16) baixado!"
                    : "Card Quadrado (1:1) baixado!"
            );
            window.setTimeout(() => setExportFeedback(null), 3500);
        } catch (err) {
            console.error("Erro ao exportar Wrapped PNG:", err);
            setExportError("Não foi possível gerar o card PNG. Tente novamente.");
        } finally {
            setExporting(null);
        }
    };

    const maxGenreCount = stats.topGenres[0]?.count ?? 1;

    return (
        <Modal
            open={open}
            onClose={onClose}
            ariaLabel={`Retrospectiva Wrapped ${stats.periodLabel}`}
            maxWidthClass="max-w-lg"
        >
            <div className="relative flex max-h-[90vh] flex-col overflow-hidden bg-[#090B12] text-white">
                {/* Glows atmosféricos */}
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-indigo-600/30 blur-3xl"
                />
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-amber-500/20 blur-3xl"
                />

                {/* Topo: barras de story + seletor de período */}
                <div className="relative z-10 px-5 pt-4 pb-3">
                    {/* Barras de progresso segmentadas (pr-10 para respeitar o botão fechar do Modal) */}
                    {stats.totalSessions > 0 && (
                        <div className="mb-3.5 flex items-center gap-1.5 pr-10" role="tablist" aria-label="Slides da retrospectiva">
                            {SLIDE_LABELS.map((label, idx) => (
                                <button
                                    key={label}
                                    type="button"
                                    role="tab"
                                    aria-selected={idx === slideIndex}
                                    aria-label={`Slide ${idx + 1}: ${label}`}
                                    onClick={() => goToSlide(idx)}
                                    className="group relative h-2 flex-1 rounded-full py-0.5 focus:outline-none"
                                    title={`${idx + 1}. ${label}`}
                                >
                                    <span
                                        className={cn(
                                            "block h-1 w-full rounded-full transition-all duration-300",
                                            idx < slideIndex
                                                ? "bg-amber-400"
                                                : idx === slideIndex
                                                ? "bg-gradient-to-r from-indigo-400 via-amber-300 to-amber-400"
                                                : "bg-white/15 group-hover:bg-white/30"
                                        )}
                                    />
                                </button>
                            ))}
                        </div>
                    )}

                    {/* Brand + Seletor de Período */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pr-9">
                        <div className="flex items-center gap-2">
                            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-amber-500 text-white shadow-sm">
                                <Sparkles size={14} />
                            </span>
                            <div>
                                <p className="text-xs font-extrabold tracking-tight text-white">
                                    Nossos<span className="text-amber-400">Momentos</span>
                                </p>
                                <p className="text-[10px] font-semibold uppercase tracking-widest text-indigo-300">
                                    Wrapped · {stats.periodLabel}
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
                                        ? "bg-white text-gray-950 shadow-sm"
                                        : "bg-white/10 text-gray-300 hover:bg-white/20 hover:text-white"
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
                                            ? "bg-amber-400 text-gray-950 shadow-sm"
                                            : "bg-white/10 text-gray-300 hover:bg-white/20 hover:text-white"
                                    )}
                                >
                                    {yr}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Palco do Slide */}
                <div className="relative z-10 flex-1 overflow-y-auto px-5 pb-4">
                    {stats.totalSessions === 0 ? (
                        <div className="flex min-h-[360px] flex-col items-center justify-center text-center">
                            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/5 ring-1 ring-white/10">
                                <Film size={26} className="text-indigo-300" />
                            </span>
                            <h3 className="mt-4 text-lg font-bold text-white">
                                Nenhuma sessão em {stats.periodLabel}
                            </h3>
                            <p className="mt-1.5 max-w-xs text-xs text-gray-400">
                                Selecione outro período acima ou registre novos filmes e séries assistidos juntos para gerar sua retrospectiva.
                            </p>
                        </div>
                    ) : (
                        <div className="min-h-[395px] sm:min-h-[420px]">
                            <AnimatePresence mode="wait" custom={direction}>
                                <motion.div
                                    key={`${period}-${slideIndex}`}
                                    custom={direction}
                                    variants={slideVariants}
                                    initial="enter"
                                    animate="center"
                                    exit="exit"
                                    transition={{ duration: 0.24, ease: "easeOut" }}
                                    className="flex min-h-[395px] flex-col justify-between sm:min-h-[420px]"
                                >
                                    {/* SLIDE 0: Abertura & Números */}
                                    {slideIndex === 0 && (
                                        <div className="flex flex-1 flex-col items-center justify-center py-2 text-center">
                                            <div className="flex items-center justify-center -space-x-3">
                                                <div className="rounded-full ring-2 ring-indigo-400/70">
                                                    <Avatar src={user1.avatar} name={user1.name} size="lg" />
                                                </div>
                                                <div className="rounded-full ring-2 ring-amber-400/80">
                                                    <Avatar src={user2.avatar} name={user2.name} size="lg" />
                                                </div>
                                            </div>
                                            <p className="mt-3 text-xs font-semibold uppercase tracking-widest text-indigo-300">
                                                {user1First} &amp; {user2First}
                                            </p>
                                            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-white">
                                                {period === "all"
                                                    ? "Nossa Jornada no Cinema"
                                                    : `Nosso Ano de ${stats.periodLabel}`}
                                            </h2>

                                            {/* Hero count */}
                                            <div className="mt-5 w-full rounded-2xl bg-white/[0.06] px-5 py-4 ring-1 ring-white/10">
                                                <p className="text-5xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-white via-amber-200 to-amber-400">
                                                    {stats.totalSessions}
                                                </p>
                                                <p className="mt-1 text-xs font-semibold text-gray-300">
                                                    {stats.totalSessions === 1
                                                        ? "sessão registrada juntos"
                                                        : "sessões registradas juntos"}
                                                </p>
                                                <p className="mt-0.5 text-[11px] text-gray-400">
                                                    {stats.moviesCount}{" "}
                                                    {stats.moviesCount === 1 ? "filme" : "filmes"}
                                                    {stats.seriesCount > 0 &&
                                                        ` · ${stats.seriesCount} ${
                                                            stats.seriesCount === 1 ? "série" : "séries"
                                                        }`}
                                                </p>
                                            </div>

                                            {/* 3 mini cards */}
                                            <div className="mt-3 grid w-full grid-cols-3 gap-2.5">
                                                <div className="rounded-xl bg-white/[0.05] p-3 ring-1 ring-white/10">
                                                    <Clock size={14} className="mx-auto text-indigo-400" />
                                                    <p className="mt-1.5 text-base font-bold text-white">
                                                        {stats.formattedTime}
                                                    </p>
                                                    <p className="text-[10px] text-gray-400">Tempo juntos</p>
                                                </div>
                                                <div className="rounded-xl bg-white/[0.05] p-3 ring-1 ring-white/10">
                                                    <Star size={14} className="mx-auto fill-amber-400 text-amber-400" />
                                                    <p className="mt-1.5 text-base font-bold text-white">
                                                        {stats.avgCoupleRating.toFixed(1)}
                                                    </p>
                                                    <p className="text-[10px] text-gray-400">Média da dupla</p>
                                                </div>
                                                <div className="rounded-xl bg-white/[0.05] p-3 ring-1 ring-white/10">
                                                    <Calendar size={14} className="mx-auto text-emerald-400" />
                                                    <p className="mt-1.5 truncate text-sm font-bold text-white">
                                                        {stats.busiestMonth ? stats.busiestMonth.label : "—"}
                                                    </p>
                                                    <p className="text-[10px] text-gray-400">
                                                        {stats.busiestMonth
                                                            ? `${stats.busiestMonth.count} no pico`
                                                            : "Mês pico"}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* SLIDE 1: Pódio Top 3 */}
                                    {slideIndex === 1 && (
                                        <div className="flex flex-1 flex-col justify-center py-2">
                                            <div className="text-center">
                                                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-300 ring-1 ring-amber-400/30">
                                                    <Trophy size={12} />
                                                    Pódio da Dupla
                                                </span>
                                                <h2 className="mt-2 text-xl font-extrabold text-white">
                                                    Top {stats.top3.length} de {stats.periodLabel}
                                                </h2>
                                            </div>

                                            <div
                                                className={cn(
                                                    "mt-5 grid gap-3",
                                                    stats.top3.length === 1
                                                        ? "mx-auto w-44 grid-cols-1"
                                                        : stats.top3.length === 2
                                                        ? "mx-auto max-w-xs grid-cols-2"
                                                        : "grid-cols-3"
                                                )}
                                            >
                                                {stats.top3.map(({ entry, combinedRating }, idx) => {
                                                    const isFirst = idx === 0;
                                                    const isTv =
                                                        entry.review.mediaType === "tv" ||
                                                        entry.movie.mediaType === "tv";
                                                    return (
                                                        <div key={entry.review.id} className="flex flex-col">
                                                            <div
                                                                className={cn(
                                                                    "relative aspect-[2/3] w-full overflow-hidden rounded-2xl bg-white/5 shadow-lg ring-2",
                                                                    isFirst
                                                                        ? "ring-amber-400 shadow-amber-500/20"
                                                                        : "ring-white/15"
                                                                )}
                                                            >
                                                                <PosterImage
                                                                    posterPath={entry.movie.poster_path}
                                                                    alt={entry.movie.title}
                                                                    sizes="160px"
                                                                    quality="w342"
                                                                    priority
                                                                    isTv={isTv}
                                                                />
                                                                <span
                                                                    className={cn(
                                                                        "absolute left-2 top-2 rounded-lg px-2 py-0.5 text-xs font-extrabold shadow",
                                                                        isFirst
                                                                            ? "bg-amber-400 text-gray-950"
                                                                            : "bg-gray-950/85 text-white backdrop-blur-sm"
                                                                    )}
                                                                >
                                                                    #{idx + 1}
                                                                </span>
                                                                <span className="absolute bottom-2 right-2 inline-flex items-center gap-0.5 rounded-lg bg-gray-950/85 px-1.5 py-0.5 text-[11px] font-bold text-amber-300 backdrop-blur-sm">
                                                                    <Star size={10} className="fill-amber-400 text-amber-400" />
                                                                    {combinedRating.toFixed(1)}
                                                                </span>
                                                            </div>
                                                            <h3 className="mt-2 line-clamp-2 text-xs font-bold leading-snug text-white">
                                                                {entry.movie.title}
                                                            </h3>
                                                            <p className="mt-0.5 text-[10px] text-gray-400">
                                                                {user1First}: {entry.review.ratingUser1}★ · {user2First}:{" "}
                                                                {entry.review.ratingUser2}★
                                                            </p>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}

                                    {/* SLIDE 2: Sintonia & Debate */}
                                    {slideIndex === 2 && (
                                        <div className="flex flex-1 flex-col justify-center gap-3.5 py-2">
                                            <div className="rounded-2xl bg-white/[0.06] p-4 text-center ring-1 ring-white/10">
                                                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                                                    <HeartHandshake size={14} />
                                                    Sintonia nas Notas
                                                </div>
                                                <p className="mt-1 text-4xl font-black text-amber-400">
                                                    {stats.affinityPercentage}%
                                                </p>
                                                <div className="mt-3 flex items-center justify-center gap-3 text-xs">
                                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 font-semibold text-gray-200">
                                                        {user1First}: {stats.avgUser1.toFixed(1)}★
                                                    </span>
                                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 font-semibold text-gray-200">
                                                        {user2First}: {stats.avgUser2.toFixed(1)}★
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                                {/* Maior Sintonia */}
                                                <div className="rounded-2xl bg-emerald-500/10 p-3.5 ring-1 ring-emerald-400/25">
                                                    <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                                                        <CheckCheck size={13} />
                                                        Maior Sintonia
                                                    </p>
                                                    {stats.bestAgreement ? (
                                                        <div className="mt-2.5 flex items-center gap-3">
                                                            <div className="relative aspect-[2/3] w-12 shrink-0 overflow-hidden rounded-lg bg-white/10">
                                                                <PosterImage
                                                                    posterPath={stats.bestAgreement.entry.movie.poster_path}
                                                                    alt={stats.bestAgreement.entry.movie.title}
                                                                    sizes="48px"
                                                                    quality="w185"
                                                                    compactFallback
                                                                />
                                                            </div>
                                                            <div className="min-w-0">
                                                                <p className="line-clamp-2 text-xs font-bold text-white">
                                                                    {stats.bestAgreement.entry.movie.title}
                                                                </p>
                                                                <p className="mt-1 text-[11px] text-emerald-200">
                                                                    {user1First} {stats.bestAgreement.entry.review.ratingUser1}★ ·{" "}
                                                                    {user2First} {stats.bestAgreement.entry.review.ratingUser2}★
                                                                </p>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <p className="mt-2 text-xs text-gray-400">Sem dados</p>
                                                    )}
                                                </div>

                                                {/* Maior Debate */}
                                                <div className="rounded-2xl bg-amber-500/10 p-3.5 ring-1 ring-amber-400/25">
                                                    <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                                                        <Flame size={13} />
                                                        Maior Debate
                                                    </p>
                                                    {stats.mostDivergent ? (
                                                        <div className="mt-2.5 flex items-center gap-3">
                                                            <div className="relative aspect-[2/3] w-12 shrink-0 overflow-hidden rounded-lg bg-white/10">
                                                                <PosterImage
                                                                    posterPath={stats.mostDivergent.entry.movie.poster_path}
                                                                    alt={stats.mostDivergent.entry.movie.title}
                                                                    sizes="48px"
                                                                    quality="w185"
                                                                    compactFallback
                                                                />
                                                            </div>
                                                            <div className="min-w-0">
                                                                <p className="line-clamp-2 text-xs font-bold text-white">
                                                                    {stats.mostDivergent.entry.movie.title}
                                                                </p>
                                                                <p className="mt-1 text-[11px] text-amber-200">
                                                                    {user1First} {stats.mostDivergent.entry.review.ratingUser1}★ ·{" "}
                                                                    {user2First} {stats.mostDivergent.entry.review.ratingUser2}★
                                                                </p>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <p className="mt-2.5 text-xs text-gray-300">
                                                            Sintonia perfeita — nenhuma divergência nesse período!
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* SLIDE 3: DNA Cinematográfico */}
                                    {slideIndex === 3 && (
                                        <div className="flex flex-1 flex-col justify-center gap-4 py-2">
                                            <div className="text-center">
                                                <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-indigo-300 ring-1 ring-indigo-400/30">
                                                    <Film size={12} />
                                                    DNA Cinematográfico
                                                </span>
                                                <h2 className="mt-2 text-xl font-extrabold text-white">
                                                    O que vocês mais assistiram
                                                </h2>
                                            </div>

                                            <div className="space-y-3 rounded-2xl bg-white/[0.05] p-4 ring-1 ring-white/10">
                                                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                                                    Top Gêneros
                                                </p>
                                                {stats.topGenres.length > 0 ? (
                                                    stats.topGenres.map((g, idx) => {
                                                        const pct = Math.max(
                                                            18,
                                                            Math.round((g.count / maxGenreCount) * 100)
                                                        );
                                                        return (
                                                            <div key={g.genre}>
                                                                <div className="mb-1 flex items-center justify-between text-xs">
                                                                    <span className="font-bold text-white">
                                                                        {idx + 1}. {g.genre}
                                                                    </span>
                                                                    <span className="text-gray-300">
                                                                        {g.count} {g.count === 1 ? "título" : "títulos"} ·{" "}
                                                                        <span className="text-amber-300">
                                                                            ★ {g.avgRating.toFixed(1)}
                                                                        </span>
                                                                    </span>
                                                                </div>
                                                                <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                                                                    <div
                                                                        className={cn(
                                                                            "h-full rounded-full transition-all duration-500",
                                                                            idx === 0
                                                                                ? "bg-gradient-to-r from-indigo-500 to-amber-400"
                                                                                : idx === 1
                                                                                ? "bg-indigo-400"
                                                                                : "bg-indigo-500/70"
                                                                        )}
                                                                        style={{ width: `${pct}%` }}
                                                                    />
                                                                </div>
                                                            </div>
                                                        );
                                                    })
                                                ) : (
                                                    <p className="text-xs text-gray-400">
                                                        Nenhum gênero registrado nesse período.
                                                    </p>
                                                )}
                                            </div>

                                            <div className="grid grid-cols-2 gap-3">
                                                <div className="rounded-2xl bg-white/[0.05] p-3.5 ring-1 ring-white/10">
                                                    <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                                                        Década favorita
                                                    </p>
                                                    <p className="mt-1 text-lg font-extrabold text-white">
                                                        {stats.topDecade ? stats.topDecade.label : "—"}
                                                    </p>
                                                    <p className="text-[11px] text-gray-400">
                                                        {stats.topDecade
                                                            ? `${stats.topDecade.count} ${
                                                                  stats.topDecade.count === 1 ? "título" : "títulos"
                                                              }`
                                                            : "Sem data de estreia"}
                                                    </p>
                                                </div>
                                                <div className="rounded-2xl bg-white/[0.05] p-3.5 ring-1 ring-white/10">
                                                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                                                        Mês mais maratonado
                                                    </p>
                                                    <p className="mt-1 text-lg font-extrabold text-white">
                                                        {stats.busiestMonth ? stats.busiestMonth.label : "—"}
                                                    </p>
                                                    <p className="text-[11px] text-gray-400">
                                                        {stats.busiestMonth
                                                            ? `${stats.busiestMonth.count} ${
                                                                  stats.busiestMonth.count === 1 ? "sessão" : "sessões"
                                                              }`
                                                            : "Sem registros"}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* SLIDE 4: Mestres da Indicação */}
                                    {slideIndex === 4 && (
                                        <div className="flex flex-1 flex-col justify-center gap-3.5 py-2">
                                            <div className="text-center">
                                                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-300 ring-1 ring-amber-400/30">
                                                    <Award size={12} />
                                                    Mestres da Indicação
                                                </span>
                                                <h2 className="mt-2 text-xl font-extrabold text-white">
                                                    As escolhas que mais conquistaram
                                                </h2>
                                            </div>

                                            {[
                                                {
                                                    recommender: user1,
                                                    partnerFirst: user2First,
                                                    rec: stats.bestRecUser1
                                                },
                                                {
                                                    recommender: user2,
                                                    partnerFirst: user1First,
                                                    rec: stats.bestRecUser2
                                                }
                                            ].map(({ recommender, partnerFirst, rec }) => (
                                                <div
                                                    key={recommender.id}
                                                    className="rounded-2xl bg-white/[0.06] p-3.5 ring-1 ring-white/10"
                                                >
                                                    <div className="flex items-center gap-2 text-xs font-semibold text-indigo-300">
                                                        <Avatar
                                                            src={recommender.avatar}
                                                            name={recommender.name}
                                                            size="sm"
                                                            className="h-5 w-5 text-[8px]"
                                                        />
                                                        <UserCheck size={12} />
                                                        Melhor indicação de {recommender.name.split(" ")[0]}
                                                    </div>
                                                    {rec ? (
                                                        <div className="mt-2.5 flex items-center gap-3">
                                                            <div className="relative aspect-[2/3] w-12 shrink-0 overflow-hidden rounded-lg bg-white/10 ring-1 ring-white/15">
                                                                <PosterImage
                                                                    posterPath={rec.entry.movie.poster_path}
                                                                    alt={rec.entry.movie.title}
                                                                    sizes="48px"
                                                                    quality="w185"
                                                                    compactFallback
                                                                />
                                                            </div>
                                                            <div className="min-w-0 flex-1">
                                                                <p className="truncate text-sm font-bold text-white">
                                                                    {rec.entry.movie.title}
                                                                </p>
                                                                <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                                                                    {partnerFirst} deu ★ {rec.partnerRating.toFixed(1)}
                                                                </p>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <p className="mt-2 text-xs text-gray-400">
                                                            Nenhuma indicação nesse período.
                                                        </p>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    {/* SLIDE 5: Card Final & Exportação PNG */}
                                    {slideIndex === 5 && (
                                        <div className="flex flex-1 flex-col justify-center gap-3.5 py-1">
                                            {/* Prévia compacta do Card */}
                                            <div className="rounded-2xl bg-gradient-to-br from-indigo-950/90 via-[#12162A] to-amber-950/50 p-4 ring-1 ring-white/15 shadow-inner">
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-2">
                                                        <div className="flex -space-x-2">
                                                            <Avatar
                                                                src={user1.avatar}
                                                                name={user1.name}
                                                                size="sm"
                                                                className="h-7 w-7 ring-2 ring-[#090B12]"
                                                            />
                                                            <Avatar
                                                                src={user2.avatar}
                                                                name={user2.name}
                                                                size="sm"
                                                                className="h-7 w-7 ring-2 ring-[#090B12]"
                                                            />
                                                        </div>
                                                        <div>
                                                            <p className="text-xs font-bold text-white">
                                                                {user1First} &amp; {user2First}
                                                            </p>
                                                            <p className="text-[10px] font-semibold text-indigo-300">
                                                                WRAPPED {stats.periodLabel.toUpperCase()}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <span className="rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                                                        {stats.affinityPercentage}% sintonia
                                                    </span>
                                                </div>

                                                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                                                    <div className="rounded-xl bg-white/[0.06] py-2">
                                                        <p className="text-sm font-extrabold text-white">
                                                            {stats.totalSessions}
                                                        </p>
                                                        <p className="text-[10px] text-gray-400">Sessões</p>
                                                    </div>
                                                    <div className="rounded-xl bg-white/[0.06] py-2">
                                                        <p className="text-sm font-extrabold text-white">
                                                            {stats.formattedTime}
                                                        </p>
                                                        <p className="text-[10px] text-gray-400">Juntos</p>
                                                    </div>
                                                    <div className="rounded-xl bg-white/[0.06] py-2">
                                                        <p className="text-sm font-extrabold text-amber-300">
                                                            ★ {stats.avgCoupleRating.toFixed(1)}
                                                        </p>
                                                        <p className="text-[10px] text-gray-400">Média</p>
                                                    </div>
                                                </div>

                                                {stats.top3.length > 0 && (
                                                    <div className="mt-3 flex items-center justify-center gap-2">
                                                        {stats.top3.map(({ entry }, idx) => (
                                                            <div
                                                                key={entry.review.id}
                                                                className="relative aspect-[2/3] w-16 overflow-hidden rounded-lg bg-white/10 ring-1 ring-white/20"
                                                            >
                                                                <PosterImage
                                                                    posterPath={entry.movie.poster_path}
                                                                    alt={entry.movie.title}
                                                                    sizes="64px"
                                                                    quality="w185"
                                                                    compactFallback
                                                                />
                                                                <span className="absolute left-1 top-1 rounded bg-gray-950/80 px-1 text-[9px] font-bold text-amber-300">
                                                                    #{idx + 1}
                                                                </span>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>

                                            {/* Botões de Download PNG */}
                                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                                <button
                                                    type="button"
                                                    onClick={() => handleExport("story")}
                                                    disabled={exporting !== null}
                                                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 px-4 py-2.5 text-xs font-bold text-white shadow-md transition-all hover:from-indigo-500 hover:to-indigo-400 disabled:cursor-not-allowed disabled:opacity-60"
                                                >
                                                    {exporting === "story" ? (
                                                        <Loader2 size={14} className="animate-spin" />
                                                    ) : (
                                                        <Smartphone size={14} />
                                                    )}
                                                    Baixar Stories (9:16)
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleExport("square")}
                                                    disabled={exporting !== null}
                                                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-xs font-bold text-white ring-1 ring-white/20 transition-all hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-60"
                                                >
                                                    {exporting === "square" ? (
                                                        <Loader2 size={14} className="animate-spin" />
                                                    ) : (
                                                        <Square size={14} />
                                                    )}
                                                    Baixar Quadrado (1:1)
                                                </button>
                                            </div>

                                            {exportFeedback && (
                                                <p className="flex items-center justify-center gap-1.5 text-center text-xs font-semibold text-emerald-400">
                                                    <Check size={14} />
                                                    {exportFeedback}
                                                </p>
                                            )}
                                            {exportError && (
                                                <p className="text-center text-xs font-medium text-red-400">
                                                    {exportError}
                                                </p>
                                            )}
                                            <p className="flex items-center justify-center gap-1 text-center text-[11px] text-gray-500">
                                                <Download size={11} />
                                                Gera PNG em alta definição (1080px) direto no navegador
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
                    <div className="relative z-10 flex items-center justify-between border-t border-white/10 bg-black/25 px-5 py-3">
                        <button
                            type="button"
                            onClick={goPrev}
                            disabled={slideIndex === 0}
                            className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-gray-300 transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
                        >
                            <ChevronLeft size={15} />
                            Anterior
                        </button>

                        <span className="text-[11px] font-semibold text-gray-400">
                            {SLIDE_LABELS[slideIndex]} · {slideIndex + 1}/{TOTAL_SLIDES}
                        </span>

                        <button
                            type="button"
                            onClick={goNext}
                            className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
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
