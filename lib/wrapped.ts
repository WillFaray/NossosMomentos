import type { HistoryEntry, User } from "@/types";
import { formatDuration, getEntryDurationMinutes } from "./runtime";

export interface WrappedStats {
    period: string; // "all" | "2026" | ...
    periodLabel: string;
    totalSessions: number;
    moviesCount: number;
    seriesCount: number;
    totalMinutes: number;
    formattedTime: string;
    avgCoupleRating: number;
    avgUser1: number;
    avgUser2: number;
    affinityPercentage: number;
    avgDiff: number;
    top3: Array<{
        entry: HistoryEntry;
        combinedRating: number;
    }>;
    bestAgreement: {
        entry: HistoryEntry;
        diff: number;
        combinedRating: number;
    } | null;
    mostDivergent: {
        entry: HistoryEntry;
        diff: number;
    } | null;
    topGenres: Array<{
        genre: string;
        count: number;
        avgRating: number;
    }>;
    topDecade: {
        label: string;
        count: number;
    } | null;
    busiestMonth: {
        label: string;
        count: number;
    } | null;
    bestRecUser1: {
        entry: HistoryEntry;
        partnerRating: number;
    } | null;
    bestRecUser2: {
        entry: HistoryEntry;
        partnerRating: number;
    } | null;
}

const MONTH_NAMES = [
    "Janeiro",
    "Fevereiro",
    "Março",
    "Abril",
    "Maio",
    "Junho",
    "Julho",
    "Agosto",
    "Setembro",
    "Outubro",
    "Novembro",
    "Dezembro"
];

/**
 * Calcula o resumo completo estilo "Wrapped / Retrospectiva" para um ano específico ou para todo o histórico ("all").
 */
export function computeWrappedStats(
    allEntries: HistoryEntry[],
    user1: User,
    user2: User,
    period: string = "all"
): WrappedStats {
    const entries =
        period === "all"
            ? allEntries
            : allEntries.filter((e) => e.review.dateWatched.startsWith(period));

    const periodLabel = period === "all" ? "Geral" : period;

    if (entries.length === 0) {
        return {
            period,
            periodLabel,
            totalSessions: 0,
            moviesCount: 0,
            seriesCount: 0,
            totalMinutes: 0,
            formattedTime: "0h",
            avgCoupleRating: 0,
            avgUser1: 0,
            avgUser2: 0,
            affinityPercentage: 0,
            avgDiff: 0,
            top3: [],
            bestAgreement: null,
            mostDivergent: null,
            topGenres: [],
            topDecade: null,
            busiestMonth: null,
            bestRecUser1: null,
            bestRecUser2: null
        };
    }

    let moviesCount = 0;
    let seriesCount = 0;
    let totalMinutes = 0;
    let sum1 = 0;
    let sum2 = 0;
    let totalDiff = 0;

    let bestAgreement: WrappedStats["bestAgreement"] = null;
    let mostDivergent: WrappedStats["mostDivergent"] = null;

    const genreMap = new Map<string, { count: number; sum: number }>();
    const decadeMap = new Map<number, number>();
    const monthMap = new Map<number, number>();

    let bestRecUser1: WrappedStats["bestRecUser1"] = null;
    let bestRecUser2: WrappedStats["bestRecUser2"] = null;

    const scored = entries.map((entry) => {
        const isTv = entry.review.mediaType === "tv" || entry.movie.mediaType === "tv";
        if (isTv) seriesCount += 1;
        else moviesCount += 1;

        const { minutes } = getEntryDurationMinutes(entry);
        totalMinutes += minutes;

        const r1 = entry.review.ratingUser1;
        const r2 = entry.review.ratingUser2;
        const combined = (r1 + r2) / 2;
        const diff = Math.abs(r1 - r2);

        sum1 += r1;
        sum2 += r2;
        totalDiff += diff;

        if (
            !bestAgreement ||
            diff < bestAgreement.diff ||
            (diff === bestAgreement.diff && combined > bestAgreement.combinedRating)
        ) {
            bestAgreement = { entry, diff, combinedRating: combined };
        }

        if (diff > 0 && (!mostDivergent || diff > mostDivergent.diff)) {
            mostDivergent = { entry, diff };
        }

        for (const g of entry.movie.genres ?? []) {
            const curr = genreMap.get(g) ?? { count: 0, sum: 0 };
            genreMap.set(g, { count: curr.count + 1, sum: curr.sum + combined });
        }

        const relStr = entry.review.releaseDate || entry.movie.release_date;
        if (relStr) {
            const y = Number(relStr.slice(0, 4));
            if (!isNaN(y) && y >= 1900) {
                const dec = Math.floor(y / 10) * 10;
                decadeMap.set(dec, (decadeMap.get(dec) ?? 0) + 1);
            }
        }

        const mIdx = Number(entry.review.dateWatched.slice(5, 7)) - 1;
        if (!isNaN(mIdx) && mIdx >= 0 && mIdx <= 11) {
            monthMap.set(mIdx, (monthMap.get(mIdx) ?? 0) + 1);
        }

        if (entry.review.recommendedBy === user1.id) {
            if (!bestRecUser1 || r2 > bestRecUser1.partnerRating) {
                bestRecUser1 = { entry, partnerRating: r2 };
            }
        } else if (entry.review.recommendedBy === user2.id) {
            if (!bestRecUser2 || r1 > bestRecUser2.partnerRating) {
                bestRecUser2 = { entry, partnerRating: r1 };
            }
        }

        return { entry, combinedRating: combined };
    });

    const totalSessions = entries.length;
    const avgUser1 = sum1 / totalSessions;
    const avgUser2 = sum2 / totalSessions;
    const avgCoupleRating = (avgUser1 + avgUser2) / 2;
    const avgDiff = totalDiff / totalSessions;
    const affinityPercentage = Math.max(0, Math.min(100, Math.round((1 - avgDiff / 4.5) * 100)));

    const top3 = [...scored]
        .sort(
            (a, b) =>
                b.combinedRating - a.combinedRating ||
                b.entry.review.dateWatched.localeCompare(a.entry.review.dateWatched)
        )
        .slice(0, 3);

    const topGenres = Array.from(genreMap.entries())
        .map(([genre, { count, sum }]) => ({
            genre,
            count,
            avgRating: sum / count
        }))
        .sort((a, b) => b.count - a.count || b.avgRating - a.avgRating)
        .slice(0, 3);

    const topDecadeEntry = Array.from(decadeMap.entries()).sort((a, b) => b[1] - a[1])[0];
    const topDecade = topDecadeEntry
        ? {
              label:
                  topDecadeEntry[0] >= 2000
                      ? `Anos ${topDecadeEntry[0]}`
                      : `Anos ${String(topDecadeEntry[0]).slice(2)}`,
              count: topDecadeEntry[1]
          }
        : null;

    const busiestMonthEntry = Array.from(monthMap.entries()).sort((a, b) => b[1] - a[1])[0];
    const busiestMonth = busiestMonthEntry
        ? {
              label: MONTH_NAMES[busiestMonthEntry[0]],
              count: busiestMonthEntry[1]
          }
        : null;

    return {
        period,
        periodLabel,
        totalSessions,
        moviesCount,
        seriesCount,
        totalMinutes,
        formattedTime: formatDuration(totalMinutes),
        avgCoupleRating,
        avgUser1,
        avgUser2,
        affinityPercentage,
        avgDiff,
        top3,
        bestAgreement,
        mostDivergent,
        topGenres,
        topDecade,
        busiestMonth,
        bestRecUser1,
        bestRecUser2
    };
}

/**
 * Frases carismáticas e afetivas para dar personalidade à Retrospectiva e aos cards exportados.
 */
export function getAffinityPersona(affinityPercentage: number): {
    title: string;
    subtitle: string;
} {
    if (affinityPercentage >= 90) {
        return {
            title: "Almas gêmeas de sofá",
            subtitle: "Vocês quase sempre saem dos créditos sentindo a mesma coisa."
        };
    }
    if (affinityPercentage >= 80) {
        return {
            title: "Sintonia de cinema",
            subtitle: "O gosto bate fácil — e quando discordam, rende boas conversas."
        };
    }
    if (affinityPercentage >= 65) {
        return {
            title: "Debate com pipoca",
            subtitle: "Equilíbrio perfeito entre concordar e defender o filme no sofá."
        };
    }
    return {
        title: "Os opostos também maratonam",
        subtitle: "Cada sessão vira uma crítica acalorada depois dos créditos."
    };
}

export function getWarmPeriodHeadline(period: string): string {
    return period === "all" ? "Nossa história no cinema" : `Nosso capítulo de ${period}`;
}

export function getWarmPodiumHeading(period: string): string {
    return period === "all"
        ? "Os favoritos de todos os tempos"
        : `Os favoritos de ${period}`;
}

export function getCozyTimeNote(totalMinutes: number, totalSessions: number): string {
    const hours = totalMinutes / 60;
    if (hours >= 48) {
        const days = Math.floor(hours / 24);
        return `Mais de ${days} dias inteirinhos de sofá, cobertor e boas histórias.`;
    }
    if (hours >= 24) {
        return "Mais de um dia inteiro mergulhados juntos na telinha.";
    }
    if (totalSessions >= 10) {
        return "Muitas noites de pipoca, risadas e conversas depois dos créditos.";
    }
    return "Cada sessão guardada como uma lembrança especial da dupla.";
}

export function getGenreStoryHeadline(topGenres: WrappedStats["topGenres"]): string {
    if (topGenres.length >= 2) {
        return `O coração de vocês bate por ${topGenres[0].genre} & ${topGenres[1].genre}`;
    }
    if (topGenres.length === 1) {
        return `${topGenres[0].genre} foi a cara dessa fase`;
    }
    return "Um repertório eclético e cheio de surpresas";
}
