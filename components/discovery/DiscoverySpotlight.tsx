"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
    BookmarkCheck,
    BookmarkPlus,
    Check,
    ChevronLeft,
    ChevronRight,
    Clapperboard,
    Clock,
    Film,
    Globe,
    Heart,
    Loader2,
    RefreshCw,
    RotateCcw,
    Sparkles,
    Star,
    Tv,
    Users,
    X
} from "lucide-react";
import type {
    DiscoveryMediaFilter,
    DiscoveryReason,
    DiscoveryResponse,
    DiscoverySuggestion,
    Movie
} from "@/types";
import { useReviews } from "@/components/reviews/ReviewProvider";
import { Avatar } from "@/components/ui/Avatar";
import { CountryFlag } from "@/components/ui/CountryFlag";
import { PosterImage } from "@/components/ui/PosterImage";
import { AddToCollectionPopover } from "@/components/collections/AddToCollectionPopover";
import {
    StreamingBadges,
    TrailerButton,
    TrailerModal,
    useMediaExtras
} from "@/components/ui/TrailerModal";
import { getCountryInfo, getLanguageName } from "@/lib/countries";
import { formatDuration } from "@/lib/runtime";
import { buildAddEntryUrl, getMediaKey } from "@/lib/utils";
import { cn } from "@/lib/cn";

const DISMISSED_STORAGE_KEY = "nossosmomentos:discovery-dismissed";
const MAX_STORED_DISMISSED = 150;

function readDismissedKeys(): string[] {
    if (typeof window === "undefined") return [];
    try {
        const raw = window.localStorage.getItem(DISMISSED_STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed.filter(
            (v): v is string => typeof v === "string" && /^(movie|tv):\d{1,16}$/.test(v)
        );
    } catch {
        return [];
    }
}

function saveDismissedKeys(keys: string[]) {
    if (typeof window === "undefined") return;
    try {
        window.localStorage.setItem(
            DISMISSED_STORAGE_KEY,
            JSON.stringify(keys.slice(-MAX_STORED_DISMISSED))
        );
    } catch {
        // Ignora caso localStorage não esteja disponível
    }
}

function formatBackdropUrl(path: string | null | undefined): string | null {
    if (!path) return null;
    if (path.startsWith("http")) return path;
    return `https://image.tmdb.org/t/p/w1280${path.startsWith("/") ? path : `/${path}`}`;
}

function ReasonRow({ reason }: { reason: DiscoveryReason }) {
    if (reason.kind === "seed_loved" || reason.kind === "multi_seed") {
        const seeds = reason.seeds ?? [];
        return (
            <div className="flex items-center gap-3 rounded-xl bg-white/85 p-2.5 ring-1 ring-indigo-200/60 dark:bg-white/[0.04] dark:ring-indigo-400/20">
                {seeds.length > 0 && (
                    <div className="flex shrink-0 items-center -space-x-2">
                        {seeds.slice(0, 3).map((s) => (
                            <div
                                key={`${s.mediaType}:${s.tmdbId}`}
                                className="relative h-12 w-8 overflow-hidden rounded-md bg-gray-200 shadow-sm ring-2 ring-white dark:bg-gray-800 dark:ring-gray-900"
                                title={s.title}
                            >
                                <PosterImage
                                    posterPath={s.posterPath}
                                    alt={s.title}
                                    sizes="32px"
                                    quality="w185"
                                    isTv={s.mediaType === "tv"}
                                    compactFallback
                                />
                            </div>
                        ))}
                    </div>
                )}
                <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-gray-900 dark:text-white">
                        {reason.title}
                    </p>
                    {reason.detail && (
                        <p className="mt-0.5 text-[11px] text-gray-600 dark:text-gray-300">
                            {reason.detail}
                        </p>
                    )}
                </div>
            </div>
        );
    }

    const renderIcon = () => {
        if (reason.kind === "country" && reason.countryCode) {
            return (
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/90 ring-1 ring-gray-200/80 dark:bg-white/[0.06] dark:ring-white/10">
                    <CountryFlag code={reason.countryCode} size="sm" />
                </span>
            );
        }
        const Icon =
            reason.kind === "director"
                ? Clapperboard
                : reason.kind === "cast"
                ? Users
                : Sparkles;
        return (
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-100/80 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300">
                <Icon size={13} />
            </span>
        );
    };

    return (
        <div className="flex items-start gap-2.5 text-xs">
            {renderIcon()}
            <div className="min-w-0 flex-1 pt-0.5">
                <p className="font-semibold text-gray-900 dark:text-gray-100">{reason.title}</p>
                {reason.detail && (
                    <p className="mt-0.5 text-[11px] text-gray-600 dark:text-gray-400">
                        {reason.detail}
                    </p>
                )}
            </div>
        </div>
    );
}

export function DiscoverySpotlight() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const seedParam = searchParams.get("seed")?.trim() || null;

    const {
        users,
        reviews,
        watchlist,
        addToWatchlist,
        toggleWatchlistVote
    } = useReviews();

    const [mediaFilter, setMediaFilter] = useState<DiscoveryMediaFilter>("all");
    const [batch, setBatch] = useState(0);
    const [dismissedKeys, setDismissedKeys] = useState<string[]>([]);
    const [dismissedHydrated, setDismissedHydrated] = useState(false);

    const [data, setData] = useState<DiscoveryResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [activeIndex, setActiveIndex] = useState(0);
    const [direction, setDirection] = useState(1);
    const [expandedOverview, setExpandedOverview] = useState(false);
    const [trailerOpen, setTrailerOpen] = useState(false);
    const [savingWatchlist, setSavingWatchlist] = useState(false);
    const [votingUserId, setVotingUserId] = useState<string | null>(null);

    const dismissedRef = useRef<string[]>([]);

    useEffect(() => {
        const stored = readDismissedKeys();
        dismissedRef.current = stored;
        setDismissedKeys(stored);
        setDismissedHydrated(true);
    }, []);

    // Mantém lista de chaves na Watchlist para refletir adição e votos/Match ao vivo
    const watchlistByKey = useMemo(() => {
        const map = new Map<string, Movie>();
        for (const item of watchlist) {
            map.set(getMediaKey(item.id, item.mediaType), item);
        }
        return map;
    }, [watchlist]);

    const fetchDiscovery = useCallback(
        async (opts: {
            filter: DiscoveryMediaFilter;
            seed: string | null;
            batchNum: number;
            exclude: string[];
            signal?: AbortSignal;
        }) => {
            setLoading(true);
            setError(null);
            try {
                const params = new URLSearchParams();
                params.set("type", opts.filter);
                if (opts.seed) params.set("seed", opts.seed);
                if (opts.batchNum > 0) params.set("batch", String(opts.batchNum));
                if (opts.exclude.length > 0) {
                    params.set("exclude", opts.exclude.join(","));
                }

                const res = await fetch(`/api/discovery?${params.toString()}`, {
                    signal: opts.signal
                });
                if (!res.ok) {
                    throw new Error("Falha ao carregar sugestões.");
                }
                const payload: DiscoveryResponse = await res.json();
                setData(payload);
                setActiveIndex(0);
                setDirection(1);
                setExpandedOverview(false);
                setTrailerOpen(false);
            } catch (err) {
                if ((err as { name?: string })?.name === "AbortError") return;
                setError("Não conseguimos consultar o TMDB agora. Tente novamente em instantes.");
            } finally {
                if (!opts.signal?.aborted) {
                    setLoading(false);
                }
            }
        },
        []
    );

    useEffect(() => {
        if (!dismissedHydrated) return;
        const controller = new AbortController();
        fetchDiscovery({
            filter: mediaFilter,
            seed: seedParam,
            batchNum: batch,
            exclude: dismissedRef.current,
            signal: controller.signal
        });
        return () => controller.abort();
    }, [dismissedHydrated, mediaFilter, seedParam, batch, fetchDiscovery]);

    // Sugestões visíveis (remove imediatamente as dispensadas nesta sessão sem precisar refazer fetch)
    const visibleSuggestions = useMemo<DiscoverySuggestion[]>(() => {
        if (!data?.suggestions) return [];
        const dismissedSet = new Set(dismissedKeys);
        return data.suggestions.filter(
            (s) => !dismissedSet.has(getMediaKey(s.movie.id, s.mediaType))
        );
    }, [data, dismissedKeys]);

    const safeIndex =
        visibleSuggestions.length > 0
            ? Math.min(activeIndex, visibleSuggestions.length - 1)
            : 0;
    const current = visibleSuggestions[safeIndex] ?? null;

    // Reset de estados locais ao trocar de sugestão
    useEffect(() => {
        setExpandedOverview(false);
        setTrailerOpen(false);
    }, [current?.movie.id, current?.mediaType]);

    // Streamings BR e Trailer sob demanda (com cache + dedupe do useMediaExtras)
    const {
        providers,
        trailer,
        loading: loadingExtras
    } = useMediaExtras(
        current?.movie.id,
        current?.mediaType ?? "movie",
        Boolean(current)
    );

    const goToIndex = useCallback(
        (nextIdx: number) => {
            if (visibleSuggestions.length <= 1) return;
            const total = visibleSuggestions.length;
            const wrapped = ((nextIdx % total) + total) % total;
            setDirection(nextIdx >= safeIndex ? 1 : -1);
            setActiveIndex(wrapped);
        },
        [visibleSuggestions.length, safeIndex]
    );

    // Atalhos de teclado ← / → para navegar entre as sugestões
    useEffect(() => {
        if (visibleSuggestions.length <= 1) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.metaKey || e.ctrlKey || e.altKey) return;
            const active = document.activeElement as HTMLElement | null;
            if (
                active &&
                (active.tagName === "INPUT" ||
                    active.tagName === "TEXTAREA" ||
                    active.tagName === "SELECT" ||
                    active.isContentEditable)
            ) {
                return;
            }
            if (document.querySelector('[role="dialog"]')) return;

            if (e.key === "ArrowRight") {
                e.preventDefault();
                goToIndex(safeIndex + 1);
            } else if (e.key === "ArrowLeft") {
                e.preventDefault();
                goToIndex(safeIndex - 1);
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [visibleSuggestions.length, safeIndex, goToIndex]);

    const handleNewBatch = () => {
        setBatch((prev) => prev + 1);
    };

    const handleResetDismissed = () => {
        dismissedRef.current = [];
        setDismissedKeys([]);
        saveDismissedKeys([]);
        fetchDiscovery({
            filter: mediaFilter,
            seed: seedParam,
            batchNum: 0,
            exclude: []
        });
        setBatch(0);
    };

    const handleDismissCurrent = () => {
        if (!current) return;
        const key = getMediaKey(current.movie.id, current.mediaType);
        const nextDismissed = Array.from(new Set([...dismissedKeys, key]));
        dismissedRef.current = nextDismissed;
        setDismissedKeys(nextDismissed);
        saveDismissedKeys(nextDismissed);
        setDirection(1);

        // Se era a última visível do lote, busca automaticamente um novo lote
        if (visibleSuggestions.length <= 1) {
            setBatch((prev) => prev + 1);
        }
    };

    const currentKey = current ? getMediaKey(current.movie.id, current.mediaType) : null;
    const watchlistItem = currentKey ? watchlistByKey.get(currentKey) ?? null : null;
    const isInWatchlist = Boolean(watchlistItem);
    const votedByIds = watchlistItem?.votedByIds ?? [];
    const isMatch =
        isInWatchlist &&
        users.length === 2 &&
        users.every((u) => votedByIds.includes(u.id));

    const handleAddToWatchlist = async () => {
        if (!current || isInWatchlist || savingWatchlist) return;
        setSavingWatchlist(true);
        try {
            await addToWatchlist(
                {
                    ...current.movie,
                    mediaType: current.mediaType,
                    watchProviders: providers.length > 0 ? providers : undefined
                },
                users[0]?.id
            );
        } finally {
            setSavingWatchlist(false);
        }
    };

    const handleUserWantToWatch = async (userId: string) => {
        if (!current || savingWatchlist || votingUserId) return;
        setVotingUserId(userId);
        try {
            if (!isInWatchlist) {
                await addToWatchlist(
                    {
                        ...current.movie,
                        mediaType: current.mediaType,
                        watchProviders: providers.length > 0 ? providers : undefined
                    },
                    userId,
                    [userId]
                );
            } else {
                await toggleWatchlistVote(current.movie.id, current.mediaType, userId);
            }
        } finally {
            setVotingUserId(null);
        }
    };

    const user1 = users[0];
    const user2 = users[1];

    const backdropUrl = formatBackdropUrl(current?.movie.backdrop_path);
    const releaseYear = current?.movie.release_date?.slice(0, 4) || null;
    const isTv = current?.mediaType === "tv";
    const durationText = current
        ? isTv
            ? current.movie.numberOfSeasons
                ? `${current.movie.numberOfSeasons} ${
                      current.movie.numberOfSeasons === 1 ? "temporada" : "temporadas"
                  }`
                : "Série"
            : current.movie.runtime && current.movie.runtime > 0
            ? formatDuration(current.movie.runtime)
            : null
        : null;

    const overviewText = current?.movie.overview?.trim() || "";
    const isLongOverview = overviewText.length > 340;
    const displayedOverview =
        isLongOverview && !expandedOverview
            ? `${overviewText.slice(0, 340).trimEnd()}...`
            : overviewText;

    const directors = current?.movie.directors ?? [];
    const cast = current?.movie.cast ?? [];
    const originCountries = current?.movie.originCountries ?? [];
    const originalLanguage = current?.movie.originalLanguage ?? null;
    const hasTechInfo =
        directors.length > 0 ||
        cast.length > 0 ||
        originCountries.length > 0 ||
        Boolean(originalLanguage);

    return (
        <div className="space-y-6">
            {/* Cabeçalho */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="flex items-center gap-3 text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
                            <Sparkles size={20} />
                        </span>
                        Descobrir
                    </h1>
                    <p className="mt-1.5 text-sm text-gray-500 dark:text-gray-400">
                        {data?.activeSeed
                            ? `Sugestões inspiradas em "${data.activeSeed.title}"`
                            : "Uma sugestão por vez, escolhida a partir dos favoritos e do gosto de vocês dois."}
                    </p>
                </div>

                {/* Controles discretos */}
                <div className="flex flex-wrap items-center gap-2">
                    {!seedParam && (
                        <div
                            role="group"
                            aria-label="Filtrar tipo de mídia"
                            className="inline-flex rounded-xl bg-gray-100 p-1 dark:bg-gray-800/70"
                        >
                            {(
                                [
                                    { id: "all", label: "Tudo", icon: null },
                                    { id: "movie", label: "Filmes", icon: Film },
                                    { id: "tv", label: "Séries", icon: Tv }
                                ] as const
                            ).map((opt) => {
                                const Icon = opt.icon;
                                const active = mediaFilter === opt.id;
                                return (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => {
                                            setMediaFilter(opt.id);
                                            setBatch(0);
                                        }}
                                        className={cn(
                                            "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all",
                                            active
                                                ? "bg-white text-indigo-600 shadow-sm dark:bg-card-dark dark:text-indigo-400"
                                                : "text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
                                        )}
                                    >
                                        {Icon && <Icon size={13} />}
                                        {opt.label}
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    <button
                        type="button"
                        onClick={handleNewBatch}
                        disabled={loading}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 shadow-sm ring-1 ring-gray-200 transition-colors hover:bg-gray-50 hover:text-indigo-600 disabled:opacity-50 dark:bg-card-dark dark:text-gray-200 dark:ring-gray-800 dark:hover:bg-gray-800 dark:hover:text-indigo-300"
                    >
                        <RefreshCw size={14} className={cn(loading && "animate-spin")} />
                        Novas sugestões
                    </button>
                </div>
            </div>

            {/* Banner contextual quando veio de "Descobrir parecidos" em um favorito */}
            {seedParam && data?.activeSeed && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-indigo-50/80 px-4 py-3 ring-1 ring-indigo-200/70 dark:bg-indigo-500/10 dark:ring-indigo-500/25">
                    <div className="flex items-center gap-3">
                        <div className="relative h-11 w-8 shrink-0 overflow-hidden rounded-md bg-gray-200 shadow-sm dark:bg-gray-800">
                            <PosterImage
                                posterPath={data.activeSeed.posterPath}
                                alt={data.activeSeed.title}
                                sizes="32px"
                                quality="w185"
                                isTv={data.activeSeed.mediaType === "tv"}
                                compactFallback
                            />
                        </div>
                        <div className="min-w-0">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
                                Explorando parecidos com
                            </p>
                            <p className="truncate text-sm font-bold text-gray-900 dark:text-white">
                                {data.activeSeed.title}{" "}
                                <span className="font-medium text-gray-500 dark:text-gray-400">
                                    ({data.activeSeed.avgRating.toFixed(1)}★)
                                </span>
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => {
                            setBatch(0);
                            router.push("/descobrir");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 shadow-sm ring-1 ring-gray-200 transition-colors hover:bg-gray-50 dark:bg-card-dark dark:text-gray-200 dark:ring-gray-700 dark:hover:bg-gray-800"
                    >
                        <X size={13} />
                        Voltar à descoberta geral
                    </button>
                </div>
            )}

            {/* Estado de Carregamento (Skeleton editorial) */}
            {loading ? (
                <div className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-gray-200 dark:bg-card-dark dark:ring-gray-800">
                    <div className="h-44 animate-pulse bg-gradient-to-r from-gray-200 via-gray-100 to-gray-200 dark:from-gray-800 dark:via-gray-800/60 dark:to-gray-800" />
                    <div className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-[210px_1fr] lg:p-8">
                        <div className="mx-auto w-44 lg:mx-0 lg:-mt-24 lg:w-full">
                            <div className="aspect-[2/3] animate-pulse rounded-2xl bg-gray-200 dark:bg-gray-800" />
                        </div>
                        <div className="space-y-4">
                            <div className="h-8 w-2/3 animate-pulse rounded-lg bg-gray-200 dark:bg-gray-800" />
                            <div className="flex gap-2">
                                <div className="h-6 w-20 animate-pulse rounded-full bg-gray-100 dark:bg-gray-800" />
                                <div className="h-6 w-24 animate-pulse rounded-full bg-gray-100 dark:bg-gray-800" />
                            </div>
                            <div className="space-y-2">
                                <div className="h-4 w-full animate-pulse rounded bg-gray-100 dark:bg-gray-800" />
                                <div className="h-4 w-5/6 animate-pulse rounded bg-gray-100 dark:bg-gray-800" />
                            </div>
                            <div className="h-32 w-full animate-pulse rounded-2xl bg-indigo-50/70 dark:bg-indigo-500/10" />
                        </div>
                    </div>
                </div>
            ) : error ? (
                <div className="flex flex-col items-center justify-center rounded-3xl bg-white px-6 py-16 text-center shadow-sm ring-1 ring-gray-200 dark:bg-card-dark dark:ring-gray-800">
                    <Sparkles size={36} className="text-gray-300 dark:text-gray-600" />
                    <p className="mt-4 max-w-md text-sm font-medium text-gray-700 dark:text-gray-300">
                        {error}
                    </p>
                    <button
                        type="button"
                        onClick={() =>
                            fetchDiscovery({
                                filter: mediaFilter,
                                seed: seedParam,
                                batchNum: batch,
                                exclude: dismissedRef.current
                            })
                        }
                        className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-500"
                    >
                        <RefreshCw size={13} />
                        Tentar novamente
                    </button>
                </div>
            ) : !current ? (
                <div className="flex flex-col items-center justify-center rounded-3xl bg-white px-6 py-16 text-center shadow-sm ring-1 ring-gray-200 dark:bg-card-dark dark:ring-gray-800">
                    <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-500 dark:bg-indigo-500/15 dark:text-indigo-300">
                        <Sparkles size={26} />
                    </span>
                    <h2 className="mt-4 text-base font-bold text-gray-900 dark:text-white">
                        {reviews.length === 0
                            ? "Ainda não temos favoritos para inspirar a Descoberta"
                            : "Nenhuma sugestão nova com os filtros atuais"}
                    </h2>
                    <p className="mt-1.5 max-w-md text-sm text-gray-500 dark:text-gray-400">
                        {reviews.length === 0
                            ? "Registrem e avaliem alguns filmes ou séries com 4★+ no Histórico para receber sugestões feitas sob medida para vocês dois."
                            : dismissedKeys.length > 0
                            ? "Vocês já viram ou dispensaram as sugestões deste lote. Tente gerar novas sugestões ou rever as dispensadas."
                            : "Experimente trocar o filtro (Tudo / Filmes / Séries) ou registrar mais favoritos com nota 4★+."}
                    </p>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                        {reviews.length === 0 ? (
                            <Link
                                href="/adicionar"
                                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-500"
                            >
                                Adicionar primeiro registro
                            </Link>
                        ) : (
                            <>
                                <button
                                    type="button"
                                    onClick={handleNewBatch}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-500"
                                >
                                    <RefreshCw size={13} />
                                    Gerar outro lote
                                </button>
                                {dismissedKeys.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={handleResetDismissed}
                                        className="inline-flex items-center gap-1.5 rounded-xl bg-gray-100 px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
                                    >
                                        <RotateCcw size={13} />
                                        Rever {dismissedKeys.length}{" "}
                                        {dismissedKeys.length === 1 ? "dispensado" : "dispensados"}
                                    </button>
                                )}
                            </>
                        )}
                    </div>
                </div>
            ) : (
                <>
                    {/* Cartão Intimista em Destaque (1 obra por vez) */}
                    <AnimatePresence mode="wait" initial={false}>
                        <motion.article
                            key={`${current.mediaType}:${current.movie.id}`}
                            initial={{ opacity: 0, x: direction >= 0 ? 18 : -18 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: direction >= 0 ? -18 : 18 }}
                            transition={{ duration: 0.22, ease: "easeOut" }}
                            className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-gray-200/90 dark:bg-card-dark dark:ring-white/10"
                        >
                            {/* Banner Cinematográfico Superior */}
                            <div className="relative h-40 overflow-hidden bg-gradient-to-br from-indigo-950 via-slate-900 to-gray-950 sm:h-52">
                                {backdropUrl && (
                                    <Image
                                        src={backdropUrl}
                                        alt=""
                                        aria-hidden="true"
                                        fill
                                        priority
                                        sizes="(max-width: 1024px) 100vw, 1100px"
                                        className="object-cover object-center opacity-55"
                                    />
                                )}
                                <div className="absolute inset-0 bg-gradient-to-t from-gray-950 via-gray-950/55 to-gray-950/20" />

                                {/* Metadados rápidos no canto superior */}
                                <div className="relative z-10 flex h-full flex-col justify-between p-4 sm:p-6">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-md ring-1 ring-white/20">
                                                {isTv ? <Tv size={12} /> : <Film size={12} />}
                                                {isTv ? "Série" : "Filme"}
                                            </span>
                                            {releaseYear && (
                                                <span className="rounded-full bg-black/35 px-2.5 py-1 text-[11px] font-medium text-white/90 backdrop-blur-md">
                                                    {releaseYear}
                                                </span>
                                            )}
                                            {durationText && (
                                                <span className="inline-flex items-center gap-1 rounded-full bg-black/35 px-2.5 py-1 text-[11px] font-medium text-white/90 backdrop-blur-md">
                                                    <Clock size={11} />
                                                    {durationText}
                                                </span>
                                            )}
                                        </div>

                                        <span className="rounded-full bg-black/40 px-3 py-1 text-xs font-semibold tabular-nums text-white/95 backdrop-blur-md ring-1 ring-white/15">
                                            {safeIndex + 1} de {visibleSuggestions.length}
                                        </span>
                                    </div>

                                    {/* Título visível no desktop sobre o gradiente inferior, alinhado à coluna direita */}
                                    <div className="hidden lg:block lg:pl-[234px]">
                                        <h2 className="font-serif text-3xl font-bold leading-tight tracking-tight text-white drop-shadow-sm">
                                            {current.movie.title}
                                        </h2>
                                    </div>
                                </div>
                            </div>

                            {/* Corpo Principal */}
                            <div className="p-5 sm:p-7">
                                <div className="grid grid-cols-1 gap-6 lg:grid-cols-[210px_1fr] lg:gap-8">
                                    {/* Coluna Esquerda: Pôster + Trailer + Streamings */}
                                    <div className="flex flex-col gap-4 sm:flex-row lg:flex-col">
                                        <div className="relative mx-auto -mt-20 aspect-[2/3] w-40 shrink-0 overflow-hidden rounded-2xl bg-gray-200 shadow-xl ring-4 ring-white sm:mx-0 sm:-mt-24 sm:w-44 lg:-mt-32 lg:w-full dark:bg-gray-800 dark:ring-card-dark">
                                            <PosterImage
                                                posterPath={current.movie.poster_path}
                                                alt={current.movie.title}
                                                sizes="(max-width: 1024px) 176px, 210px"
                                                quality="w500"
                                                priority
                                                isTv={isTv}
                                            />
                                        </div>

                                        <div className="flex flex-1 flex-col gap-3 sm:pt-1 lg:pt-0">
                                            {/* Título no mobile / tablet */}
                                            <div className="lg:hidden">
                                                <p className="font-serif text-2xl font-bold leading-tight tracking-tight text-gray-900 dark:text-white">
                                                    {current.movie.title}
                                                </p>
                                            </div>

                                            {/* Botão de Trailer */}
                                            <div>
                                                <TrailerButton
                                                    trailer={trailer}
                                                    loading={loadingExtras}
                                                    onClick={() => setTrailerOpen(true)}
                                                    className="w-full justify-center py-2"
                                                />
                                            </div>

                                            {/* Onde Assistir no Brasil */}
                                            <div className="rounded-2xl bg-gray-50/90 p-3 ring-1 ring-gray-200/70 dark:bg-white/[0.03] dark:ring-white/10">
                                                <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                                                    Onde assistir (BR)
                                                </p>
                                                <StreamingBadges
                                                    providers={providers}
                                                    loading={loadingExtras}
                                                    maxVisible={4}
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {/* Coluna Direita: Gêneros, Sinopse, Ficha Técnica e "Por que essa recomendação" */}
                                    <div className="min-w-0 space-y-5">
                                        {/* Gêneros */}
                                        {current.movie.genres && current.movie.genres.length > 0 && (
                                            <div className="flex flex-wrap gap-1.5">
                                                {current.movie.genres.slice(0, 5).map((genre) => (
                                                    <span
                                                        key={genre}
                                                        className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-700 dark:bg-gray-800 dark:text-gray-300"
                                                    >
                                                        {genre}
                                                    </span>
                                                ))}
                                            </div>
                                        )}

                                        {/* Sinopse */}
                                        {overviewText ? (
                                            <div>
                                                <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
                                                    {displayedOverview}
                                                </p>
                                                {isLongOverview && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setExpandedOverview((v) => !v)}
                                                        className="mt-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                                                    >
                                                        {expandedOverview ? "Mostrar menos" : "Ler sinopse completa"}
                                                    </button>
                                                )}
                                            </div>
                                        ) : (
                                            <p className="text-sm italic text-gray-400 dark:text-gray-500">
                                                Sinopse em português ainda não disponível no TMDB.
                                            </p>
                                        )}

                                        {/* Ficha Técnica (Fase A) */}
                                        {hasTechInfo && (
                                            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-gray-50/80 px-4 py-3 text-xs text-gray-600 ring-1 ring-gray-200/70 dark:bg-white/[0.03] dark:text-gray-300 dark:ring-white/10">
                                                {directors.length > 0 && (
                                                    <span className="inline-flex items-center gap-1.5">
                                                        <Clapperboard
                                                            size={13}
                                                            className="shrink-0 text-indigo-500 dark:text-indigo-400"
                                                        />
                                                        <span className="text-gray-400 dark:text-gray-500">
                                                            {isTv ? "Criação:" : "Direção:"}
                                                        </span>
                                                        <strong className="font-semibold text-gray-900 dark:text-white">
                                                            {directors.join(", ")}
                                                        </strong>
                                                    </span>
                                                )}

                                                {originCountries.length > 0 && (
                                                    <span className="inline-flex flex-wrap items-center gap-1.5">
                                                        {originCountries.slice(0, 3).map((code) => {
                                                            const info = getCountryInfo(code);
                                                            return (
                                                                <span
                                                                    key={code}
                                                                    className="inline-flex items-center gap-1.5"
                                                                >
                                                                    <CountryFlag code={code} size="sm" />
                                                                    <span className="font-medium text-gray-800 dark:text-gray-200">
                                                                        {info.name}
                                                                    </span>
                                                                </span>
                                                            );
                                                        })}
                                                    </span>
                                                )}

                                                {originalLanguage && (
                                                    <span className="inline-flex items-center gap-1 text-gray-500 dark:text-gray-400">
                                                        <Globe size={12} />
                                                        {getLanguageName(originalLanguage)}
                                                    </span>
                                                )}

                                                {cast.length > 0 && (
                                                    <p className="w-full text-[11px] leading-relaxed text-gray-500 dark:text-gray-400">
                                                        <span className="font-semibold text-gray-600 dark:text-gray-300">
                                                            Elenco:
                                                        </span>{" "}
                                                        {cast.slice(0, 5).join(", ")}
                                                    </p>
                                                )}
                                            </div>
                                        )}

                                        {/* Bloco "Por que essa recomendação" */}
                                        <div className="rounded-2xl bg-gradient-to-br from-indigo-50/85 via-white to-amber-50/50 p-4 ring-1 ring-indigo-200/70 dark:from-indigo-500/[0.11] dark:via-white/[0.02] dark:to-amber-500/[0.06] dark:ring-indigo-400/20">
                                            <div className="mb-3 flex items-center justify-between gap-2">
                                                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                                                    <Sparkles size={13} />
                                                    Por que essa recomendação
                                                </h3>
                                            </div>

                                            <div className="space-y-2.5">
                                                {current.reasons.map((reason, idx) => (
                                                    <ReasonRow
                                                        key={`${reason.kind}-${idx}`}
                                                        reason={reason}
                                                    />
                                                ))}
                                            </div>

                                            {/* Previsão estimada de nota por pessoa */}
                                            {current.prediction && user1 && user2 && (
                                                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-indigo-200/60 pt-3 dark:border-white/10">
                                                    <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                                                        Previsão estimada pelo histórico
                                                    </span>
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-gray-800 shadow-sm ring-1 ring-gray-200/80 dark:bg-gray-900/80 dark:text-gray-100 dark:ring-white/10">
                                                            <Avatar
                                                                src={user1.avatar}
                                                                name={user1.name}
                                                                size="xs"
                                                            />
                                                            {user1.name.split(" ")[0]}
                                                            <span className="inline-flex items-center gap-0.5 tabular-nums text-amber-600 dark:text-amber-300">
                                                                ~{current.prediction.user1.toFixed(1)}
                                                                <Star
                                                                    size={10}
                                                                    className="fill-current"
                                                                />
                                                            </span>
                                                        </span>
                                                        <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-gray-800 shadow-sm ring-1 ring-gray-200/80 dark:bg-gray-900/80 dark:text-gray-100 dark:ring-white/10">
                                                            <Avatar
                                                                src={user2.avatar}
                                                                name={user2.name}
                                                                size="xs"
                                                            />
                                                            {user2.name.split(" ")[0]}
                                                            <span className="inline-flex items-center gap-0.5 tabular-nums text-amber-600 dark:text-amber-300">
                                                                ~{current.prediction.user2.toFixed(1)}
                                                                <Star
                                                                    size={10}
                                                                    className="fill-current"
                                                                />
                                                            </span>
                                                        </span>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Barra de Ações — Lista de Interesse como protagonista */}
                                <div className="mt-6 flex flex-col gap-3 border-t border-gray-100 pt-5 lg:flex-row lg:items-center lg:justify-between dark:border-gray-800">
                                    {/* Ações principais: Adicionar à Lista de Interesse + Votos Quero ver (Match) */}
                                    <div className="flex flex-wrap items-center gap-2">
                                        {isInWatchlist ? (
                                            <Link
                                                href="/lista-de-interesse"
                                                className="inline-flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700 ring-1 ring-emerald-200 transition-colors hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30 dark:hover:bg-emerald-500/25"
                                            >
                                                <BookmarkCheck size={16} />
                                                Na Lista de Interesse
                                            </Link>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={handleAddToWatchlist}
                                                disabled={savingWatchlist}
                                                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/25 transition-colors hover:bg-indigo-500 disabled:opacity-60"
                                            >
                                                {savingWatchlist ? (
                                                    <Loader2 size={16} className="animate-spin" />
                                                ) : (
                                                    <BookmarkPlus size={16} />
                                                )}
                                                Adicionar à Lista de Interesse
                                            </button>
                                        )}

                                        {/* Botões "Quero ver" por pessoa (criam/atualizam Match direto na Lista) */}
                                        {users.length === 2 && (
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                {users.map((u) => {
                                                    const hasVoted = votedByIds.includes(u.id);
                                                    const isBusy = votingUserId === u.id;
                                                    return (
                                                        <button
                                                            key={u.id}
                                                            type="button"
                                                            onClick={() => handleUserWantToWatch(u.id)}
                                                            disabled={Boolean(votingUserId) || savingWatchlist}
                                                            title={
                                                                hasVoted
                                                                    ? `Remover voto de ${u.name}`
                                                                    : `Salvar na Lista com voto "Quero ver" de ${u.name}`
                                                            }
                                                            className={cn(
                                                                "inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all disabled:opacity-60",
                                                                hasVoted
                                                                    ? "bg-rose-500 text-white shadow-sm shadow-rose-500/25 hover:bg-rose-600"
                                                                    : "bg-gray-100 text-gray-700 hover:bg-rose-50 hover:text-rose-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                                                            )}
                                                        >
                                                            {isBusy ? (
                                                                <Loader2 size={13} className="animate-spin" />
                                                            ) : (
                                                                <Avatar
                                                                    src={u.avatar}
                                                                    name={u.name}
                                                                    size="xs"
                                                                />
                                                            )}
                                                            <Heart
                                                                size={12}
                                                                className={cn(hasVoted && "fill-current")}
                                                            />
                                                            {u.name.split(" ")[0]}
                                                        </button>
                                                    );
                                                })}

                                                {isMatch && (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-1 text-xs font-bold text-rose-600 ring-1 ring-rose-300/60 dark:bg-rose-500/20 dark:text-rose-300 dark:ring-rose-400/30">
                                                        <Heart size={11} className="fill-current" />
                                                        Match!
                                                    </span>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    {/* Ações secundárias: Coleção, Já vimos e Agora não */}
                                    <div className="flex flex-wrap items-center gap-2">
                                        <AddToCollectionPopover
                                            item={{
                                                tmdbId: current.movie.id,
                                                mediaType: current.mediaType,
                                                title: current.movie.title,
                                                posterPath: current.movie.poster_path,
                                                releaseDate: current.movie.release_date || null,
                                                genres: current.movie.genres,
                                                runtime: current.movie.runtime ?? null
                                            }}
                                            preferPlacement="top"
                                            align="right"
                                        />

                                        <Link
                                            href={buildAddEntryUrl({
                                                tmdbId: current.movie.id,
                                                mediaType: current.mediaType
                                            })}
                                            className="inline-flex items-center gap-1.5 rounded-xl bg-gray-100 px-3 py-2 text-xs font-semibold text-gray-700 transition-colors hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
                                        >
                                            <Check size={14} />
                                            Já vimos
                                        </Link>

                                        <button
                                            type="button"
                                            onClick={handleDismissCurrent}
                                            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-gray-200"
                                            title="Dispensar esta sugestão e ver a próxima"
                                        >
                                            <X size={14} />
                                            Agora não
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </motion.article>
                    </AnimatePresence>

                    {/* Navegação do lote (1..5) + link para rever dispensados */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <button
                            type="button"
                            onClick={() => goToIndex(safeIndex - 1)}
                            disabled={visibleSuggestions.length <= 1}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 shadow-sm ring-1 ring-gray-200 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-card-dark dark:text-gray-200 dark:ring-gray-800 dark:hover:bg-gray-800"
                        >
                            <ChevronLeft size={15} />
                            Anterior
                        </button>

                        <div className="flex items-center gap-2">
                            {visibleSuggestions.map((s, idx) => {
                                const active = idx === safeIndex;
                                return (
                                    <button
                                        key={`${s.mediaType}:${s.movie.id}`}
                                        type="button"
                                        onClick={() => goToIndex(idx)}
                                        aria-label={`Ver sugestão ${idx + 1}: ${s.movie.title}`}
                                        title={s.movie.title}
                                        className={cn(
                                            "h-2.5 rounded-full transition-all",
                                            active
                                                ? "w-7 bg-indigo-600 dark:bg-indigo-400"
                                                : "w-2.5 bg-gray-300 hover:bg-gray-400 dark:bg-gray-700 dark:hover:bg-gray-500"
                                        )}
                                    />
                                );
                            })}
                        </div>

                        <div className="flex items-center gap-2">
                            {dismissedKeys.length > 0 && (
                                <button
                                    type="button"
                                    onClick={handleResetDismissed}
                                    className="hidden items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-medium text-gray-400 transition-colors hover:text-gray-700 sm:inline-flex dark:text-gray-500 dark:hover:text-gray-300"
                                    title="Voltar a incluir sugestões dispensadas"
                                >
                                    <RotateCcw size={12} />
                                    Rever dispensados ({dismissedKeys.length})
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => goToIndex(safeIndex + 1)}
                                disabled={visibleSuggestions.length <= 1}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 shadow-sm ring-1 ring-gray-200 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-card-dark dark:text-gray-200 dark:ring-gray-800 dark:hover:bg-gray-800"
                            >
                                Próxima
                                <ChevronRight size={15} />
                            </button>
                        </div>
                    </div>

                    {/* Modal do Trailer embutido */}
                    <TrailerModal
                        open={trailerOpen}
                        onClose={() => setTrailerOpen(false)}
                        trailer={trailer}
                        title={current.movie.title}
                    />
                </>
            )}
        </div>
    );
}
