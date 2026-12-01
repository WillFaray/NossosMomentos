import { describe, test, expect, beforeAll, beforeEach, afterAll } from "bun:test";
import {
    setupTestDb,
    resetTestDb,
    teardownTestDb,
    USER_1,
    USER_2,
    addToWatchlist,
    getWatchlist,
    toggleWatchlistVote,
    updateWatchlistProviders,
    exportData,
    importData,
    mergeData
} from "../harness";
import { SAMPLE_MOVIES } from "../fixtures/sample-movies";
import { dedupeWatchProviders } from "@/lib/providers";

describe("Tier 1 - R8: Match do Casal e Cache de Streamings BR na Watchlist", () => {
    beforeAll(async () => {
        await setupTestDb({ fromDevCopy: true });
    });

    beforeEach(async () => {
        await resetTestDb({ keepBaseUsers: true });
    });

    afterAll(async () => {
        await teardownTestDb();
    });

    test("T1-R8-01: Toggle individual votes to form and clear a Couple Match", async () => {
        const movie = SAMPLE_MOVIES.interstellar;
        const created = await addToWatchlist({
            tmdbId: movie.tmdbId,
            title: movie.title,
            posterPath: movie.posterPath,
            genres: movie.genres,
            addedById: USER_1.id,
            mediaType: "movie"
        });
        expect(created.votedByIds).toEqual([]);

        const v1 = await toggleWatchlistVote(movie.tmdbId, "movie", USER_1.id);
        expect(v1.votedByIds).toEqual([USER_1.id]);

        const v2 = await toggleWatchlistVote(movie.tmdbId, "movie", USER_2.id);
        expect(v2.votedByIds).toContain(USER_1.id);
        expect(v2.votedByIds).toContain(USER_2.id);
        expect(v2.votedByIds?.length).toBe(2);

        // Toggle USER_1 off
        const v3 = await toggleWatchlistVote(movie.tmdbId, "movie", USER_1.id);
        expect(v3.votedByIds).toEqual([USER_2.id]);
    });

    test("T1-R8-02: Cache BR streaming providers on WatchlistItem and sanitize duplicates", async () => {
        const movie = SAMPLE_MOVIES.dune2;
        await addToWatchlist({
            tmdbId: movie.tmdbId,
            title: movie.title,
            posterPath: movie.posterPath,
            genres: movie.genres,
            addedById: USER_1.id,
            mediaType: "movie"
        });

        const updated = await updateWatchlistProviders(movie.tmdbId, "movie", [
            { id: 1899, name: "Max", logoPath: "/max.jpg" },
            { id: 1899, name: "Max", logoPath: "/max.jpg" },
            { id: 8, name: "Netflix", logoPath: "/netflix.jpg" }
        ]);

        expect(updated.watchProviders?.length).toBe(2);
        expect(updated.watchProviders?.map((p) => p.name)).toEqual(["Max", "Netflix"]);
        expect(updated.providersUpdatedAt).toBeTruthy();
    });

    test("T1-R8-03: Backup export, replace import, and merge import preserve Match votes and providers", async () => {
        const movie = SAMPLE_MOVIES.parasite;
        await addToWatchlist({
            tmdbId: movie.tmdbId,
            title: movie.title,
            posterPath: movie.posterPath,
            genres: movie.genres,
            addedById: USER_1.id,
            mediaType: "movie"
        });
        await toggleWatchlistVote(movie.tmdbId, "movie", USER_1.id);
        await toggleWatchlistVote(movie.tmdbId, "movie", USER_2.id);
        await updateWatchlistProviders(movie.tmdbId, "movie", [
            { id: 8, name: "Netflix", logoPath: "/netflix.jpg" }
        ]);

        const exported = await exportData();
        expect(exported.watchlist[0].votedByIds?.length).toBe(2);
        expect(exported.watchlist[0].watchProviders?.[0].name).toBe("Netflix");

        await resetTestDb({ keepBaseUsers: true });
        await importData(exported);
        const afterImport = await getWatchlist();
        expect(afterImport[0].votedByIds?.length).toBe(2);
        expect(afterImport[0].watchProviders?.[0].name).toBe("Netflix");

        await resetTestDb({ keepBaseUsers: true });
        await mergeData(exported);
        const afterMerge = await getWatchlist();
        expect(afterMerge[0].votedByIds?.length).toBe(2);
        expect(afterMerge[0].watchProviders?.[0].name).toBe("Netflix");
    });

    test("T1-R8-04: Deduplicate TMDB streaming variants (Amazon Channel, Premium, with Ads)", () => {
        const deduped = dedupeWatchProviders([
            { id: 582, name: "Paramount+ Amazon Channel", logoPath: "/p1.jpg" },
            { id: 531, name: "Paramount Plus", logoPath: "/p2.jpg" },
            { id: 2303, name: "Paramount Plus Premium", logoPath: "/p3.jpg" },
            { id: 1796, name: "Netflix Standard with Ads", logoPath: "/n1.jpg" },
            { id: 8, name: "Netflix", logoPath: "/n2.jpg" },
            { id: 337, name: "Disney Plus", logoPath: "/d1.jpg" },
            { id: 1825, name: "Max Amazon Channel", logoPath: "/m1.jpg" }
        ]);

        expect(deduped.map((p) => p.name)).toEqual([
            "Paramount Plus",
            "Netflix",
            "Disney Plus",
            "Max Amazon Channel"
        ]);
    });
});
