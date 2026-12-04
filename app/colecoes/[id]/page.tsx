"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { notFound, useParams, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
    ArrowLeft,
    ArrowUpDown,
    BookmarkPlus,
    Calendar,
    Check,
    CheckCircle2,
    Dices,
    Film,
    GripVertical,
    Loader2,
    Pencil,
    Plus,
    PlusCircle,
    Search,
    Star,
    Trash2,
    Tv,
    X
} from "lucide-react";
import type { MediaType, Movie } from "@/types";
import { useReviews } from "@/components/reviews/ReviewProvider";
import { PosterImage } from "@/components/ui/PosterImage";
import { getCollectionTheme } from "@/components/collections/collection-theme";
import { useLazyMount } from "@/lib/use-lazy-mount";
import {
    getCollectionRouletteCandidates,
    sortCollectionItemsByReleaseYear
} from "@/lib/runtime";
import { buildHistoryEntries, getMediaKey, normalizeSearchText } from "@/lib/utils";
import { cn } from "@/lib/cn";

const ReviewDetailModal = dynamic(
    () => import("@/components/history/ReviewDetailModal").then((m) => m.ReviewDetailModal),
    { ssr: false }
);

const CreateCollectionModal = dynamic(
    () =>
        import("@/components/collections/CreateCollectionModal").then(
            (m) => m.CreateCollectionModal
        ),
    { ssr: false }
);

const RouletteModal = dynamic(
    () => import("@/components/watchlist/RouletteModal").then((m) => m.RouletteModal),
    { ssr: false }
);

export default function CollectionDetailPage() {
    const params = useParams<{ id: string }>();
    const router = useRouter();
    const {
        users,
        movies,
        reviews,
        watchlist,
        collections,
        updateEntry,
        deleteEntry,
        addToWatchlist,
        createCollection,
        updateCollection,
        deleteCollection,
        addCollectionItem,
        removeCollectionItem,
        reorderCollectionItems
    } = useReviews();

    const collection = useMemo(
        () => collections.find((c) => c.id === params.id) ?? null,
        [collections, params.id]
    );

    const [statusFilter, setStatusFilter] = useState<"all" | "watched" | "unwatched">("all");
    const [addTab, setAddTab] = useState<"tmdb" | "library">("tmdb");
    const [tmdbQuery, setTmdbQuery] = useState("");
    const [tmdbMediaType, setTmdbMediaType] = useState<MediaType>("movie");
    const [tmdbResults, setTmdbResults] = useState<Movie[]>([]);
    const [searchingTmdb, setSearchingTmdb] = useState(false);
    const [libraryQuery, setLibraryQuery] = useState("");
    const [addingKey, setAddingKey] = useState<string | null>(null);
    const [editOpen, setEditOpen] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [deleted, setDeleted] = useState(false);
    const [selectedReviewId, setSelectedReviewId] = useState<string | null>(null);
    const [reorderMode, setReorderMode] = useState(false);
    const [reordering, setReordering] = useState(false);
    const [draftOrderIds, setDraftOrderIds] = useState<string[] | null>(null);
    const [draggingId, setDraggingId] = useState<string | null>(null);
    const [rouletteOpen, setRouletteOpen] = useState(false);
    const mountEditModal = useLazyMount(editOpen);
    const mountDetailModal = useLazyMount(Boolean(selectedReviewId));
    const mountRouletteModal = useLazyMount(rouletteOpen);
    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const draftOrderRef = useRef<string[] | null>(null);
    const lastSwapTimeRef = useRef<number>(0);

    const historyEntries = useMemo(
        () => buildHistoryEntries(reviews, movies, users),
        [reviews, movies, users]
    );

    const reviewByMediaKey = useMemo(() => {
        const map = new Map<string, (typeof historyEntries)[number]>();
        for (const entry of historyEntries) {
            const key = getMediaKey(entry.movie.id, entry.review.mediaType || entry.movie.mediaType);
            if (!map.has(key)) {
                map.set(key, entry);
            }
        }
        return map;
    }, [historyEntries]);

    const watchlistByKey = useMemo(
        () => new Map(watchlist.map((m) => [getMediaKey(m.id, m.mediaType), m])),
        [watchlist]
    );
    const watchlistKeys = useMemo(() => new Set(watchlistByKey.keys()), [watchlistByKey]);

    const collectionItemKeys = useMemo(
        () => new Set((collection?.items ?? []).map((it) => getMediaKey(it.tmdbId, it.mediaType))),
        [collection]
    );

    // Busca TMDB para adicionar títulos diretamente na coleção
    useEffect(() => {
        if (addTab !== "tmdb") return;
        if (debounceRef.current) clearTimeout(debounceRef.current);

        const q = tmdbQuery.trim();
        if (q.length < 2) {
            setTmdbResults([]);
            setSearchingTmdb(false);
            return;
        }

        setSearchingTmdb(true);
        debounceRef.current = setTimeout(async () => {
            try {
                const endpoint =
                    tmdbMediaType === "tv"
                        ? `/api/tv/search?q=${encodeURIComponent(q)}`
                        : `/api/movies/search?q=${encodeURIComponent(q)}`;
                const res = await fetch(endpoint);
                if (res.ok) {
                    const data = await res.json();
                    setTmdbResults(Array.isArray(data.results) ? data.results : []);
                }
            } catch {
                setTmdbResults([]);
            } finally {
                setSearchingTmdb(false);
            }
        }, 350);

        return () => {
            if (debounceRef.current) clearTimeout(debounceRef.current);
        };
    }, [tmdbQuery, tmdbMediaType, addTab]);

    // Biblioteca local (Histórico + Watchlist) para adicionar em 1 clique
    const libraryCandidates = useMemo(() => {
        const map = new Map<string, Movie & { source: "history" | "watchlist" }>();
        for (const m of movies) {
            const key = getMediaKey(m.id, m.mediaType);
            if (!map.has(key)) map.set(key, { ...m, source: "history" });
        }
        for (const m of watchlist) {
            const key = getMediaKey(m.id, m.mediaType);
            if (!map.has(key)) map.set(key, { ...m, source: "watchlist" });
        }

        const q = normalizeSearchText(libraryQuery);
        return Array.from(map.values())
            .filter((m) => !collectionItemKeys.has(getMediaKey(m.id, m.mediaType)))
            .filter((m) => !q || normalizeSearchText(m.title).includes(q))
            .slice(0, 12);
    }, [movies, watchlist, collectionItemKeys, libraryQuery]);

    const watchedMediaKeys = useMemo(
        () => new Set(reviewByMediaKey.keys()),
        [reviewByMediaKey]
    );

    const unwatchedRouletteMovies = useMemo(() => {
        if (!collection) return [];
        return getCollectionRouletteCandidates(
            collection.items,
            watchedMediaKeys,
            watchlistByKey
        );
    }, [collection, watchedMediaKeys, watchlistByKey]);

    const selectedEntry = useMemo(
        () => (selectedReviewId ? historyEntries.find((e) => e.review.id === selectedReviewId) ?? null : null),
        [selectedReviewId, historyEntries]
    );

    if (users.length !== 2) return null;
    if (deleted || (deleting && !collection)) {
        return (
            <div className="flex min-h-[40vh] items-center justify-center gap-2 text-sm text-gray-500 dark:text-gray-400">
                <Loader2 size={18} className="animate-spin text-indigo-500" />
                <span>Voltando para Coleções...</span>
            </div>
        );
    }
    if (!collection) notFound();

    const [user1, user2] = users;
    const { theme, Icon } = getCollectionTheme(collection.color, collection.icon);

    const orderedCollectionItems = (() => {
        if (!reorderMode || !draftOrderIds) return collection.items;
        const byId = new Map(collection.items.map((it) => [it.id, it]));
        const ordered: typeof collection.items = [];
        const seen = new Set<string>();
        for (const id of draftOrderIds) {
            const found = byId.get(id);
            if (found && !seen.has(id)) {
                seen.add(id);
                ordered.push(found);
            }
        }
        for (const it of collection.items) {
            if (!seen.has(it.id)) ordered.push(it);
        }
        return ordered;
    })();

    const enrichedItems = orderedCollectionItems.map((item) => {
        const key = getMediaKey(item.tmdbId, item.mediaType);
        const watchedEntry = reviewByMediaKey.get(key) ?? null;
        const avgRating = watchedEntry
            ? (watchedEntry.review.ratingUser1 + watchedEntry.review.ratingUser2) / 2
            : null;
        return {
            item,
            key,
            watchedEntry,
            avgRating,
            inWatchlist: watchlistKeys.has(key)
        };
    });

    const watchedItems = enrichedItems.filter((x) => Boolean(x.watchedEntry));
    const totalCount = enrichedItems.length;
    const watchedCount = watchedItems.length;
    const progressPct = totalCount > 0 ? Math.round((watchedCount / totalCount) * 100) : 0;
    const avgCoupleRating =
        watchedCount > 0
            ? watchedItems.reduce((sum, x) => sum + (x.avgRating ?? 0), 0) / watchedCount
            : null;

    const visibleItems = enrichedItems.filter((x) => {
        if (statusFilter === "watched") return Boolean(x.watchedEntry);
        if (statusFilter === "unwatched") return !x.watchedEntry;
        return true;
    });

    const handleAddMovieToCollection = async (movie: Movie) => {
        const mType: MediaType = movie.mediaType === "tv" ? "tv" : "movie";
        const key = getMediaKey(movie.id, mType);
        if (addingKey || collectionItemKeys.has(key)) return;
        setAddingKey(key);
        try {
            await addCollectionItem(collection.id, {
                tmdbId: movie.id,
                mediaType: mType,
                title: movie.title || movie.name || "Sem título",
                posterPath: movie.poster_path,
                releaseDate: movie.release_date || movie.first_air_date || null,
                genres: movie.genres ?? [],
                runtime: movie.runtime ?? null
            });
        } finally {
            setAddingKey(null);
        }
    };

    const commitDraftOrder = async (explicitOrder?: string[]) => {
        const nextOrder = explicitOrder ?? draftOrderRef.current;
        if (!nextOrder || nextOrder.length === 0) return;

        const currentOrder = collection.items.map((it) => it.id);
        const changed =
            nextOrder.length === currentOrder.length &&
            nextOrder.some((id, idx) => id !== currentOrder[idx]);
        if (!changed) return;

        setReordering(true);
        try {
            await reorderCollectionItems(collection.id, nextOrder);
        } finally {
            setReordering(false);
        }
    };

    const swapItemInDraft = (sourceId: string, targetId: string) => {
        if (sourceId === targetId) return;
        const now = Date.now();
        if (now - lastSwapTimeRef.current < 160) return;

        const current = draftOrderRef.current ?? collection.items.map((it) => it.id);
        const fromIdx = current.indexOf(sourceId);
        const toIdx = current.indexOf(targetId);
        if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;

        const next = [...current];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(toIdx, 0, moved);
        lastSwapTimeRef.current = now;
        draftOrderRef.current = next;
        setDraftOrderIds(next);
    };

    const handleKeyboardMoveItem = async (itemId: string, direction: -1 | 1) => {
        if (reordering) return;
        const current = draftOrderRef.current ?? collection.items.map((it) => it.id);
        const fromIdx = current.indexOf(itemId);
        const targetIdx = fromIdx + direction;
        if (fromIdx === -1 || targetIdx < 0 || targetIdx >= current.length) return;

        const next = [...current];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(targetIdx, 0, moved);
        draftOrderRef.current = next;
        setDraftOrderIds(next);
        await commitDraftOrder(next);
    };

    const handleSortByYear = async () => {
        if (reordering || collection.items.length < 2) return;
        const sorted = sortCollectionItemsByReleaseYear(collection.items);
        const orderedIds = sorted.map((it) => it.id);
        draftOrderRef.current = orderedIds;
        if (reorderMode) {
            setDraftOrderIds(orderedIds);
        }
        setReordering(true);
        try {
            await reorderCollectionItems(collection.id, orderedIds);
        } finally {
            setReordering(false);
        }
    };

    const handleDeleteCollection = async () => {
        if (deleting) return;
        setDeleting(true);
        setDeleted(true);
        try {
            await deleteCollection(collection.id);
            router.replace("/colecoes");
        } catch (error) {
            console.error("Erro ao excluir coleção:", error);
            setDeleted(false);
            setDeleting(false);
        }
    };

    return (
        <div className="space-y-6">
            <Link
                href="/colecoes"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 transition-colors hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
            >
                <ArrowLeft size={16} />
                Voltar para Coleções
            </Link>

            {/* Cabeçalho da Coleção + Progresso */}
            <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-gray-200 dark:bg-card-dark dark:ring-gray-800">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex min-w-0 flex-1 items-center gap-4">
                        <span
                            className={cn(
                                "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl",
                                theme.badge
                            )}
                        >
                            <Icon size={24} />
                        </span>
                        <h1 className="min-w-0 flex-1 text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
                            {collection.name}
                        </h1>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {unwatchedRouletteMovies.length > 0 && (
                            <button
                                type="button"
                                onClick={() => setRouletteOpen(true)}
                                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-indigo-500/20 transition-all hover:from-indigo-500 hover:to-purple-500"
                            >
                                <Dices size={14} />
                                Sortear próximo
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setEditOpen(true)}
                            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-gray-100 px-3 py-2 text-xs font-semibold text-gray-700 transition-colors hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
                        >
                            <Pencil size={13} />
                            Editar
                        </button>
                        {confirmDelete ? (
                            <div className="flex shrink-0 items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => setConfirmDelete(false)}
                                    className="whitespace-nowrap rounded-xl bg-gray-100 px-3 py-2 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    onClick={handleDeleteCollection}
                                    disabled={deleting}
                                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-60"
                                >
                                    {deleting && <Loader2 size={12} className="animate-spin" />}
                                    Confirmar exclusão
                                </button>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={() => setConfirmDelete(true)}
                                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 transition-colors hover:bg-red-100 dark:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/20"
                            >
                                <Trash2 size={13} />
                                Excluir
                            </button>
                        )}
                    </div>
                </div>

                {collection.description && (
                    <p className="mt-3.5 text-sm leading-relaxed text-gray-500 dark:text-gray-400">
                        {collection.description}
                    </p>
                )}

                {/* Progresso e KPIs */}
                <div className="mt-5 grid grid-cols-3 gap-3">
                    <div className="rounded-xl bg-gray-50/80 px-4 py-3 dark:bg-gray-800/40">
                        <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                            Progresso
                        </p>
                        <p className="mt-0.5 text-lg font-bold text-gray-900 dark:text-white">
                            {watchedCount}/{totalCount}{" "}
                            <span className="text-xs font-semibold text-gray-400">
                                ({progressPct}%)
                            </span>
                        </p>
                    </div>
                    <div className="rounded-xl bg-gray-50/80 px-4 py-3 dark:bg-gray-800/40">
                        <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                            Faltam assistir
                        </p>
                        <p className="mt-0.5 text-lg font-bold text-gray-900 dark:text-white">
                            {totalCount - watchedCount}
                        </p>
                    </div>
                    <div className="rounded-xl bg-gray-50/80 px-4 py-3 dark:bg-gray-800/40">
                        <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                            Média da Coleção
                        </p>
                        <p className="mt-0.5 flex items-center gap-1 text-lg font-bold text-gray-900 dark:text-white">
                            {avgCoupleRating !== null ? (
                                <>
                                    {avgCoupleRating.toFixed(1)}
                                    <Star size={14} className="fill-gold-400 text-gold-400" />
                                </>
                            ) : (
                                "—"
                            )}
                        </p>
                    </div>
                </div>

                <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                    <div
                        className={cn("h-full rounded-full transition-all duration-500", theme.bar)}
                        style={{ width: `${progressPct}%` }}
                    />
                </div>
            </div>

            {/* Painel para Adicionar Títulos à Coleção */}
            <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-gray-200 dark:bg-card-dark dark:ring-gray-800">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-gray-800 dark:text-gray-100">
                        Adicionar títulos à coleção
                    </span>
                    <div className="inline-flex rounded-xl bg-gray-100 p-0.5 dark:bg-gray-800">
                        <button
                            type="button"
                            onClick={() => setAddTab("tmdb")}
                            className={cn(
                                "rounded-lg px-3 py-1 text-xs font-semibold transition-all",
                                addTab === "tmdb"
                                    ? "bg-white text-indigo-600 shadow-sm dark:bg-card-dark dark:text-indigo-400"
                                    : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
                            )}
                        >
                            Buscar no TMDB
                        </button>
                        <button
                            type="button"
                            onClick={() => setAddTab("library")}
                            className={cn(
                                "rounded-lg px-3 py-1 text-xs font-semibold transition-all",
                                addTab === "library"
                                    ? "bg-white text-indigo-600 shadow-sm dark:bg-card-dark dark:text-indigo-400"
                                    : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
                            )}
                        >
                            Do Histórico / Lista
                        </button>
                    </div>
                </div>

                {addTab === "tmdb" ? (
                    <div className="space-y-3">
                        <div className="flex flex-col gap-2 sm:flex-row">
                            <div className="inline-flex w-fit rounded-xl bg-gray-100 p-0.5 dark:bg-gray-800">
                                <button
                                    type="button"
                                    onClick={() => setTmdbMediaType("movie")}
                                    className={cn(
                                        "inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all",
                                        tmdbMediaType === "movie"
                                            ? "bg-white text-indigo-600 shadow-sm dark:bg-card-dark dark:text-indigo-400"
                                            : "text-gray-500 dark:text-gray-400"
                                    )}
                                >
                                    <Film size={12} />
                                    Filmes
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setTmdbMediaType("tv")}
                                    className={cn(
                                        "inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all",
                                        tmdbMediaType === "tv"
                                            ? "bg-white text-indigo-600 shadow-sm dark:bg-card-dark dark:text-indigo-400"
                                            : "text-gray-500 dark:text-gray-400"
                                    )}
                                >
                                    <Tv size={12} />
                                    Séries
                                </button>
                            </div>

                            <div className="relative flex-1">
                                <Search
                                    size={16}
                                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                                />
                                <input
                                    type="text"
                                    value={tmdbQuery}
                                    onChange={(e) => setTmdbQuery(e.target.value)}
                                    placeholder={
                                        tmdbMediaType === "tv"
                                            ? "Buscar série no TMDB para adicionar..."
                                            : "Buscar filme no TMDB para adicionar..."
                                    }
                                    autoComplete="off"
                                    className="w-full rounded-xl border-0 bg-white py-2 pl-9 pr-10 text-sm text-gray-900 shadow-sm ring-1 ring-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:bg-card-dark dark:text-white dark:ring-gray-700"
                                />
                                <div className="absolute inset-y-0 right-3 flex items-center">
                                    {searchingTmdb ? (
                                        <Loader2
                                            size={16}
                                            className="animate-spin text-indigo-500"
                                        />
                                    ) : tmdbQuery ? (
                                        <button
                                            type="button"
                                            onClick={() => setTmdbQuery("")}
                                            className="text-gray-400 transition-colors hover:text-gray-600 dark:hover:text-gray-200"
                                            aria-label="Limpar busca"
                                            title="Limpar busca"
                                        >
                                            <X size={15} />
                                        </button>
                                    ) : null}
                                </div>
                            </div>
                        </div>

                        {tmdbResults.length > 0 && (
                            <ul className="max-h-64 divide-y divide-gray-100 overflow-y-auto rounded-xl border border-gray-200 bg-white dark:divide-gray-800 dark:border-gray-700 dark:bg-card-dark">
                                {tmdbResults.map((item) => {
                                    const mType: MediaType = tmdbMediaType;
                                    const key = getMediaKey(item.id, mType);
                                    const alreadyIn = collectionItemKeys.has(key);
                                    const isAdding = addingKey === key;
                                    return (
                                        <li key={key}>
                                            <button
                                                type="button"
                                                disabled={alreadyIn || isAdding}
                                                onClick={() =>
                                                    handleAddMovieToCollection({
                                                        ...item,
                                                        mediaType: mType
                                                    })
                                                }
                                                className="flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-gray-50 disabled:cursor-default dark:hover:bg-gray-800"
                                            >
                                                <div className="relative h-12 w-8 shrink-0 overflow-hidden rounded bg-gray-100 dark:bg-gray-800">
                                                    <PosterImage
                                                        posterPath={item.poster_path}
                                                        alt={item.title || item.name || ""}
                                                        sizes="32px"
                                                        quality="w185"
                                                        isTv={mType === "tv"}
                                                        compactFallback
                                                    />
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <p className="truncate text-sm font-medium text-gray-900 dark:text-white">
                                                        {item.title || item.name}
                                                    </p>
                                                    <p className="text-xs text-gray-400">
                                                        {(item.release_date || item.first_air_date || "").slice(0, 4)}
                                                    </p>
                                                </div>
                                                {alreadyIn ? (
                                                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
                                                        <CheckCircle2 size={12} />
                                                        Na coleção
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
                                                        {isAdding ? (
                                                            <Loader2 size={12} className="animate-spin" />
                                                        ) : (
                                                            <Plus size={12} />
                                                        )}
                                                        Adicionar
                                                    </span>
                                                )}
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>
                ) : (
                    <div className="space-y-3">
                        <div className="relative">
                            <Search
                                size={16}
                                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                            />
                            <input
                                type="text"
                                value={libraryQuery}
                                onChange={(e) => setLibraryQuery(e.target.value)}
                                placeholder="Filtrar títulos já salvos no Histórico ou Lista de Interesse..."
                                autoComplete="off"
                                className="w-full rounded-xl border-0 bg-white py-2 pl-9 pr-10 text-sm text-gray-900 shadow-sm ring-1 ring-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:bg-card-dark dark:text-white dark:ring-gray-700"
                            />
                            {libraryQuery && (
                                <div className="absolute inset-y-0 right-3 flex items-center">
                                    <button
                                        type="button"
                                        onClick={() => setLibraryQuery("")}
                                        className="text-gray-400 transition-colors hover:text-gray-600 dark:hover:text-gray-200"
                                        aria-label="Limpar busca"
                                        title="Limpar busca"
                                    >
                                        <X size={15} />
                                    </button>
                                </div>
                            )}
                        </div>

                        {libraryCandidates.length > 0 ? (
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                {libraryCandidates.map((item) => {
                                    const key = getMediaKey(item.id, item.mediaType);
                                    const isAdding = addingKey === key;
                                    return (
                                        <button
                                            key={key}
                                            type="button"
                                            disabled={isAdding}
                                            onClick={() => handleAddMovieToCollection(item)}
                                            className="flex items-center gap-2.5 rounded-xl bg-gray-50/90 p-2 text-left ring-1 ring-gray-200/70 transition-colors hover:bg-indigo-50/70 hover:ring-indigo-300 dark:bg-gray-800/40 dark:ring-gray-700/60 dark:hover:bg-indigo-500/10"
                                        >
                                            <div className="relative h-12 w-8 shrink-0 overflow-hidden rounded bg-gray-200 dark:bg-gray-800">
                                                <PosterImage
                                                    posterPath={item.poster_path}
                                                    alt={item.title}
                                                    sizes="32px"
                                                    quality="w185"
                                                    isTv={item.mediaType === "tv"}
                                                    compactFallback
                                                />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate text-xs font-semibold text-gray-900 dark:text-white">
                                                    {item.title}
                                                </p>
                                                <span className="text-[10px] text-gray-400">
                                                    {item.source === "history" ? "Histórico" : "Lista de Interesse"}
                                                </span>
                                            </div>
                                            <Plus size={14} className="shrink-0 text-indigo-500" />
                                        </button>
                                    );
                                })}
                            </div>
                        ) : (
                            <p className="py-3 text-center text-xs text-gray-400 dark:text-gray-500">
                                Nenhum título disponível para adicionar com esse filtro.
                            </p>
                        )}
                    </div>
                )}
            </div>

            {/* Filtro de status + Grade de Títulos da Coleção */}
            <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex rounded-xl bg-gray-100 p-1 dark:bg-gray-800/70">
                        {(
                            [
                                { id: "all", label: `Todos (${totalCount})` },
                                { id: "watched", label: `Assistidos (${watchedCount})` },
                                { id: "unwatched", label: `Faltam (${totalCount - watchedCount})` }
                            ] as const
                        ).map((opt) => (
                            <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                    setStatusFilter(opt.id);
                                    if (opt.id !== "all" && reorderMode) {
                                        setReorderMode(false);
                                        setDraftOrderIds(null);
                                        draftOrderRef.current = null;
                                        setDraggingId(null);
                                    }
                                }}
                                className={cn(
                                    "rounded-lg px-3 py-1.5 text-xs font-semibold transition-all",
                                    statusFilter === opt.id
                                        ? "bg-white text-indigo-600 shadow-sm dark:bg-card-dark dark:text-indigo-400"
                                        : "text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
                                )}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>

                    {totalCount > 1 && (
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                disabled={reordering}
                                onClick={handleSortByYear}
                                title="Ordenar os títulos do lançamento mais antigo para o mais recente"
                                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 shadow-sm ring-1 ring-gray-200 transition-colors hover:bg-gray-50 disabled:opacity-60 dark:bg-card-dark dark:text-gray-200 dark:ring-gray-700 dark:hover:bg-gray-800"
                            >
                                {reordering ? (
                                    <Loader2 size={13} className="animate-spin text-indigo-500" />
                                ) : (
                                    <Calendar size={13} className="text-indigo-500 dark:text-indigo-400" />
                                )}
                                Ordenar por ano
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    if (!reorderMode) {
                                        setStatusFilter("all");
                                        const initial = collection.items.map((it) => it.id);
                                        draftOrderRef.current = initial;
                                        setDraftOrderIds(initial);
                                        setReorderMode(true);
                                    } else {
                                        setReorderMode(false);
                                        setDraftOrderIds(null);
                                        draftOrderRef.current = null;
                                        setDraggingId(null);
                                    }
                                }}
                                aria-pressed={reorderMode}
                                className={cn(
                                    "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors",
                                    reorderMode
                                        ? "bg-indigo-600 text-white shadow-sm hover:bg-indigo-500"
                                        : "bg-white text-gray-700 shadow-sm ring-1 ring-gray-200 hover:bg-gray-50 dark:bg-card-dark dark:text-gray-200 dark:ring-gray-700 dark:hover:bg-gray-800"
                                )}
                            >
                                <ArrowUpDown size={13} />
                                {reorderMode ? "Concluir ordem" : "Reordenar"}
                            </button>
                        </div>
                    )}
                </div>

                {reorderMode && totalCount > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-indigo-50/80 px-3.5 py-2 text-xs text-indigo-700 ring-1 ring-indigo-200/70 dark:bg-indigo-500/10 dark:text-indigo-300 dark:ring-indigo-500/25">
                        <span className="inline-flex items-center gap-1.5 font-medium">
                            <GripVertical size={14} className="shrink-0" />
                            Arraste e solte os cards na posição desejada (ou use as setas ← → no teclado). A ordem é salva automaticamente.
                        </span>
                        {reordering && (
                            <span className="inline-flex items-center gap-1 font-semibold">
                                <Loader2 size={12} className="animate-spin" />
                                Salvando...
                            </span>
                        )}
                    </div>
                )}

                {visibleItems.length > 0 ? (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5 lg:grid-cols-5">
                        {visibleItems.map(({ item, key, watchedEntry, avgRating, inWatchlist }, idx) => {
                            const isTv = item.mediaType === "tv";
                            const isDragging = draggingId === item.id;
                            return (
                                <motion.div
                                    key={key}
                                    layout="position"
                                    transition={{ type: "spring", stiffness: 450, damping: 34 }}
                                    className="flex"
                                >
                                    <article
                                        data-reorder-id={item.id}
                                        draggable={reorderMode}
                                        tabIndex={reorderMode ? 0 : undefined}
                                        aria-label={
                                            reorderMode
                                                ? `${item.title}, posição ${idx + 1} de ${totalCount}. Arraste ou use as setas para reordenar.`
                                                : undefined
                                        }
                                        onDragStart={(e) => {
                                            if (!reorderMode) return;
                                            setDraggingId(item.id);
                                            if (!draftOrderRef.current) {
                                                const initial = collection.items.map((it) => it.id);
                                                draftOrderRef.current = initial;
                                                setDraftOrderIds(initial);
                                            }
                                            e.dataTransfer.effectAllowed = "move";
                                            e.dataTransfer.setData("text/plain", item.id);
                                        }}
                                        onDragOver={(e) => {
                                            if (!reorderMode || !draggingId) return;
                                            e.preventDefault();
                                            e.dataTransfer.dropEffect = "move";
                                            swapItemInDraft(draggingId, item.id);
                                        }}
                                        onDrop={(e) => {
                                            if (!reorderMode) return;
                                            e.preventDefault();
                                        }}
                                        onDragEnd={() => {
                                            if (!reorderMode) return;
                                            setDraggingId(null);
                                            void commitDraftOrder();
                                        }}
                                        onTouchStart={() => {
                                            if (!reorderMode) return;
                                            setDraggingId(item.id);
                                            if (!draftOrderRef.current) {
                                                const initial = collection.items.map((it) => it.id);
                                                draftOrderRef.current = initial;
                                                setDraftOrderIds(initial);
                                            }
                                        }}
                                        onTouchMove={(e) => {
                                            if (!reorderMode || !draggingId) return;
                                            const touch = e.touches[0];
                                            if (!touch) return;
                                            const el = document
                                                .elementFromPoint(touch.clientX, touch.clientY)
                                                ?.closest<HTMLElement>("[data-reorder-id]");
                                            const targetId = el?.dataset.reorderId;
                                            if (targetId) {
                                                swapItemInDraft(draggingId, targetId);
                                            }
                                        }}
                                        onTouchEnd={() => {
                                            if (!reorderMode || !draggingId) return;
                                            setDraggingId(null);
                                            void commitDraftOrder();
                                        }}
                                        onTouchCancel={() => {
                                            if (!reorderMode) return;
                                            setDraggingId(null);
                                        }}
                                        onKeyDown={(e) => {
                                            if (!reorderMode) return;
                                            if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                                                e.preventDefault();
                                                void handleKeyboardMoveItem(item.id, -1);
                                            } else if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                                                e.preventDefault();
                                                void handleKeyboardMoveItem(item.id, 1);
                                            }
                                        }}
                                        className={cn(
                                            "group flex w-full flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 transition-all dark:bg-card-dark",
                                            reorderMode
                                                ? isDragging
                                                    ? "scale-[0.97] cursor-grabbing opacity-45 ring-2 ring-indigo-500 touch-none select-none"
                                                    : "cursor-grab ring-indigo-300/80 hover:shadow-md hover:ring-indigo-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 touch-none select-none dark:ring-indigo-500/40 dark:hover:ring-indigo-400"
                                                : "ring-gray-200 hover:shadow-md dark:ring-gray-800"
                                        )}
                                    >
                                        <div
                                            onClick={() =>
                                                !reorderMode &&
                                                watchedEntry &&
                                                setSelectedReviewId(watchedEntry.review.id)
                                            }
                                            className={cn(
                                                "relative aspect-[2/3] overflow-hidden bg-gray-100 dark:bg-gray-800",
                                                reorderMode
                                                    ? "pointer-events-none"
                                                    : watchedEntry
                                                    ? "cursor-pointer"
                                                    : ""
                                            )}
                                        >
                                            <PosterImage
                                                posterPath={item.posterPath}
                                                alt={item.title}
                                                sizes="(max-width: 640px) 45vw, 190px"
                                                quality="w342"
                                                isTv={isTv}
                                                className={cn(
                                                    "transition-transform duration-300",
                                                    !reorderMode && "group-hover:scale-105",
                                                    !watchedEntry && "opacity-80 grayscale-[20%]"
                                                )}
                                            />

                                            {/* Status badge ou número de ordem */}
                                            {reorderMode ? (
                                                <>
                                                    <span className="absolute left-2 top-2 inline-flex items-center rounded-full bg-indigo-600/95 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm backdrop-blur-sm tabular-nums">
                                                        #{idx + 1}
                                                    </span>
                                                    <span className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-gray-950/70 text-white shadow-sm backdrop-blur-sm">
                                                        <GripVertical size={14} />
                                                    </span>
                                                </>
                                            ) : watchedEntry ? (
                                                <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-emerald-600/90 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm backdrop-blur-sm">
                                                    <Check size={10} />
                                                    {avgRating?.toFixed(1)}★
                                                </span>
                                            ) : (
                                                <span className="absolute left-2 top-2 inline-flex items-center rounded-full bg-gray-900/75 px-2 py-0.5 text-[10px] font-semibold text-gray-200 backdrop-blur-sm">
                                                    Falta ver
                                                </span>
                                            )}

                                            {/* Remover da coleção */}
                                            {!reorderMode && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        removeCollectionItem(
                                                            collection.id,
                                                            item.tmdbId,
                                                            isTv ? "tv" : "movie"
                                                        );
                                                    }}
                                                    aria-label={`Remover ${item.title} da coleção`}
                                                    title="Remover da coleção"
                                                    className="card-hover-action absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-sm hover:bg-red-600"
                                                >
                                                    <Trash2 size={13} />
                                                </button>
                                            )}
                                        </div>

                                        <div className="flex flex-1 flex-col p-3">
                                            <h3
                                                className="line-clamp-2 text-xs font-semibold leading-snug text-gray-900 dark:text-white"
                                                title={item.title}
                                            >
                                                {item.title}
                                            </h3>
                                            {item.releaseDate && (
                                                <span className="mt-0.5 text-[11px] text-gray-400">
                                                    {item.releaseDate.slice(0, 4)}
                                                </span>
                                            )}

                                            <div className="mt-auto pt-2.5">
                                                {reorderMode ? (
                                                    <div className="flex items-center justify-center gap-1 rounded-lg bg-indigo-50/90 py-1.5 text-[11px] font-medium text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                                                        <GripVertical size={12} />
                                                        Arraste para mover
                                                    </div>
                                                ) : watchedEntry ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => setSelectedReviewId(watchedEntry.review.id)}
                                                        className="w-full rounded-lg bg-emerald-50 py-1.5 text-[11px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
                                                    >
                                                        Ver avaliação
                                                    </button>
                                                ) : (
                                                    <div className="flex items-center gap-1">
                                                        <Link
                                                            href={
                                                                isTv
                                                                    ? `/adicionar?tmdbId=${item.tmdbId}&mediaType=tv`
                                                                    : `/adicionar?tmdbId=${item.tmdbId}`
                                                            }
                                                            className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-indigo-50 py-1.5 text-[11px] font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-300"
                                                        >
                                                            <PlusCircle size={12} />
                                                            Registrar
                                                        </Link>
                                                        {!inWatchlist && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    addToWatchlist({
                                                                        id: item.tmdbId,
                                                                        title: item.title,
                                                                        poster_path: item.posterPath,
                                                                        release_date: item.releaseDate ?? "",
                                                                        genres: item.genres,
                                                                        runtime: item.runtime ?? undefined,
                                                                        mediaType: isTv ? "tv" : "movie"
                                                                    })
                                                                }
                                                                title="Adicionar à Lista de Interesse"
                                                                aria-label={`Adicionar ${item.title} à Lista de Interesse`}
                                                                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-600 transition-colors hover:bg-indigo-50 hover:text-indigo-600 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-indigo-500/15 dark:hover:text-indigo-300"
                                                            >
                                                                <BookmarkPlus size={13} />
                                                            </button>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </article>
                                </motion.div>
                            );
                        })}
                    </div>
                ) : (
                    <div className="rounded-2xl border border-dashed border-gray-200 bg-white/70 py-12 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-card-dark/50 dark:text-gray-400">
                        {totalCount === 0
                            ? "Esta coleção ainda está vazia. Use o painel acima para adicionar filmes ou séries!"
                            : "Nenhum título nesta categoria de filtro."}
                    </div>
                )}
            </div>

            {mountEditModal && (
                <CreateCollectionModal
                    open={editOpen}
                    onClose={() => setEditOpen(false)}
                    editingCollection={collection}
                    onCreate={createCollection}
                    onUpdate={updateCollection}
                />
            )}

            {mountDetailModal && (
                <ReviewDetailModal
                    open={Boolean(selectedEntry)}
                    onClose={() => setSelectedReviewId(null)}
                    entry={selectedEntry}
                    user1={user1}
                    user2={user2}
                    users={users}
                    onEdit={updateEntry}
                    onDelete={deleteEntry}
                />
            )}

            {mountRouletteModal && (
                <RouletteModal
                    open={rouletteOpen}
                    onClose={() => setRouletteOpen(false)}
                    movies={unwatchedRouletteMovies}
                    users={users}
                    title={`Roleta · ${collection.name}`}
                    subtitle={
                        unwatchedRouletteMovies.length === 1
                            ? "Resta 1 título ainda não assistido nesta coleção"
                            : `Sorteie entre os ${unwatchedRouletteMovies.length} títulos que faltam nesta coleção`
                    }
                    emptyMessage="Vocês já assistiram todos os títulos desta coleção!"
                    sourceContext="collection"
                />
            )}
        </div>
    );
}
