"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
    BookmarkPlus,
    CornerDownLeft,
    Film,
    FolderHeart,
    Globe,
    Heart,
    History,
    ListPlus,
    Loader2,
    PlusCircle,
    Search,
    Settings,
    Sparkles,
    Star,
    Tv,
    Users,
    X
} from "lucide-react";
import type { DbCollectionWithItems, HistoryEntry, MediaType, Movie } from "@/types";
import { useReviews } from "@/components/reviews/ReviewProvider";
import { PosterImage } from "@/components/ui/PosterImage";
import { getCollectionTheme } from "@/components/collections/collection-theme";
import { useLazyMount } from "@/lib/use-lazy-mount";
import {
    buildAddEntryUrl,
    buildHistoryEntries,
    getMediaKey,
    normalizeSearchText
} from "@/lib/utils";
import { cn } from "@/lib/cn";

const ReviewDetailModal = dynamic(
    () => import("@/components/history/ReviewDetailModal").then((m) => m.ReviewDetailModal),
    { ssr: false }
);

const WatchlistDetailModal = dynamic(
    () =>
        import("@/components/watchlist/WatchlistDetailModal").then(
            (m) => m.WatchlistDetailModal
        ),
    { ssr: false }
);

interface CommandPaletteProps {
    open: boolean;
    onClose: () => void;
}

type PaletteItem =
    | { kind: "action"; id: string; label: string; subtitle: string; href: string; icon: typeof PlusCircle }
    | { kind: "history"; id: string; entry: HistoryEntry; avgRating: number }
    | { kind: "watchlist"; id: string; movie: Movie; isMatch: boolean }
    | { kind: "collection"; id: string; collection: DbCollectionWithItems; watchedCount: number }
    | { kind: "tmdb"; id: string; movie: Movie };

const QUICK_ACTIONS = [
    {
        id: "action-add",
        label: "Adicionar registro",
        subtitle: "Registrar um filme ou série assistido",
        href: "/adicionar",
        keywords: "adicionar registrar novo filme serie nota avaliacao",
        icon: PlusCircle
    },
    {
        id: "action-history",
        label: "Ir para o Histórico",
        subtitle: "Diário, Galeria e Calendário do casal",
        href: "/",
        keywords: "historico diario galeria calendario inicio home",
        icon: History
    },
    {
        id: "action-watchlist",
        label: "Lista de Interesse & Roleta",
        subtitle: "Títulos para ver, matches e sorteio",
        href: "/lista-de-interesse",
        keywords: "lista interesse watchlist roleta sortear match streaming",
        icon: ListPlus
    },
    {
        id: "action-discover",
        label: "Descobrir sugestões",
        subtitle: "Recomendações intimistas a partir dos favoritos de vocês",
        href: "/descobrir",
        keywords: "descobrir recomendacoes sugestoes parecidos similares tmdb",
        icon: Sparkles
    },
    {
        id: "action-collections",
        label: "Coleções & Maratonas",
        subtitle: "Sagas, listas temáticas e progresso",
        href: "/colecoes",
        keywords: "colecoes maratonas sagas trilogias listas",
        icon: FolderHeart
    },
    {
        id: "action-profiles",
        label: "Perfis & Estatísticas",
        subtitle: "Sintonia, diretores, elenco, países e retrospectiva",
        href: "/perfis",
        keywords: "perfis estatisticas sintonia retrospectiva wrapped diretores paises",
        icon: Users
    },
    {
        id: "action-settings",
        label: "Configurações & Backup",
        subtitle: "Enriquecer TMDB, exportar JSON/SQLite e perfis",
        href: "/configuracoes",
        keywords: "configuracoes backup exportar importar tmdb enriquecer",
        icon: Settings
    }
] as const;

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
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
        removeFromWatchlist,
        toggleWatchlistVote
    } = useReviews();

    const [mounted, setMounted] = useState(false);
    const [query, setQuery] = useState("");
    const [activeIndex, setActiveIndex] = useState(0);
    const [tmdbResults, setTmdbResults] = useState<Movie[]>([]);
    const [searchingTmdb, setSearchingTmdb] = useState(false);
    const [addingWatchlistKey, setAddingWatchlistKey] = useState<string | null>(null);

    // Modais abertos diretamente a partir da busca global
    const [selectedReviewId, setSelectedReviewId] = useState<string | null>(null);
    const [selectedWatchlistKey, setSelectedWatchlistKey] = useState<string | null>(null);
    const mountReviewModal = useLazyMount(Boolean(selectedReviewId));
    const mountWatchlistModal = useLazyMount(Boolean(selectedWatchlistKey));

    const inputRef = useRef<HTMLInputElement | null>(null);
    const itemRefs = useRef<Map<number, HTMLElement>>(new Map());
    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        setMounted(true);
    }, []);

    // Foco e bloqueio de scroll ao abrir
    useEffect(() => {
        if (!open) {
            setQuery("");
            setActiveIndex(0);
            setTmdbResults([]);
            setSearchingTmdb(false);
            return;
        }

        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        const frame = window.requestAnimationFrame(() => {
            inputRef.current?.focus();
        });

        return () => {
            window.cancelAnimationFrame(frame);
            document.body.style.overflow = prevOverflow;
        };
    }, [open]);

    const needsHistory = open || Boolean(selectedReviewId);
    const historyEntries = useMemo(
        () => (needsHistory ? buildHistoryEntries(reviews, movies, users) : []),
        [needsHistory, reviews, movies, users]
    );

    const watchedKeySet = useMemo(() => {
        if (!open) return new Set<string>();
        const set = new Set<string>();
        for (const e of historyEntries) {
            set.add(getMediaKey(e.movie.id, e.review.mediaType || e.movie.mediaType));
        }
        return set;
    }, [open, historyEntries]);

    const watchlistKeySet = useMemo(
        () =>
            open
                ? new Set(watchlist.map((m) => getMediaKey(m.id, m.mediaType)))
                : new Set<string>(),
        [open, watchlist]
    );

    // Busca TMDB sob demanda quando o termo tiver >= 2 caracteres
    useEffect(() => {
        if (!open) return;
        if (debounceRef.current) clearTimeout(debounceRef.current);

        const trimmed = query.trim();
        if (trimmed.length < 2) {
            setTmdbResults([]);
            setSearchingTmdb(false);
            return;
        }

        const controller = new AbortController();
        setSearchingTmdb(true);

        debounceRef.current = setTimeout(async () => {
            try {
                const res = await fetch(
                    `/api/movies/search?type=multi&q=${encodeURIComponent(trimmed)}`,
                    { signal: controller.signal }
                );
                if (!res.ok) {
                    setTmdbResults([]);
                    return;
                }
                const data = await res.json();
                setTmdbResults(Array.isArray(data.results) ? data.results : []);
            } catch (err) {
                if ((err as Error)?.name !== "AbortError") {
                    setTmdbResults([]);
                }
            } finally {
                if (!controller.signal.aborted) {
                    setSearchingTmdb(false);
                }
            }
        }, 320);

        return () => {
            if (debounceRef.current) clearTimeout(debounceRef.current);
            controller.abort();
        };
    }, [open, query]);

    const normalizedQuery = normalizeSearchText(query);

    // 1. Histórico local (título, diretor, elenco, gênero ou plataforma)
    const matchedHistory = useMemo(() => {
        if (!normalizedQuery) return [];
        const matches: Array<{ entry: HistoryEntry; avgRating: number }> = [];
        for (const entry of historyEntries) {
            const haystack = normalizeSearchText(
                [
                    entry.movie.title,
                    ...(entry.movie.directors ?? []),
                    ...(entry.movie.cast ?? []),
                    ...(entry.movie.genres ?? []),
                    entry.review.platform ?? ""
                ].join(" ")
            );
            if (haystack.includes(normalizedQuery)) {
                matches.push({
                    entry,
                    avgRating: (entry.review.ratingUser1 + entry.review.ratingUser2) / 2
                });
                if (matches.length >= 5) break;
            }
        }
        return matches;
    }, [historyEntries, normalizedQuery]);

    // 2. Lista de Interesse local
    const matchedWatchlist = useMemo(() => {
        if (!normalizedQuery) return [];
        return watchlist
            .filter((m) => {
                const haystack = normalizeSearchText(
                    [m.title, ...(m.genres ?? [])].join(" ")
                );
                return haystack.includes(normalizedQuery);
            })
            .slice(0, 5)
            .map((movie) => ({
                movie,
                isMatch:
                    users.length === 2 &&
                    users.every((u) => (movie.votedByIds ?? []).includes(u.id))
            }));
    }, [watchlist, normalizedQuery, users]);

    // 3. Coleções locais
    const matchedCollections = useMemo(() => {
        if (!open) return [];
        const filtered = normalizedQuery
            ? collections.filter((c) => {
                  const haystack = normalizeSearchText(
                      `${c.name} ${c.description ?? ""}`
                  );
                  return haystack.includes(normalizedQuery);
              })
            : collections.slice(0, 3);

        return filtered.slice(0, 4).map((collection) => {
            const watchedCount = collection.items.filter((it) =>
                watchedKeySet.has(getMediaKey(it.tmdbId, it.mediaType))
            ).length;
            return { collection, watchedCount };
        });
    }, [open, collections, normalizedQuery, watchedKeySet]);

    // 4. Ações Rápidas
    const matchedActions = useMemo(() => {
        if (!normalizedQuery) return QUICK_ACTIONS;
        return QUICK_ACTIONS.filter((action) =>
            normalizeSearchText(
                `${action.label} ${action.subtitle} ${action.keywords}`
            ).includes(normalizedQuery)
        );
    }, [normalizedQuery]);

    // 5. Resultados TMDB (deduplicados contra Histórico e Lista já exibidos)
    const filteredTmdbResults = useMemo(() => {
        if (query.trim().length < 2) return [];
        const localShown = new Set<string>();
        matchedHistory.forEach((m) =>
            localShown.add(getMediaKey(m.entry.movie.id, m.entry.review.mediaType || m.entry.movie.mediaType))
        );
        matchedWatchlist.forEach((m) =>
            localShown.add(getMediaKey(m.movie.id, m.movie.mediaType))
        );

        return tmdbResults
            .filter((m) => !localShown.has(getMediaKey(m.id, m.mediaType)))
            .slice(0, 5);
    }, [tmdbResults, matchedHistory, matchedWatchlist, query]);

    // Lista linear unificada para navegação por teclado ↑ ↓ Enter
    const flatItems = useMemo<PaletteItem[]>(() => {
        const list: PaletteItem[] = [];

        if (normalizedQuery) {
            matchedHistory.forEach(({ entry, avgRating }) =>
                list.push({ kind: "history", id: `hist-${entry.review.id}`, entry, avgRating })
            );
            matchedWatchlist.forEach(({ movie, isMatch }) =>
                list.push({
                    kind: "watchlist",
                    id: `wl-${getMediaKey(movie.id, movie.mediaType)}`,
                    movie,
                    isMatch
                })
            );
            matchedCollections.forEach(({ collection, watchedCount }) =>
                list.push({
                    kind: "collection",
                    id: `col-${collection.id}`,
                    collection,
                    watchedCount
                })
            );
            matchedActions.forEach((action) =>
                list.push({
                    kind: "action",
                    id: action.id,
                    label: action.label,
                    subtitle: action.subtitle,
                    href: action.href,
                    icon: action.icon
                })
            );
            filteredTmdbResults.forEach((movie) =>
                list.push({
                    kind: "tmdb",
                    id: `tmdb-${getMediaKey(movie.id, movie.mediaType)}`,
                    movie
                })
            );
        } else {
            matchedActions.forEach((action) =>
                list.push({
                    kind: "action",
                    id: action.id,
                    label: action.label,
                    subtitle: action.subtitle,
                    href: action.href,
                    icon: action.icon
                })
            );
            matchedCollections.forEach(({ collection, watchedCount }) =>
                list.push({
                    kind: "collection",
                    id: `col-${collection.id}`,
                    collection,
                    watchedCount
                })
            );
        }

        return list;
    }, [
        normalizedQuery,
        matchedHistory,
        matchedWatchlist,
        matchedCollections,
        matchedActions,
        filteredTmdbResults
    ]);

    useEffect(() => {
        setActiveIndex(0);
    }, [query]);

    useEffect(() => {
        if (activeIndex >= flatItems.length && flatItems.length > 0) {
            setActiveIndex(flatItems.length - 1);
        }
    }, [activeIndex, flatItems.length]);

    useEffect(() => {
        if (!open) return;
        const el = itemRefs.current.get(activeIndex);
        el?.scrollIntoView({ block: "nearest" });
    }, [activeIndex, open]);

    const executeItem = useCallback(
        (item: PaletteItem) => {
            onClose();
            if (item.kind === "action") {
                router.push(item.href);
                return;
            }
            if (item.kind === "collection") {
                router.push(`/colecoes/${item.collection.id}`);
                return;
            }
            if (item.kind === "history") {
                setSelectedReviewId(item.entry.review.id);
                return;
            }
            if (item.kind === "watchlist") {
                setSelectedWatchlistKey(getMediaKey(item.movie.id, item.movie.mediaType));
                return;
            }
            if (item.kind === "tmdb") {
                router.push(
                    buildAddEntryUrl({
                        tmdbId: item.movie.id,
                        mediaType: item.movie.mediaType === "tv" ? "tv" : "movie"
                    })
                );
            }
        },
        [onClose, router]
    );

    // Teclado dentro da paleta (↑ ↓ Enter Escape)
    useEffect(() => {
        if (!open) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                onClose();
                return;
            }

            if (flatItems.length === 0) return;

            if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((prev) => (prev + 1) % flatItems.length);
            } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
            } else if (e.key === "Enter") {
                e.preventDefault();
                const target = flatItems[activeIndex];
                if (target) executeItem(target);
            }
        };

        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [open, flatItems, activeIndex, executeItem, onClose]);

    const handleQuickAddWatchlist = async (e: React.MouseEvent, movie: Movie) => {
        e.stopPropagation();
        const key = getMediaKey(movie.id, movie.mediaType);
        if (addingWatchlistKey || watchlistKeySet.has(key)) return;
        setAddingWatchlistKey(key);
        try {
            await addToWatchlist(movie, users[0]?.id);
        } finally {
            setAddingWatchlistKey(null);
        }
    };

    const selectedEntry = useMemo(
        () =>
            selectedReviewId
                ? historyEntries.find((e) => e.review.id === selectedReviewId) ?? null
                : null,
        [selectedReviewId, historyEntries]
    );

    const selectedWatchlistMovie = useMemo(
        () =>
            selectedWatchlistKey
                ? watchlist.find(
                      (m) => getMediaKey(m.id, m.mediaType) === selectedWatchlistKey
                  ) ?? null
                : null,
        [selectedWatchlistKey, watchlist]
    );

    const selectedWatchlistAddedBy = useMemo(
        () =>
            selectedWatchlistMovie?.addedBy
                ? users.find((u) => u.id === selectedWatchlistMovie.addedBy)
                : undefined,
        [selectedWatchlistMovie, users]
    );

    // Agrupa itens preservando seus índices exatos no array `flatItems`
    const sections = useMemo(() => {
        const order: Array<{
            key: PaletteItem["kind"];
            label: string;
            items: Array<{ item: PaletteItem; index: number }>;
        }> = [];
        const labelMap: Record<PaletteItem["kind"], string> = {
            history: "Histórico",
            watchlist: "Lista de Interesse",
            collection: "Coleções",
            action: "Ações Rápidas",
            tmdb: "Explorar no TMDB"
        };

        flatItems.forEach((item, index) => {
            const last = order[order.length - 1];
            if (last && last.key === item.kind) {
                last.items.push({ item, index });
            } else {
                order.push({
                    key: item.kind,
                    label: labelMap[item.kind],
                    items: [{ item, index }]
                });
            }
        });
        return order;
    }, [flatItems]);

    const registerItemRef = (index: number) => (el: HTMLElement | null) => {
        if (el) {
            itemRefs.current.set(index, el);
        } else {
            itemRefs.current.delete(index);
        }
    };

    const palettePortal =
        mounted && typeof document !== "undefined"
            ? createPortal(
                  <AnimatePresence>
                      {open && (
                          <div className="fixed inset-0 z-[110] flex items-start justify-center px-4 pt-[10vh] sm:pt-[12vh]">
                              {/* Backdrop */}
                              <motion.div
                                  initial={{ opacity: 0 }}
                                  animate={{ opacity: 1 }}
                                  exit={{ opacity: 0 }}
                                  transition={{ duration: 0.18 }}
                                  onClick={onClose}
                                  aria-hidden="true"
                                  className="fixed inset-0 bg-gray-950/65 backdrop-blur-sm"
                              />

                              {/* Painel da Paleta */}
                              <motion.div
                                  role="dialog"
                                  aria-modal="true"
                                  aria-label="Busca rápida global"
                                  initial={{ opacity: 0, scale: 0.96, y: -8 }}
                                  animate={{ opacity: 1, scale: 1, y: 0 }}
                                  exit={{ opacity: 0, scale: 0.97, y: -6 }}
                                  transition={{ duration: 0.18, ease: "easeOut" }}
                                  className="relative z-10 flex w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-gray-200/90 bg-white shadow-2xl shadow-gray-950/20 dark:border-white/10 dark:bg-card-dark dark:shadow-black/60"
                              >
                                  {/* Campo de busca */}
                                  <div className="relative flex items-center border-b border-gray-100 dark:border-gray-800">
                                      <Search
                                          size={18}
                                          className="pointer-events-none absolute left-4 text-gray-400"
                                      />
                                      <input
                                          ref={inputRef}
                                          type="text"
                                          value={query}
                                          onChange={(e) => setQuery(e.target.value)}
                                          placeholder="Buscar filmes, séries, diretores, coleções ou ações..."
                                          autoComplete="off"
                                          className="w-full border-0 bg-transparent py-3.5 pl-11 pr-20 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none dark:text-white dark:placeholder:text-gray-500"
                                      />
                                      <div className="absolute inset-y-0 right-3 flex items-center gap-1.5">
                                          {searchingTmdb ? (
                                              <Loader2
                                                  size={16}
                                                  className="animate-spin text-indigo-500"
                                              />
                                          ) : query ? (
                                              <button
                                                  type="button"
                                                  onClick={() => {
                                                      setQuery("");
                                                      inputRef.current?.focus();
                                                  }}
                                                  aria-label="Limpar busca"
                                                  className="rounded-md p-1 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800 dark:hover:text-gray-200"
                                              >
                                                  <X size={15} />
                                              </button>
                                          ) : null}
                                          <button
                                              type="button"
                                              onClick={onClose}
                                              className="hidden rounded-md border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-[10px] font-semibold text-gray-500 transition-colors hover:bg-gray-100 sm:inline-flex dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400"
                                          >
                                              ESC
                                          </button>
                                      </div>
                                  </div>

                                  {/* Resultados */}
                                  <div className="max-h-[58vh] overflow-y-auto p-2">
                                      {sections.length > 0 ? (
                                          <div className="space-y-3">
                                              {sections.map((section) => (
                                                  <div key={section.key}>
                                                      <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                                                          {section.label}
                                                      </p>
                                                      <ul className="space-y-0.5">
                                                          {section.items.map(({ item, index }) => {
                                                              const isActive = index === activeIndex;

                                                              if (item.kind === "action") {
                                                                  const Icon = item.icon;
                                                                  return (
                                                                      <li key={item.id}>
                                                                          <button
                                                                              ref={registerItemRef(index)}
                                                                              type="button"
                                                                              onMouseEnter={() => setActiveIndex(index)}
                                                                              onClick={() => executeItem(item)}
                                                                              className={cn(
                                                                                  "flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors",
                                                                                  isActive
                                                                                      ? "bg-indigo-50 text-indigo-900 dark:bg-indigo-500/15 dark:text-white"
                                                                                      : "text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-white/5"
                                                                              )}
                                                                          >
                                                                              <span
                                                                                  className={cn(
                                                                                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                                                                                      isActive
                                                                                          ? "bg-indigo-600 text-white"
                                                                                          : "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400"
                                                                                  )}
                                                                              >
                                                                                  <Icon size={15} />
                                                                              </span>
                                                                              <div className="min-w-0 flex-1">
                                                                                  <p className="truncate text-sm font-semibold">
                                                                                      {item.label}
                                                                                  </p>
                                                                                  <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                                                                                      {item.subtitle}
                                                                                  </p>
                                                                              </div>
                                                                              {isActive && (
                                                                                  <CornerDownLeft
                                                                                      size={14}
                                                                                      className="shrink-0 text-indigo-500 dark:text-indigo-400"
                                                                                  />
                                                                              )}
                                                                          </button>
                                                                      </li>
                                                                  );
                                                              }

                                                              if (item.kind === "collection") {
                                                                  const { theme, Icon } = getCollectionTheme(
                                                                      item.collection.color,
                                                                      item.collection.icon
                                                                  );
                                                                  return (
                                                                      <li key={item.id}>
                                                                          <button
                                                                              ref={registerItemRef(index)}
                                                                              type="button"
                                                                              onMouseEnter={() => setActiveIndex(index)}
                                                                              onClick={() => executeItem(item)}
                                                                              className={cn(
                                                                                  "flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors",
                                                                                  isActive
                                                                                      ? "bg-indigo-50 text-indigo-900 dark:bg-indigo-500/15 dark:text-white"
                                                                                      : "text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-white/5"
                                                                              )}
                                                                          >
                                                                              <span
                                                                                  className={cn(
                                                                                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                                                                                      theme.badge
                                                                                  )}
                                                                              >
                                                                                  <Icon size={15} />
                                                                              </span>
                                                                              <div className="min-w-0 flex-1">
                                                                                  <p className="truncate text-sm font-semibold">
                                                                                      {item.collection.name}
                                                                                  </p>
                                                                                  <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                                                                                      {item.watchedCount}/
                                                                                      {item.collection.items.length}{" "}
                                                                                      assistidos
                                                                                  </p>
                                                                              </div>
                                                                              {isActive && (
                                                                                  <CornerDownLeft
                                                                                      size={14}
                                                                                      className="shrink-0 text-indigo-500 dark:text-indigo-400"
                                                                                  />
                                                                              )}
                                                                          </button>
                                                                      </li>
                                                                  );
                                                              }

                                                              if (item.kind === "history") {
                                                                  const isTv =
                                                                      item.entry.review.mediaType === "tv" ||
                                                                      item.entry.movie.mediaType === "tv";
                                                                  return (
                                                                      <li key={item.id}>
                                                                          <button
                                                                              ref={registerItemRef(index)}
                                                                              type="button"
                                                                              onMouseEnter={() => setActiveIndex(index)}
                                                                              onClick={() => executeItem(item)}
                                                                              className={cn(
                                                                                  "flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors",
                                                                                  isActive
                                                                                      ? "bg-indigo-50 text-indigo-900 dark:bg-indigo-500/15 dark:text-white"
                                                                                      : "text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-white/5"
                                                                              )}
                                                                          >
                                                                              <div className="relative h-10 w-7 shrink-0 overflow-hidden rounded bg-gray-100 dark:bg-gray-800">
                                                                                  <PosterImage
                                                                                      posterPath={item.entry.movie.poster_path}
                                                                                      alt={item.entry.movie.title}
                                                                                      sizes="28px"
                                                                                      quality="w185"
                                                                                      isTv={isTv}
                                                                                      compactFallback
                                                                                  />
                                                                              </div>
                                                                              <div className="min-w-0 flex-1">
                                                                                  <p className="truncate text-sm font-semibold">
                                                                                      {item.entry.movie.title}
                                                                                  </p>
                                                                                  <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                                                                                      {isTv ? "Série" : "Filme"}
                                                                                      {item.entry.movie.release_date
                                                                                          ? ` · ${item.entry.movie.release_date.slice(0, 4)}`
                                                                                          : ""}
                                                                                      {item.entry.movie.directors?.length
                                                                                          ? ` · ${item.entry.movie.directors[0]}`
                                                                                          : ""}
                                                                                  </p>
                                                                              </div>
                                                                              <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-bold leading-none tabular-nums text-gray-800 dark:text-gray-200">
                                                                                  {item.avgRating.toFixed(1)}
                                                                                  <Star
                                                                                      size={11}
                                                                                      className="-translate-y-[0.5px] fill-gold-400 text-gold-400"
                                                                                  />
                                                                              </span>
                                                                          </button>
                                                                      </li>
                                                                  );
                                                              }

                                                              if (item.kind === "watchlist") {
                                                                  const isTv = item.movie.mediaType === "tv";
                                                                  return (
                                                                      <li key={item.id}>
                                                                          <button
                                                                              ref={registerItemRef(index)}
                                                                              type="button"
                                                                              onMouseEnter={() => setActiveIndex(index)}
                                                                              onClick={() => executeItem(item)}
                                                                              className={cn(
                                                                                  "flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors",
                                                                                  isActive
                                                                                      ? "bg-indigo-50 text-indigo-900 dark:bg-indigo-500/15 dark:text-white"
                                                                                      : "text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-white/5"
                                                                              )}
                                                                          >
                                                                              <div className="relative h-10 w-7 shrink-0 overflow-hidden rounded bg-gray-100 dark:bg-gray-800">
                                                                                  <PosterImage
                                                                                      posterPath={item.movie.poster_path}
                                                                                      alt={item.movie.title}
                                                                                      sizes="28px"
                                                                                      quality="w185"
                                                                                      isTv={isTv}
                                                                                      compactFallback
                                                                                  />
                                                                              </div>
                                                                              <div className="min-w-0 flex-1">
                                                                                  <p className="truncate text-sm font-semibold">
                                                                                      {item.movie.title}
                                                                                  </p>
                                                                                  <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                                                                                      Na Lista de Interesse
                                                                                      {item.movie.release_date
                                                                                          ? ` · ${item.movie.release_date.slice(0, 4)}`
                                                                                          : ""}
                                                                                  </p>
                                                                              </div>
                                                                              {item.isMatch && (
                                                                                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-600 dark:text-rose-300">
                                                                                      <Heart size={10} className="fill-current" />
                                                                                      Match
                                                                                  </span>
                                                                              )}
                                                                          </button>
                                                                      </li>
                                                                  );
                                                              }

                                                              // TMDB sob demanda
                                                              const isTv = item.movie.mediaType === "tv";
                                                              const key = getMediaKey(item.movie.id, item.movie.mediaType);
                                                              const alreadyInWatchlist = watchlistKeySet.has(key);
                                                              const isAdding = addingWatchlistKey === key;

                                                              return (
                                                                  <li key={item.id}>
                                                                      <div
                                                                          ref={registerItemRef(index)}
                                                                          onMouseEnter={() => setActiveIndex(index)}
                                                                          onClick={() => executeItem(item)}
                                                                          role="button"
                                                                          tabIndex={-1}
                                                                          className={cn(
                                                                              "flex w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors",
                                                                              isActive
                                                                                  ? "bg-indigo-50 text-indigo-900 dark:bg-indigo-500/15 dark:text-white"
                                                                                  : "text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-white/5"
                                                                          )}
                                                                      >
                                                                          <div className="relative h-10 w-7 shrink-0 overflow-hidden rounded bg-gray-100 dark:bg-gray-800">
                                                                              <PosterImage
                                                                                  posterPath={item.movie.poster_path}
                                                                                  alt={item.movie.title}
                                                                                  sizes="28px"
                                                                                  quality="w185"
                                                                                  isTv={isTv}
                                                                                  compactFallback
                                                                              />
                                                                          </div>
                                                                          <div className="min-w-0 flex-1">
                                                                              <p className="truncate text-sm font-semibold">
                                                                                  {item.movie.title}
                                                                              </p>
                                                                              <p className="flex items-center gap-1 truncate text-xs text-gray-500 dark:text-gray-400">
                                                                                  {isTv ? <Tv size={11} /> : <Film size={11} />}
                                                                                  <span>{isTv ? "Série" : "Filme"}</span>
                                                                                  {item.movie.release_date && (
                                                                                      <span>· {item.movie.release_date.slice(0, 4)}</span>
                                                                                  )}
                                                                                  <span className="inline-flex items-center gap-0.5 text-indigo-500 dark:text-indigo-400">
                                                                                      · <Globe size={10} /> TMDB
                                                                                  </span>
                                                                              </p>
                                                                          </div>
                                                                          {!alreadyInWatchlist && (
                                                                              <button
                                                                                  type="button"
                                                                                  disabled={isAdding}
                                                                                  onClick={(e) => handleQuickAddWatchlist(e, item.movie)}
                                                                                  title="Salvar na Lista de Interesse"
                                                                                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2 py-1 text-[11px] font-semibold text-gray-600 ring-1 ring-gray-200 transition-colors hover:bg-indigo-600 hover:text-white hover:ring-indigo-600 dark:bg-gray-800 dark:text-gray-300 dark:ring-gray-700 dark:hover:bg-indigo-500 dark:hover:text-white"
                                                                              >
                                                                                  {isAdding ? (
                                                                                      <Loader2 size={11} className="animate-spin" />
                                                                                  ) : (
                                                                                      <BookmarkPlus size={11} />
                                                                                  )}
                                                                                  Lista
                                                                              </button>
                                                                          )}
                                                                      </div>
                                                                  </li>
                                                              );
                                                          })}
                                                      </ul>
                                                  </div>
                                              ))}
                                          </div>
                                      ) : (
                                          <div className="py-10 text-center text-sm text-gray-400 dark:text-gray-500">
                                              {searchingTmdb
                                                  ? "Buscando no TMDB..."
                                                  : `Nenhum resultado encontrado para "${query.trim()}".`}
                                          </div>
                                      )}
                                  </div>

                                  {/* Rodapé com atalhos de teclado */}
                                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 bg-gray-50/70 px-4 py-2 text-[11px] text-gray-400 dark:border-gray-800 dark:bg-gray-900/40 dark:text-gray-500">
                                      <div className="flex items-center gap-3">
                                          <span className="inline-flex items-center gap-1">
                                              <kbd className="rounded border border-gray-200 bg-white px-1 py-0.5 text-[10px] font-semibold text-gray-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300">
                                                  ↑↓
                                              </kbd>
                                              navegar
                                          </span>
                                          <span className="inline-flex items-center gap-1">
                                              <kbd className="rounded border border-gray-200 bg-white px-1 py-0.5 text-[10px] font-semibold text-gray-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300">
                                                  ↵
                                              </kbd>
                                              abrir
                                          </span>
                                          <span className="inline-flex items-center gap-1">
                                              <kbd className="rounded border border-gray-200 bg-white px-1 py-0.5 text-[10px] font-semibold text-gray-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300">
                                                  Esc
                                              </kbd>
                                              fechar
                                          </span>
                                      </div>
                                      <span className="hidden sm:inline">
                                          Busque por título, diretor, elenco ou coleção
                                      </span>
                                  </div>
                              </motion.div>
                          </div>
                      )}
                  </AnimatePresence>,
                  document.body
              )
            : null;

    return (
        <>
            {palettePortal}

            {/* Modal de avaliação aberto a partir da busca rápida */}
            {users.length === 2 && mountReviewModal && (
                <ReviewDetailModal
                    open={Boolean(selectedEntry)}
                    onClose={() => setSelectedReviewId(null)}
                    entry={selectedEntry}
                    user1={users[0]}
                    user2={users[1]}
                    users={users}
                    onEdit={updateEntry}
                    onDelete={deleteEntry}
                />
            )}

            {/* Modal de item da watchlist aberto a partir da busca rápida */}
            {mountWatchlistModal && (
                <WatchlistDetailModal
                    open={Boolean(selectedWatchlistMovie)}
                    onClose={() => setSelectedWatchlistKey(null)}
                    movie={selectedWatchlistMovie}
                    addedByUser={selectedWatchlistAddedBy}
                    users={users}
                    onToggleVote={(movie, userId) =>
                        toggleWatchlistVote(
                            movie.id,
                            movie.mediaType === "tv" ? "tv" : "movie",
                            userId
                        )
                    }
                    onRemove={removeFromWatchlist}
                />
            )}
        </>
    );
}
