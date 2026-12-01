import { describe, test, expect, beforeAll, beforeEach, afterAll } from "bun:test";
import {
    setupTestDb,
    resetTestDb,
    teardownTestDb,
    getCollections,
    createCollection,
    updateCollection,
    deleteCollection,
    addCollectionItem,
    removeCollectionItem,
    exportData,
    importData,
    mergeData
} from "../harness";
import { SAMPLE_MOVIES } from "../fixtures/sample-movies";
import { SAMPLE_SERIES } from "../fixtures/sample-series";

describe("Tier 1 - R9: Coleções e Maratonas Temáticas", () => {
    beforeAll(async () => {
        await setupTestDb({ fromDevCopy: true });
    });

    beforeEach(async () => {
        await resetTestDb({ keepBaseUsers: true });
    });

    afterAll(async () => {
        await teardownTestDb();
    });

    test("T1-R9-01: Create collection with initial saga items, edit metadata, and add/remove items", async () => {
        const created = await createCollection({
            name: "Maratona Sci-Fi",
            description: "Clássicos de ficção científica do casal",
            color: "purple",
            icon: "sparkles",
            items: [
                {
                    tmdbId: SAMPLE_MOVIES.interstellar.tmdbId,
                    mediaType: "movie",
                    title: SAMPLE_MOVIES.interstellar.title,
                    posterPath: SAMPLE_MOVIES.interstellar.posterPath,
                    genres: SAMPLE_MOVIES.interstellar.genres,
                    runtime: SAMPLE_MOVIES.interstellar.runtime
                },
                {
                    tmdbId: SAMPLE_MOVIES.dune2.tmdbId,
                    mediaType: "movie",
                    title: SAMPLE_MOVIES.dune2.title,
                    posterPath: SAMPLE_MOVIES.dune2.posterPath,
                    genres: SAMPLE_MOVIES.dune2.genres,
                    runtime: SAMPLE_MOVIES.dune2.runtime
                }
            ]
        });

        expect(created.name).toBe("Maratona Sci-Fi");
        expect(created.items.length).toBe(2);

        const updated = await updateCollection(created.id, {
            name: "Sci-Fi Essenciais",
            description: "Atualizado",
            color: "indigo",
            icon: "film"
        });
        expect(updated.name).toBe("Sci-Fi Essenciais");
        expect(updated.color).toBe("indigo");

        // Add TV series item to same collection
        await addCollectionItem(created.id, {
            tmdbId: SAMPLE_SERIES.severance.tmdbId,
            mediaType: "tv",
            title: SAMPLE_SERIES.severance.title,
            posterPath: SAMPLE_SERIES.severance.posterPath,
            genres: SAMPLE_SERIES.severance.genres
        });

        // Duplicate item in same collection rejected
        await expect(
            addCollectionItem(created.id, {
                tmdbId: SAMPLE_MOVIES.interstellar.tmdbId,
                mediaType: "movie",
                title: SAMPLE_MOVIES.interstellar.title,
                posterPath: SAMPLE_MOVIES.interstellar.posterPath
            })
        ).rejects.toThrow();

        const list = await getCollections();
        expect(list[0].items.length).toBe(3);

        await removeCollectionItem(created.id, SAMPLE_MOVIES.dune2.tmdbId, "movie");
        const afterRemove = await getCollections();
        expect(afterRemove[0].items.length).toBe(2);

        await deleteCollection(created.id);
        expect((await getCollections()).length).toBe(0);
    });

    test("T1-R9-02: Export, replace import, and merge import preserve collections and items", async () => {
        await createCollection({
            name: "Oscar Favoritos",
            color: "amber",
            icon: "trophy",
            items: [
                {
                    tmdbId: SAMPLE_MOVIES.parasite.tmdbId,
                    mediaType: "movie",
                    title: SAMPLE_MOVIES.parasite.title,
                    posterPath: SAMPLE_MOVIES.parasite.posterPath,
                    genres: SAMPLE_MOVIES.parasite.genres
                }
            ]
        });

        const exported = await exportData();
        expect(exported.collections?.length).toBe(1);
        expect(exported.collections?.[0].items.length).toBe(1);

        await resetTestDb({ keepBaseUsers: true });
        await importData(exported);
        const afterImport = await getCollections();
        expect(afterImport.length).toBe(1);
        expect(afterImport[0].name).toBe("Oscar Favoritos");
        expect(afterImport[0].items[0].title).toBe("Parasita");

        // Merge should not duplicate an existing collection with same name
        await mergeData(exported);
        expect((await getCollections()).length).toBe(1);

        await resetTestDb({ keepBaseUsers: true });
        await mergeData(exported);
        const afterMerge = await getCollections();
        expect(afterMerge.length).toBe(1);
        expect(afterMerge[0].items.length).toBe(1);
    });
});
