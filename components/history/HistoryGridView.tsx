"use client";

import { memo, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { FlagOff, RotateCcw, Tv } from "lucide-react";
import Image from "next/image";
import type { HistoryEntry, User } from "@/types";
import { formatDate, getPosterUrl } from "@/lib/utils";
import { useLazyMount } from "@/lib/use-lazy-mount";
import { useReviews } from "@/components/reviews/ReviewProvider";

const ReviewDetailModal = dynamic(
    () => import("./ReviewDetailModal").then((m) => m.ReviewDetailModal),
    { ssr: false }
);

interface HistoryGridViewProps {
    entries: HistoryEntry[];
    user1: User;
    user2: User;
}

export const HistoryGridView = memo(function HistoryGridView({ entries, user1, user2 }: HistoryGridViewProps) {
    const { users, updateEntry, deleteEntry } = useReviews();
    const [selectedEntry, setSelectedEntry] = useState<HistoryEntry | null>(null);
    const mountDetailModal = useLazyMount(Boolean(selectedEntry));

    const activeEntry = useMemo(() => {
        if (!selectedEntry) return null;
        return entries.find((e) => e.review.id === selectedEntry.review.id) ?? selectedEntry;
    }, [entries, selectedEntry]);

    return (
        <>
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6 lg:grid-cols-5">
                {entries.map((entry, index) => {
                    const { review, movie, isRewatch, sessionNumber } = entry;
                    const isTv = review.mediaType === "tv" || movie.mediaType === "tv";
                    const isAbandoned = review.status === "abandoned";
                    const tvTag = isTv
                        ? review.seasonNumber
                            ? `S${String(review.seasonNumber).padStart(2, "0")}`
                            : review.seasonName || "Série"
                        : null;
                    return (
                        <li key={review.id} className="group">
                            <button
                                type="button"
                                onClick={() => setSelectedEntry(entry)}
                                className="relative block aspect-[2/3] w-full overflow-hidden rounded-2xl bg-gray-200 shadow-sm ring-1 ring-gray-200 transition-all duration-300 group-hover:-translate-y-1 group-hover:shadow-lg group-hover:ring-indigo-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:bg-gray-800 dark:ring-gray-800 dark:group-hover:ring-indigo-500/50"
                                aria-label={`Ver detalhes de ${movie.title}`}
                            >
                                {isTv && tvTag ? (
                                    <div className="absolute left-2 top-2 z-10 flex items-center gap-1 rounded-full bg-indigo-600/90 px-2 py-0.5 text-[10px] font-semibold text-white shadow-md backdrop-blur-sm">
                                        <Tv size={10} />
                                        {tvTag}
                                    </div>
                                ) : isRewatch ? (
                                    <div className="absolute left-2 top-2 z-10 flex items-center gap-1 rounded-full bg-purple-600/90 px-2 py-0.5 text-[10px] font-semibold text-white shadow-md backdrop-blur-sm">
                                        <RotateCcw size={10} />
                                        {sessionNumber}ª vez
                                    </div>
                                ) : null}
                                {isAbandoned && (
                                    <div className="absolute right-2 top-2 z-10 flex items-center gap-1 rounded-full bg-amber-600/90 px-2 py-0.5 text-[10px] font-semibold text-white shadow-md backdrop-blur-sm">
                                        <FlagOff size={9} />
                                        Aband.
                                    </div>
                                )}
                                {movie.poster_path ? (
                                    <Image
                                        src={getPosterUrl(movie.poster_path, "w342")}
                                        alt={movie.title}
                                        fill
                                        sizes="(max-width: 640px) 45vw, (max-width: 1024px) 30vw, 190px"
                                        priority={index < 5}
                                        className="object-cover transition-transform duration-500 group-hover:scale-105"
                                    />
                                ) : (
                                    <span className="flex h-full items-center justify-center p-4 text-center text-xs text-gray-400">
                                        Sem capa
                                    </span>
                                )}
                            </button>
                            <div className="mt-2 px-1">
                                <h3
                                    className="truncate text-xs font-semibold text-gray-900 dark:text-white"
                                    title={movie.title}
                                >
                                    {movie.title}
                                </h3>
                                <div className="mt-0.5 flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
                                    <span className="truncate text-[11px]">{formatDate(review.dateWatched)}</span>
                                    <span className="shrink-0 text-[11px] font-medium text-gray-700 dark:text-gray-300">
                                        {((review.ratingUser1 + review.ratingUser2) / 2).toFixed(1)}★
                                    </span>
                                </div>
                            </div>
                        </li>
                    );
                })}
            </ul>

            {/* Modal de detalhes */}
            {mountDetailModal && (
                <ReviewDetailModal
                    open={Boolean(activeEntry)}
                    onClose={() => setSelectedEntry(null)}
                    entry={activeEntry}
                    user1={user1}
                    user2={user2}
                    users={users}
                    onEdit={updateEntry}
                    onDelete={deleteEntry}
                />
            )}
        </>
    );
});
