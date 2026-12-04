"use client";

import { useMemo } from "react";
import { Clock, History } from "lucide-react";
import { useReviews } from "@/components/reviews/ReviewProvider";
import { HistoryTabs } from "@/components/history/HistoryTabs";
import { InProgressSection } from "@/components/in-progress/InProgressSection";
import { Avatar } from "@/components/ui/Avatar";
import { buildHistoryEntries, formatDate, getMediaKey } from "@/lib/utils";
import { getEntryDurationMinutes, formatDuration } from "@/lib/runtime";

export default function HistoryPage() {
    const { movies, reviews, users } = useReviews();

    const entries = useMemo(
        () => buildHistoryEntries(reviews, movies, users),
        [reviews, movies, users]
    );

    const totalMovies = reviews.length;

    // Consolida todas as estatísticas do cabeçalho em uma única passada sobre reviews/entries
    const {
        moviesOnlyCount,
        seriesOnlyCount,
        uniqueMoviesCount,
        rewatchSessionsCount,
        recommenderCounts,
        runtimeStats
    } = useMemo(() => {
        let moviesCount = 0;
        let seriesCount = 0;
        let rewatchCount = 0;
        let totalMinutes = 0;
        let estimatedCount = 0;
        const uniqueKeys = new Set<string>();
        const recCounts = new Map<string, number>();

        for (const r of reviews) {
            if (r.mediaType === "tv") seriesCount++;
            else moviesCount++;
            uniqueKeys.add(getMediaKey(r.movieId, r.mediaType));
            recCounts.set(r.recommendedBy, (recCounts.get(r.recommendedBy) ?? 0) + 1);
        }

        for (const entry of entries) {
            if (entry.isRewatch) rewatchCount++;
            const { minutes, isEstimated } = getEntryDurationMinutes(entry);
            totalMinutes += minutes;
            if (isEstimated) estimatedCount++;
        }

        return {
            moviesOnlyCount: moviesCount,
            seriesOnlyCount: seriesCount,
            uniqueMoviesCount: uniqueKeys.size,
            rewatchSessionsCount: rewatchCount,
            recommenderCounts: recCounts,
            runtimeStats: {
                totalHours: Math.floor(totalMinutes / 60),
                remainingMinutes: totalMinutes % 60,
                formattedTime: formatDuration(totalMinutes),
                isEstimated: estimatedCount > 0
            }
        };
    }, [reviews, entries]);

    // Enquanto o onboarding não estiver completo, o SetupRedirect cuida do redirecionamento
    if (users.length !== 2) return null;

    const [user1, user2] = users;

    return (
        <div className="space-y-6">
            {/* Cabeçalho da página */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="flex items-center gap-3 text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
                            <History size={20} />
                        </span>
                        Histórico
                    </h1>
                    <p className="mt-1.5 text-sm text-gray-500 dark:text-gray-400">
                        {seriesOnlyCount > 0
                            ? `${moviesOnlyCount} ${moviesOnlyCount === 1 ? "filme" : "filmes"} e ${seriesOnlyCount} ${seriesOnlyCount === 1 ? "temporada/série" : "temporadas/séries"} até agora`
                            : `${totalMovies} ${totalMovies === 1 ? "filme assistido" : "filmes assistidos"} até agora`}
                    </p>
                </div>

                {/* Avatares dos dois usuários */}
                <div className="flex items-center gap-2.5">
                    {users.map((user) => (
                        <div
                            key={user.id}
                            className="flex items-center gap-2 rounded-full bg-white py-1 pl-1 pr-3.5 shadow-sm ring-1 ring-gray-200 dark:bg-card-dark dark:ring-gray-800"
                        >
                            <Avatar src={user.avatar} name={user.name} size="sm" />
                            <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
                                {user.name}
                            </span>
                        </div>
                    ))}
                </div>
            </div>

            {/* Bloco "Assistindo no momento" (Séries em Andamento) */}
            <InProgressSection />

            {/* Resumo geral */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                {/* 1. Total de Obras / Sessões */}
                <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200 sm:p-5 dark:bg-card-dark dark:ring-gray-800">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-gray-500 sm:text-xs dark:text-gray-400">
                        {seriesOnlyCount > 0 ? "Obras assistidas" : "Filmes assistidos"}
                    </p>
                    <p className="mt-1 text-xl font-bold text-gray-900 sm:text-2xl dark:text-white">{totalMovies}</p>
                    <p className="mt-1 text-[11px] text-gray-400 sm:text-xs dark:text-gray-500">
                        {totalMovies === 0
                            ? "Nenhum registro ainda"
                            : seriesOnlyCount > 0
                            ? `${moviesOnlyCount} filmes • ${seriesOnlyCount} ${seriesOnlyCount === 1 ? "série" : "séries"}`
                            : rewatchSessionsCount > 0
                            ? `${uniqueMoviesCount} títulos (${rewatchSessionsCount} ${rewatchSessionsCount === 1 ? "re-watch" : "re-watches"})`
                            : `${totalMovies} ${totalMovies === 1 ? "sessão" : "sessões"}`}
                    </p>
                </div>

                {/* 2. Tempo Juntos */}
                <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200 sm:p-5 dark:bg-card-dark dark:ring-gray-800">
                    <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-gray-500 sm:text-xs dark:text-gray-400">
                        <Clock size={13} className="shrink-0 text-indigo-600 dark:text-indigo-400" />
                        <span className="truncate">Tempo juntos</span>
                    </p>
                    <p className="mt-1 text-xl font-bold text-gray-900 sm:text-2xl dark:text-white">
                        {totalMovies === 0 ? "0h" : runtimeStats.formattedTime}
                    </p>
                    <p className="mt-1 text-[11px] text-gray-400 sm:text-xs dark:text-gray-500">
                        {totalMovies === 0
                            ? "Nenhuma sessão ainda"
                            : runtimeStats.isEstimated
                            ? "Horas juntas (com estimativas)"
                            : "Duração total de filmes e episódios"}
                    </p>
                </div>

                {/* 3. Última Obra */}
                <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200 sm:p-5 dark:bg-card-dark dark:ring-gray-800">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-gray-500 sm:text-xs dark:text-gray-400">
                        {entries[0]?.movie.mediaType === "tv" ? "Última série" : "Último filme"}
                    </p>
                    <p
                        className="mt-1 line-clamp-2 text-base font-bold leading-snug text-gray-900 sm:text-lg dark:text-white"
                        title={entries[0]?.movie.title}
                    >
                        {entries[0]?.movie.title ?? "-"}
                    </p>
                    {entries[0] && (
                        <p className="mt-1 text-[11px] text-gray-400 sm:text-xs dark:text-gray-500">
                            {entries[0].review.seasonNumber ? `Temp. ${entries[0].review.seasonNumber} • ` : ""}
                            {formatDate(entries[0].review.dateWatched)}
                        </p>
                    )}
                </div>

                {/* 4. Total de Indicações */}
                <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200 sm:p-5 dark:bg-card-dark dark:ring-gray-800">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-gray-500 sm:text-xs dark:text-gray-400">
                        Indicações
                    </p>
                    <div className="mt-1.5 space-y-1.5 sm:mt-2 sm:space-y-2">
                        {users.map((user) => {
                            const count = recommenderCounts.get(user.id) ?? 0;
                            return (
                                <div key={user.id} className="flex items-center gap-1.5 sm:gap-2">
                                    <Avatar src={user.avatar} name={user.name} size="sm" className="h-5 w-5 shrink-0 text-[8px] sm:h-6 sm:w-6 sm:text-[9px]" />
                                    <span className="truncate text-xs font-medium text-gray-700 sm:text-sm dark:text-gray-200">
                                        {user.name.split(" ")[0]}
                                    </span>
                                    <span className="ml-auto text-base font-bold text-gray-900 sm:text-lg dark:text-white">
                                        {count}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>

            {/* Visualizações do histórico */}
            <HistoryTabs entries={entries} user1={user1} user2={user2} />
        </div>
    );
}
