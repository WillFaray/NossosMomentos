"use client";

import { useEffect, useState } from "react";
import { Check, Clock, ExternalLink, Film, Heart, Loader2, PlayCircle, Sparkles, Trash2, Tv } from "lucide-react";
import Link from "next/link";
import type { MediaType, Movie, User } from "@/types";
import { Avatar } from "@/components/ui/Avatar";
import { Modal } from "@/components/ui/Modal";
import { PosterImage } from "@/components/ui/PosterImage";
import { AddToCollectionPopover } from "@/components/collections/AddToCollectionPopover";
import {
    StreamingBadges,
    TrailerButton,
    TrailerModal,
    useMediaExtras
} from "@/components/ui/TrailerModal";
import { cn } from "@/lib/cn";
import { buildAddEntryUrl } from "@/lib/utils";

interface WatchlistDetailModalProps {
    open: boolean;
    onClose: () => void;
    movie: Movie | null;
    addedByUser?: User;
    users?: User[];
    onToggleVote?: (movie: Movie, userId: string) => void;
    onRemove: (movieId: string, mediaType?: MediaType) => Promise<void>;
}

export function WatchlistDetailModal({
    open,
    onClose,
    movie,
    addedByUser,
    users = [],
    onToggleVote,
    onRemove
}: WatchlistDetailModalProps) {
    const [confirmRemove, setConfirmRemove] = useState(false);
    const [removing, setRemoving] = useState(false);
    const [trailerOpen, setTrailerOpen] = useState(false);

    useEffect(() => {
        if (!open) {
            setConfirmRemove(false);
            setTrailerOpen(false);
        }
    }, [open, movie?.id]);

    const isTv = movie?.mediaType === "tv";
    const {
        providers: fetchedProviders,
        trailer,
        loading: loadingExtras
    } = useMediaExtras(movie?.id, isTv ? "tv" : "movie", open && Boolean(movie));

    if (!movie) return null;

    const releaseYear = movie.release_date ? movie.release_date.slice(0, 4) : null;
    const providers =
        movie.watchProviders && movie.watchProviders.length > 0
            ? movie.watchProviders
            : fetchedProviders;
    const votedByIds = movie.votedByIds ?? [];
    const isMatch = users.length === 2 && users.every((u) => votedByIds.includes(u.id));

    const handleConfirmRemove = async () => {
        if (removing) return;
        setRemoving(true);
        try {
            await onRemove(movie.id, isTv ? "tv" : "movie");
            setConfirmRemove(false);
            onClose();
        } catch (err) {
            console.error("Erro ao remover da lista:", err);
        } finally {
            setRemoving(false);
        }
    };

    return (
        <>
            <Modal
                open={open}
                maxWidthClass="max-w-2xl"
                onClose={() => {
                    setConfirmRemove(false);
                    onClose();
                }}
            >
                <div className="flex max-h-[85vh] flex-col overflow-y-auto animate-slideUp sm:flex-row">
                    {/* Coluna lateral com pôster 2:3 real sem corte lateral */}
                    <div className="flex shrink-0 flex-col items-center justify-start gap-3 bg-gray-50/80 p-5 pb-0 sm:w-56 sm:p-6 dark:bg-white/[0.02]">
                        <div className="relative aspect-[2/3] w-40 overflow-hidden rounded-2xl bg-gray-200 shadow-md ring-1 ring-gray-200/80 sm:w-full dark:bg-gray-800 dark:ring-gray-700">
                            <PosterImage
                                posterPath={movie.poster_path}
                                alt={movie.title}
                                sizes="180px"
                                quality="w342"
                                priority
                                isTv={isTv}
                            />
                            {isMatch && (
                                <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-rose-500 to-amber-500 px-2 py-0.5 text-[10px] font-bold text-white shadow-md">
                                    <Heart size={10} className="fill-current" />
                                    Match!
                                </span>
                            )}
                        </div>

                        <TrailerButton
                            trailer={trailer}
                            loading={loadingExtras}
                            onClick={() => setTrailerOpen(true)}
                            className="w-40 justify-center sm:w-full"
                        />

                        <AddToCollectionPopover
                            align="left"
                            preferPlacement="top"
                            className="w-40 justify-center sm:w-full"
                            item={{
                                tmdbId: movie.id,
                                mediaType: isTv ? "tv" : "movie",
                                title: movie.title,
                                posterPath: movie.poster_path,
                                releaseDate: movie.release_date || null,
                                genres: movie.genres ?? [],
                                runtime: movie.runtime ?? null
                            }}
                        />
                    </div>

                    {/* Coluna de conteúdo + ações */}
                    <div className="flex min-w-0 flex-1 flex-col justify-between p-5 sm:p-6">
                        <div>
                            <div className="flex items-start justify-between gap-3 pr-9">
                                <div>
                                    <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                                        <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                                            {isTv ? <Tv size={11} /> : <Film size={11} />}
                                            {isTv ? "Série" : "Filme"}
                                        </span>
                                        {isTv && movie.numberOfSeasons && (
                                            <span className="rounded-md bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                                                {movie.numberOfSeasons}{" "}
                                                {movie.numberOfSeasons === 1 ? "temporada" : "temporadas"}
                                                {movie.numberOfEpisodes
                                                    ? ` (${movie.numberOfEpisodes} eps)`
                                                    : ""}
                                            </span>
                                        )}
                                    </div>
                                    <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                                        {movie.title}
                                        {releaseYear && (
                                            <span className="ml-1.5 text-sm font-normal text-gray-400 dark:text-gray-500">
                                                ({releaseYear})
                                            </span>
                                        )}
                                    </h3>
                                    {movie.genres.length > 0 && (
                                        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                                            {movie.genres.join(" · ")}
                                        </p>
                                    )}
                                </div>
                                <a
                                    href={`https://www.themoviedb.org/${isTv ? "tv" : "movie"}/${movie.id}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="Ver no TMDB"
                                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white"
                                >
                                    TMDB
                                    <ExternalLink size={12} />
                                </a>
                            </div>

                            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                                {movie.runtime && movie.runtime > 0 && (
                                    <span className="inline-flex items-center gap-1 rounded-md bg-gray-100 px-2 py-0.5 font-medium text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                                        <Clock size={11} />
                                        {isTv
                                            ? `~${movie.runtime}m por episódio`
                                            : Math.floor(movie.runtime / 60) > 0
                                            ? `${Math.floor(movie.runtime / 60)}h ${movie.runtime % 60}m`
                                            : `${movie.runtime}m`}
                                    </span>
                                )}

                                {addedByUser && (
                                    <span className="inline-flex items-center gap-1.5 rounded-md bg-gray-100 px-2 py-0.5 font-medium text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                                        <Avatar
                                            src={addedByUser.avatar}
                                            name={addedByUser.name}
                                            size="sm"
                                            className="h-4 w-4 text-[7px]"
                                        />
                                        Adicionado por {addedByUser.name.split(" ")[0]}
                                    </span>
                                )}
                            </div>

                            {/* Onde assistir (Streamings BR) */}
                            <div className="mt-4 rounded-xl bg-gray-50/80 p-3 ring-1 ring-gray-200/70 dark:bg-gray-800/40 dark:ring-gray-700/60">
                                <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                    Onde assistir (Streaming BR)
                                </p>
                                <StreamingBadges
                                    providers={providers}
                                    loading={loadingExtras && providers.length === 0}
                                    maxVisible={6}
                                />
                            </div>

                            {/* Voto de Match do Casal */}
                            {users.length === 2 && onToggleVote && (
                                <div
                                    className={cn(
                                        "mt-3 rounded-xl p-3 ring-1 transition-colors",
                                        isMatch
                                            ? "bg-gradient-to-r from-rose-500/10 to-amber-500/10 ring-rose-400/40 dark:from-rose-500/15 dark:to-amber-500/15"
                                            : "bg-gray-50/80 ring-gray-200/70 dark:bg-gray-800/40 dark:ring-gray-700/60"
                                    )}
                                >
                                    <div className="mb-2 flex items-center justify-between gap-2">
                                        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                            <Heart
                                                size={12}
                                                className={cn(
                                                    isMatch
                                                        ? "fill-rose-500 text-rose-500"
                                                        : "text-gray-400"
                                                )}
                                            />
                                            Quero ver logo
                                        </span>
                                        {isMatch && (
                                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-600 dark:text-rose-300">
                                                <Sparkles size={10} />
                                                Match do Casal!
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {users.map((u) => {
                                            const voted = votedByIds.includes(u.id);
                                            return (
                                                <button
                                                    key={u.id}
                                                    type="button"
                                                    onClick={() => onToggleVote(movie, u.id)}
                                                    aria-pressed={voted}
                                                    className={cn(
                                                        "inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all",
                                                        voted
                                                            ? "bg-rose-500 text-white shadow-sm shadow-rose-500/25 hover:bg-rose-600"
                                                            : "bg-white text-gray-600 ring-1 ring-gray-200 hover:ring-rose-300 dark:bg-card-dark dark:text-gray-300 dark:ring-gray-700 dark:hover:ring-rose-500/50"
                                                    )}
                                                >
                                                    <Avatar
                                                        src={u.avatar}
                                                        name={u.name}
                                                        size="sm"
                                                        className="h-4 w-4 text-[7px]"
                                                    />
                                                    {u.name.split(" ")[0]}
                                                    <Heart
                                                        size={12}
                                                        className={cn(
                                                            voted ? "fill-current" : "text-gray-400"
                                                        )}
                                                    />
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {/* Sinopse */}
                            {movie.overview ? (
                                <div className="mt-3 rounded-xl bg-gray-50/80 p-3 ring-1 ring-gray-200/70 dark:bg-gray-800/40 dark:ring-gray-700/60">
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                        Sinopse
                                    </p>
                                    <p className="mt-1.5 text-xs leading-relaxed text-gray-600 dark:text-gray-300">
                                        {movie.overview}
                                    </p>
                                </div>
                            ) : (
                                <p className="mt-3 text-xs text-gray-400 dark:text-gray-500">
                                    Sinopse não disponível para este título.
                                </p>
                            )}
                        </div>

                        {/* Ações */}
                        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-4 dark:border-gray-800">
                            {confirmRemove ? (
                                <div className="flex w-full flex-wrap items-center justify-between gap-3">
                                    <span className="text-xs font-medium text-red-600 dark:text-red-400">
                                        Remover {isTv ? "esta série" : "este filme"} da Lista de Interesse?
                                    </span>
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            disabled={removing}
                                            onClick={() => setConfirmRemove(false)}
                                            className="rounded-lg px-3 py-1.5 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
                                        >
                                            Cancelar
                                        </button>
                                        <button
                                            type="button"
                                            disabled={removing}
                                            onClick={handleConfirmRemove}
                                            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-500 disabled:opacity-60"
                                        >
                                            {removing && <Loader2 size={13} className="animate-spin" />}
                                            Confirmar
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => setConfirmRemove(true)}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-600 transition-colors hover:bg-red-100 dark:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/20"
                                    >
                                        <Trash2 size={13} />
                                        Remover
                                    </button>

                                    <div className="flex flex-wrap items-center gap-1.5">
                                        {isTv && (
                                            <Link
                                                href={buildAddEntryUrl({
                                                    tmdbId: movie.id,
                                                    mediaType: "tv",
                                                    mode: "watching",
                                                    from: "watchlist",
                                                    recommendedBy: movie.addedBy
                                                })}
                                                onClick={onClose}
                                                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/25"
                                            >
                                                <PlayCircle size={13} />
                                                Começar
                                            </Link>
                                        )}
                                        <Link
                                            href={buildAddEntryUrl({
                                                tmdbId: movie.id,
                                                mediaType: isTv ? "tv" : "movie",
                                                from: "watchlist",
                                                recommendedBy: movie.addedBy
                                            })}
                                            onClick={onClose}
                                            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-indigo-500"
                                        >
                                            <Check size={13} />
                                            Já assistimos! (Avaliar)
                                        </Link>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            </Modal>

            <TrailerModal
                open={trailerOpen}
                onClose={() => setTrailerOpen(false)}
                trailer={trailer}
                title={movie.title}
            />
        </>
    );
}
