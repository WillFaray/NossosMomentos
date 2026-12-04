import { describe, test, expect, beforeAll, beforeEach, afterAll } from "bun:test";
import { NextRequest } from "next/server";
import {
    setupTestDb,
    resetTestDb,
    teardownTestDb,
    USER_1
} from "../harness";
import {
    aggregateDiscoveryCandidates,
    buildDiscoverySuggestion,
    buildExcludedMediaKeys,
    buildTasteProfile,
    selectDiscoverySeeds
} from "@/lib/discovery";
import type { DbMovieReview, DbWatchlistItem, Movie } from "@/types";

function makeReview(overrides: Partial<DbMovieReview> & { id: string; tmdbId: string; title: string }): DbMovieReview {
    return {
        posterPath: "/poster.jpg",
        dateWatched: "2026-08-01",
        ratingUser1: 4.5,
        ratingUser2: 4.5,
        textReview: "Excelente!",
        genres: ["Drama"],
        recommendedById: USER_1.id,
        mediaType: "movie",
        status: "completed",
        ...overrides
    };
}

describe("Tier 1 - R13: Descoberta Intimista do Casal", () => {
    beforeAll(async () => {
        await setupTestDb({ fromDevCopy: true });
    });

    beforeEach(async () => {
        await resetTestDb({ keepBaseUsers: true });
    });

    afterAll(async () => {
        await teardownTestDb();
    });

    test("T1-R13-01: selectDiscoverySeeds prioritizes mutual favorites, deduplicates rewatches, filters media and honors explicit seed", () => {
        const reviews: DbMovieReview[] = [
            makeReview({
                id: "rev-parasite-1",
                tmdbId: "496243",
                title: "Parasita",
                ratingUser1: 4.0,
                ratingUser2: 4.0,
                dateWatched: "2025-02-01"
            }),
            makeReview({
                id: "rev-parasite-2",
                tmdbId: "496243",
                title: "Parasita",
                ratingUser1: 5.0,
                ratingUser2: 5.0,
                dateWatched: "2026-06-01"
            }),
            makeReview({
                id: "rev-split",
                tmdbId: "100",
                title: "Dividido",
                ratingUser1: 5.0,
                ratingUser2: 3.5,
                dateWatched: "2026-07-01"
            }),
            makeReview({
                id: "rev-abandoned",
                tmdbId: "200",
                title: "Abandonada",
                mediaType: "tv",
                ratingUser1: 5.0,
                ratingUser2: 5.0,
                status: "abandoned"
            }),
            makeReview({
                id: "rev-tv-fav",
                tmdbId: "300",
                title: "Severance",
                mediaType: "tv",
                ratingUser1: 4.5,
                ratingUser2: 4.5,
                dateWatched: "2026-05-01"
            }),
            makeReview({
                id: "rev-low",
                tmdbId: "400",
                title: "Nota Baixa",
                ratingUser1: 2.0,
                ratingUser2: 2.5
            })
        ];

        const allSeeds = selectDiscoverySeeds(reviews, { mediaFilter: "all" });
        expect(allSeeds.map((s) => s.tmdbId)).toEqual(["496243", "300", "100"]);
        // Deduplicou Parasita mantendo a sessão 5★/5★
        expect(allSeeds[0].reviewId).toBe("rev-parasite-2");
        expect(allSeeds[0].avgRating).toBe(5);

        const tvOnly = selectDiscoverySeeds(reviews, { mediaFilter: "tv" });
        expect(tvOnly.map((s) => s.tmdbId)).toEqual(["300"]);

        const explicit = selectDiscoverySeeds(reviews, { seedReviewId: "rev-low" });
        expect(explicit).toHaveLength(1);
        expect(explicit[0].tmdbId).toBe("400");
    });

    test("T1-R13-02: aggregateDiscoveryCandidates boosts multi-seed convergence and excludes watched, watchlist and dismissed items", () => {
        const seed1 = {
            reviewId: "r1",
            tmdbId: "10",
            mediaType: "movie" as const,
            title: "Parasita",
            posterPath: "/p1.jpg",
            dateWatched: "2026-01-10",
            ratingUser1: 5,
            ratingUser2: 5,
            avgRating: 5
        };
        const seed2 = {
            reviewId: "r2",
            tmdbId: "20",
            mediaType: "movie" as const,
            title: "Memórias de um Assassino",
            posterPath: "/p2.jpg",
            dateWatched: "2026-02-10",
            ratingUser1: 4.5,
            ratingUser2: 4.5,
            avgRating: 4.5
        };

        const makeCandidate = (id: string, title: string, mediaType: "movie" | "tv" = "movie"): Movie => ({
            id,
            title,
            poster_path: "/cand.jpg",
            release_date: "2020-01-01",
            genres: ["Drama"],
            overview: "Sinopse",
            mediaType
        });

        const excluded = buildExcludedMediaKeys(
            [{ tmdbId: "10", mediaType: "movie" }, { tmdbId: "99", mediaType: "movie" }],
            [{ tmdbId: "88", mediaType: "movie" } as DbWatchlistItem],
            ["movie:77", "invalid-key"]
        );

        const aggregated = aggregateDiscoveryCandidates(
            [
                {
                    seed: seed1,
                    recommendations: [
                        makeCandidate("99", "Já Assistido"),
                        makeCandidate("88", "Na Watchlist"),
                        makeCandidate("77", "Dispensado"),
                        makeCandidate("501", "Só no Seed 1"),
                        makeCandidate("502", "Convergência")
                    ]
                },
                {
                    seed: seed2,
                    recommendations: [
                        makeCandidate("502", "Convergência"),
                        makeCandidate("503", "Só no Seed 2")
                    ]
                }
            ],
            excluded,
            "movie"
        );

        // "502" vence por convergência entre 2 favoritos; "503" (posição #2 no seed2) vem antes de "501" (posição #4 no seed1)
        expect(aggregated.map((c) => c.tmdbId)).toEqual(["502", "503", "501"]);
        expect(aggregated[0].matchedSeeds).toHaveLength(2);
    });

    test("T1-R13-03: buildDiscoverySuggestion explains why the movie was recommended and estimates individual ratings", () => {
        const reviews: DbMovieReview[] = [
            makeReview({
                id: "r1",
                tmdbId: "496243",
                title: "Parasita",
                ratingUser1: 5.0,
                ratingUser2: 4.5,
                genres: ["Drama", "Suspense"],
                directors: ["Bong Joon-ho"],
                cast: ["Song Kang-ho", "Choi Woo-shik"],
                originCountries: ["KR"],
                originalLanguage: "ko"
            }),
            makeReview({
                id: "r2",
                tmdbId: "11423",
                title: "Memórias de um Assassino",
                ratingUser1: 4.5,
                ratingUser2: 4.5,
                genres: ["Drama", "Crime"],
                directors: ["Bong Joon-ho"],
                cast: ["Song Kang-ho"],
                originCountries: ["KR"],
                originalLanguage: "ko"
            }),
            makeReview({
                id: "r3",
                tmdbId: "155",
                title: "Batman",
                ratingUser1: 4.0,
                ratingUser2: 3.5,
                genres: ["Ação"],
                directors: ["Christopher Nolan"],
                cast: ["Christian Bale"],
                originCountries: ["US"],
                originalLanguage: "en"
            })
        ];

        const profile = buildTasteProfile(reviews);
        const seed = selectDiscoverySeeds(reviews)[0];

        const candidate = {
            key: "movie:3000",
            tmdbId: "3000",
            mediaType: "movie" as const,
            movie: {
                id: "3000",
                title: "O Hospedeiro",
                poster_path: "/host.jpg",
                release_date: "2006-07-27",
                genres: ["Drama", "Terror"],
                mediaType: "movie"
            },
            score: 1.4,
            matchedSeeds: [seed]
        };

        const enriched: Movie = {
            ...candidate.movie,
            overview: "Um monstro surge no rio Han.",
            runtime: 120,
            directors: ["Bong Joon-ho"],
            cast: ["Song Kang-ho", "Bae Doona"],
            originCountries: ["KR"],
            originalLanguage: "ko"
        };

        const suggestion = buildDiscoverySuggestion(
            candidate,
            enriched,
            profile,
            "Thácila",
            "William"
        );

        expect(suggestion.reasons.length).toBeGreaterThanOrEqual(3);
        expect(suggestion.reasons[0].kind).toBe("seed_loved");
        expect(suggestion.reasons[0].title).toContain("Parasita");
        expect(suggestion.reasons.some((r) => r.kind === "director" && r.title.includes("Bong Joon-ho"))).toBe(true);
        expect(suggestion.reasons.some((r) => r.kind === "cast" && r.title.includes("Song Kang-ho"))).toBe(true);
        expect(suggestion.reasons.some((r) => r.kind === "country" && r.countryCode === "KR")).toBe(true);

        expect(suggestion.prediction).not.toBeNull();
        expect(suggestion.prediction!.user1).toBeGreaterThanOrEqual(4.0);
        expect(suggestion.prediction!.user1).toBeLessThanOrEqual(5.0);
        expect(suggestion.prediction!.user2).toBeGreaterThanOrEqual(4.0);
        expect(suggestion.prediction!.user2).toBeLessThanOrEqual(5.0);
    });

    test("T1-R13-04: GET /api/discovery validates query parameters and handles empty history cleanly", async () => {
        const { GET: getDiscovery } = await import("@/app/api/discovery/route");

        const badTypeRes = await getDiscovery(
            new NextRequest("http://localhost:3000/api/discovery?type=podcast")
        );
        expect(badTypeRes.status).toBe(400);

        const badSeedRes = await getDiscovery(
            new NextRequest(`http://localhost:3000/api/discovery?seed=${"a".repeat(80)}`)
        );
        expect(badSeedRes.status).toBe(400);

        const emptyRes = await getDiscovery(
            new NextRequest("http://localhost:3000/api/discovery?type=all")
        );
        expect(emptyRes.status).toBe(200);
        const body = await emptyRes.json();
        expect(body.suggestions).toEqual([]);
        expect(body.seedCount).toBe(0);
    });
});
