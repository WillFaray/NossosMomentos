"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Dices, Film, FilterX, Heart, ListPlus, RefreshCw, Search, Tv, X } from "lucide-react";
import { useReviews } from "@/components/reviews/ReviewProvider";
import { DropdownOption, DropdownSelect } from "@/components/ui/DropdownSelect";
import { MovieCard } from "@/components/ui/MovieCard";
import {
    DurationFilter,
    matchesDuration,
    RouletteMediaFilter
} from "@/lib/watchlist-filters";
import { WatchlistSearch } from "@/components/watchlist/WatchlistSearch";
import { useLazyMount } from "@/lib/use-lazy-mount";
import { cn } from "@/lib/cn";
import { getMediaKey, normalizeSearchText } from "@/lib/utils";
import { dedupeWatchProviders } from "@/lib/providers";
import type { Movie } from "@/types";

const RouletteModal = dynamic(
    () => import("@/components/watchlist/RouletteModal").then((m) => m.RouletteModal),
    { ssr: false }
);

const WatchlistDetailModal = dynamic(
    () =>
        import("@/components/watchlist/WatchlistDetailModal").then(
            (m) => m.WatchlistDetailModal
        ),
    { ssr: false }
);

type WatchlistSort =
    | "default"
    | "matches-first"
    | "title-asc"
    | "title-desc"
    | "runtime-asc"
    | "runtime-desc";

export default function WatchlistPage() {
    const {
        watchlist,
        users,
        removeFromWatchlist,
        toggleWatchlistVote,
        syncWatchlistProviders
    } = useReviews();
    const [rouletteOpen, setRouletteOpen] = useState(false);
    const [selectedMovieKey, setSelectedMovieKey] = useState<string | null>(null);
    const mountRouletteModal = useLazyMount(rouletteOpen);
    const mountDetailModal = useLazyMount(Boolean(selectedMovieKey));
    const [selectedMediaType, setSelectedMediaType] =
        useState<RouletteMediaFilter>("all");
    const [matchesOnly, setMatchesOnly] = useState(false);
    const [selectedProvider, setSelectedProvider] = useState<string>("all");
    const [syncingProviders, setSyncingProviders] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const searchInputRef = useRef<HTMLInputElement>(null);
    const syncedOnceRef = useRef(false);
    const [selectedGenre, setSelectedGenre] = useState<string>("all");
    const [selectedAddedBy, setSelectedAddedBy] = useState<string>("all");
    const [selectedDuration, setSelectedDuration] = useState<DurationFilter>("all");
    const [sortBy, setSortBy] = useState<WatchlistSort>("default");

    const selectedMovie = useMemo<Movie | null>(() => {
        if (!selectedMovieKey) return null;
        return (
            watchlist.find((m) => getMediaKey(m.id, m.mediaType) === selectedMovieKey) ??
            null
        );
    }, [watchlist, selectedMovieKey]);

    // Sincroniza silenciosamente streamings BR que ainda não têm cache no SQLite
    useEffect(() => {
        if (syncedOnceRef.current || watchlist.length === 0) return;
        const needsSync = watchlist.some((m) => !m.providersUpdatedAt);
        if (!needsSync) {
            syncedOnceRef.current = true;
            return;
        }
        syncedOnceRef.current = true;
        setSyncingProviders(true);
        syncWatchlistProviders(false).finally(() => setSyncingProviders(false));
    }, [watchlist, syncWatchlistProviders]);

    const handleRefreshProviders = async () => {
        if (syncingProviders || watchlist.length === 0) return;
        setSyncingProviders(true);
        try {
            await syncWatchlistProviders(true);
        } finally {
            setSyncingProviders(false);
        }
    };

    // Atalho "/" para focar rapidamente o filtro interno da lista de interesse
    useEffect(() => {
        if (watchlist.length === 0) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;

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

            e.preventDefault();
            searchInputRef.current?.focus();
            searchInputRef.current?.select();
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [watchlist.length]);

    const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);

    const isCoupleMatch = (m: Movie) =>
        users.length === 2 && users.every((u) => (m.votedByIds ?? []).includes(u.id));

    const matchCount = useMemo(
        () => watchlist.filter((m) => users.length === 2 && users.every((u) => (m.votedByIds ?? []).includes(u.id))).length,
        [watchlist, users]
    );

    // Gêneros disponíveis na lista com contagem
    const availableGenres = useMemo(() => {
        const map = new Map<string, number>();
        watchlist.forEach((m) => {
            (m.genres ?? []).forEach((g) => {
                map.set(g, (map.get(g) ?? 0) + 1);
            });
        });
        return Array.from(map.entries())
            .sort(([a], [b]) => a.localeCompare(b, "pt-BR"))
            .map(([genre, count]) => ({ genre, count }));
    }, [watchlist]);

    // Streamings BR disponíveis nos itens da watchlist (deduplicados por marca)
    const availableProviders = useMemo(() => {
        const map = new Map<string, number>();
        watchlist.forEach((m) => {
            dedupeWatchProviders(m.watchProviders ?? []).forEach((p) => {
                map.set(p.name, (map.get(p.name) ?? 0) + 1);
            });
        });
        return Array.from(map.entries())
            .sort(([a], [b]) => a.localeCompare(b, "pt-BR"))
            .map(([provider, count]) => ({ provider, count }));
    }, [watchlist]);

    const providerOptions: DropdownOption<string>[] = useMemo(() => {
        return [
            { value: "all", label: "Todos os streamings" },
            ...availableProviders.map(({ provider, count }) => ({
                value: provider,
                label: `${provider} (${count})`
            }))
        ];
    }, [availableProviders]);

    const genreOptions: DropdownOption<string>[] = useMemo(() => {
        return [
            { value: "all", label: `Todos os gêneros (${watchlist.length})` },
            ...availableGenres.map(({ genre, count }) => ({
                value: genre,
                label: `${genre} (${count})`
            }))
        ];
    }, [watchlist.length, availableGenres]);

    const addedByOptions: DropdownOption<string>[] = useMemo(() => {
        return [
            { value: "all", label: "Adicionado por: Todos" },
            ...users.map((u) => ({
                value: u.id,
                label: `Por ${u.name.split(" ")[0]}`
            }))
        ];
    }, [users]);

    const durationOptions: DropdownOption<DurationFilter>[] = [
        { value: "all", label: "Qualquer duração" },
        { value: "short", label: "Até 1h45 (curtos)" },
        { value: "medium", label: "Até 2h" },
        { value: "long", label: "Mais de 2h" }
    ];

    const sortOptions: DropdownOption<WatchlistSort>[] = [
        { value: "default", label: "Ordem padrão" },
        { value: "matches-first", label: "Matches primeiro" },
        { value: "title-asc", label: "Título (A-Z)" },
        { value: "title-desc", label: "Título (Z-A)" },
        { value: "runtime-asc", label: "Mais curtos" },
        { value: "runtime-desc", label: "Mais longos" }
    ];

    // Obras filtradas (busca tolerante a acentos)
    const filteredWatchlist = useMemo(() => {
        const query = normalizeSearchText(searchQuery);
        const result = watchlist.filter((m) => {
            const isTv = m.mediaType === "tv";
            const matchesMedia =
                selectedMediaType === "all" ||
                (selectedMediaType === "tv" ? isTv : !isTv);
            const matchesTitle =
                query === "" || normalizeSearchText(m.title).includes(query);
            const matchesGenre = selectedGenre === "all" || (m.genres ?? []).includes(selectedGenre);
            const matchesUser = selectedAddedBy === "all" || m.addedBy === selectedAddedBy;
            const matchesTime = matchesDuration(m.runtime, selectedDuration);
            const matchesStreaming =
                selectedProvider === "all" ||
                dedupeWatchProviders(m.watchProviders ?? []).some((p) => p.name === selectedProvider);
            const passesMatch = !matchesOnly || isCoupleMatch(m);
            return (
                matchesMedia &&
                matchesTitle &&
                matchesGenre &&
                matchesUser &&
                matchesTime &&
                matchesStreaming &&
                passesMatch
            );
        });

        if (sortBy === "matches-first") {
            result.sort((a, b) => {
                const aScore = (isCoupleMatch(a) ? 10 : 0) + (a.votedByIds?.length ?? 0);
                const bScore = (isCoupleMatch(b) ? 10 : 0) + (b.votedByIds?.length ?? 0);
                return bScore - aScore;
            });
        } else if (sortBy === "title-asc") {
            result.sort((a, b) => a.title.localeCompare(b.title, "pt-BR"));
        } else if (sortBy === "title-desc") {
            result.sort((a, b) => b.title.localeCompare(a.title, "pt-BR"));
        } else if (sortBy === "runtime-asc") {
            result.sort((a, b) => (a.runtime ?? 999) - (b.runtime ?? 999));
        } else if (sortBy === "runtime-desc") {
            result.sort((a, b) => (b.runtime ?? 0) - (a.runtime ?? 0));
        }

        return result;
    }, [
        watchlist,
        users,
        selectedMediaType,
        searchQuery,
        selectedGenre,
        selectedAddedBy,
        selectedDuration,
        selectedProvider,
        matchesOnly,
        sortBy
    ]);

    const hasActiveFilters =
        selectedMediaType !== "all" ||
        matchesOnly ||
        selectedProvider !== "all" ||
        searchQuery.trim() !== "" ||
        selectedGenre !== "all" ||
        selectedAddedBy !== "all" ||
        selectedDuration !== "all" ||
        sortBy !== "default";

    const clearFilters = () => {
        setSelectedMediaType("all");
        setMatchesOnly(false);
        setSelectedProvider("all");
        setSearchQuery("");
        setSelectedGenre("all");
        setSelectedAddedBy("all");
        setSelectedDuration("all");
        setSortBy("default");
    };

    const handleSelectMovie = useCallback((movie: Movie) => {
        setSelectedMovieKey(getMediaKey(movie.id, movie.mediaType));
    }, []);

    const handleToggleVote = useCallback(
        (movie: Movie, userId: string) => {
            toggleWatchlistVote(movie.id, movie.mediaType === "tv" ? "tv" : "movie", userId);
        },
        [toggleWatchlistVote]
    );

    const handleRemoveMovie = useCallback(
        (movie: Movie) =>
            removeFromWatchlist(movie.id, movie.mediaType === "tv" ? "tv" : "movie"),
        [removeFromWatchlist]
    );

    return (
        <div className="space-y-6">
            {/* Cabeçalho da página */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="flex items-center gap-3 text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
                            <ListPlus size={20} />
                        </span>
                        Lista de Interesse
                    </h1>
                    <p className="mt-1.5 text-sm text-gray-500 dark:text-gray-400">
                        {hasActiveFilters
                            ? `Exibindo ${filteredWatchlist.length} de ${watchlist.length} ${watchlist.length === 1 ? "título" : "títulos"}`
                            : `${watchlist.length} ${watchlist.length === 1 ? "título" : "títulos"} na lista para assistir${matchCount > 0 ? ` · ${matchCount} ${matchCount === 1 ? "match" : "matches"}` : ""}`}
                    </p>
                </div>

                {/* Ações do cabeçalho */}
                <div className="flex items-center gap-2">
                    {watchlist.length > 0 && (
                        <button
                            type="button"
                            onClick={handleRefreshProviders}
                            disabled={syncingProviders}
                            title="Atualizar streamings disponíveis no Brasil (TMDB)"
                            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2.5 text-xs font-semibold text-gray-600 shadow-sm ring-1 ring-gray-200 transition-colors hover:bg-gray-50 hover:text-gray-900 disabled:opacity-60 dark:bg-card-dark dark:text-gray-300 dark:ring-gray-800 dark:hover:bg-gray-800 dark:hover:text-white"
                        >
                            <RefreshCw
                                size={14}
                                className={syncingProviders ? "animate-spin text-indigo-500" : ""}
                            />
                            <span className="hidden sm:inline">Streamings</span>
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => setRouletteOpen(true)}
                        disabled={watchlist.length === 0}
                        className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        <Dices size={18} />
                        Roleta
                    </button>
                </div>
            </div>

            {/* Busca para adicionar filmes */}
            <WatchlistSearch />

            {/* Filtros e Busca interna da Lista */}
            {watchlist.length > 0 && (
                <div className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200 dark:bg-card-dark dark:ring-gray-800">
                    {/* Filtro rápido de Tipo: Todos | Filmes | Séries + Apenas Matches */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="inline-flex w-fit rounded-xl bg-gray-100 p-1 dark:bg-gray-800/70">
                            {(
                                [
                                    { id: "all", label: "Todos", icon: null },
                                    { id: "movie", label: "Filmes", icon: Film },
                                    { id: "tv", label: "Séries", icon: Tv }
                                ] as const
                            ).map((opt) => {
                                const Icon = opt.icon;
                                const active = selectedMediaType === opt.id;
                                return (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => setSelectedMediaType(opt.id)}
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

                        {users.length === 2 && (
                            <button
                                type="button"
                                onClick={() => setMatchesOnly((prev) => !prev)}
                                aria-pressed={matchesOnly}
                                className={cn(
                                    "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all",
                                    matchesOnly
                                        ? "bg-rose-500 text-white shadow-sm shadow-rose-500/25"
                                        : "bg-gray-100 text-gray-600 hover:bg-rose-50 hover:text-rose-600 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                                )}
                            >
                                <Heart
                                    size={13}
                                    className={matchesOnly ? "fill-current" : ""}
                                />
                                Apenas Matches
                                {matchCount > 0 && (
                                    <span
                                        className={cn(
                                            "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                                            matchesOnly
                                                ? "bg-white/20 text-white"
                                                : "bg-rose-500/15 text-rose-600 dark:text-rose-300"
                                        )}
                                    >
                                        {matchCount}
                                    </span>
                                )}
                            </button>
                        )}
                    </div>

                    {/* Linha 1: Busca + Ordenação */}
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                        {/* Busca por título */}
                        <div className="relative min-w-[200px] flex-1">
                            <Search
                                size={16}
                                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                            />
                            <input
                                ref={searchInputRef}
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Filtrar por título na sua lista..."
                                className="w-full rounded-lg border-0 bg-white py-1.5 pl-9 pr-8 text-xs font-medium text-gray-900 shadow-sm ring-1 ring-inset ring-gray-200 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-600 dark:bg-gray-800 dark:text-gray-100 dark:ring-gray-700 dark:placeholder:text-gray-500 dark:focus:ring-indigo-500"
                            />
                            {searchQuery ? (
                                <button
                                    type="button"
                                    onClick={() => setSearchQuery("")}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                                    title="Limpar busca"
                                    aria-label="Limpar busca"
                                >
                                    <X size={14} />
                                </button>
                            ) : (
                                <kbd
                                    aria-hidden="true"
                                    className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-gray-400 sm:inline-block dark:border-gray-700 dark:bg-gray-900 dark:text-gray-500"
                                >
                                    /
                                </kbd>
                            )}
                        </div>

                        {/* Ordenação */}
                        <div className="w-full shrink-0 sm:w-48">
                            <DropdownSelect
                                value={sortBy}
                                options={sortOptions}
                                onChange={setSortBy}
                                ariaLabel="Ordenar lista de interesse"
                            />
                        </div>
                    </div>

                    {/* Linha 2: Filtros (Streaming BR, Gênero, Quem adicionou, Duração) */}
                    <div className="grid grid-cols-2 items-center gap-2 border-t border-gray-100 pt-2.5 sm:flex sm:flex-wrap sm:gap-2.5 dark:border-gray-800">
                        {/* Streaming (BR) */}
                        {availableProviders.length > 0 && (
                            <div className="min-w-0 sm:w-48">
                                <DropdownSelect
                                    value={selectedProvider}
                                    options={providerOptions}
                                    onChange={setSelectedProvider}
                                    ariaLabel="Filtrar por streaming disponível no Brasil"
                                />
                            </div>
                        )}

                        {/* Gênero */}
                        <div className="min-w-0 sm:w-48">
                            <DropdownSelect
                                value={selectedGenre}
                                options={genreOptions}
                                onChange={setSelectedGenre}
                                ariaLabel="Filtrar lista por gênero"
                            />
                        </div>

                        {/* Quem adicionou */}
                        {users.length === 2 && (
                            <div className="min-w-0 sm:w-52">
                                <DropdownSelect
                                    value={selectedAddedBy}
                                    options={addedByOptions}
                                    onChange={setSelectedAddedBy}
                                    ariaLabel="Filtrar por quem adicionou"
                                />
                            </div>
                        )}

                        {/* Duração */}
                        <div className="min-w-0 sm:w-44">
                            <DropdownSelect
                                value={selectedDuration}
                                options={durationOptions}
                                onChange={setSelectedDuration}
                                ariaLabel="Filtrar por duração"
                            />
                        </div>

                        {/* Botão limpar filtros */}
                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={clearFilters}
                                className="col-span-2 inline-flex items-center justify-center gap-1 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-100 sm:col-span-1 dark:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/20"
                            >
                                <FilterX size={13} />
                                Limpar
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* Grid de filmes */}
            {watchlist.length > 0 ? (
                filteredWatchlist.length > 0 ? (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4">
                        {filteredWatchlist.map((movie, index) => (
                            <MovieCard
                                key={getMediaKey(movie.id, movie.mediaType)}
                                movie={movie}
                                index={index}
                                users={users}
                                addedByUser={movie.addedBy ? userMap.get(movie.addedBy) : undefined}
                                onSelect={handleSelectMovie}
                                onToggleVote={handleToggleVote}
                                onRemove={handleRemoveMovie}
                            />
                        ))}
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center rounded-2xl bg-white py-16 text-center shadow-sm ring-1 ring-gray-200 dark:bg-card-dark dark:ring-gray-800">
                        <FilterX size={40} className="text-gray-300 dark:text-gray-600" />
                        <p className="mt-4 text-sm font-medium text-gray-700 dark:text-gray-300">
                            {matchesOnly
                                ? "Nenhum Match encontrado com os filtros selecionados."
                                : selectedMediaType === "movie"
                                ? "Nenhum filme encontrado com os filtros selecionados."
                                : selectedMediaType === "tv"
                                ? "Nenhuma série encontrada com os filtros selecionados."
                                : "Nenhum título encontrado com os filtros selecionados."}
                        </p>
                        <button
                            type="button"
                            onClick={clearFilters}
                            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-100 dark:bg-indigo-500/10 dark:text-indigo-400 dark:hover:bg-indigo-500/20"
                        >
                            <FilterX size={14} />
                            Limpar filtros
                        </button>
                    </div>
                )
            ) : (
                <div className="flex flex-col items-center justify-center rounded-2xl bg-white py-16 text-center shadow-sm ring-1 ring-gray-200 dark:bg-card-dark dark:ring-gray-800">
                    <ListPlus size={40} className="text-gray-300 dark:text-gray-600" />
                    <p className="mt-4 text-sm font-medium text-gray-500 dark:text-gray-400">
                        Nenhum título na lista de interesse ainda. Busque acima para adicionar.
                    </p>
                </div>
            )}

            {/* Modal de Detalhes do Filme na Watchlist */}
            {mountDetailModal && (
                <WatchlistDetailModal
                    open={Boolean(selectedMovie)}
                    onClose={() => setSelectedMovieKey(null)}
                    movie={selectedMovie}
                    users={users}
                    addedByUser={selectedMovie?.addedBy ? userMap.get(selectedMovie.addedBy) : undefined}
                    onToggleVote={handleToggleVote}
                    onRemove={removeFromWatchlist}
                />
            )}

            {/* Modal da Roleta */}
            {mountRouletteModal && (
                <RouletteModal
                    open={rouletteOpen}
                    onClose={() => setRouletteOpen(false)}
                    movies={watchlist}
                    users={users}
                    initialMediaType={selectedMediaType}
                    initialGenre={selectedGenre}
                    initialAddedBy={selectedAddedBy}
                    initialDuration={selectedDuration}
                    initialProvider={selectedProvider}
                    initialMatchesOnly={matchesOnly}
                />
            )}
        </div>
    );
}
