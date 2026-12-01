import { describe, test, expect } from "bun:test";
import { NextRequest } from "next/server";
import { computeWrappedStats } from "@/lib/wrapped";
import { GET as imageProxyGET } from "@/app/api/image-proxy/route";
import type { HistoryEntry, Movie, Review, User } from "@/types";

const user1: User = { id: "u1", name: "William Silva", avatar: "" };
const user2: User = { id: "u2", name: "Ana Clara", avatar: "" };

function makeEntry(overrides: {
    id: string;
    title: string;
    dateWatched: string;
    ratingUser1: number;
    ratingUser2: number;
    recommendedBy: string;
    genres?: string[];
    releaseDate?: string;
    runtime?: number;
    mediaType?: "movie" | "tv";
    episodesWatched?: number;
    runtimePerEpisode?: number;
}): HistoryEntry {
    const mediaType = overrides.mediaType ?? "movie";
    const resolvedRuntime = mediaType === "movie" ? (overrides.runtime ?? 120) : overrides.runtime;
    const movie: Movie = {
        id: Number(overrides.id.replace(/\D/g, "")) || 100,
        mediaType,
        title: overrides.title,
        poster_path: "/poster.jpg",
        release_date: overrides.releaseDate ?? "2020-05-01",
        genres: overrides.genres ?? ["Drama"],
        runtime: resolvedRuntime,
        overview: "Sinopse de teste"
    };
    const review: Review = {
        id: overrides.id,
        movieId: movie.id,
        mediaType,
        dateWatched: overrides.dateWatched,
        ratingUser1: overrides.ratingUser1,
        ratingUser2: overrides.ratingUser2,
        textReview: "Excelente!",
        recommendedBy: overrides.recommendedBy,
        releaseDate: overrides.releaseDate ?? "2020-05-01",
        runtime: resolvedRuntime,
        episodesWatched: overrides.episodesWatched,
        runtimePerEpisode: overrides.runtimePerEpisode
    };
    return {
        review,
        movie,
        recommender: overrides.recommendedBy === user1.id ? user1 : user2,
        sessionNumber: 1,
        totalSessions: 1,
        isRewatch: false
    };
}

describe("Tier 1 - R10: Wrapped / Retrospectiva e Proxy Seguro de Imagens", () => {
    const sampleEntries: HistoryEntry[] = [
        makeEntry({
            id: "r1",
            title: "Interestelar",
            dateWatched: "2025-03-10",
            ratingUser1: 5,
            ratingUser2: 5,
            recommendedBy: user1.id,
            genres: ["Ficção científica", "Drama"],
            releaseDate: "2014-11-05",
            runtime: 169
        }),
        makeEntry({
            id: "r2",
            title: "Duna: Parte Dois",
            dateWatched: "2025-03-22",
            ratingUser1: 5,
            ratingUser2: 4.5,
            recommendedBy: user1.id,
            genres: ["Ficção científica", "Aventura"],
            releaseDate: "2024-02-28",
            runtime: 166
        }),
        makeEntry({
            id: "r3",
            title: "Filme Polêmico",
            dateWatched: "2025-07-04",
            ratingUser1: 4.5,
            ratingUser2: 1.5,
            recommendedBy: user2.id,
            genres: ["Terror"],
            releaseDate: "2018-10-10",
            runtime: 95
        }),
        makeEntry({
            id: "r4",
            title: "Ruptura",
            dateWatched: "2026-01-15",
            ratingUser1: 4.5,
            ratingUser2: 4.5,
            recommendedBy: user2.id,
            genres: ["Ficção científica", "Suspense"],
            releaseDate: "2022-02-18",
            mediaType: "tv",
            episodesWatched: 9,
            runtimePerEpisode: 50
        })
    ];

    test("T1-R10-01: Computes complete Wrapped stats for 'all' period accurately", () => {
        const stats = computeWrappedStats(sampleEntries, user1, user2, "all");

        expect(stats.period).toBe("all");
        expect(stats.periodLabel).toBe("Geral");
        expect(stats.totalSessions).toBe(4);
        expect(stats.moviesCount).toBe(3);
        expect(stats.seriesCount).toBe(1);
        expect(stats.totalMinutes).toBe(169 + 166 + 95 + 9 * 50);

        // Top 3 sorted by combined rating desc
        expect(stats.top3.length).toBe(3);
        expect(stats.top3[0].entry.movie.title).toBe("Interestelar");
        expect(stats.top3[0].combinedRating).toBe(5);
        expect(stats.top3[1].entry.movie.title).toBe("Duna: Parte Dois");
        expect(stats.top3[1].combinedRating).toBe(4.75);
        expect(stats.top3[2].entry.movie.title).toBe("Ruptura");
        expect(stats.top3[2].combinedRating).toBe(4.5);

        // Agreement & divergence
        expect(stats.bestAgreement?.entry.movie.title).toBe("Interestelar");
        expect(stats.bestAgreement?.diff).toBe(0);
        expect(stats.mostDivergent?.entry.movie.title).toBe("Filme Polêmico");
        expect(stats.mostDivergent?.diff).toBe(3);

        // Affinity percentage: avgDiff = (0 + 0.5 + 3 + 0) / 4 = 0.875 -> round((1 - 0.875/4.5)*100) = 81
        expect(stats.affinityPercentage).toBe(81);

        // DNA
        expect(stats.topGenres[0].genre).toBe("Ficção científica");
        expect(stats.topGenres[0].count).toBe(3);
        expect(stats.busiestMonth?.label).toBe("Março");
        expect(stats.busiestMonth?.count).toBe(2);
        expect(stats.topDecade?.label).toBe("Anos 2010");
        expect(stats.topDecade?.count).toBe(2);

        // Best recommendations per user (judged by partner's rating)
        expect(stats.bestRecUser1?.entry.movie.title).toBe("Interestelar");
        expect(stats.bestRecUser1?.partnerRating).toBe(5);
        expect(stats.bestRecUser2?.entry.movie.title).toBe("Filme Polêmico");
        expect(stats.bestRecUser2?.partnerRating).toBe(4.5);
    });

    test("T1-R10-02: Filters Wrapped stats by specific year and handles empty years", () => {
        const stats2026 = computeWrappedStats(sampleEntries, user1, user2, "2026");
        expect(stats2026.periodLabel).toBe("2026");
        expect(stats2026.totalSessions).toBe(1);
        expect(stats2026.moviesCount).toBe(0);
        expect(stats2026.seriesCount).toBe(1);
        expect(stats2026.mostDivergent).toBeNull();
        expect(stats2026.affinityPercentage).toBe(100);
        expect(stats2026.bestRecUser1).toBeNull();
        expect(stats2026.bestRecUser2?.entry.movie.title).toBe("Ruptura");

        const statsEmpty = computeWrappedStats(sampleEntries, user1, user2, "2020");
        expect(statsEmpty.totalSessions).toBe(0);
        expect(statsEmpty.top3).toEqual([]);
        expect(statsEmpty.bestAgreement).toBeNull();
        expect(statsEmpty.topDecade).toBeNull();
        expect(statsEmpty.busiestMonth).toBeNull();
    });

    test("T1-R10-03: Image proxy rejects missing, malformed, HTTP, and non-allowlisted hosts", async () => {
        const resMissing = await imageProxyGET(
            new NextRequest("http://localhost:3000/api/image-proxy")
        );
        expect(resMissing.status).toBe(400);

        const resInvalid = await imageProxyGET(
            new NextRequest("http://localhost:3000/api/image-proxy?url=not-a-url")
        );
        expect(resInvalid.status).toBe(400);

        const resHttp = await imageProxyGET(
            new NextRequest(
                "http://localhost:3000/api/image-proxy?url=http://image.tmdb.org/t/p/w342/a.jpg"
            )
        );
        expect(resHttp.status).toBe(403);

        const resBlockedHost = await imageProxyGET(
            new NextRequest("http://localhost:3000/api/image-proxy?url=https://evil.example.com/a.jpg")
        );
        expect(resBlockedHost.status).toBe(403);

        const resInternal = await imageProxyGET(
            new NextRequest("http://localhost:3000/api/image-proxy?url=https://127.0.0.1/secret")
        );
        expect(resInternal.status).toBe(403);
    });
});
