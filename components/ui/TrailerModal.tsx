"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { ExternalLink, Loader2, Play, Tv } from "lucide-react";
import type { MediaType, TrailerVideo, WatchProvider } from "@/types";
import { Modal } from "@/components/ui/Modal";
import { cn } from "@/lib/cn";
import { dedupeWatchProviders } from "@/lib/providers";

interface MediaExtras {
    providers: WatchProvider[];
    trailer: TrailerVideo | null;
}

const extrasCache = new Map<string, MediaExtras>();
const inFlightExtras = new Map<string, Promise<MediaExtras>>();

function fetchMediaExtras(mediaType: MediaType, tmdbId: string, cacheKey: string): Promise<MediaExtras> {
    const existing = inFlightExtras.get(cacheKey);
    if (existing) return existing;

    const promise = fetch(`/api/media/${mediaType}/${tmdbId}/extras`)
        .then((res) => (res.ok ? res.json() : { providers: [], trailer: null }))
        .then((payload: MediaExtras): MediaExtras => {
            const clean: MediaExtras = {
                providers: Array.isArray(payload.providers) ? payload.providers : [],
                trailer: payload.trailer ?? null
            };
            extrasCache.set(cacheKey, clean);
            return clean;
        })
        .catch((): MediaExtras => ({ providers: [], trailer: null }))
        .finally(() => {
            inFlightExtras.delete(cacheKey);
        });

    inFlightExtras.set(cacheKey, promise);
    return promise;
}

export function useMediaExtras(
    tmdbId: string | undefined,
    mediaType: MediaType,
    enabled: boolean
) {
    const cacheKey = tmdbId ? `${mediaType}:${tmdbId}` : null;
    const [data, setData] = useState<MediaExtras | null>(() =>
        cacheKey ? extrasCache.get(cacheKey) ?? null : null
    );
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!enabled || !tmdbId || !cacheKey) return;
        const cached = extrasCache.get(cacheKey);
        if (cached) {
            setData(cached);
            setLoading(false);
            return;
        }

        let active = true;
        setLoading(true);
        fetchMediaExtras(mediaType, tmdbId, cacheKey)
            .then((clean) => {
                if (active) setData(clean);
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [tmdbId, mediaType, enabled, cacheKey]);

    return {
        providers: data?.providers ?? [],
        trailer: data?.trailer ?? null,
        loading
    };
}

interface TrailerModalProps {
    open: boolean;
    onClose: () => void;
    trailer: TrailerVideo | null;
    title: string;
}

export function TrailerModal({ open, onClose, trailer, title }: TrailerModalProps) {
    if (!trailer) return null;

    return (
        <Modal open={open} onClose={onClose} maxWidthClass="max-w-3xl">
            <div className="bg-gray-950 p-4 sm:p-5">
                <div className="mb-3 flex items-center justify-between gap-3 pr-9">
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-400">
                            Trailer Oficial
                        </p>
                        <h3 className="truncate text-base font-bold text-white">
                            {title}
                        </h3>
                    </div>
                    <a
                        href={`https://www.youtube.com/watch?v=${trailer.key}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-gray-200 transition-colors hover:bg-white/10 hover:text-white"
                    >
                        YouTube
                        <ExternalLink size={12} />
                    </a>
                </div>

                <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black ring-1 ring-white/10">
                    {open && (
                        <iframe
                            src={`https://www.youtube-nocookie.com/embed/${trailer.key}?autoplay=1&rel=0`}
                            title={`Trailer de ${title}`}
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                            className="h-full w-full border-0"
                        />
                    )}
                </div>
            </div>
        </Modal>
    );
}

interface TrailerButtonProps {
    trailer: TrailerVideo | null;
    loading?: boolean;
    onClick: () => void;
    className?: string;
}

export function TrailerButton({ trailer, loading, onClick, className }: TrailerButtonProps) {
    if (loading) {
        return (
            <span
                className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-400 dark:border-gray-700 dark:bg-gray-800/60 dark:text-gray-500",
                    className
                )}
            >
                <Loader2 size={13} className="animate-spin" />
                Buscando trailer...
            </span>
        );
    }

    if (!trailer) return null;

    return (
        <button
            type="button"
            onClick={onClick}
            className={cn(
                "inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm shadow-rose-500/20 transition-all hover:brightness-110 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500",
                className
            )}
        >
            <Play size={12} className="fill-current" />
            Assistir trailer
        </button>
    );
}

interface StreamingBadgesProps {
    providers: WatchProvider[];
    loading?: boolean;
    compact?: boolean;
    maxVisible?: number;
}

export function StreamingBadges({
    providers,
    loading = false,
    compact = false,
    maxVisible = 4
}: StreamingBadgesProps) {
    if (loading) {
        return (
            <div className="flex items-center gap-1.5 text-xs text-gray-400 dark:text-gray-500">
                <Loader2 size={12} className="animate-spin" />
                <span>Verificando streamings no Brasil...</span>
            </div>
        );
    }

    const cleanProviders = dedupeWatchProviders(providers);

    if (cleanProviders.length === 0) {
        if (compact) return null;
        return (
            <p className="text-xs text-gray-400 dark:text-gray-500">
                Nenhum streaming por assinatura encontrado no Brasil (TMDB).
            </p>
        );
    }

    const visible = cleanProviders.slice(0, maxVisible);
    const remaining = cleanProviders.length - visible.length;

    if (compact) {
        return (
            <div className="flex items-center gap-1" aria-label="Disponível em streaming">
                {visible.map((p) => (
                    <span
                        key={p.id}
                        title={p.name}
                        className="relative h-5 w-5 overflow-hidden rounded-md bg-gray-900 shadow-sm ring-1 ring-black/20 dark:ring-white/15"
                    >
                        <Image
                            src={`https://image.tmdb.org/t/p/w92${p.logoPath}`}
                            alt={p.name}
                            fill
                            sizes="20px"
                            className="object-cover"
                        />
                    </span>
                ))}
                {remaining > 0 && (
                    <span className="inline-flex h-5 items-center rounded-md bg-gray-900/75 px-1 text-[10px] font-semibold text-white backdrop-blur-sm">
                        +{remaining}
                    </span>
                )}
            </div>
        );
    }

    return (
        <div className="flex flex-wrap items-center gap-2">
            {visible.map((p) => (
                <span
                    key={p.id}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white py-1 pl-1 pr-2.5 text-xs font-medium text-gray-700 shadow-sm ring-1 ring-gray-200/80 dark:bg-card-dark dark:text-gray-200 dark:ring-gray-700/80"
                >
                    <span className="relative h-5 w-5 shrink-0 overflow-hidden rounded">
                        <Image
                            src={`https://image.tmdb.org/t/p/w92${p.logoPath}`}
                            alt={p.name}
                            fill
                            sizes="20px"
                            className="object-cover"
                        />
                    </span>
                    {p.name}
                </span>
            ))}
            {remaining > 0 && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-gray-100 px-2 py-1 text-xs font-medium text-gray-500 dark:bg-gray-800 dark:text-gray-400">
                    <Tv size={11} />+{remaining}
                </span>
            )}
        </div>
    );
}
