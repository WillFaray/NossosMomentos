import { describe, test, expect, beforeAll, beforeEach, afterAll } from "bun:test";
import {
    setupTestDb,
    resetTestDb,
    teardownTestDb,
    USER_1,
    USER_2,
    addMovieReview,
    updateMovieReview,
    getReviews,
    exportData,
    importData,
    mergeData
} from "../harness";
import { SAMPLE_MOVIES } from "../fixtures/sample-movies";
import { getCountryFlag, getCountryInfo, getCountryName, getLanguageName } from "@/lib/countries";
import { toAppReview, toMovieFromReview } from "@/lib/adapters";
import { GET as getFlagSvg } from "@/app/api/flags/[code]/route";

describe("Tier 1 - R11: Ficha Técnica de Cinema (Diretores, Elenco, Países e Idioma)", () => {
    beforeAll(async () => {
        await setupTestDb({ fromDevCopy: true });
    });

    beforeEach(async () => {
        await resetTestDb({ keepBaseUsers: true });
    });

    afterAll(async () => {
        await teardownTestDb();
    });

    test("T1-R11-01: Persist and sanitize directors, cast, originCountries and originalLanguage on create", async () => {
        const movie = SAMPLE_MOVIES.parasite;
        const created = await addMovieReview({
            tmdbId: movie.tmdbId,
            title: movie.title,
            posterPath: movie.posterPath,
            dateWatched: "2026-09-01",
            ratingUser1: 5.0,
            ratingUser2: 5.0,
            textReview: "Obra-prima sul-coreana.",
            genres: movie.genres,
            recommendedById: USER_1.id,
            directors: ["  Bong Joon-ho ", "bong joon-ho", ""],
            cast: ["Song Kang-ho", "Lee Sun-kyun", "Cho Yeo-jeong", "Choi Woo-shik", "Park So-dam", "song kang-ho"],
            originCountries: ["kr", "KR", "INVALID", "12"],
            originalLanguage: " KO "
        });

        expect(created.directors).toEqual(["Bong Joon-ho"]);
        expect(created.cast).toEqual([
            "Song Kang-ho",
            "Lee Sun-kyun",
            "Cho Yeo-jeong",
            "Choi Woo-shik",
            "Park So-dam"
        ]);
        expect(created.originCountries).toEqual(["KR"]);
        expect(created.originalLanguage).toBe("ko");

        const [fetched] = await getReviews();
        expect(fetched.directors).toEqual(["Bong Joon-ho"]);
        expect(fetched.cast).toHaveLength(5);
        expect(fetched.originCountries).toEqual(["KR"]);
        expect(fetched.originalLanguage).toBe("ko");
    });

    test("T1-R11-02: Distinguish unenriched records (undefined) vs enriched empty arrays and preserve metadata on partial update", async () => {
        const movie = SAMPLE_MOVIES.interstellar;
        const legacyStyle = await addMovieReview({
            tmdbId: movie.tmdbId,
            title: movie.title,
            posterPath: movie.posterPath,
            dateWatched: "2026-09-02",
            ratingUser1: 4.5,
            ratingUser2: 4.5,
            textReview: "Sem ficha técnica ainda.",
            genres: movie.genres,
            recommendedById: USER_1.id
        });

        expect(legacyStyle.directors).toBeUndefined();
        expect(legacyStyle.cast).toBeUndefined();
        expect(legacyStyle.originCountries).toBeUndefined();
        expect(legacyStyle.originalLanguage).toBeNull();

        // Atualiza preenchendo ficha técnica
        const enriched = await updateMovieReview(legacyStyle.id, {
            tmdbId: movie.tmdbId,
            title: movie.title,
            posterPath: movie.posterPath,
            dateWatched: "2026-09-02",
            ratingUser1: 5.0,
            ratingUser2: 4.5,
            textReview: "Com ficha técnica.",
            genres: movie.genres,
            recommendedById: USER_1.id,
            directors: ["Christopher Nolan"],
            cast: ["Matthew McConaughey", "Anne Hathaway", "Jessica Chastain"],
            originCountries: ["US", "GB"],
            originalLanguage: "en"
        });

        expect(enriched.directors).toEqual(["Christopher Nolan"]);
        expect(enriched.originCountries).toEqual(["US", "GB"]);
        expect(enriched.originalLanguage).toBe("en");

        // Edição posterior sem reenviar campos de ficha técnica NÃO apaga metadados existentes
        const editedWithoutMetadata = await updateMovieReview(legacyStyle.id, {
            tmdbId: movie.tmdbId,
            title: movie.title,
            posterPath: movie.posterPath,
            dateWatched: "2026-09-03",
            ratingUser1: 5.0,
            ratingUser2: 5.0,
            textReview: "Atualizamos apenas a nota.",
            genres: movie.genres,
            recommendedById: USER_2.id
        });

        expect(editedWithoutMetadata.directors).toEqual(["Christopher Nolan"]);
        expect(editedWithoutMetadata.cast).toEqual([
            "Matthew McConaughey",
            "Anne Hathaway",
            "Jessica Chastain"
        ]);
        expect(editedWithoutMetadata.originCountries).toEqual(["US", "GB"]);
        expect(editedWithoutMetadata.originalLanguage).toBe("en");
    });

    test("T1-R11-03: Adapters preserve undefined for unenriched reviews and arrays for enriched ones", async () => {
        const movie = SAMPLE_MOVIES.parasite;
        const unenriched = await addMovieReview({
            tmdbId: movie.tmdbId,
            title: movie.title,
            posterPath: movie.posterPath,
            dateWatched: "2026-09-04",
            ratingUser1: 4.0,
            ratingUser2: 4.0,
            textReview: "Registro sem metadados.",
            genres: movie.genres,
            recommendedById: USER_1.id
        });

        expect(toAppReview(unenriched).directors).toBeUndefined();
        expect(toMovieFromReview(unenriched).originCountries).toBeUndefined();

        const enrichedEmpty = await addMovieReview({
            tmdbId: SAMPLE_MOVIES.interstellar.tmdbId,
            title: SAMPLE_MOVIES.interstellar.title,
            posterPath: SAMPLE_MOVIES.interstellar.posterPath,
            dateWatched: "2026-09-05",
            ratingUser1: 4.5,
            ratingUser2: 4.5,
            textReview: "Registro enriquecido com arrays vazios.",
            genres: SAMPLE_MOVIES.interstellar.genres,
            recommendedById: USER_2.id,
            directors: [],
            cast: [],
            originCountries: [],
            originalLanguage: "en"
        });

        expect(toAppReview(enrichedEmpty).directors).toEqual([]);
        expect(toMovieFromReview(enrichedEmpty).originCountries).toEqual([]);
        expect(toMovieFromReview(enrichedEmpty).originalLanguage).toBe("en");
    });

    test("T1-R11-04: Country flags, Portuguese names, and language names resolve cleanly", () => {
        expect(getCountryFlag("BR")).toBe("🇧🇷");
        expect(getCountryFlag("kr")).toBe("🇰🇷");
        expect(getCountryFlag("JP")).toBe("🇯🇵");
        expect(getCountryFlag("invalid")).toBe("🌍");

        expect(getCountryName("US")).toBe("Estados Unidos");
        expect(getCountryName("KR")).toBe("Coreia do Sul");
        expect(getCountryName("GB")).toBe("Reino Unido");
        expect(getCountryInfo("JP")).toEqual({
            code: "JP",
            flag: "🇯🇵",
            name: "Japão"
        });

        expect(getLanguageName("pt")).toBe("Português");
        expect(getLanguageName("ko")).toBe("Coreano");
        expect(getLanguageName("ja")).toBe("Japonês");
        expect(getLanguageName("en")).toBe("Inglês");
    });

    test("T1-R11-05: Backup export, import and merge preserve technical metadata and stay backward-compatible", async () => {
        const movie1 = SAMPLE_MOVIES.parasite;
        const movie2 = SAMPLE_MOVIES.interstellar;

        await addMovieReview({
            tmdbId: movie1.tmdbId,
            title: movie1.title,
            posterPath: movie1.posterPath,
            dateWatched: "2026-09-10",
            ratingUser1: 5.0,
            ratingUser2: 5.0,
            textReview: "Backup completo com ficha técnica.",
            genres: movie1.genres,
            recommendedById: USER_1.id,
            directors: ["Bong Joon-ho"],
            cast: ["Song Kang-ho", "Park So-dam"],
            originCountries: ["KR"],
            originalLanguage: "ko"
        });

        const exported = await exportData();
        expect(exported.version).toBe(2);
        expect(exported.reviews[0].directors).toEqual(["Bong Joon-ho"]);
        expect(exported.reviews[0].originCountries).toEqual(["KR"]);
        expect(exported.reviews[0].originalLanguage).toBe("ko");

        // Testa importData (substituir tudo)
        await resetTestDb({ keepBaseUsers: true });
        await importData(exported);

        const afterImport = await getReviews();
        expect(afterImport).toHaveLength(1);
        expect(afterImport[0].directors).toEqual(["Bong Joon-ho"]);
        expect(afterImport[0].cast).toEqual(["Song Kang-ho", "Park So-dam"]);
        expect(afterImport[0].originCountries).toEqual(["KR"]);
        expect(afterImport[0].originalLanguage).toBe("ko");

        // Testa mergeData com um backup legado (sem campos novos) + um registro novo com metadados
        const mixedBackup = {
            ...exported,
            reviews: [
                {
                    id: "legacy-review-no-meta",
                    tmdbId: movie2.tmdbId,
                    title: movie2.title,
                    posterPath: movie2.posterPath,
                    dateWatched: "2026-09-11",
                    ratingUser1: 4.5,
                    ratingUser2: 4.0,
                    textReview: "Backup antigo sem metadados.",
                    genres: movie2.genres,
                    recommendedById: USER_2.id,
                    mediaType: "movie" as const
                }
            ]
        };

        const merged = await mergeData(mixedBackup);
        expect(merged.addedReviews).toBe(1);

        const afterMerge = await getReviews();
        expect(afterMerge).toHaveLength(2);
        const mergedLegacy = afterMerge.find((r) => r.id === "legacy-review-no-meta");
        expect(mergedLegacy).toBeDefined();
        expect(mergedLegacy?.directors).toBeUndefined();
        expect(mergedLegacy?.originalLanguage).toBeNull();
    });

    test("T1-R11-06: Flag SVG endpoint serves official cached SVGs and rejects invalid codes", async () => {
        const brRes = await getFlagSvg(new Request("http://localhost:3000/api/flags/br"), {
            params: { code: "br" }
        });
        expect(brRes.status).toBe(200);
        expect(brRes.headers.get("content-type")).toContain("image/svg+xml");
        expect(brRes.headers.get("cache-control")).toContain("immutable");
        const brBody = await brRes.text();
        expect(brBody.startsWith("<svg")).toBe(true);

        const invalidRes = await getFlagSvg(new Request("http://localhost:3000/api/flags/XX"), {
            params: { code: "XX" }
        });
        expect(invalidRes.status).toBe(404);

        const traversalRes = await getFlagSvg(
            new Request("http://localhost:3000/api/flags/.."),
            { params: { code: "../etc" } }
        );
        expect(traversalRes.status).toBe(404);
    });
});
