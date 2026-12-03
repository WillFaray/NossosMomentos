import { describe, test, expect, beforeAll, beforeEach, afterAll } from "bun:test";
import {
    setupTestDb,
    resetTestDb,
    teardownTestDb,
    USER_1,
    createCollection,
    getCollections,
    reorderCollectionItems,
    addMovieReview,
    getCollectionRouletteCandidates,
    sortCollectionItemsByReleaseYear
} from "../harness";
import { buildAddEntryUrl, getMediaKey, isValidIsoDateString } from "@/lib/utils";
import type { Movie } from "@/types";

describe("Tier 1 - R12: Produtividade Diária & Coleções 2.0", () => {
    beforeAll(async () => {
        await setupTestDb({ fromDevCopy: true });
    });

    beforeEach(async () => {
        await resetTestDb({ keepBaseUsers: true });
    });

    afterAll(async () => {
        await teardownTestDb();
    });

    test("T1-R12-01: reorderCollectionItems persists new position order and keeps omitted items at end", async () => {
        const created = await createCollection({
            name: "Trilogia Before",
            color: "rose",
            icon: "heart",
            items: [
                { tmdbId: "76", mediaType: "movie", title: "Antes do Amanhecer", releaseDate: "1995-01-27" },
                { tmdbId: "80", mediaType: "movie", title: "Antes do Pôr do Sol", releaseDate: "2004-06-16" },
                { tmdbId: "132344", mediaType: "movie", title: "Antes da Meia-Noite", releaseDate: "2013-05-24" }
            ]
        });

        const [first, second, third] = created.items;
        expect(first.position).toBe(0);
        expect(second.position).toBe(1);
        expect(third.position).toBe(2);

        // Inverte ordem completa: [third, first, second]
        const reordered = await reorderCollectionItems(created.id, [third.id, first.id, second.id]);
        expect(reordered.items.map((it) => it.tmdbId)).toEqual(["132344", "76", "80"]);
        expect(reordered.items.map((it) => it.position)).toEqual([0, 1, 2]);

        // Confirma persistência real no SQLite
        const [fromDb] = await getCollections();
        expect(fromDb.items.map((it) => it.tmdbId)).toEqual(["132344", "76", "80"]);

        // Reordenação parcial mantém itens omitidos ao final sem perder nenhum
        const partial = await reorderCollectionItems(created.id, [second.id]);
        expect(partial.items.map((it) => it.tmdbId)).toEqual(["80", "132344", "76"]);
        expect(partial.items.map((it) => it.position)).toEqual([0, 1, 2]);
    });

    test("T1-R12-02: reorderCollectionItems rejects foreign or nonexistent item IDs", async () => {
        const colA = await createCollection({
            name: "Coleção A",
            items: [{ tmdbId: "101", mediaType: "movie", title: "Filme A" }]
        });
        const colB = await createCollection({
            name: "Coleção B",
            items: [{ tmdbId: "202", mediaType: "movie", title: "Filme B" }]
        });

        await expect(
            reorderCollectionItems(colA.id, [colB.items[0].id])
        ).rejects.toThrow("Um ou mais itens não pertencem a esta coleção.");

        await expect(
            reorderCollectionItems(colA.id, ["id-inexistente"])
        ).rejects.toThrow("Um ou mais itens não pertencem a esta coleção.");
    });

    test("T1-R12-03: sortCollectionItemsByReleaseYear orders chronologically and persists via reorderCollectionItems", async () => {
        const created = await createCollection({
            name: "Saga Desordenada",
            items: [
                { tmdbId: "30", mediaType: "movie", title: "Parte 3", releaseDate: "2010-06-18" },
                { tmdbId: "40", mediaType: "movie", title: "Sem Data", releaseDate: null },
                { tmdbId: "10", mediaType: "movie", title: "Parte 1", releaseDate: "1995-11-22" },
                { tmdbId: "20", mediaType: "movie", title: "Parte 2", releaseDate: "1999-11-24" }
            ]
        });

        const sorted = sortCollectionItemsByReleaseYear(created.items);
        expect(sorted.map((it) => it.title)).toEqual([
            "Parte 1",
            "Parte 2",
            "Parte 3",
            "Sem Data"
        ]);

        const persisted = await reorderCollectionItems(
            created.id,
            sorted.map((it) => it.id)
        );
        expect(persisted.items.map((it) => it.title)).toEqual([
            "Parte 1",
            "Parte 2",
            "Parte 3",
            "Sem Data"
        ]);
    });

    test("T1-R12-04: getCollectionRouletteCandidates returns only unwatched items and respects mediaType namespace", async () => {
        const created = await createCollection({
            name: "Maratona Mista",
            items: [
                {
                    tmdbId: "500",
                    mediaType: "movie",
                    title: "Filme Já Visto",
                    posterPath: "/watched.jpg",
                    genres: ["Drama"],
                    runtime: 120
                },
                {
                    tmdbId: "500",
                    mediaType: "tv",
                    title: "Série Mesmo ID Ainda Não Vista",
                    posterPath: "/tv500.jpg",
                    genres: ["Mistério"],
                    runtime: 45
                },
                {
                    tmdbId: "600",
                    mediaType: "movie",
                    title: "Filme Pendente",
                    posterPath: "/pending.jpg",
                    genres: ["Ação"],
                    runtime: 105
                }
            ]
        });

        // Marca apenas movie:500 como assistido
        await addMovieReview({
            tmdbId: "500",
            mediaType: "movie",
            title: "Filme Já Visto",
            posterPath: "/watched.jpg",
            dateWatched: "2026-10-01",
            ratingUser1: 4.5,
            ratingUser2: 4.5,
            textReview: "Excelente!",
            genres: ["Drama"],
            recommendedById: USER_1.id
        });

        const watchedKeys = new Set([getMediaKey("500", "movie")]);
        const watchlistMap = new Map<string, Movie>([
            [
                getMediaKey("600", "movie"),
                {
                    id: "600",
                    title: "Filme Pendente",
                    poster_path: "/pending.jpg",
                    release_date: "2024-05-01",
                    genres: ["Ação"],
                    runtime: 105,
                    overview: "Sinopse enriquecida pela watchlist.",
                    mediaType: "movie"
                }
            ]
        ]);

        const candidates = getCollectionRouletteCandidates(
            created.items,
            watchedKeys,
            watchlistMap
        );

        expect(candidates).toHaveLength(2);
        expect(candidates.map((c) => getMediaKey(c.id, c.mediaType))).toEqual([
            "tv:500",
            "movie:600"
        ]);
        expect(candidates[1].overview).toBe("Sinopse enriquecida pela watchlist.");
    });

    test("T1-R12-05: Calendar date URL helper validates YYYY-MM-DD and rejects impossible dates", () => {
        expect(isValidIsoDateString("2026-11-15")).toBe(true);
        expect(isValidIsoDateString("2024-02-29")).toBe(true);
        expect(isValidIsoDateString("2026-02-30")).toBe(false);
        expect(isValidIsoDateString("2026-13-01")).toBe(false);
        expect(isValidIsoDateString("not-a-date")).toBe(false);

        expect(buildAddEntryUrl({ date: "2026-11-15" })).toBe("/adicionar?date=2026-11-15");
        expect(buildAddEntryUrl({ date: "2026-02-30" })).toBe("/adicionar");
        expect(
            buildAddEntryUrl({ tmdbId: "496243", mediaType: "movie", date: "2026-11-15" })
        ).toBe("/adicionar?tmdbId=496243&date=2026-11-15");
    });
});
