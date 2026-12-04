"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
    CalendarDays,
    Check,
    Clapperboard,
    Clock,
    ExternalLink,
    FlagOff,
    Globe,
    Loader2,
    Pencil,
    PlayCircle,
    RotateCcw,
    Share2,
    Sparkles,
    Trash2,
    Tv,
    UserCheck,
    Users
} from "lucide-react";
import Link from "next/link";
import type { HistoryEntry, User } from "@/types";
import { formatDate } from "@/lib/utils";
import { getCountryInfo, getLanguageName } from "@/lib/countries";
import { formatDuration, getEntryDurationMinutes } from "@/lib/runtime";
import { useLazyMount } from "@/lib/use-lazy-mount";
import { Avatar } from "@/components/ui/Avatar";
import { CountryFlag } from "@/components/ui/CountryFlag";
import { Modal } from "@/components/ui/Modal";
import { PosterImage } from "@/components/ui/PosterImage";
import { StarRating } from "@/components/ui/StarRating";
import { AddToCollectionPopover } from "@/components/collections/AddToCollectionPopover";
import {
    StreamingBadges,
    TrailerButton,
    TrailerModal,
    useMediaExtras
} from "@/components/ui/TrailerModal";
import type { EntryInput } from "@/components/reviews/ReviewProvider";

const EditReviewModal = dynamic(
    () => import("./EditReviewModal").then((m) => m.EditReviewModal),
    { ssr: false }
);

interface ReviewDetailModalProps {
    open: boolean;
    onClose: () => void;
    entry: HistoryEntry | null;
    user1: User;
    user2: User;
    users: User[];
    onEdit: (id: string, entry: EntryInput) => Promise<void>;
    onDelete: (id: string) => Promise<void>;
}

export function ReviewDetailModal({
    open,
    onClose,
    entry,
    user1,
    user2,
    users,
    onEdit,
    onDelete
}: ReviewDetailModalProps) {
    const [editOpen, setEditOpen] = useState(false);
    const [trailerOpen, setTrailerOpen] = useState(false);
    const mountEditModal = useLazyMount(editOpen);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [sharingCard, setSharingCard] = useState(false);
    const [shareDone, setShareDone] = useState(false);

    // Reseta estados internos ao fechar ou alternar entre obras
    useEffect(() => {
        if (!open) {
            setConfirmDelete(false);
            setEditOpen(false);
            setTrailerOpen(false);
            setDeleting(false);
            setSharingCard(false);
            setShareDone(false);
        }
    }, [open, entry?.review.id]);

    const parsedWatchedDates = useMemo(() => {
        if (!entry?.review.watchedDates) return [];
        if (Array.isArray(entry.review.watchedDates)) {
            return [...entry.review.watchedDates].sort();
        }
        if (typeof entry.review.watchedDates === "string") {
            try {
                const parsed = JSON.parse(entry.review.watchedDates);
                if (Array.isArray(parsed)) return [...parsed].sort();
            } catch {
                // ignora
            }
        }
        return [];
    }, [entry]);

    const handleDelete = async () => {
        if (!entry || deleting) return;
        setDeleting(true);
        try {
            await onDelete(entry.review.id);
            setConfirmDelete(false);
            onClose();
        } catch (error) {
            console.error("Erro ao excluir registro:", error);
        } finally {
            setDeleting(false);
        }
    };

    const handleShareCard = async () => {
        if (!entry || sharingCard) return;
        setSharingCard(true);
        setShareDone(false);
        try {
            const { exportSessionCardPng } = await import("@/lib/card-export");
            await exportSessionCardPng(entry, user1, user2);
            setShareDone(true);
            window.setTimeout(() => setShareDone(false), 3000);
        } catch (error) {
            console.error("Erro ao gerar card PNG da sessão:", error);
        } finally {
            setSharingCard(false);
        }
    };

    const isTv =
        entry?.review.mediaType === "tv" || entry?.movie.mediaType === "tv";
    const isAbandoned = entry?.review.status === "abandoned";
    const durationInfo = useMemo(
        () => (entry ? getEntryDurationMinutes(entry) : { minutes: 0, isEstimated: false }),
        [entry]
    );
    const {
        providers: streamProviders,
        trailer,
        loading: loadingExtras
    } = useMediaExtras(entry?.movie.id, isTv ? "tv" : "movie", open && Boolean(entry));

    const directors = useMemo(
        () =>
            (entry?.movie.directors?.length
                ? entry.movie.directors
                : entry?.review.directors) ?? [],
        [entry]
    );
    const castList = useMemo(
        () => (entry?.movie.cast?.length ? entry.movie.cast : entry?.review.cast) ?? [],
        [entry]
    );
    const originCountries = useMemo(
        () =>
            (entry?.movie.originCountries?.length
                ? entry.movie.originCountries
                : entry?.review.originCountries) ?? [],
        [entry]
    );
    const originalLanguage =
        entry?.movie.originalLanguage || entry?.review.originalLanguage || null;
    const hasTechnicalInfo =
        directors.length > 0 ||
        castList.length > 0 ||
        originCountries.length > 0 ||
        Boolean(originalLanguage);

    return (
        <>
            <Modal open={open} onClose={onClose} maxWidthClass="max-w-2xl">
                {entry && (
                    <div className="flex max-h-[85vh] flex-col overflow-y-auto animate-slideUp sm:flex-row">
                        {/* Poster em proporção 2:3 real sem corte lateral */}
                        <div className="flex shrink-0 flex-col items-center justify-start bg-gray-50/80 p-5 pb-0 sm:w-56 sm:p-6 dark:bg-white/[0.02]">
                            <div className="relative aspect-[2/3] w-40 overflow-hidden rounded-2xl bg-gray-200 shadow-md ring-1 ring-gray-200/80 sm:w-full dark:bg-gray-800 dark:ring-gray-700">
                                <PosterImage
                                    posterPath={entry.movie.poster_path}
                                    alt={entry.movie.title}
                                    sizes="180px"
                                    quality="w342"
                                    priority
                                    isTv={isTv}
                                />
                            </div>
                        </div>

                        {/* Conteúdo */}
                        <div className="flex flex-1 flex-col justify-between p-5 sm:p-6">
                            <div>
                                <div className="flex items-start justify-between gap-3 pr-9">
                                    <div>
                                        <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                                            {isTv && (
                                                <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                                                    <Tv size={11} />
                                                    {entry.review.seasonName ||
                                                        (entry.review.seasonNumber
                                                            ? `${entry.review.seasonNumber}ª Temporada`
                                                            : "Série")}
                                                </span>
                                            )}
                                            {isTv && entry.review.episodesWatched && (
                                                <span className="rounded-md bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                                                    {entry.review.episodesWatched}
                                                    {entry.review.totalEpisodes
                                                        ? `/${entry.review.totalEpisodes}`
                                                        : ""}{" "}
                                                    eps
                                                </span>
                                            )}
                                            {isAbandoned && (
                                                <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                                                    <FlagOff size={11} />
                                                    Abandonada
                                                    {entry.review.abandonedReason
                                                        ? `: ${entry.review.abandonedReason}`
                                                        : ""}
                                                </span>
                                            )}
                                        </div>

                                        <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100">
                                            {entry.movie.title}
                                            {entry.movie.release_date && (
                                                <span className="ml-1.5 text-sm font-normal text-gray-400 dark:text-gray-500">
                                                    ({entry.movie.release_date.slice(0, 4)})
                                                </span>
                                            )}
                                        </h3>
                                        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                                            {entry.movie.genres.join(" · ")}
                                        </p>
                                    </div>
                                    <a
                                        href={`https://www.themoviedb.org/${isTv ? "tv" : "movie"}/${entry.movie.id}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white"
                                        title="Ver ficha completa no TMDB"
                                    >
                                        <span>TMDB</span>
                                        <ExternalLink size={12} />
                                    </a>
                                </div>

                                <div className="mt-3 flex flex-wrap items-center gap-2.5 text-sm text-gray-600 dark:text-gray-300">
                                    <span className="inline-flex items-center gap-1.5">
                                        <CalendarDays size={14} className="text-gray-400" />
                                        {parsedWatchedDates.length > 1
                                            ? `Assistido de ${formatDate(parsedWatchedDates[0])} a ${formatDate(parsedWatchedDates[parsedWatchedDates.length - 1])} (${parsedWatchedDates.length} dias)`
                                            : `Assistido em ${formatDate(entry.review.dateWatched)}`}
                                    </span>
                                    {entry.isRewatch && !isTv && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2.5 py-0.5 text-xs font-semibold text-purple-700 dark:bg-purple-500/10 dark:text-purple-300">
                                            <RotateCcw size={12} />
                                            {entry.sessionNumber}ª sessão ({entry.totalSessions} no total)
                                        </span>
                                    )}
                                    {durationInfo.minutes > 0 && (
                                        <span className="inline-flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400">
                                            <Clock size={12} />
                                            {formatDuration(durationInfo.minutes)}
                                            {isTv && entry.review.runtimePerEpisode
                                                ? ` (~${entry.review.runtimePerEpisode}m/ep)`
                                                : ` (${durationInfo.minutes} min)`}
                                        </span>
                                    )}
                                    {entry.review.platform && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300">
                                            <Tv size={12} />
                                            {entry.review.platform}
                                        </span>
                                    )}
                                </div>

                                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
                                    <div className="flex items-center gap-2">
                                        <Avatar
                                            src={entry.recommender.avatar}
                                            name={entry.recommender.name}
                                            size="sm"
                                            className="h-5 w-5 text-[9px]"
                                        />
                                        <UserCheck size={13} className="text-gray-400" />
                                        Recomendado por {entry.recommender.name}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <AddToCollectionPopover
                                            align="left"
                                            item={{
                                                tmdbId: entry.movie.id,
                                                mediaType: isTv ? "tv" : "movie",
                                                title: entry.movie.title,
                                                posterPath: entry.movie.poster_path,
                                                releaseDate: entry.movie.release_date || null,
                                                genres: entry.movie.genres ?? [],
                                                runtime: entry.movie.runtime ?? null
                                            }}
                                        />
                                        <TrailerButton
                                            trailer={trailer}
                                            loading={loadingExtras}
                                            onClick={() => setTrailerOpen(true)}
                                        />
                                        {(entry.review.ratingUser1 + entry.review.ratingUser2) / 2 >= 4 && (
                                            <Link
                                                href={`/descobrir?seed=${encodeURIComponent(entry.review.id)}`}
                                                onClick={onClose}
                                                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200/80 transition-colors hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-500/30 dark:hover:bg-indigo-500/25"
                                                title="Descobrir títulos parecidos com este favorito"
                                            >
                                                <Sparkles size={13} />
                                                Parecidos
                                            </Link>
                                        )}
                                    </div>
                                </div>

                                {/* Streamings disponíveis no Brasil (flatrate TMDB) */}
                                {streamProviders.length > 0 && (
                                    <div className="mt-3.5 rounded-xl bg-gray-50/80 p-3 ring-1 ring-gray-200/70 dark:bg-gray-800/40 dark:ring-gray-700/60">
                                        <h4 className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                            Disponível em streaming (BR)
                                        </h4>
                                        <StreamingBadges providers={streamProviders} maxVisible={5} />
                                    </div>
                                )}

                                {/* Sinopse oficial do TMDB */}
                                {entry.movie.overview && (
                                    <div className="mt-3.5 rounded-xl bg-gray-50/80 p-3 dark:bg-gray-800/40">
                                        <h4 className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                                            Sinopse
                                        </h4>
                                        <p
                                            className="mt-1 line-clamp-3 text-xs leading-relaxed text-gray-600 dark:text-gray-300"
                                            title={entry.movie.overview}
                                        >
                                            {entry.movie.overview}
                                        </p>
                                    </div>
                                )}

                                {/* Ficha Técnica (Direção/Criação, Elenco, Origem/Idioma) */}
                                {hasTechnicalInfo && (
                                    <div className="mt-3.5 rounded-xl bg-gray-50/80 p-3 ring-1 ring-gray-200/70 dark:bg-gray-800/40 dark:ring-gray-700/60">
                                        <h4 className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                            Ficha Técnica
                                        </h4>
                                        <dl className="mt-2 space-y-1.5 text-xs">
                                            {directors.length > 0 && (
                                                <div className="flex items-start gap-2">
                                                    <dt className="inline-flex w-20 shrink-0 items-center gap-1 font-medium text-gray-500 dark:text-gray-400">
                                                        <Clapperboard
                                                            size={12}
                                                            className="shrink-0 text-indigo-500 dark:text-indigo-400"
                                                        />
                                                        {isTv ? "Criação" : "Direção"}
                                                    </dt>
                                                    <dd className="min-w-0 flex-1 font-medium text-gray-800 dark:text-gray-200">
                                                        {directors.join(", ")}
                                                    </dd>
                                                </div>
                                            )}
                                            {castList.length > 0 && (
                                                <div className="flex items-start gap-2">
                                                    <dt className="inline-flex w-20 shrink-0 items-center gap-1 font-medium text-gray-500 dark:text-gray-400">
                                                        <Users
                                                            size={12}
                                                            className="shrink-0 text-indigo-500 dark:text-indigo-400"
                                                        />
                                                        Elenco
                                                    </dt>
                                                    <dd className="min-w-0 flex-1 text-gray-700 dark:text-gray-300">
                                                        {castList.slice(0, 5).join(", ")}
                                                    </dd>
                                                </div>
                                            )}
                                            {(originCountries.length > 0 || originalLanguage) && (
                                                <div className="flex items-start gap-2">
                                                    <dt className="inline-flex w-20 shrink-0 items-center gap-1 font-medium text-gray-500 dark:text-gray-400">
                                                        <Globe
                                                            size={12}
                                                            className="shrink-0 text-indigo-500 dark:text-indigo-400"
                                                        />
                                                        Origem
                                                    </dt>
                                                    <dd className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-gray-700 dark:text-gray-300">
                                                        {originCountries.map((code) => {
                                                            const info = getCountryInfo(code);
                                                            return (
                                                                <span
                                                                    key={code}
                                                                    className="inline-flex items-center gap-1.5 rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-gray-700 ring-1 ring-gray-200/80 dark:bg-gray-900/60 dark:text-gray-200 dark:ring-gray-700/70"
                                                                >
                                                                    <CountryFlag
                                                                        code={info.code}
                                                                        size="sm"
                                                                    />
                                                                    <span>{info.name}</span>
                                                                </span>
                                                            );
                                                        })}
                                                        {originalLanguage && (
                                                            <span className="inline-flex items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400">
                                                                {originCountries.length > 0 && (
                                                                    <span aria-hidden="true">·</span>
                                                                )}
                                                                <span>
                                                                    Idioma:{" "}
                                                                    {getLanguageName(
                                                                        originalLanguage
                                                                    )}
                                                                </span>
                                                            </span>
                                                        )}
                                                    </dd>
                                                </div>
                                            )}
                                        </dl>
                                    </div>
                                )}

                                {/* Avaliação da dupla ou avaliações individuais */}
                                {entry.review.textReviewUser1 || entry.review.textReviewUser2 ? (
                                    <div className="mt-3.5">
                                        <h4 className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                                            Avaliações Individuais
                                        </h4>
                                        <div
                                            className={`mt-2 grid grid-cols-1 gap-2.5 ${
                                                entry.review.textReviewUser1 &&
                                                entry.review.textReviewUser2
                                                    ? "sm:grid-cols-2"
                                                    : ""
                                            }`}
                                        >
                                            {entry.review.textReviewUser1 && (
                                                <div className="rounded-xl bg-gray-50/90 p-3 ring-1 ring-gray-200/60 dark:bg-gray-800/40 dark:ring-gray-700/50">
                                                    <div className="mb-1.5 flex items-center gap-1.5">
                                                        <Avatar
                                                            src={user1.avatar}
                                                            name={user1.name}
                                                            size="sm"
                                                            className="h-5 w-5 text-[8px]"
                                                        />
                                                        <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                                                            {user1.name.split(" ")[0]}
                                                        </span>
                                                    </div>
                                                    <p className="text-xs leading-relaxed text-gray-700 dark:text-gray-200">
                                                        {entry.review.textReviewUser1}
                                                    </p>
                                                </div>
                                            )}
                                            {entry.review.textReviewUser2 && (
                                                <div className="rounded-xl bg-gray-50/90 p-3 ring-1 ring-gray-200/60 dark:bg-gray-800/40 dark:ring-gray-700/50">
                                                    <div className="mb-1.5 flex items-center gap-1.5">
                                                        <Avatar
                                                            src={user2.avatar}
                                                            name={user2.name}
                                                            size="sm"
                                                            className="h-5 w-5 text-[8px]"
                                                        />
                                                        <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                                                            {user2.name.split(" ")[0]}
                                                        </span>
                                                    </div>
                                                    <p className="text-xs leading-relaxed text-gray-700 dark:text-gray-200">
                                                        {entry.review.textReviewUser2}
                                                    </p>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="mt-3.5">
                                        <h4 className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                                            Avaliação da Dupla
                                        </h4>
                                        <p className="mt-1 text-sm leading-relaxed text-gray-700 dark:text-gray-200">
                                            {entry.review.textReview}
                                        </p>
                                    </div>
                                )}

                                <div className="mt-4 grid grid-cols-1 gap-2.5 border-t border-gray-100 pt-3.5 sm:grid-cols-2 dark:border-gray-800">
                                    <div className="flex items-center justify-between gap-2 rounded-xl bg-gray-50/80 px-3 py-2 dark:bg-gray-800/40">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <Avatar src={user1.avatar} name={user1.name} size="sm" className="h-6 w-6 shrink-0" />
                                            <span className="truncate text-xs font-medium text-gray-700 dark:text-gray-200">
                                                {user1.name.split(" ")[0]}
                                            </span>
                                        </div>
                                        <StarRating rating={entry.review.ratingUser1} size={13} />
                                    </div>
                                    <div className="flex items-center justify-between gap-2 rounded-xl bg-gray-50/80 px-3 py-2 dark:bg-gray-800/40">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <Avatar src={user2.avatar} name={user2.name} size="sm" className="h-6 w-6 shrink-0" />
                                            <span className="truncate text-xs font-medium text-gray-700 dark:text-gray-200">
                                                {user2.name.split(" ")[0]}
                                            </span>
                                        </div>
                                        <StarRating rating={entry.review.ratingUser2} size={13} />
                                    </div>
                                </div>
                            </div>

                            {/* Ações */}
                            <div className="mt-5 flex flex-wrap items-center justify-end gap-1.5 border-t border-gray-100 pt-4 dark:border-gray-800">
                                {confirmDelete ? (
                                    <>
                                        <span className="mr-auto text-sm text-gray-600 dark:text-gray-300">
                                            Excluir este registro?
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => setConfirmDelete(false)}
                                            className="rounded-lg bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
                                        >
                                            Cancelar
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleDelete}
                                            disabled={deleting}
                                            className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-60"
                                        >
                                            {deleting ? (
                                                <>
                                                    <Loader2 size={13} className="animate-spin" />
                                                    Excluindo...
                                                </>
                                            ) : (
                                                <>
                                                    <Trash2 size={13} />
                                                    Excluir
                                                </>
                                            )}
                                        </button>
                                    </>
                                ) : (
                                    <>
                                        {!isTv ? (
                                            <Link
                                                href={`/adicionar?tmdbId=${entry.movie.id}`}
                                                onClick={onClose}
                                                className="mr-auto inline-flex items-center gap-1.5 rounded-lg bg-purple-50 px-2.5 py-1.5 text-xs font-semibold text-purple-700 transition-colors hover:bg-purple-100 dark:bg-purple-500/10 dark:text-purple-300 dark:hover:bg-purple-500/20"
                                                title="Registrar uma nova sessão deste filme"
                                            >
                                                <RotateCcw size={13} />
                                                Re-assistir
                                            </Link>
                                        ) : (
                                            !isAbandoned &&
                                            typeof entry.review.seasonNumber === "number" &&
                                            entry.review.seasonNumber > 0 && (
                                                <Link
                                                    href={`/adicionar?tmdbId=${entry.movie.id}&mediaType=tv&mode=watching&season=${entry.review.seasonNumber + 1}`}
                                                    onClick={onClose}
                                                    className="mr-auto inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
                                                    title={`Iniciar a ${entry.review.seasonNumber + 1}ª temporada`}
                                                >
                                                    <PlayCircle size={13} />
                                                    Próxima temp.
                                                </Link>
                                            )
                                        )}
                                        <button
                                            type="button"
                                            onClick={handleShareCard}
                                            disabled={sharingCard}
                                            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-700 transition-colors hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-amber-500/10 dark:text-amber-300 dark:hover:bg-amber-500/20"
                                            title="Baixar card PNG desta sessão para compartilhar"
                                        >
                                            {sharingCard ? (
                                                <>
                                                    <Loader2 size={13} className="animate-spin" />
                                                    Gerando...
                                                </>
                                            ) : shareDone ? (
                                                <>
                                                    <Check size={13} />
                                                    Salvo!
                                                </>
                                            ) : (
                                                <>
                                                    <Share2 size={13} />
                                                    Compartilhar
                                                </>
                                            )}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setEditOpen(true)}
                                            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 dark:bg-indigo-500/10 dark:text-indigo-300 dark:hover:bg-indigo-500/20"
                                        >
                                            <Pencil size={13} />
                                            Editar
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setConfirmDelete(true)}
                                            className="inline-flex items-center gap-1.5 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-600 transition-colors hover:bg-red-100 dark:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/20"
                                        >
                                            <Trash2 size={13} />
                                            Excluir
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>
                )}
            </Modal>

            {/* Modal de edição */}
            {entry && mountEditModal && (
                <EditReviewModal
                    key={entry.review.id}
                    open={editOpen}
                    onClose={() => setEditOpen(false)}
                    review={entry.review}
                    movie={entry.movie}
                    users={users}
                    onSave={onEdit}
                />
            )}

            {/* Modal do trailer embutido */}
            {entry && (
                <TrailerModal
                    open={trailerOpen}
                    onClose={() => setTrailerOpen(false)}
                    trailer={trailer}
                    title={entry.movie.title}
                />
            )}
        </>
    );
}
