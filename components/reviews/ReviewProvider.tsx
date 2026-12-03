"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type {
    AbandonSeriesInput,
    AddSeriesCheckinInput,
    AddSeriesProgressInput,
    CollectionItemInput,
    CompleteSeriesInput,
    CreateCollectionInput,
    DbCollectionItem,
    DbCollectionWithItems,
    DbMovieReview,
    DbSeriesCheckin,
    DbSeriesProgress,
    DbSeriesProgressWithCheckins,
    DbUser,
    DbWatchlistItem,
    MediaType,
    Movie,
    Review,
    UpdateCollectionInput,
    User
} from "@/types";
import {
    abandonSeriesProgress,
    addCollectionItem,
    addMovieReview,
    addSeriesCheckin,
    addSeriesProgress,
    addToWatchlist,
    completeSeriesProgress,
    createCollection,
    deleteCollection,
    deleteMovieReview,
    deleteSeriesCheckin,
    deleteSeriesProgress,
    enrichReviewsMetadata,
    removeCollectionItem,
    removeFromWatchlist,
    reorderCollectionItems,
    syncWatchlistProviders,
    toggleWatchlistVote,
    updateCollection,
    updateMovieReview,
    type EnrichMetadataResult
} from "@/lib/actions";

import { toAppReview, toAppUser, toMovieFromReview } from "@/lib/adapters";
import { getMediaKey } from "@/lib/utils";
import { Toast } from "@/components/ui/Toast";

export interface EntryInput {
    movie: Movie;
    dateWatched: string;
    ratingUser1: number;
    ratingUser2: number;
    textReview: string;
    textReviewUser1?: string | null;
    textReviewUser2?: string | null;
    recommendedBy: string;
    platform?: string;
    removeFromWatchlist?: boolean;
    mediaType?: MediaType | string;
    seasonNumber?: number | null;
    seasonName?: string | null;
    totalEpisodes?: number | null;
    episodesWatched?: number | null;
    runtimePerEpisode?: number | null;
    watchedDates?: string[] | string | null;
    status?: "completed" | "abandoned" | string;
    abandonedReason?: string | null;
    seriesProgressId?: string | null;
}

interface ReviewProviderValue {
    users: User[];
    movies: Movie[];
    reviews: Review[];
    watchlist: Movie[];
    seriesProgress: DbSeriesProgressWithCheckins[];
    allSeriesProgress: DbSeriesProgressWithCheckins[];
    collections: DbCollectionWithItems[];
    updateUser: (updated: User) => void;
    addEntry: (entry: EntryInput) => Promise<void>;
    updateEntry: (id: string, entry: EntryInput) => Promise<void>;
    deleteEntry: (id: string) => Promise<void>;
    enrichHistoryMetadata: (force?: boolean) => Promise<EnrichMetadataResult>;
    addToWatchlist: (movie: Movie, addedById?: string) => Promise<void>;
    removeFromWatchlist: (id: string, mediaType?: MediaType) => Promise<void>;
    toggleWatchlistVote: (id: string, mediaType: MediaType, userId: string) => Promise<void>;
    syncWatchlistProviders: (force?: boolean) => Promise<void>;
    createCollection: (input: CreateCollectionInput) => Promise<DbCollectionWithItems>;
    updateCollection: (id: string, input: UpdateCollectionInput) => Promise<DbCollectionWithItems>;
    deleteCollection: (id: string) => Promise<void>;
    addCollectionItem: (collectionId: string, item: CollectionItemInput) => Promise<DbCollectionItem>;
    removeCollectionItem: (collectionId: string, tmdbId: string, mediaType?: MediaType) => Promise<void>;
    reorderCollectionItems: (collectionId: string, orderedItemIds: string[]) => Promise<DbCollectionWithItems>;
    startSeriesProgress: (input: AddSeriesProgressInput) => Promise<DbSeriesProgress>;
    checkinSeries: (input: AddSeriesCheckinInput) => Promise<DbSeriesCheckin>;
    deleteCheckin: (checkinId: string) => Promise<void>;
    cancelSeriesProgress: (id: string) => Promise<void>;
    abandonSeries: (id: string, input: AbandonSeriesInput) => Promise<void>;
    completeSeries: (id: string, input: CompleteSeriesInput) => Promise<void>;
}

interface ReviewProviderProps {
    children: React.ReactNode;
    initialUsers: DbUser[];
    initialReviews: DbMovieReview[];
    initialWatchlist: DbWatchlistItem[];
    initialSeriesProgress?: DbSeriesProgressWithCheckins[];
    initialCollections?: DbCollectionWithItems[];
}

const ReviewContext = createContext<ReviewProviderValue | null>(null);

function toWatchlistMovie(item: DbWatchlistItem): Movie {
    return {
        id: item.tmdbId,
        title: item.title,
        poster_path: item.posterPath,
        release_date: item.releaseDate ?? "",
        overview: item.overview ?? undefined,
        runtime: item.runtime ?? undefined,
        addedBy: item.addedById ?? undefined,
        genres: item.genres,
        mediaType: item.mediaType ?? "movie",
        numberOfSeasons: item.numberOfSeasons ?? undefined,
        numberOfEpisodes: item.numberOfEpisodes ?? undefined,
        votedByIds: item.votedByIds ?? [],
        watchProviders: item.watchProviders ?? [],
        providersUpdatedAt: item.providersUpdatedAt ?? null
    };
}

function buildMovieDataMap(list: DbMovieReview[]): Map<string, Movie> {
    const map = new Map<string, Movie>();
    list.forEach((review) => {
        const movie = toMovieFromReview(review);
        const key = getMediaKey(movie.id, movie.mediaType);
        const existing = map.get(key);
        if (!existing) {
            map.set(key, movie);
        } else {
            map.set(key, {
                ...movie,
                runtime: existing.runtime ?? movie.runtime,
                overview: existing.overview || movie.overview,
                directors: existing.directors ?? movie.directors,
                cast: existing.cast ?? movie.cast,
                originCountries: existing.originCountries ?? movie.originCountries,
                originalLanguage: existing.originalLanguage ?? movie.originalLanguage
            });
        }
    });
    return map;
}

export function ReviewProvider({
    children,
    initialUsers,
    initialReviews,
    initialWatchlist,
    initialSeriesProgress = [],
    initialCollections = []
}: ReviewProviderProps) {
    const [users, setUsers] = useState<User[]>(() => initialUsers.map(toAppUser));
    const [reviews, setReviews] = useState<Review[]>(() => initialReviews.map(toAppReview));
    const [watchlist, setWatchlist] = useState<Movie[]>(() =>
        initialWatchlist.map(toWatchlistMovie)
    );
    const [allSeriesProgress, setAllSeriesProgress] = useState<DbSeriesProgressWithCheckins[]>(
        () => initialSeriesProgress
    );
    const [collections, setCollections] = useState<DbCollectionWithItems[]>(
        () => initialCollections
    );

    const [movieData, setMovieData] = useState<Map<string, Movie>>(() =>
        buildMovieDataMap(initialReviews)
    );

    const [toastState, setToastState] = useState<{
        message: string;
        variant: "success" | "error";
    } | null>(null);

    useEffect(() => {
        setUsers(initialUsers.map(toAppUser));
    }, [initialUsers]);

    useEffect(() => {
        setReviews(initialReviews.map(toAppReview));
        setMovieData(buildMovieDataMap(initialReviews));
    }, [initialReviews]);

    useEffect(() => {
        setWatchlist(initialWatchlist.map(toWatchlistMovie));
    }, [initialWatchlist]);

    useEffect(() => {
        setAllSeriesProgress(initialSeriesProgress);
    }, [initialSeriesProgress]);

    useEffect(() => {
        setCollections(initialCollections);
    }, [initialCollections]);

    const seriesProgress = useMemo(
        () => allSeriesProgress.filter((s) => s.status === "watching"),
        [allSeriesProgress]
    );

    const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        return () => {
            if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
        };
    }, []);

    const showToast = useCallback(
        (message: string, variant: "success" | "error", durationMs = 3500) => {
            setToastState({ message, variant });
            if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
            toastTimeoutRef.current = setTimeout(() => {
                setToastState((current) =>
                    current?.message === message ? null : current
                );
            }, durationMs);
        },
        []
    );

    const reportError = useCallback(
        (message: string) => showToast(message, "error", 5000),
        [showToast]
    );

    const reportSuccess = useCallback(
        (message: string) => showToast(message, "success", 3200),
        [showToast]
    );

    useEffect(() => {
        return () => {
            if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
        };
    }, []);

    const movies = useMemo<Movie[]>(() => {
        const seen = new Set<string>();
        const result: Movie[] = [];
        reviews.forEach((review) => {
            const key = getMediaKey(review.movieId, review.mediaType);
            if (seen.has(key)) return;
            const movie = movieData.get(key);
            if (movie) {
                seen.add(key);
                result.push(movie);
            }
        });
        return result;
    }, [reviews, movieData]);

    const upsertMovieData = useCallback((movie: Movie) => {
        setMovieData((prev) => {
            const next = new Map(prev);
            const key = getMediaKey(movie.id, movie.mediaType);
            const existing = prev.get(key);
            next.set(
                key,
                existing
                    ? {
                          ...existing,
                          ...movie,
                          directors: movie.directors ?? existing.directors,
                          cast: movie.cast ?? existing.cast,
                          originCountries: movie.originCountries ?? existing.originCountries,
                          originalLanguage: movie.originalLanguage ?? existing.originalLanguage
                      }
                    : movie
            );
            return next;
        });
    }, []);

    const addEntry = useCallback(async (entry: EntryInput) => {
        try {
            const shouldRemove = entry.removeFromWatchlist !== false;
            const mediaType = entry.mediaType || entry.movie.mediaType || "movie";
            const totalEpisodes = entry.totalEpisodes ?? entry.movie.numberOfEpisodes ?? null;
            const episodesWatched = entry.episodesWatched ?? totalEpisodes;
            const runtimePerEpisode = entry.runtimePerEpisode ?? entry.movie.runtimePerEpisode ?? null;
            const computedRuntime =
                mediaType === "tv" && episodesWatched && runtimePerEpisode
                    ? episodesWatched * runtimePerEpisode
                    : entry.movie.runtime;

            const dbReview = await addMovieReview({
                tmdbId: entry.movie.id,
                title: entry.movie.title,
                posterPath: entry.movie.poster_path,
                dateWatched: entry.dateWatched,
                ratingUser1: entry.ratingUser1,
                ratingUser2: entry.ratingUser2,
                textReview: entry.textReview,
                textReviewUser1: entry.textReviewUser1 ?? null,
                textReviewUser2: entry.textReviewUser2 ?? null,
                genres: entry.movie.genres,
                platform: entry.platform,
                runtime: computedRuntime,
                releaseDate: entry.movie.release_date,
                overview: entry.movie.overview,
                directors: entry.movie.directors,
                cast: entry.movie.cast,
                originCountries: entry.movie.originCountries,
                originalLanguage: entry.movie.originalLanguage,
                recommendedById: entry.recommendedBy,
                removeFromWatchlist: shouldRemove,
                mediaType,
                seasonNumber: entry.seasonNumber ?? null,
                seasonName: entry.seasonName ?? null,
                totalEpisodes,
                episodesWatched,
                runtimePerEpisode,
                watchedDates: entry.watchedDates ?? null,
                status: entry.status ?? "completed",
                abandonedReason: entry.abandonedReason ?? null,
                seriesProgressId: entry.seriesProgressId ?? null
            });

            upsertMovieData(toMovieFromReview(dbReview));
            setReviews((prev) => [
                toAppReview(dbReview),
                ...prev.filter((r) => r.id !== dbReview.id)
            ]);
            if (shouldRemove) {
                const targetKey = getMediaKey(dbReview.tmdbId, dbReview.mediaType);
                setWatchlist((prev) => prev.filter((m) => getMediaKey(m.id, m.mediaType) !== targetKey));
            }
            if (entry.seriesProgressId) {
                setAllSeriesProgress((prev) =>
                    prev.map((sp) =>
                        sp.id === entry.seriesProgressId
                            ? {
                                  ...sp,
                                  status: entry.status === "abandoned" ? "abandoned" : "completed",
                                  currentEpisode: episodesWatched ?? sp.currentEpisode
                              }
                            : sp
                    )
                );
            }
            reportSuccess(
                mediaType === "tv"
                    ? entry.status === "abandoned"
                        ? "Série registrada como abandonada no histórico!"
                        : "Temporada/série adicionada ao histórico!"
                    : "Filme adicionado ao histórico!"
            );
        } catch (error) {
            console.error("Erro ao salvar registro:", error);
            reportError("Não foi possível salvar o registro. Tente novamente.");
            throw error;
        }
    }, [reportError, reportSuccess, upsertMovieData]);

    const updateUserHandler = useCallback((updated: User) => {
        setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
    }, []);

    const addToWatchlistHandler = useCallback(async (movie: Movie, addedById?: string) => {
        try {
            let enrichedMovie = movie;
            const isTv = movie.mediaType === "tv";
            if (!enrichedMovie.runtime && !isTv) {
                try {
                    const res = await fetch(`/api/movies/${movie.id}`);
                    if (res.ok) {
                        const data = await res.json();
                        if (data.movie) {
                            enrichedMovie = {
                                ...movie,
                                runtime: data.movie.runtime ?? movie.runtime,
                                overview: data.movie.overview || movie.overview
                            };
                        }
                    }
                } catch {
                    // Continua com os dados básicos caso a consulta extra falhe
                }
            } else if (isTv && (!enrichedMovie.numberOfSeasons || !enrichedMovie.runtime)) {
                try {
                    const res = await fetch(`/api/tv/${movie.id}`);
                    if (res.ok) {
                        const data = await res.json();
                        const tv = data.tv || data.movie;
                        if (tv) {
                            enrichedMovie = {
                                ...movie,
                                runtime: tv.runtimePerEpisode ?? tv.runtime ?? movie.runtime,
                                overview: tv.overview || movie.overview,
                                numberOfSeasons: tv.numberOfSeasons ?? movie.numberOfSeasons,
                                numberOfEpisodes: tv.numberOfEpisodes ?? movie.numberOfEpisodes
                            };
                        }
                    }
                } catch {
                    // Continua com os dados básicos caso a consulta extra falhe
                }
            }

            // Busca streamings BR em paralelo ao adicionar na Lista de Interesse
            let initialProviders = enrichedMovie.watchProviders;
            if (!initialProviders) {
                try {
                    const extrasRes = await fetch(
                        `/api/media/${isTv ? "tv" : "movie"}/${enrichedMovie.id}/extras`
                    );
                    if (extrasRes.ok) {
                        const extrasData = await extrasRes.json();
                        if (Array.isArray(extrasData.providers)) {
                            initialProviders = extrasData.providers;
                        }
                    }
                } catch {
                    // Continua sem bloquear adição
                }
            }

            const created = await addToWatchlist({
                tmdbId: enrichedMovie.id,
                title: enrichedMovie.title || enrichedMovie.name || "Obra",
                posterPath: enrichedMovie.poster_path,
                genres: enrichedMovie.genres,
                runtime: enrichedMovie.runtime,
                releaseDate: enrichedMovie.release_date || enrichedMovie.first_air_date,
                overview: enrichedMovie.overview,
                addedById,
                mediaType: isTv ? "tv" : "movie",
                numberOfSeasons: enrichedMovie.numberOfSeasons,
                numberOfEpisodes: enrichedMovie.numberOfEpisodes,
                watchProviders: initialProviders
            });

            const watchlistMovie = toWatchlistMovie(created);
            const targetKey = getMediaKey(watchlistMovie.id, watchlistMovie.mediaType);
            setWatchlist((prev) => {
                if (prev.some((m) => getMediaKey(m.id, m.mediaType) === targetKey)) return prev;
                return [watchlistMovie, ...prev];
            });
            reportSuccess(
                `"${watchlistMovie.title}" ${isTv ? "adicionada" : "adicionado"} à Lista de Interesse.`
            );
        } catch (error) {
            console.error("Erro ao adicionar à lista de interesse:", error);
            reportError(`Não foi possível adicionar "${movie.title}" à lista.`);
            throw error;
        }
    }, [reportError, reportSuccess]);

    const updateEntryHandler = useCallback(async (id: string, entry: EntryInput) => {
        try {
            const mediaType = entry.mediaType || entry.movie.mediaType || "movie";
            const totalEpisodes = entry.totalEpisodes ?? entry.movie.numberOfEpisodes ?? null;
            const episodesWatched = entry.episodesWatched ?? totalEpisodes;
            const runtimePerEpisode = entry.runtimePerEpisode ?? entry.movie.runtimePerEpisode ?? null;
            const computedRuntime =
                mediaType === "tv" && episodesWatched && runtimePerEpisode
                    ? episodesWatched * runtimePerEpisode
                    : entry.movie.runtime;

            const dbReview = await updateMovieReview(id, {
                tmdbId: entry.movie.id,
                title: entry.movie.title,
                posterPath: entry.movie.poster_path,
                dateWatched: entry.dateWatched,
                ratingUser1: entry.ratingUser1,
                ratingUser2: entry.ratingUser2,
                textReview: entry.textReview,
                textReviewUser1: entry.textReviewUser1 ?? null,
                textReviewUser2: entry.textReviewUser2 ?? null,
                genres: entry.movie.genres,
                platform: entry.platform,
                runtime: computedRuntime,
                releaseDate: entry.movie.release_date,
                overview: entry.movie.overview,
                directors: entry.movie.directors,
                cast: entry.movie.cast,
                originCountries: entry.movie.originCountries,
                originalLanguage: entry.movie.originalLanguage,
                recommendedById: entry.recommendedBy,
                mediaType,
                seasonNumber: entry.seasonNumber ?? null,
                seasonName: entry.seasonName ?? null,
                totalEpisodes,
                episodesWatched,
                runtimePerEpisode,
                watchedDates: entry.watchedDates ?? null,
                status: entry.status ?? "completed",
                abandonedReason: entry.abandonedReason ?? null,
                seriesProgressId: entry.seriesProgressId ?? null
            });

            upsertMovieData(toMovieFromReview(dbReview));
            setReviews((prev) =>
                prev.map((r) => (r.id === id ? toAppReview(dbReview) : r))
            );
            reportSuccess("Registro atualizado com sucesso.");
        } catch (error) {
            console.error("Erro ao atualizar registro:", error);
            reportError("Não foi possível atualizar o registro. Tente novamente.");
            throw error;
        }
    }, [reportError, reportSuccess, upsertMovieData]);

    const deleteEntryHandler = useCallback(async (id: string) => {
        try {
            await deleteMovieReview(id);
            setReviews((prev) => prev.filter((r) => r.id !== id));
            reportSuccess("Registro excluído do Histórico.");
        } catch (error) {
            console.error("Erro ao excluir registro:", error);
            reportError("Não foi possível excluir o registro. Tente novamente.");
            throw error;
        }
    }, [reportError, reportSuccess]);

    const enrichHistoryMetadataHandler = useCallback(
        async (force = false) => {
            try {
                const result = await enrichReviewsMetadata(force);
                setReviews(result.reviews.map(toAppReview));
                setMovieData(buildMovieDataMap(result.reviews));

                if (result.totalPending === 0) {
                    reportSuccess("Todo o histórico já possui ficha técnica completa!");
                } else if (result.enrichedReviews > 0) {
                    reportSuccess(
                        `${result.enrichedReviews} ${
                            result.enrichedReviews === 1
                                ? "registro enriquecido"
                                : "registros enriquecidos"
                        } com dados do TMDB!`
                    );
                } else if (result.failedTitles > 0) {
                    reportError("Não foi possível consultar o TMDB para os títulos pendentes.");
                }
                return result;
            } catch (error) {
                console.error("Erro ao enriquecer ficha técnica:", error);
                const msg =
                    error instanceof Error
                        ? error.message
                        : "Não foi possível enriquecer o histórico via TMDB.";
                reportError(msg);
                throw error;
            }
        },
        [reportError, reportSuccess]
    );

    const removeFromWatchlistHandler = useCallback(async (id: string, mediaType?: MediaType) => {
        try {
            await removeFromWatchlist(id, mediaType);
            setWatchlist((prev) =>
                prev.filter((m) => {
                    if (m.id !== id) return true;
                    if (!mediaType) return false;
                    return (m.mediaType === "tv" ? "tv" : "movie") !== mediaType;
                })
            );
            reportSuccess("Item removido da Lista de Interesse.");
        } catch (error) {
            console.error("Erro ao remover da lista de interesse:", error);
            reportError("Não foi possível remover o item da lista.");
            throw error;
        }
    }, [reportError, reportSuccess]);

    const startSeriesProgressHandler = useCallback(
        async (input: AddSeriesProgressInput) => {
            try {
                const created = await addSeriesProgress(input);
                const withCheckins: DbSeriesProgressWithCheckins = {
                    ...created,
                    checkins: []
                };
                setAllSeriesProgress((prev) => [
                    withCheckins,
                    ...prev.filter((s) => s.id !== created.id)
                ]);
                if (input.removeFromWatchlist !== false) {
                    const targetKey = getMediaKey(created.tmdbId, "tv");
                    setWatchlist((prev) =>
                        prev.filter((m) => getMediaKey(m.id, m.mediaType) !== targetKey)
                    );
                }
                reportSuccess(`"${created.title}" adicionada em Assistindo no momento.`);
                return created;
            } catch (error) {
                console.error("Erro ao iniciar série em andamento:", error);
                reportError("Não foi possível iniciar o acompanhamento da série.");
                throw error;
            }
        },
        [reportError, reportSuccess]
    );

    const checkinSeriesHandler = useCallback(
        async (input: AddSeriesCheckinInput) => {
            try {
                const checkin = await addSeriesCheckin(input);
                setAllSeriesProgress((prev) =>
                    prev.map((sp) => {
                        if (sp.id !== input.seriesProgressId) return sp;
                        const updatedCurrent = Math.max(sp.currentEpisode, checkin.episodeEnd);
                        const updatedCheckins = [
                            checkin,
                            ...sp.checkins.filter((c) => c.id !== checkin.id)
                        ].sort((a, b) => b.dateWatched.localeCompare(a.dateWatched));
                        return {
                            ...sp,
                            currentEpisode: updatedCurrent,
                            updatedAt: new Date().toISOString(),
                            checkins: updatedCheckins
                        };
                    })
                );
                reportSuccess(`${checkin.episodeTag} registrado no Calendário!`);
                return checkin;
            } catch (error) {
                console.error("Erro ao registrar check-in da série:", error);
                const msg =
                    error instanceof Error
                        ? error.message
                        : "Não foi possível registrar os episódios assistidos.";
                reportError(msg);
                throw error;
            }
        },
        [reportError, reportSuccess]
    );

    const deleteCheckinHandler = useCallback(
        async (checkinId: string) => {
            try {
                const res = await deleteSeriesCheckin(checkinId);
                setAllSeriesProgress((prev) =>
                    prev.map((sp) => {
                        if (sp.id !== res.seriesProgressId) return sp;
                        return {
                            ...sp,
                            currentEpisode: res.currentEpisode,
                            updatedAt: new Date().toISOString(),
                            checkins: sp.checkins.filter((c) => c.id !== checkinId)
                        };
                    })
                );
                reportSuccess("Check-in desfeito e progresso atualizado.");
            } catch (error) {
                console.error("Erro ao excluir check-in:", error);
                const msg =
                    error instanceof Error
                        ? error.message
                        : "Não foi possível excluir o check-in.";
                reportError(msg);
                throw error;
            }
        },
        [reportError, reportSuccess]
    );

    const cancelSeriesProgressHandler = useCallback(
        async (id: string) => {
            try {
                await deleteSeriesProgress(id);
                setAllSeriesProgress((prev) => prev.filter((sp) => sp.id !== id));
                reportSuccess("Série removida de Assistindo no momento.");
            } catch (error) {
                console.error("Erro ao cancelar série em andamento:", error);
                reportError("Não foi possível remover a série em andamento.");
                throw error;
            }
        },
        [reportError, reportSuccess]
    );

    const abandonSeriesHandler = useCallback(
        async (id: string, input: AbandonSeriesInput) => {
            try {
                const dbReview = await abandonSeriesProgress(id, input);
                upsertMovieData(toMovieFromReview(dbReview));
                setReviews((prev) => [
                    toAppReview(dbReview),
                    ...prev.filter((r) => r.id !== dbReview.id)
                ]);
                setAllSeriesProgress((prev) =>
                    prev.map((sp) =>
                        sp.id === id
                            ? {
                                  ...sp,
                                  status: "abandoned",
                                  currentEpisode: dbReview.episodesWatched ?? sp.currentEpisode
                              }
                            : sp
                    )
                );
                reportSuccess("Abandono registrado no Diário.");
            } catch (error) {
                console.error("Erro ao abandonar série:", error);
                reportError("Não foi possível registrar o abandono da série.");
                throw error;
            }
        },
        [reportError, reportSuccess, upsertMovieData]
    );

    const completeSeriesHandler = useCallback(
        async (id: string, input: CompleteSeriesInput) => {
            try {
                const dbReview = await completeSeriesProgress(id, input);
                upsertMovieData(toMovieFromReview(dbReview));
                setReviews((prev) => [
                    toAppReview(dbReview),
                    ...prev.filter((r) => r.id !== dbReview.id)
                ]);
                if (input.removeFromWatchlist === true) {
                    const targetKey = getMediaKey(dbReview.tmdbId, "tv");
                    setWatchlist((prev) =>
                        prev.filter((m) => getMediaKey(m.id, m.mediaType) !== targetKey)
                    );
                }
                setAllSeriesProgress((prev) =>
                    prev.map((sp) =>
                        sp.id === id
                            ? {
                                  ...sp,
                                  status: "completed",
                                  currentEpisode: dbReview.episodesWatched ?? sp.totalEpisodes
                              }
                            : sp
                    )
                );
                reportSuccess("Temporada concluída e salva no Diário!");
            } catch (error) {
                console.error("Erro ao concluir temporada:", error);
                reportError("Não foi possível salvar a avaliação da temporada.");
                throw error;
            }
        },
        [reportError, reportSuccess, upsertMovieData]
    );

    const toggleWatchlistVoteHandler = useCallback(
        async (id: string, mediaType: MediaType, userId: string) => {
            const targetKey = getMediaKey(id, mediaType);
            // Atualização otimista para sensação instantânea
            let previousVotes: string[] = [];
            setWatchlist((prev) =>
                prev.map((m) => {
                    if (getMediaKey(m.id, m.mediaType) !== targetKey) return m;
                    previousVotes = m.votedByIds ?? [];
                    const hasVoted = previousVotes.includes(userId);
                    const nextVotes = hasVoted
                        ? previousVotes.filter((u) => u !== userId)
                        : [...previousVotes, userId];
                    return { ...m, votedByIds: nextVotes };
                })
            );

            try {
                const updated = await toggleWatchlistVote(id, mediaType, userId);
                const mapped = toWatchlistMovie(updated);
                setWatchlist((prev) =>
                    prev.map((m) =>
                        getMediaKey(m.id, m.mediaType) === targetKey ? mapped : m
                    )
                );
            } catch (error) {
                console.error("Erro ao atualizar voto:", error);
                // Rollback otimista
                setWatchlist((prev) =>
                    prev.map((m) =>
                        getMediaKey(m.id, m.mediaType) === targetKey
                            ? { ...m, votedByIds: previousVotes }
                            : m
                    )
                );
                reportError("Não foi possível salvar o voto na Lista de Interesse.");
            }
        },
        [reportError]
    );

    const syncWatchlistProvidersHandler = useCallback(
        async (force = false) => {
            try {
                const refreshed = await syncWatchlistProviders(force);
                setWatchlist(refreshed.map(toWatchlistMovie));
                if (force) {
                    reportSuccess("Streamings atualizados com o TMDB (Brasil).");
                }
            } catch (error) {
                console.error("Erro ao sincronizar streamings:", error);
                if (force) {
                    reportError("Não foi possível atualizar os streamings agora.");
                }
            }
        },
        [reportError, reportSuccess]
    );

    const createCollectionHandler = useCallback(
        async (input: CreateCollectionInput) => {
            try {
                const created = await createCollection(input);
                setCollections((prev) => [created, ...prev.filter((c) => c.id !== created.id)]);
                reportSuccess(`Coleção "${created.name}" criada!`);
                return created;
            } catch (error) {
                console.error("Erro ao criar coleção:", error);
                reportError(
                    error instanceof Error ? error.message : "Não foi possível criar a coleção."
                );
                throw error;
            }
        },
        [reportError, reportSuccess]
    );

    const updateCollectionHandler = useCallback(
        async (id: string, input: UpdateCollectionInput) => {
            try {
                const updated = await updateCollection(id, input);
                setCollections((prev) => prev.map((c) => (c.id === id ? updated : c)));
                reportSuccess("Coleção atualizada.");
                return updated;
            } catch (error) {
                console.error("Erro ao atualizar coleção:", error);
                reportError("Não foi possível atualizar a coleção.");
                throw error;
            }
        },
        [reportError, reportSuccess]
    );

    const deleteCollectionHandler = useCallback(
        async (id: string) => {
            try {
                await deleteCollection(id);
                setCollections((prev) => prev.filter((c) => c.id !== id));
                reportSuccess("Coleção excluída.");
            } catch (error) {
                console.error("Erro ao excluir coleção:", error);
                reportError("Não foi possível excluir a coleção.");
                throw error;
            }
        },
        [reportError, reportSuccess]
    );

    const addCollectionItemHandler = useCallback(
        async (collectionId: string, item: CollectionItemInput) => {
            try {
                const created = await addCollectionItem(collectionId, item);
                setCollections((prev) =>
                    prev.map((c) =>
                        c.id === collectionId ? { ...c, items: [...c.items, created] } : c
                    )
                );
                reportSuccess(`"${created.title}" adicionado à coleção.`);
                return created;
            } catch (error) {
                console.error("Erro ao adicionar item à coleção:", error);
                reportError(
                    error instanceof Error ? error.message : "Não foi possível adicionar à coleção."
                );
                throw error;
            }
        },
        [reportError, reportSuccess]
    );

    const removeCollectionItemHandler = useCallback(
        async (collectionId: string, tmdbId: string, mediaType: MediaType = "movie") => {
            try {
                await removeCollectionItem(collectionId, tmdbId, mediaType);
                const targetKey = getMediaKey(tmdbId, mediaType);
                setCollections((prev) =>
                    prev.map((c) =>
                        c.id === collectionId
                            ? {
                                  ...c,
                                  items: c.items.filter(
                                      (it) => getMediaKey(it.tmdbId, it.mediaType) !== targetKey
                                  )
                              }
                            : c
                    )
                );
                reportSuccess("Título removido da coleção.");
            } catch (error) {
                console.error("Erro ao remover item da coleção:", error);
                reportError("Não foi possível remover o título da coleção.");
                throw error;
            }
        },
        [reportError, reportSuccess]
    );

    const reorderCollectionItemsHandler = useCallback(
        async (collectionId: string, orderedItemIds: string[]) => {
            let previousItems: DbCollectionItem[] | null = null;
            setCollections((prev) =>
                prev.map((c) => {
                    if (c.id !== collectionId) return c;
                    previousItems = c.items;
                    const byId = new Map(c.items.map((it) => [it.id, it]));
                    const nextItems: DbCollectionItem[] = [];
                    const seen = new Set<string>();
                    for (const id of orderedItemIds) {
                        const found = byId.get(id);
                        if (found && !seen.has(id)) {
                            seen.add(id);
                            nextItems.push({ ...found, position: nextItems.length });
                        }
                    }
                    for (const it of c.items) {
                        if (!seen.has(it.id)) {
                            nextItems.push({ ...it, position: nextItems.length });
                        }
                    }
                    return { ...c, items: nextItems };
                })
            );

            try {
                const updated = await reorderCollectionItems(collectionId, orderedItemIds);
                setCollections((prev) => prev.map((c) => (c.id === collectionId ? updated : c)));
                return updated;
            } catch (error) {
                console.error("Erro ao reordenar coleção:", error);
                if (previousItems) {
                    const snapshot = previousItems;
                    setCollections((prev) =>
                        prev.map((c) => (c.id === collectionId ? { ...c, items: snapshot } : c))
                    );
                }
                reportError("Não foi possível salvar a nova ordem da coleção.");
                throw error;
            }
        },
        [reportError]
    );

    const contextValue = useMemo<ReviewProviderValue>(() => ({
        users,
        movies,
        reviews,
        watchlist,
        seriesProgress,
        allSeriesProgress,
        collections,
        updateUser: updateUserHandler,
        addEntry,
        updateEntry: updateEntryHandler,
        deleteEntry: deleteEntryHandler,
        enrichHistoryMetadata: enrichHistoryMetadataHandler,
        addToWatchlist: addToWatchlistHandler,
        removeFromWatchlist: removeFromWatchlistHandler,
        toggleWatchlistVote: toggleWatchlistVoteHandler,
        syncWatchlistProviders: syncWatchlistProvidersHandler,
        createCollection: createCollectionHandler,
        updateCollection: updateCollectionHandler,
        deleteCollection: deleteCollectionHandler,
        addCollectionItem: addCollectionItemHandler,
        removeCollectionItem: removeCollectionItemHandler,
        reorderCollectionItems: reorderCollectionItemsHandler,
        startSeriesProgress: startSeriesProgressHandler,
        checkinSeries: checkinSeriesHandler,
        deleteCheckin: deleteCheckinHandler,
        cancelSeriesProgress: cancelSeriesProgressHandler,
        abandonSeries: abandonSeriesHandler,
        completeSeries: completeSeriesHandler
    }), [
        users,
        movies,
        reviews,
        watchlist,
        seriesProgress,
        allSeriesProgress,
        collections,
        updateUserHandler,
        addEntry,
        updateEntryHandler,
        deleteEntryHandler,
        enrichHistoryMetadataHandler,
        addToWatchlistHandler,
        removeFromWatchlistHandler,
        toggleWatchlistVoteHandler,
        syncWatchlistProvidersHandler,
        createCollectionHandler,
        updateCollectionHandler,
        deleteCollectionHandler,
        addCollectionItemHandler,
        removeCollectionItemHandler,
        reorderCollectionItemsHandler,
        startSeriesProgressHandler,
        checkinSeriesHandler,
        deleteCheckinHandler,
        cancelSeriesProgressHandler,
        abandonSeriesHandler,
        completeSeriesHandler
    ]);

    return (
        <ReviewContext.Provider value={contextValue}>
            {children}
            <Toast
                open={Boolean(toastState)}
                message={toastState?.message ?? ""}
                variant={toastState?.variant ?? "success"}
                onClose={() => setToastState(null)}
            />
        </ReviewContext.Provider>
    );
}

export function useReviews(): ReviewProviderValue {
    const ctx = useContext(ReviewContext);
    if (!ctx) {
        throw new Error("useReviews deve ser usado dentro de <ReviewProvider>");
    }
    return ctx;
}
