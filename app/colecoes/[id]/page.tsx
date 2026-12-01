"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { notFound, useParams, useRouter } from "next/navigation";
import {
    ArrowLeft,
    BookmarkPlus,
    Check,
    CheckCircle2,
    Film,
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
import { ReviewDetailModal } from "@/components/history/ReviewDetailModal";
import { CreateCollectionModal } from "@/components/collections/CreateCollectionModal";
import { getCollectionTheme } from "@/components/collections/collection-theme";
import { buildHistoryEntries, getMediaKey, normalizeSearchText } from "@/lib/utils";
import { cn } from "@/lib/cn";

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
        removeCollectionItem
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
    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

    const watchlistKeys = useMemo(
        () => new Set(watchlist.map((m) => getMediaKey(m.id, m.mediaType))),
        [watchlist]
    );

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

    const enrichedItems = collection.items.map((item) => {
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
                <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                    <div className="flex items-start gap-4">
                        <span
                            className={cn(
                                "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl",
                                theme.badge
                            )}
                        >
                            <Icon size={24} />
                        </span>
                        <div className="min-w-0">
                            <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
                                {collection.name}
                            </h1>
                            {collection.description && (
                                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                                    {collection.description}
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setEditOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-gray-100 px-3 py-2 text-xs font-semibold text-gray-700 transition-colors hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
                        >
                            <Pencil size={13} />
                            Editar
                        </button>
                        {confirmDelete ? (
                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => setConfirmDelete(false)}
                                    className="rounded-xl bg-gray-100 px-3 py-2 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    onClick={handleDeleteCollection}
                                    disabled={deleting}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-60"
                                >
                                    {deleting && <Loader2 size={12} className="animate-spin" />}
                                    Confirmar exclusão
                                </button>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={() => setConfirmDelete(true)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 transition-colors hover:bg-red-100 dark:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/20"
                            >
                                <Trash2 size={13} />
                                Excluir
                            </button>
                        )}
                    </div>
                </div>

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
                                onClick={() => setStatusFilter(opt.id)}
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
                </div>

                {visibleItems.length > 0 ? (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5 lg:grid-cols-5">
                        {visibleItems.map(({ item, key, watchedEntry, avgRating, inWatchlist }) => {
                            const isTv = item.mediaType === "tv";
                            return (
                                <article
                                    key={key}
                                    className="group flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-gray-200 transition-all hover:shadow-md dark:bg-card-dark dark:ring-gray-800"
                                >
                                    <div
                                        onClick={() => watchedEntry && setSelectedReviewId(watchedEntry.review.id)}
                                        className={cn(
                                            "relative aspect-[2/3] overflow-hidden bg-gray-100 dark:bg-gray-800",
                                            watchedEntry ? "cursor-pointer" : ""
                                        )}
                                    >
                                        <PosterImage
                                            posterPath={item.posterPath}
                                            alt={item.title}
                                            sizes="(max-width: 640px) 45vw, 190px"
                                            quality="w342"
                                            isTv={isTv}
                                            className={cn(
                                                "transition-transform duration-300 group-hover:scale-105",
                                                !watchedEntry && "opacity-80 grayscale-[20%]"
                                            )}
                                        />

                                        {/* Status badge */}
                                        {watchedEntry ? (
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
                                            {watchedEntry ? (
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

            <CreateCollectionModal
                open={editOpen}
                onClose={() => setEditOpen(false)}
                editingCollection={collection}
                onCreate={createCollection}
                onUpdate={updateCollection}
            />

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
        </div>
    );
}
