import { NextRequest, NextResponse } from "next/server";
import { getReviews, getUsers, getWatchlist } from "@/lib/actions";
import {
    aggregateDiscoveryCandidates,
    buildDiscoverySuggestion,
    buildExcludedMediaKeys,
    buildTasteProfile,
    selectDiscoverySeeds
} from "@/lib/discovery";
import { getMediaRecommendations, getMovieDetails, getTvDetails } from "@/lib/tmdb";
import type {
    DiscoveryMediaFilter,
    DiscoveryResponse,
    DiscoverySuggestion,
    Movie
} from "@/types";

const ALLOWED_TYPES = new Set<DiscoveryMediaFilter>(["all", "movie", "tv"]);
const MAX_SUGGESTIONS = 5;
const MAX_EXCLUDE_ITEMS = 200;

export async function GET(request: NextRequest) {
    const searchParams = request.nextUrl.searchParams;
    const rawType = (searchParams.get("type") ?? "all").trim().toLowerCase();
    if (!ALLOWED_TYPES.has(rawType as DiscoveryMediaFilter)) {
        return NextResponse.json(
            { error: "Parâmetro type inválido (use all, movie ou tv)." },
            { status: 400 }
        );
    }
    const mediaFilter = rawType as DiscoveryMediaFilter;

    const rawSeed = searchParams.get("seed")?.trim() || null;
    if (rawSeed && rawSeed.length > 64) {
        return NextResponse.json({ error: "Parâmetro seed inválido." }, { status: 400 });
    }

    const rawBatch = Number(searchParams.get("batch") ?? "0");
    const batch =
        Number.isFinite(rawBatch) && rawBatch >= 0 ? Math.min(99, Math.floor(rawBatch)) : 0;

    const rawExclude = searchParams.get("exclude") ?? "";
    const dismissedKeys = rawExclude
        ? rawExclude
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
              .slice(0, MAX_EXCLUDE_ITEMS)
        : [];

    try {
        const [users, reviews, watchlist] = await Promise.all([
            getUsers(),
            getReviews(),
            getWatchlist()
        ]);

        const user1Name = users[0]?.name ?? "Pessoa 1";
        const user2Name = users[1]?.name ?? "Pessoa 2";

        const seeds = selectDiscoverySeeds(reviews, {
            mediaFilter: rawSeed ? "all" : mediaFilter,
            seedReviewId: rawSeed,
            maxSeeds: 6,
            batch
        });

        if (seeds.length === 0) {
            const emptyResponse: DiscoveryResponse = {
                suggestions: [],
                totalCandidates: 0,
                activeSeed: null,
                seedCount: 0,
                user1Name,
                user2Name,
                source: rawSeed ? "seed" : "couple"
            };
            return NextResponse.json(emptyResponse, {
                headers: { "Cache-Control": "private, max-age=30" }
            });
        }

        const excludedKeys = buildExcludedMediaKeys(reviews, watchlist, dismissedKeys);
        const seedResults = await Promise.all(
            seeds.map(async (seed) => ({
                seed,
                recommendations: await getMediaRecommendations(seed.tmdbId, seed.mediaType, 12).catch(
                    () => [] as Movie[]
                )
            }))
        );

        const aggregated = aggregateDiscoveryCandidates(
            seedResults,
            excludedKeys,
            rawSeed ? "all" : mediaFilter
        );

        const tasteProfile = buildTasteProfile(reviews);
        const topPool = aggregated.slice(0, MAX_SUGGESTIONS + 3);

        const enrichedPool = await Promise.all(
            topPool.map(async (candidate) => {
                try {
                    const detail =
                        candidate.mediaType === "tv"
                            ? await getTvDetails(candidate.tmdbId)
                            : await getMovieDetails(candidate.tmdbId);
                    return buildDiscoverySuggestion(
                        candidate,
                        detail,
                        tasteProfile,
                        user1Name,
                        user2Name
                    );
                } catch {
                    // Fallback seguro com os metadados básicos já retornados pela lista do TMDB
                    return buildDiscoverySuggestion(
                        candidate,
                        candidate.movie,
                        tasteProfile,
                        user1Name,
                        user2Name
                    );
                }
            })
        );

        const suggestions: DiscoverySuggestion[] = enrichedPool
            .sort((a, b) => b.score - a.score)
            .slice(0, MAX_SUGGESTIONS);

        const payload: DiscoveryResponse = {
            suggestions,
            totalCandidates: aggregated.length,
            activeSeed: rawSeed ? seeds[0] ?? null : null,
            seedCount: seeds.length,
            user1Name,
            user2Name,
            source: rawSeed ? "seed" : "couple"
        };

        return NextResponse.json(payload, {
            headers: {
                "Cache-Control": "private, max-age=60"
            }
        });
    } catch (error) {
        console.error("Discovery API error:", error);
        return NextResponse.json(
            { error: "Não foi possível gerar sugestões do TMDB agora." },
            { status: 500 }
        );
    }
}
