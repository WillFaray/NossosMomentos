import { describe, test, expect, beforeAll, beforeEach, afterAll } from "bun:test";
import {
    setupTestDb,
    resetTestDb,
    teardownTestDb,
    USER_1,
    addMovieReview,
    updateMovieReview,
    getReviews,
    addSeriesProgress,
    completeSeriesProgress,
    exportData,
    importData,
    mergeData
} from "../harness";
import { SAMPLE_MOVIES } from "../fixtures/sample-movies";
import { SAMPLE_SERIES } from "../fixtures/sample-series";

describe("Tier 1 - R7: Avaliação Individual Opcional por Pessoa", () => {
    beforeAll(async () => {
        await setupTestDb({ fromDevCopy: true });
    });

    beforeEach(async () => {
        await resetTestDb({ keepBaseUsers: true });
    });

    afterAll(async () => {
        await teardownTestDb();
    });

    test("T1-R7-01: Create review with both individual reviews and fallback summary", async () => {
        const movie = SAMPLE_MOVIES.interstellar;
        const created = await addMovieReview({
            tmdbId: movie.tmdbId,
            title: movie.title,
            posterPath: movie.posterPath,
            dateWatched: "2026-08-10",
            ratingUser1: 5.0,
            ratingUser2: 4.5,
            textReview: "",
            textReviewUser1: "Chorei muito na cena dos vídeos.",
            textReviewUser2: "Trilha sonora surreal do Hans Zimmer.",
            genres: movie.genres,
            recommendedById: USER_1.id
        });

        expect(created.textReviewUser1).toBe("Chorei muito na cena dos vídeos.");
        expect(created.textReviewUser2).toBe("Trilha sonora surreal do Hans Zimmer.");
        expect(created.textReview.length).toBeGreaterThan(0);

        const all = await getReviews();
        expect(all[0].textReviewUser1).toBe("Chorei muito na cena dos vídeos.");
        expect(all[0].textReviewUser2).toBe("Trilha sonora surreal do Hans Zimmer.");
    });

    test("T1-R7-02: Allow split review when only one partner writes a comment", async () => {
        const movie = SAMPLE_MOVIES.parasite;
        const created = await addMovieReview({
            tmdbId: movie.tmdbId,
            title: movie.title,
            posterPath: movie.posterPath,
            dateWatched: "2026-08-12",
            ratingUser1: 5.0,
            ratingUser2: 5.0,
            textReview: "",
            textReviewUser1: "Obra-prima absoluta.",
            textReviewUser2: null,
            genres: movie.genres,
            recommendedById: USER_1.id
        });

        expect(created.textReviewUser1).toBe("Obra-prima absoluta.");
        expect(created.textReviewUser2).toBeNull();
        expect(created.textReview).toBe("Obra-prima absoluta.");
    });

    test("T1-R7-03: Reject empty review and reject individual review exceeding 280 chars", async () => {
        const movie = SAMPLE_MOVIES.interstellar;
        await expect(
            addMovieReview({
                tmdbId: movie.tmdbId,
                title: movie.title,
                posterPath: movie.posterPath,
                dateWatched: "2026-08-10",
                ratingUser1: 4.0,
                ratingUser2: 4.0,
                textReview: "",
                textReviewUser1: "   ",
                textReviewUser2: "",
                genres: movie.genres,
                recommendedById: USER_1.id
            })
        ).rejects.toThrow();

        await expect(
            addMovieReview({
                tmdbId: movie.tmdbId,
                title: movie.title,
                posterPath: movie.posterPath,
                dateWatched: "2026-08-10",
                ratingUser1: 4.0,
                ratingUser2: 4.0,
                textReview: "",
                textReviewUser1: "a".repeat(281),
                textReviewUser2: null,
                genres: movie.genres,
                recommendedById: USER_1.id
            })
        ).rejects.toThrow();
    });

    test("T1-R7-04: Toggle between unified and split reviews on edit, and support split on series completion", async () => {
        const movie = SAMPLE_MOVIES.interstellar;
        const created = await addMovieReview({
            tmdbId: movie.tmdbId,
            title: movie.title,
            posterPath: movie.posterPath,
            dateWatched: "2026-08-15",
            ratingUser1: 4.5,
            ratingUser2: 4.5,
            textReview: "Excelente!",
            genres: movie.genres,
            recommendedById: USER_1.id
        });
        expect(created.textReviewUser1).toBeNull();

        const updatedSplit = await updateMovieReview(created.id, {
            tmdbId: movie.tmdbId,
            title: movie.title,
            posterPath: movie.posterPath,
            dateWatched: "2026-08-15",
            ratingUser1: 4.5,
            ratingUser2: 4.5,
            textReview: "",
            textReviewUser1: "Amei o final",
            textReviewUser2: "Muito bom",
            genres: movie.genres,
            recommendedById: USER_1.id
        });
        expect(updatedSplit.textReviewUser1).toBe("Amei o final");
        expect(updatedSplit.textReviewUser2).toBe("Muito bom");

        const updatedBack = await updateMovieReview(created.id, {
            tmdbId: movie.tmdbId,
            title: movie.title,
            posterPath: movie.posterPath,
            dateWatched: "2026-08-15",
            ratingUser1: 4.5,
            ratingUser2: 4.5,
            textReview: "Voltamos para avaliação única",
            textReviewUser1: null,
            textReviewUser2: null,
            genres: movie.genres,
            recommendedById: USER_1.id
        });
        expect(updatedBack.textReview).toBe("Voltamos para avaliação única");
        expect(updatedBack.textReviewUser1).toBeNull();
        expect(updatedBack.textReviewUser2).toBeNull();

        // Series completion with split review
        const series = SAMPLE_SERIES.severance;
        const sp = await addSeriesProgress({
            tmdbId: series.tmdbId,
            title: series.title,
            posterPath: series.posterPath,
            genres: series.genres,
            seasonNumber: 1,
            seasonName: "1ª Temporada",
            totalEpisodes: 9,
            runtimePerEpisode: 45
        });

        const completed = await completeSeriesProgress(sp.id, {
            ratingUser1: 5.0,
            ratingUser2: 4.5,
            textReview: "",
            textReviewUser1: "Melhor plot twist!",
            textReviewUser2: "Tensão absurda no final.",
            recommendedById: USER_1.id,
            watchedDates: ["2026-08-20"]
        });
        expect(completed.textReviewUser1).toBe("Melhor plot twist!");
        expect(completed.textReviewUser2).toBe("Tensão absurda no final.");
    });

    test("T1-R7-05: Export, replace import, and merge import preserve individual reviews", async () => {
        const movie = SAMPLE_MOVIES.parasite;
        await addMovieReview({
            tmdbId: movie.tmdbId,
            title: movie.title,
            posterPath: movie.posterPath,
            dateWatched: "2026-08-22",
            ratingUser1: 5.0,
            ratingUser2: 4.5,
            textReview: "",
            textReviewUser1: "Comentário 1",
            textReviewUser2: "Comentário 2",
            genres: movie.genres,
            recommendedById: USER_1.id
        });

        const exported = await exportData();
        expect(exported.reviews[0].textReviewUser1).toBe("Comentário 1");
        expect(exported.reviews[0].textReviewUser2).toBe("Comentário 2");

        await resetTestDb({ keepBaseUsers: true });
        await importData(exported);
        const afterImport = await getReviews();
        expect(afterImport[0].textReviewUser1).toBe("Comentário 1");
        expect(afterImport[0].textReviewUser2).toBe("Comentário 2");

        await resetTestDb({ keepBaseUsers: true });
        await mergeData(exported);
        const afterMerge = await getReviews();
        expect(afterMerge[0].textReviewUser1).toBe("Comentário 1");
        expect(afterMerge[0].textReviewUser2).toBe("Comentário 2");
    });
});
