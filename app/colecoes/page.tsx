"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, FolderHeart, Plus, Sparkles, Star } from "lucide-react";
import { useReviews } from "@/components/reviews/ReviewProvider";
import { PosterImage } from "@/components/ui/PosterImage";
import { getCollectionTheme } from "@/components/collections/collection-theme";
import { useLazyMount } from "@/lib/use-lazy-mount";
import { getMediaKey } from "@/lib/utils";
import { cn } from "@/lib/cn";

const CreateCollectionModal = dynamic(
    () =>
        import("@/components/collections/CreateCollectionModal").then(
            (m) => m.CreateCollectionModal
        ),
    { ssr: false }
);

export default function CollectionsPage() {
    const router = useRouter();
    const { collections, reviews, createCollection } = useReviews();
    const [modalOpen, setModalOpen] = useState(false);
    const [modalMode, setModalMode] = useState<"manual" | "tmdb">("manual");
    const mountCreateModal = useLazyMount(modalOpen);

    // Mapeia médias por obra assistida (tmdbId + mediaType)
    const watchedRatingByKey = useMemo(() => {
        const map = new Map<string, number>();
        for (const r of reviews) {
            const key = getMediaKey(r.movieId, r.mediaType);
            const avg = (r.ratingUser1 + r.ratingUser2) / 2;
            const existing = map.get(key);
            if (existing === undefined || avg > existing) {
                map.set(key, avg);
            }
        }
        return map;
    }, [reviews]);

    const openCreateModal = (mode: "manual" | "tmdb") => {
        setModalMode(mode);
        setModalOpen(true);
    };

    return (
        <div className="space-y-6">
            {/* Cabeçalho */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="flex items-center gap-3 text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
                            <FolderHeart size={20} />
                        </span>
                        Coleções
                    </h1>
                    <p className="mt-1.5 text-sm text-gray-500 dark:text-gray-400">
                        Organize sagas, diretores, premiações e maratonas temáticas com progresso automático.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => openCreateModal("tmdb")}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-indigo-700 shadow-sm ring-1 ring-indigo-200/80 transition-colors hover:bg-indigo-50 dark:bg-card-dark dark:text-indigo-300 dark:ring-indigo-500/30 dark:hover:bg-indigo-500/15"
                    >
                        <Sparkles size={15} />
                        Importar Saga TMDB
                    </button>
                    <button
                        type="button"
                        onClick={() => openCreateModal("manual")}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-500"
                    >
                        <Plus size={16} />
                        Nova Coleção
                    </button>
                </div>
            </div>

            {/* Grade de Coleções */}
            {collections.length > 0 ? (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {collections.map((col, colIndex) => {
                        const { theme, Icon } = getCollectionTheme(col.color, col.icon);
                        const total = col.items.length;
                        let watchedCount = 0;
                        let ratingSum = 0;
                        for (const item of col.items) {
                            const key = getMediaKey(item.tmdbId, item.mediaType);
                            const avg = watchedRatingByKey.get(key);
                            if (avg !== undefined) {
                                watchedCount += 1;
                                ratingSum += avg;
                            }
                        }
                        const progressPct = total > 0 ? Math.round((watchedCount / total) * 100) : 0;
                        const avgRating = watchedCount > 0 ? ratingSum / watchedCount : null;
                        const previewItems = col.items.slice(0, 4);

                        return (
                            <Link
                                key={col.id}
                                href={`/colecoes/${col.id}`}
                                className="group flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-gray-200 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:ring-indigo-300 dark:bg-card-dark dark:ring-gray-800 dark:hover:ring-indigo-500/50"
                            >
                                {/* Colagem de capas */}
                                <div className="relative h-36 w-full overflow-hidden bg-gray-100 dark:bg-gray-900/70">
                                    {previewItems.length > 0 ? (
                                        <div
                                            className={cn(
                                                "grid h-full w-full gap-0.5",
                                                previewItems.length === 1
                                                    ? "grid-cols-1"
                                                    : previewItems.length === 2
                                                    ? "grid-cols-2"
                                                    : previewItems.length === 3
                                                    ? "grid-cols-3"
                                                    : "grid-cols-4"
                                            )}
                                        >
                                            {previewItems.map((it) => (
                                                <div key={it.id} className="relative h-full w-full overflow-hidden">
                                                    <PosterImage
                                                        posterPath={it.posterPath}
                                                        alt={it.title}
                                                        sizes="(max-width: 640px) 45vw, 150px"
                                                        quality="w342"
                                                        priority={colIndex < 3}
                                                        isTv={it.mediaType === "tv"}
                                                        className="transition-transform duration-500 group-hover:scale-105"
                                                    />
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="flex h-full items-center justify-center">
                                            <Icon size={34} className="text-gray-300 dark:text-gray-700" />
                                        </div>
                                    )}
                                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />

                                    {/* Badge de conclusão ou média */}
                                    <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2">
                                        <span
                                            className={cn(
                                                "inline-flex h-8 w-8 items-center justify-center rounded-xl shadow-sm backdrop-blur-md",
                                                theme.badge
                                            )}
                                        >
                                            <Icon size={16} />
                                        </span>

                                        {avgRating !== null && (
                                            <span className="inline-flex items-center gap-1 rounded-lg bg-black/70 px-2 py-0.5 text-xs font-bold text-white backdrop-blur-sm">
                                                <Star size={11} className="fill-gold-400 text-gold-400" />
                                                {avgRating.toFixed(1)}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* Corpo do card */}
                                <div className="flex flex-1 flex-col p-5">
                                    <div className="flex items-start justify-between gap-2">
                                        <h2 className="line-clamp-1 text-base font-bold text-gray-900 transition-colors group-hover:text-indigo-600 dark:text-white dark:group-hover:text-indigo-400">
                                            {col.name}
                                        </h2>
                                        {total > 0 && watchedCount === total && (
                                            <CheckCircle2
                                                size={16}
                                                className="shrink-0 text-emerald-500"
                                                aria-label="Coleção concluída"
                                            />
                                        )}
                                    </div>

                                    {col.description && (
                                        <p className="mt-1 line-clamp-2 text-xs text-gray-500 dark:text-gray-400">
                                            {col.description}
                                        </p>
                                    )}

                                    {/* Barra de progresso automática */}
                                    <div className="mt-auto pt-4">
                                        <div className="mb-1.5 flex items-center justify-between text-xs">
                                            <span className="font-medium text-gray-600 dark:text-gray-300">
                                                {watchedCount} de {total}{" "}
                                                {total === 1 ? "título" : "títulos"}
                                            </span>
                                            <span className="font-bold text-gray-900 dark:text-white">
                                                {progressPct}%
                                            </span>
                                        </div>
                                        <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                                            <div
                                                className={cn(
                                                    "h-full rounded-full transition-all duration-500",
                                                    theme.bar
                                                )}
                                                style={{ width: `${progressPct}%` }}
                                            />
                                        </div>
                                    </div>
                                </div>
                            </Link>
                        );
                    })}
                </div>
            ) : (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-gray-200 bg-white/70 px-6 py-16 text-center dark:border-gray-800 dark:bg-card-dark/60">
                    <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
                        <FolderHeart size={28} />
                    </span>
                    <h2 className="mt-4 text-base font-bold text-gray-900 dark:text-white">
                        Nenhuma coleção criada ainda
                    </h2>
                    <p className="mt-1 max-w-md text-sm text-gray-500 dark:text-gray-400">
                        Crie maratonas temáticas como &ldquo;Studio Ghibli&rdquo;, &ldquo;Oscar 2026&rdquo; ou importe sagas completas do TMDB em 1 clique — o progresso atualiza sozinho conforme vocês assistem!
                    </p>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                        <button
                            type="button"
                            onClick={() => openCreateModal("tmdb")}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200/80 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-500/30"
                        >
                            <Sparkles size={14} />
                            Importar Saga do TMDB
                        </button>
                        <button
                            type="button"
                            onClick={() => openCreateModal("manual")}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-500"
                        >
                            <Plus size={14} />
                            Criar coleção manual
                        </button>
                    </div>
                </div>
            )}

            {mountCreateModal && (
                <CreateCollectionModal
                    open={modalOpen}
                    onClose={() => setModalOpen(false)}
                    initialMode={modalMode}
                    onCreate={createCollection}
                    onCreatedNavigate={(id) => router.push(`/colecoes/${id}`)}
                />
            )}
        </div>
    );
}
