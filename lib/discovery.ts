import type {
    DbMovieReview,
    DbWatchlistItem,
    DiscoveryMediaFilter,
    DiscoveryPrediction,
    DiscoveryReason,
    DiscoverySeedSummary,
    DiscoverySuggestion,
    MediaType,
    Movie
} from "@/types";
import { getCountryName } from "@/lib/countries";
import { getMediaKey } from "@/lib/utils";

export interface AggregatedDiscoveryCandidate {
    key: string;
    tmdbId: string;
    mediaType: MediaType;
    movie: Movie;
    score: number;
    matchedSeeds: DiscoverySeedSummary[];
}

interface StatBucket {
    count: number;
    sum1: number;
    sum2: number;
    avg1: number;
    avg2: number;
    avgCouple: number;
}

export interface CountryStatBucket extends StatBucket {
    code: string;
    rank: number;
}

export interface CoupleTasteProfile {
    reviewCount: number;
    globalAvg1: number;
    globalAvg2: number;
    directors: Map<string, StatBucket & { displayName: string }>;
    cast: Map<string, StatBucket & { displayName: string }>;
    countries: Map<string, CountryStatBucket>;
    genres: Map<string, StatBucket & { displayName: string }>;
    topGenreUser1: { name: string; avg: number; count: number } | null;
    topGenreUser2: { name: string; avg: number; count: number } | null;
}

function normalizeMediaType(raw: MediaType | string | undefined): MediaType {
    return raw === "tv" ? "tv" : "movie";
}

function toSeedSummary(review: DbMovieReview): DiscoverySeedSummary {
    return {
        reviewId: review.id,
        tmdbId: review.tmdbId,
        mediaType: normalizeMediaType(review.mediaType),
        title: review.title,
        posterPath: review.posterPath,
        dateWatched: review.dateWatched,
        ratingUser1: review.ratingUser1,
        ratingUser2: review.ratingUser2,
        avgRating: Number(((review.ratingUser1 + review.ratingUser2) / 2).toFixed(2))
    };
}

function firstName(fullName: string): string {
    const trimmed = fullName.trim();
    return trimmed ? trimmed.split(/\s+/)[0] : fullName;
}

/**
 * Monta o conjunto de chaves `mediaType:tmdbId` que devem ser excluídas
 * da Descoberta (já assistidos, já na Lista de Interesse e dispensados).
 */
export function buildExcludedMediaKeys(
    reviews: Pick<DbMovieReview, "tmdbId" | "mediaType">[],
    watchlist: Pick<DbWatchlistItem, "tmdbId" | "mediaType">[],
    dismissedKeys: string[] = []
): Set<string> {
    const excluded = new Set<string>();
    for (const r of reviews) {
        excluded.add(getMediaKey(r.tmdbId, normalizeMediaType(r.mediaType)));
    }
    for (const w of watchlist) {
        excluded.add(getMediaKey(w.tmdbId, normalizeMediaType(w.mediaType)));
    }
    for (const raw of dismissedKeys) {
        const clean = raw.trim().toLowerCase();
        if (/^(movie|tv):\d{1,16}$/.test(clean)) {
            excluded.add(clean);
        }
    }
    return excluded;
}

/**
 * Seleciona os títulos favoritos do casal que servirão de sementes para as
 * recomendações. Quando `seedReviewId` é informado, retorna apenas aquela obra.
 */
export function selectDiscoverySeeds(
    reviews: DbMovieReview[],
    options: {
        mediaFilter?: DiscoveryMediaFilter;
        seedReviewId?: string | null;
        maxSeeds?: number;
        batch?: number;
    } = {}
): DiscoverySeedSummary[] {
    const mediaFilter = options.mediaFilter ?? "all";
    const maxSeeds = Math.max(1, Math.min(options.maxSeeds ?? 6, 12));
    const batch = Math.max(0, Math.floor(options.batch ?? 0));

    if (options.seedReviewId) {
        const target = reviews.find((r) => r.id === options.seedReviewId);
        return target ? [toSeedSummary(target)] : [];
    }

    // Deduplica por obra (mantendo a melhor sessão; empate -> mais recente)
    const bestByMedia = new Map<string, DbMovieReview>();
    for (const r of reviews) {
        if (r.status === "abandoned") continue;
        const mType = normalizeMediaType(r.mediaType);
        if (mediaFilter !== "all" && mType !== mediaFilter) continue;

        const key = getMediaKey(r.tmdbId, mType);
        const existing = bestByMedia.get(key);
        if (!existing) {
            bestByMedia.set(key, r);
            continue;
        }
        const currAvg = (r.ratingUser1 + r.ratingUser2) / 2;
        const prevAvg = (existing.ratingUser1 + existing.ratingUser2) / 2;
        if (
            currAvg > prevAvg ||
            (currAvg === prevAvg && r.dateWatched.localeCompare(existing.dateWatched) > 0)
        ) {
            bestByMedia.set(key, r);
        }
    }

    const candidates = Array.from(bestByMedia.values()).map(toSeedSummary);
    if (candidates.length === 0) return [];

    // Preferência por favoritos >= 4.0★; fallback para >= 3.5★ caso o histórico seja pequeno
    let eligible = candidates.filter((c) => c.avgRating >= 4.0);
    if (eligible.length === 0) {
        eligible = candidates.filter((c) => c.avgRating >= 3.5);
    }
    if (eligible.length === 0) return [];

    // Ordenação determinística priorizando sintonia alta (ambos >= 4★), nota média e recência
    const sortedDates = eligible.map((e) => e.dateWatched).sort();
    const oldestDate = sortedDates[0] ?? "";
    const newestDate = sortedDates[sortedDates.length - 1] ?? "";

    const scoreSeed = (seed: DiscoverySeedSummary): number => {
        const bothLovedBonus = seed.ratingUser1 >= 4 && seed.ratingUser2 >= 4 ? 2.0 : 0;
        const ratingScore = seed.avgRating * 1.5;
        let recencyBonus = 0;
        if (newestDate && oldestDate && newestDate !== oldestDate) {
            const rank = sortedDates.indexOf(seed.dateWatched);
            recencyBonus = (rank / Math.max(1, sortedDates.length - 1)) * 0.45;
        }
        return bothLovedBonus + ratingScore + recencyBonus;
    };

    const ranked = [...eligible].sort(
        (a, b) =>
            scoreSeed(b) - scoreSeed(a) ||
            b.avgRating - a.avgRating ||
            b.dateWatched.localeCompare(a.dateWatched) ||
            a.tmdbId.localeCompare(b.tmdbId)
    );

    if (batch === 0 || ranked.length <= maxSeeds) {
        return ranked.slice(0, maxSeeds);
    }

    // Rotaciona de forma determinística dentro do pool de top favoritos para variar lotes
    const pool = ranked.slice(0, Math.min(ranked.length, 15));
    const offset = (batch * 3) % pool.length;
    const rotated: DiscoverySeedSummary[] = [];
    for (let i = 0; i < Math.min(maxSeeds, pool.length); i++) {
        rotated.push(pool[(offset + i) % pool.length]);
    }
    return rotated;
}

/**
 * Agrega recomendações retornadas para múltiplas sementes, somando peso por nota,
 * posição e convergência (quando um título aparece em vários favoritos).
 */
export function aggregateDiscoveryCandidates(
    seedResults: Array<{ seed: DiscoverySeedSummary; recommendations: Movie[] }>,
    excludedKeys: Set<string>,
    mediaFilter: DiscoveryMediaFilter = "all"
): AggregatedDiscoveryCandidate[] {
    const byKey = new Map<
        string,
        {
            tmdbId: string;
            mediaType: MediaType;
            movie: Movie;
            score: number;
            seedMap: Map<string, DiscoverySeedSummary>;
        }
    >();

    for (const { seed, recommendations } of seedResults) {
        const bothLovedFactor = seed.ratingUser1 >= 4 && seed.ratingUser2 >= 4 ? 1.25 : 1.0;
        const seedWeight = (seed.avgRating / 5) * bothLovedFactor;

        recommendations.forEach((rec, index) => {
            const mediaType = normalizeMediaType(rec.mediaType || seed.mediaType);
            if (mediaFilter !== "all" && mediaType !== mediaFilter) return;

            const key = getMediaKey(rec.id, mediaType);
            if (excludedKeys.has(key)) return;
            if (key === getMediaKey(seed.tmdbId, seed.mediaType)) return;

            const positionDecay = 1 / (1 + index * 0.14);
            const contribution = seedWeight * positionDecay;

            const existing = byKey.get(key);
            if (!existing) {
                const qualityBonus =
                    (rec.poster_path ? 0.12 : 0) + (rec.overview?.trim() ? 0.08 : 0);
                const seedMap = new Map<string, DiscoverySeedSummary>();
                seedMap.set(getMediaKey(seed.tmdbId, seed.mediaType), seed);
                byKey.set(key, {
                    tmdbId: rec.id,
                    mediaType,
                    movie: { ...rec, mediaType },
                    score: contribution + qualityBonus,
                    seedMap
                });
            } else {
                const seedKey = getMediaKey(seed.tmdbId, seed.mediaType);
                if (!existing.seedMap.has(seedKey)) {
                    existing.seedMap.set(seedKey, seed);
                    // Bônus forte quando múltiplos favoritos convergem para a mesma obra
                    existing.score += contribution + 0.55;
                }
            }
        });
    }

    return Array.from(byKey.entries())
        .map(([key, item]) => {
            const matchedSeeds = Array.from(item.seedMap.values()).sort(
                (a, b) => b.avgRating - a.avgRating || b.dateWatched.localeCompare(a.dateWatched)
            );
            return {
                key,
                tmdbId: item.tmdbId,
                mediaType: item.mediaType,
                movie: item.movie,
                score: Number(item.score.toFixed(4)),
                matchedSeeds
            };
        })
        .sort(
            (a, b) =>
                b.score - a.score ||
                b.matchedSeeds.length - a.matchedSeeds.length ||
                a.tmdbId.localeCompare(b.tmdbId)
        );
}

function finalizeBucket(raw: { count: number; sum1: number; sum2: number }): StatBucket {
    const avg1 = raw.count > 0 ? raw.sum1 / raw.count : 0;
    const avg2 = raw.count > 0 ? raw.sum2 / raw.count : 0;
    return {
        count: raw.count,
        sum1: raw.sum1,
        sum2: raw.sum2,
        avg1,
        avg2,
        avgCouple: (avg1 + avg2) / 2
    };
}

/**
 * Constrói o perfil de gosto do casal em passada única sobre o histórico
 * (diretores, elenco, países, gêneros e médias individuais).
 */
export function buildTasteProfile(reviews: DbMovieReview[]): CoupleTasteProfile {
    const active = reviews.filter((r) => r.status !== "abandoned");
    const reviewCount = active.length;

    let total1 = 0;
    let total2 = 0;

    // Deduplica por obra para contar diretores/elenco/países sem inflar com re-watches
    const uniqueByMedia = new Map<string, DbMovieReview>();
    for (const r of active) {
        total1 += r.ratingUser1;
        total2 += r.ratingUser2;
        const key = getMediaKey(r.tmdbId, normalizeMediaType(r.mediaType));
        const existing = uniqueByMedia.get(key);
        if (!existing) {
            uniqueByMedia.set(key, r);
        } else {
            const currAvg = (r.ratingUser1 + r.ratingUser2) / 2;
            const prevAvg = (existing.ratingUser1 + existing.ratingUser2) / 2;
            if (currAvg > prevAvg) uniqueByMedia.set(key, r);
        }
    }

    const dirAcc = new Map<string, { displayName: string; count: number; sum1: number; sum2: number }>();
    const castAcc = new Map<string, { displayName: string; count: number; sum1: number; sum2: number }>();
    const countryAcc = new Map<string, { count: number; sum1: number; sum2: number }>();
    const genreAcc = new Map<string, { displayName: string; count: number; sum1: number; sum2: number }>();

    for (const r of uniqueByMedia.values()) {
        for (const dir of r.directors ?? []) {
            const key = dir.trim().toLowerCase();
            if (!key) continue;
            const curr = dirAcc.get(key) ?? { displayName: dir.trim(), count: 0, sum1: 0, sum2: 0 };
            curr.count++;
            curr.sum1 += r.ratingUser1;
            curr.sum2 += r.ratingUser2;
            dirAcc.set(key, curr);
        }

        for (const actor of r.cast ?? []) {
            const key = actor.trim().toLowerCase();
            if (!key) continue;
            const curr = castAcc.get(key) ?? { displayName: actor.trim(), count: 0, sum1: 0, sum2: 0 };
            curr.count++;
            curr.sum1 += r.ratingUser1;
            curr.sum2 += r.ratingUser2;
            castAcc.set(key, curr);
        }

        for (const rawCode of r.originCountries ?? []) {
            const code = rawCode.trim().toUpperCase();
            if (!/^[A-Z]{2}$/.test(code)) continue;
            const curr = countryAcc.get(code) ?? { count: 0, sum1: 0, sum2: 0 };
            curr.count++;
            curr.sum1 += r.ratingUser1;
            curr.sum2 += r.ratingUser2;
            countryAcc.set(code, curr);
        }

        for (const genre of r.genres ?? []) {
            const key = genre.trim().toLowerCase();
            if (!key) continue;
            const curr = genreAcc.get(key) ?? { displayName: genre.trim(), count: 0, sum1: 0, sum2: 0 };
            curr.count++;
            curr.sum1 += r.ratingUser1;
            curr.sum2 += r.ratingUser2;
            genreAcc.set(key, curr);
        }
    }

    const directors = new Map<string, StatBucket & { displayName: string }>();
    for (const [k, v] of dirAcc.entries()) {
        directors.set(k, { displayName: v.displayName, ...finalizeBucket(v) });
    }

    const cast = new Map<string, StatBucket & { displayName: string }>();
    for (const [k, v] of castAcc.entries()) {
        cast.set(k, { displayName: v.displayName, ...finalizeBucket(v) });
    }

    const sortedCountries = Array.from(countryAcc.entries())
        .map(([code, v]) => ({ code, ...finalizeBucket(v) }))
        .sort((a, b) => b.count - a.count || b.avgCouple - a.avgCouple || a.code.localeCompare(b.code));

    const countries = new Map<string, CountryStatBucket>();
    sortedCountries.forEach((c, idx) => {
        countries.set(c.code, { ...c, rank: idx + 1 });
    });

    const genres = new Map<string, StatBucket & { displayName: string }>();
    for (const [k, v] of genreAcc.entries()) {
        genres.set(k, { displayName: v.displayName, ...finalizeBucket(v) });
    }

    const eligibleGenres = Array.from(genres.values()).filter((g) => g.count >= 2);
    const pickTopGenre = (which: "avg1" | "avg2") => {
        if (eligibleGenres.length === 0) return null;
        const best = [...eligibleGenres].sort(
            (a, b) => b[which] - a[which] || b.count - a.count
        )[0];
        return { name: best.displayName, avg: best[which], count: best.count };
    };

    return {
        reviewCount,
        globalAvg1: reviewCount > 0 ? total1 / reviewCount : 3.8,
        globalAvg2: reviewCount > 0 ? total2 / reviewCount : 3.8,
        directors,
        cast,
        countries,
        genres,
        topGenreUser1: pickTopGenre("avg1"),
        topGenreUser2: pickTopGenre("avg2")
    };
}

function clampRating(value: number): number {
    return Number(Math.min(5, Math.max(1, value)).toFixed(1));
}

/**
 * Cruza uma obra candidata enriquecida com o perfil do casal, gerando:
 * - Motivos humanos ("Por que essa recomendação")
 * - Previsão estimada de nota para cada pessoa
 */
export function buildDiscoverySuggestion(
    candidate: AggregatedDiscoveryCandidate,
    enrichedMovie: Movie,
    profile: CoupleTasteProfile,
    user1Name: string,
    user2Name: string
): DiscoverySuggestion {
    const u1 = firstName(user1Name || "Pessoa 1");
    const u2 = firstName(user2Name || "Pessoa 2");
    const movie: Movie = {
        ...candidate.movie,
        ...enrichedMovie,
        mediaType: candidate.mediaType
    };

    const reasons: DiscoveryReason[] = [];
    const seeds = candidate.matchedSeeds;

    // 1. O que gerou a recomendação (semente ou convergência de sementes)
    if (seeds.length >= 2) {
        const shown = seeds.slice(0, 3);
        const namesList =
            shown.length === 2
                ? `${shown[0].title} e ${shown[1].title}`
                : `${shown[0].title}, ${shown[1].title} e ${shown[2].title}`;
        reasons.push({
            kind: "multi_seed",
            title: `Conectado a ${seeds.length} favoritos de vocês`,
            detail: `Apareceu nas recomendações de ${namesList}`,
            seeds: shown
        });
    } else if (seeds.length === 1) {
        const seed = seeds[0];
        const verb = seed.avgRating >= 4.5 ? "vocês amaram" : "vocês curtiram";
        reasons.push({
            kind: "seed_loved",
            title: `Porque ${verb} ${seed.title}`,
            detail: `${u1} ${seed.ratingUser1.toFixed(1)}★ · ${u2} ${seed.ratingUser2.toFixed(1)}★`,
            seeds: [seed]
        });
    }

    // 2. Diretor / Criador em comum (dados da Fase A)
    let matchedDirector: (StatBucket & { displayName: string }) | null = null;
    for (const dir of movie.directors ?? []) {
        const found = profile.directors.get(dir.trim().toLowerCase());
        if (found && (!matchedDirector || found.avgCouple > matchedDirector.avgCouple)) {
            matchedDirector = found;
        }
    }
    if (matchedDirector) {
        const rolePrefix = candidate.mediaType === "tv" ? "Criado por" : "Do diretor";
        reasons.push({
            kind: "director",
            title: `${rolePrefix} ${matchedDirector.displayName}`,
            detail:
                matchedDirector.count === 1
                    ? `Vocês já assistiram 1 obra dessa direção (média ${matchedDirector.avgCouple.toFixed(1)}★)`
                    : `Vocês já assistiram ${matchedDirector.count} obras dessa direção (média ${matchedDirector.avgCouple.toFixed(1)}★)`
        });
    }

    // 3. Elenco em comum (dados da Fase A)
    let matchedActor: (StatBucket & { displayName: string }) | null = null;
    for (const actor of movie.cast ?? []) {
        const found = profile.cast.get(actor.trim().toLowerCase());
        if (!found) continue;
        if (found.count >= 2 || found.avgCouple >= 4.5) {
            if (!matchedActor || found.count > matchedActor.count || found.avgCouple > matchedActor.avgCouple) {
                matchedActor = found;
            }
        }
    }
    if (matchedActor && reasons.length < 4) {
        reasons.push({
            kind: "cast",
            title: `Com ${matchedActor.displayName}`,
            detail:
                matchedActor.count === 1
                    ? `Esteve em um dos favoritos de vocês (${matchedActor.avgCouple.toFixed(1)}★)`
                    : `Presente em ${matchedActor.count} obras do histórico de vocês (média ${matchedActor.avgCouple.toFixed(1)}★)`
        });
    }

    // 4. País de origem em comum (prioriza países com identidade forte ou top 5 no histórico)
    let matchedCountry: CountryStatBucket | null = null;
    const countryCodes = movie.originCountries ?? [];
    for (const rawCode of countryCodes) {
        const code = rawCode.trim().toUpperCase();
        const found = profile.countries.get(code);
        if (!found) continue;
        // Prefere destacar país não-US quando houver co-produção, mantendo US se for o único
        if (
            !matchedCountry ||
            (matchedCountry.code === "US" && code !== "US" && found.count >= 2) ||
            (code !== "US" && found.avgCouple > matchedCountry.avgCouple)
        ) {
            matchedCountry = found;
        }
    }
    if (matchedCountry && matchedCountry.count >= 2 && reasons.length < 4) {
        const countryName = getCountryName(matchedCountry.code);
        const rankLabel =
            matchedCountry.rank === 1
                ? "O país que vocês mais assistem"
                : `O ${matchedCountry.rank}º país que vocês mais assistem`;
        reasons.push({
            kind: "country",
            countryCode: matchedCountry.code,
            title: countryName,
            detail: `${rankLabel} (${matchedCountry.count} obras · média ${matchedCountry.avgCouple.toFixed(1)}★)`
        });
    }

    // 5. Gênero favorito individual ou do casal
    const matchedGenres: Array<StatBucket & { displayName: string }> = [];
    for (const g of movie.genres ?? []) {
        const found = profile.genres.get(g.trim().toLowerCase());
        if (found) matchedGenres.push(found);
    }

    if (matchedGenres.length > 0 && reasons.length < 4) {
        const bestGenre = [...matchedGenres].sort(
            (a, b) => b.avgCouple - a.avgCouple || b.count - a.count
        )[0];

        const isTopU1 =
            profile.topGenreUser1 &&
            matchedGenres.some(
                (g) => g.displayName.toLowerCase() === profile.topGenreUser1!.name.toLowerCase()
            );
        const isTopU2 =
            profile.topGenreUser2 &&
            matchedGenres.some(
                (g) => g.displayName.toLowerCase() === profile.topGenreUser2!.name.toLowerCase()
            );

        if (isTopU1 && isTopU2 && profile.topGenreUser1) {
            reasons.push({
                kind: "genre",
                title: `${profile.topGenreUser1.name} é o gênero favorito dos dois`,
                detail: `${u1} ${profile.topGenreUser1.avg.toFixed(1)}★ · ${u2} ${profile.topGenreUser2!.avg.toFixed(1)}★`
            });
        } else if (isTopU1 && profile.topGenreUser1) {
            reasons.push({
                kind: "genre",
                title: `${profile.topGenreUser1.name} é o gênero mais bem avaliado de ${u1}`,
                detail: `Média de ${profile.topGenreUser1.avg.toFixed(1)}★ em ${profile.topGenreUser1.count} obras`
            });
        } else if (isTopU2 && profile.topGenreUser2) {
            reasons.push({
                kind: "genre",
                title: `${profile.topGenreUser2.name} é o gênero mais bem avaliado de ${u2}`,
                detail: `Média de ${profile.topGenreUser2.avg.toFixed(1)}★ em ${profile.topGenreUser2.count} obras`
            });
        } else if (bestGenre.count >= 2 && bestGenre.avgCouple >= 3.8) {
            reasons.push({
                kind: "genre",
                title: `Gênero que costuma agradar: ${bestGenre.displayName}`,
                detail: `Média ${bestGenre.avgCouple.toFixed(1)}★ do casal em ${bestGenre.count} obras`
            });
        }
    }

    // Cálculo de previsão de nota por pessoa (estimativa ponderada com regularização)
    let prediction: DiscoveryPrediction | null = null;
    if (profile.reviewCount >= 3) {
        let weightSum = 0;
        let est1 = 0;
        let est2 = 0;
        let signalsUsed = 0;

        // Sinal 1: sementes que geraram a recomendação
        if (seeds.length > 0) {
            const s1 = seeds.reduce((acc, s) => acc + s.ratingUser1, 0) / seeds.length;
            const s2 = seeds.reduce((acc, s) => acc + s.ratingUser2, 0) / seeds.length;
            est1 += s1 * 0.35;
            est2 += s2 * 0.35;
            weightSum += 0.35;
            signalsUsed++;
        }

        // Sinal 2: gêneros em comum
        if (matchedGenres.length > 0) {
            const g1 =
                matchedGenres.reduce((acc, g) => acc + g.avg1, 0) / matchedGenres.length;
            const g2 =
                matchedGenres.reduce((acc, g) => acc + g.avg2, 0) / matchedGenres.length;
            est1 += g1 * 0.3;
            est2 += g2 * 0.3;
            weightSum += 0.3;
            signalsUsed++;
        }

        // Sinal 3: diretor em comum
        if (matchedDirector) {
            est1 += matchedDirector.avg1 * 0.25;
            est2 += matchedDirector.avg2 * 0.25;
            weightSum += 0.25;
            signalsUsed++;
        }

        // Sinal 4: país em comum
        if (matchedCountry && matchedCountry.count >= 2) {
            est1 += matchedCountry.avg1 * 0.15;
            est2 += matchedCountry.avg2 * 0.15;
            weightSum += 0.15;
            signalsUsed++;
        }

        if (weightSum > 0 && signalsUsed > 0) {
            // Regularização suave (20%) em direção à média global para evitar previsões extremas
            const priorWeight = 0.22;
            const pred1 =
                (est1 + profile.globalAvg1 * priorWeight) / (weightSum + priorWeight);
            const pred2 =
                (est2 + profile.globalAvg2 * priorWeight) / (weightSum + priorWeight);

            prediction = {
                user1: clampRating(pred1),
                user2: clampRating(pred2),
                signalsUsed
            };
        }
    }

    // Bônus leve no score final caso haja diretor/elenco em comum
    const affinityBoost = (matchedDirector ? 0.45 : 0) + (matchedActor ? 0.25 : 0);

    return {
        movie,
        mediaType: candidate.mediaType,
        score: Number((candidate.score + affinityBoost).toFixed(4)),
        matchedSeeds: seeds,
        reasons: reasons.slice(0, 4),
        prediction
    };
}
