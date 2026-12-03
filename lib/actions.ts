"use server";

import { prisma } from "./db";
import { revalidatePath } from "next/cache";
import { getTodayDateString } from "./utils";
import { getMovieDetails, getTvDetails, getWatchProvidersBr } from "./tmdb";
import type {
    MediaType,
    DbUser,
    DbMovieReview,
    DbWatchlistItem,
    DbSeriesCheckin,
    DbSeriesProgress,
    DbSeriesProgressWithCheckins,
    DbCollectionItem,
    DbCollectionWithItems,
    AddSeriesProgressInput,
    AddSeriesCheckinInput,
    AbandonSeriesInput,
    CompleteSeriesInput,
    MovieReviewInput,
    WatchProvider,
    CollectionColor,
    CollectionIcon,
    CollectionItemInput,
    CreateCollectionInput,
    UpdateCollectionInput
} from "@/types";

export type {
    MediaType,
    DbUser,
    DbMovieReview,
    DbWatchlistItem,
    DbSeriesCheckin,
    DbSeriesProgress,
    DbSeriesProgressWithCheckins,
    AddSeriesProgressInput,
    AddSeriesCheckinInput,
    AbandonSeriesInput,
    CompleteSeriesInput,
    MovieReviewInput
};

/* ------------------------------------------------------------------ */
/* Validações                                                          */
/* ------------------------------------------------------------------ */

const RATING_MIN = 0.5;
const RATING_MAX = 5;
const TEXT_REVIEW_MAX = 280;
const NAME_MAX = 100;
const TITLE_MAX = 500;
const URL_MAX = 2048;
const GENRE_MAX = 20;
const GENRE_LENGTH_MAX = 100;
const MAX_REVIEWS = 10_000;
const MAX_WATCHLIST = 1_000;
const MAX_IMPORT_BYTES = 10 * 1024 * 1024; // 10 MB

function assert(condition: unknown, message: string): asserts condition {
    if (!condition) throw new Error(message);
}

function isNonEmptyString(value: unknown): value is string {
    return typeof value === "string" && value.trim().length > 0;
}

/** Aceita apenas datas no formato YYYY-MM-DD que representem uma data real */
function isValidDateString(value: unknown): value is string {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return (
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day
    );
}

function isValidHttpUrl(value: string): boolean {
    try {
        const url = new URL(value);
        return url.protocol === "http:" || url.protocol === "https:";
    } catch {
        return false;
    }
}

function validateGenres(genres: unknown): string[] {
    assert(Array.isArray(genres), "Gêneros inválidos.");
    assert(genres.length <= GENRE_MAX, `Máximo de ${GENRE_MAX} gêneros.`);
    return genres.map((genre) => {
        assert(isNonEmptyString(genre), "Gênero inválido.");
        assert(genre.length <= GENRE_LENGTH_MAX, `Gênero excede ${GENRE_LENGTH_MAX} caracteres.`);
        return genre.trim();
    });
}

function sanitizeStringList(list: unknown, maxItems: number, maxLength: number): string[] {
    if (!Array.isArray(list)) return [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of list) {
        if (typeof item !== "string") continue;
        const cleaned = item.trim().slice(0, maxLength);
        if (!cleaned) continue;
        const key = cleaned.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        result.push(cleaned);
        if (result.length >= maxItems) break;
    }
    return result;
}

function sanitizeCountryCodes(codes: unknown): string[] {
    if (!Array.isArray(codes)) return [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const code of codes) {
        if (typeof code !== "string") continue;
        const upper = code.trim().toUpperCase();
        if (!/^[A-Z]{2}$/.test(upper)) continue;
        if (seen.has(upper)) continue;
        seen.add(upper);
        result.push(upper);
        if (result.length >= 10) break;
    }
    return result;
}

function sanitizeLanguageCode(code: unknown): string | null {
    if (typeof code !== "string") return null;
    const cleaned = code.trim().toLowerCase().slice(0, 16);
    return cleaned || null;
}

/**
 * Valida e normaliza a avaliação textual (unificada ou dividida por pessoa).
 * - Quando dividida, basta ao menos 1 dos dois campos individuais estar preenchido (até 280 chars cada).
 * - Mantém `textReview` preenchido como resumo compatível com legado/exportação.
 */
function resolveReviewTexts(input: {
    textReview?: string | null;
    textReviewUser1?: string | null;
    textReviewUser2?: string | null;
}): { textReview: string; textReviewUser1: string | null; textReviewUser2: string | null } {
    const u1 = typeof input.textReviewUser1 === "string" ? input.textReviewUser1.trim() : "";
    const u2 = typeof input.textReviewUser2 === "string" ? input.textReviewUser2.trim() : "";
    const shared = typeof input.textReview === "string" ? input.textReview.trim() : "";

    if (u1) {
        assert(
            u1.length <= TEXT_REVIEW_MAX,
            `A avaliação individual deve ter no máximo ${TEXT_REVIEW_MAX} caracteres.`
        );
    }
    if (u2) {
        assert(
            u2.length <= TEXT_REVIEW_MAX,
            `A avaliação individual deve ter no máximo ${TEXT_REVIEW_MAX} caracteres.`
        );
    }

    if (u1 || u2) {
        const fallbackSummary =
            shared && shared.length <= TEXT_REVIEW_MAX
                ? shared
                : (u1 && u2 ? `${u1} / ${u2}` : u1 || u2).slice(0, TEXT_REVIEW_MAX);
        return {
            textReview: fallbackSummary,
            textReviewUser1: u1 || null,
            textReviewUser2: u2 || null
        };
    }

    assert(isNonEmptyString(shared), "Escreva uma avaliação curta.");
    assert(
        shared.length <= TEXT_REVIEW_MAX,
        `A avaliação deve ter no máximo ${TEXT_REVIEW_MAX} caracteres.`
    );

    return {
        textReview: shared,
        textReviewUser1: null,
        textReviewUser2: null
    };
}

/**
 * Valida os dados de um registro de review.
 * Notas entre 0,5 e 5; data válida (YYYY-MM-DD); texto unificado ou individual de 1 a 280 caracteres.
 */
function validateReviewInput(input: MovieReviewInput): void {
    assert(isNonEmptyString(input.tmdbId), "ID da obra inválido.");
    assert(input.tmdbId.length <= 32, "ID da obra excede o limite de caracteres.");
    assert(isNonEmptyString(input.title), "Título da obra inválido.");
    assert(input.title.length <= TITLE_MAX, `Título excede ${TITLE_MAX} caracteres.`);
    assert(
        typeof input.posterPath === "string" && input.posterPath.length <= URL_MAX,
        `Caminho do pôster excede ${URL_MAX} caracteres.`
    );
    assert(isValidDateString(input.dateWatched), "Data assistida inválida (use AAAA-MM-DD).");

    for (const rating of [input.ratingUser1, input.ratingUser2]) {
        assert(
            typeof rating === "number" && Number.isFinite(rating),
            "Nota inválida."
        );
        assert(
            rating >= RATING_MIN && rating <= RATING_MAX,
            `As notas devem estar entre ${RATING_MIN} e ${RATING_MAX}.`
        );
    }

    resolveReviewTexts(input);

    validateGenres(input.genres);

    if (input.platform !== undefined && input.platform !== null) {
        assert(typeof input.platform === "string", "Plataforma inválida.");
        assert(input.platform.length <= 100, "Nome da plataforma/local excede 100 caracteres.");
    }

    if (Array.isArray(input.watchedDates)) {
        for (const d of input.watchedDates) {
            assert(isValidDateString(d), `Data assistida inválida no período: "${String(d)}".`);
        }
    }

    if (input.status !== undefined && input.status !== null) {
        assert(
            input.status === "completed" || input.status === "abandoned",
            "Status da obra inválido."
        );
    }

    assert(isNonEmptyString(input.recommendedById), "Indicador inválido.");
}

/** Garante que o indicador informado existe entre os usuários cadastrados */
async function assertRecommenderExists(recommendedById: string): Promise<void> {
    const user = await prisma.user.findUnique({ where: { id: recommendedById } });
    assert(user, "O usuário indicador não foi encontrado.");
}

function serializeReview(review: {
    id: string;
    tmdbId: string;
    title: string;
    posterPath: string;
    dateWatched: string;
    ratingUser1: number;
    ratingUser2: number;
    textReview: string;
    textReviewUser1?: string | null;
    textReviewUser2?: string | null;
    genres: string;
    recommendedById: string;
    platform?: string | null;
    runtime?: number | null;
    releaseDate?: string | null;
    overview?: string | null;
    directors?: string | null;
    cast?: string | null;
    originCountries?: string | null;
    originalLanguage?: string | null;
    mediaType?: string | null;
    seasonNumber?: number | null;
    seasonName?: string | null;
    totalEpisodes?: number | null;
    episodesWatched?: number | null;
    runtimePerEpisode?: number | null;
    watchedDates?: string | null;
    status?: string | null;
    abandonedReason?: string | null;
    seriesProgressId?: string | null;
}): DbMovieReview {
    return {
        ...review,
        genres: JSON.parse(review.genres || "[]") as string[],
        platform: review.platform ?? null,
        runtime: review.runtime ?? null,
        releaseDate: review.releaseDate ?? null,
        overview: review.overview ?? null,
        directors:
            review.directors != null ? parseJsonArray<string>(review.directors) : undefined,
        cast: review.cast != null ? parseJsonArray<string>(review.cast) : undefined,
        originCountries:
            review.originCountries != null
                ? parseJsonArray<string>(review.originCountries)
                : undefined,
        originalLanguage: review.originalLanguage ?? null,
        mediaType: (review.mediaType as MediaType) || "movie",
        seasonNumber: review.seasonNumber ?? null,
        seasonName: review.seasonName ?? null,
        totalEpisodes: review.totalEpisodes ?? null,
        episodesWatched: review.episodesWatched ?? null,
        runtimePerEpisode: review.runtimePerEpisode ?? null,
        watchedDates: review.watchedDates ?? null,
        status: review.status ?? "completed",
        abandonedReason: review.abandonedReason ?? null,
        seriesProgressId: review.seriesProgressId ?? null
    };
}

/* ------------------------------------------------------------------ */
/* Usuários                                                           */
/* ------------------------------------------------------------------ */

/** Busca todos os usuários */
export async function getUsers(): Promise<DbUser[]> {
    const users = await prisma.user.findMany({
        orderBy: { name: "asc" }
    });
    return users.map((u) => ({
        id: u.id,
        name: u.name,
        avatarUrl: u.avatarUrl
    }));
}

const DEFAULT_AVATAR = "https://ui-avatars.com/api/?name=User&background=4338ca&color=fff&size=150&bold=true";

/** Valida nome e URL de avatar de um usuário */
function validateUserFields(name: unknown, avatarUrl?: unknown): { name: string; avatarUrl: string } {
    assert(isNonEmptyString(name), "Nome do usuário é obrigatório.");
    const trimmedName = name.trim();
    assert(trimmedName.length <= NAME_MAX, `Nome excede ${NAME_MAX} caracteres.`);

    let resolvedAvatar = DEFAULT_AVATAR;
    if (avatarUrl !== undefined && avatarUrl !== null && String(avatarUrl).trim() !== "") {
        assert(typeof avatarUrl === "string", "URL de avatar inválida.");
        const trimmedUrl = avatarUrl.trim();
        assert(
            trimmedUrl.length <= URL_MAX && isValidHttpUrl(trimmedUrl),
            "URL de avatar inválida (use http:// ou https://)."
        );
        resolvedAvatar = trimmedUrl;
    }

    return { name: trimmedName, avatarUrl: resolvedAvatar };
}

/** Cria os dois perfis iniciais (onboarding) */
export async function setupUsers(input: {
    user1Name: string;
    user1Avatar?: string;
    user2Name: string;
    user2Avatar?: string;
}): Promise<DbUser[]> {
    const count = await prisma.user.count();
    if (count > 0) {
        throw new Error("Setup não permitido: usuários já existem.");
    }

    const u1 = validateUserFields(input.user1Name, input.user1Avatar);
    const u2 = validateUserFields(input.user2Name, input.user2Avatar);

    const users = await prisma.$transaction([
        prisma.user.create({
            data: {
                name: u1.name,
                avatarUrl: u1.avatarUrl
            }
        }),
        prisma.user.create({
            data: {
                name: u2.name,
                avatarUrl: u2.avatarUrl
            }
        })
    ]);

    revalidatePath("/");
    revalidatePath("/perfis");
    revalidatePath("/perfis/[id]");

    return users.map((u) => ({
        id: u.id,
        name: u.name,
        avatarUrl: u.avatarUrl
    }));
}

/** Atualiza nome/foto de um usuário */
export async function updateUser(input: {
    id: string;
    name: string;
    avatarUrl?: string;
}): Promise<DbUser> {
    assert(isNonEmptyString(input.id), "ID de usuário inválido.");
    const validated = validateUserFields(input.name, input.avatarUrl);

    const user = await prisma.user.update({
        where: { id: input.id },
        data: {
            name: validated.name,
            avatarUrl: validated.avatarUrl
        }
    });

    revalidatePath("/");
    revalidatePath("/perfis");
    revalidatePath(`/perfis/${input.id}`);

    return {
        id: user.id,
        name: user.name,
        avatarUrl: user.avatarUrl
    };
}

/* ------------------------------------------------------------------ */
/* Lista de Interesse (Watchlist)                                     */
/* ------------------------------------------------------------------ */

function parseJsonArray<T>(raw: string | null | undefined): T[] {
    if (!raw) return [];
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
        return [];
    }
}

function sanitizeWatchProviders(providers: unknown): WatchProvider[] {
    if (!Array.isArray(providers)) return [];
    const seen = new Set<number>();
    const clean: WatchProvider[] = [];
    for (const p of providers) {
        if (
            p &&
            typeof p === "object" &&
            typeof (p as WatchProvider).id === "number" &&
            typeof (p as WatchProvider).name === "string" &&
            typeof (p as WatchProvider).logoPath === "string"
        ) {
            const item = p as WatchProvider;
            if (seen.has(item.id)) continue;
            seen.add(item.id);
            clean.push({
                id: item.id,
                name: item.name.slice(0, 80),
                logoPath: item.logoPath.slice(0, 300)
            });
            if (clean.length >= 20) break;
        }
    }
    return clean;
}

function serializeWatchlistItem(item: {
    id: string;
    tmdbId: string;
    title: string;
    posterPath: string;
    genres: string;
    runtime: number | null;
    releaseDate: string | null;
    overview: string | null;
    addedById: string;
    mediaType: string;
    numberOfSeasons: number | null;
    numberOfEpisodes: number | null;
    votedByIds?: string | null;
    watchProviders?: string | null;
    providersUpdatedAt?: Date | null;
}): DbWatchlistItem {
    return {
        id: item.id,
        tmdbId: item.tmdbId,
        title: item.title,
        posterPath: item.posterPath,
        genres: parseJsonArray<string>(item.genres),
        runtime: item.runtime,
        releaseDate: item.releaseDate,
        overview: item.overview,
        addedById: item.addedById,
        mediaType: (item.mediaType as MediaType) || "movie",
        numberOfSeasons: item.numberOfSeasons,
        numberOfEpisodes: item.numberOfEpisodes,
        votedByIds: parseJsonArray<string>(item.votedByIds),
        watchProviders: sanitizeWatchProviders(parseJsonArray<WatchProvider>(item.watchProviders)),
        providersUpdatedAt: item.providersUpdatedAt ? item.providersUpdatedAt.toISOString() : null
    };
}

/** Busca todos os itens da watchlist */
export async function getWatchlist(): Promise<DbWatchlistItem[]> {
    const items = await prisma.watchlistItem.findMany({
        orderBy: { createdAt: "desc" }
    });

    return items.map(serializeWatchlistItem);
}

/** Adiciona um item (filme ou série) à watchlist */
export async function addToWatchlist(input: {
    tmdbId: string;
    title: string;
    posterPath?: string;
    genres?: string[];
    runtime?: number;
    releaseDate?: string;
    overview?: string;
    addedById?: string;
    mediaType?: "movie" | "tv";
    numberOfSeasons?: number;
    numberOfEpisodes?: number;
    votedByIds?: string[];
    watchProviders?: WatchProvider[];
}): Promise<DbWatchlistItem> {
    let targetUserId = input.addedById?.trim();
    if (targetUserId) {
        const userExists = await prisma.user.findUnique({ where: { id: targetUserId }, select: { id: true } });
        if (!userExists) targetUserId = undefined;
    }

    if (!targetUserId) {
        const firstUser = await prisma.user.findFirst({ select: { id: true } });
        if (!firstUser) {
            throw new Error("Nenhum usuário cadastrado.");
        }
        targetUserId = firstUser.id;
    }

    assert(isNonEmptyString(input.tmdbId), "ID da obra inválido.");
    assert(input.tmdbId.length <= 32, "ID da obra excede o limite de caracteres.");
    assert(isNonEmptyString(input.title), "Título da obra inválido.");
    assert(input.title.trim().length <= TITLE_MAX, `Título excede ${TITLE_MAX} caracteres.`);

    const resolvedMediaType: MediaType = input.mediaType === "tv" ? "tv" : "movie";
    const safePosterPath = typeof input.posterPath === "string" ? input.posterPath : "";
    assert(safePosterPath.length <= URL_MAX, `Caminho do pôster excede ${URL_MAX} caracteres.`);

    const watchlistCount = await prisma.watchlistItem.count();
    assert(watchlistCount < MAX_WATCHLIST, `Limite máximo de ${MAX_WATCHLIST} títulos na lista de interesse atingido.`);

    const existing = await prisma.watchlistItem.findUnique({
        where: {
            tmdbId_mediaType: {
                tmdbId: input.tmdbId,
                mediaType: resolvedMediaType
            }
        },
        select: { id: true }
    });
    assert(!existing, "Esta obra já está na lista de interesse.");

    const safeGenres = Array.isArray(input.genres) ? validateGenres(input.genres) : [];
    const safeVotes = Array.isArray(input.votedByIds)
        ? Array.from(new Set(input.votedByIds.filter((v) => typeof v === "string" && v.trim().length > 0)))
        : [];
    const hasProviders = Array.isArray(input.watchProviders);
    const safeProviders = hasProviders ? sanitizeWatchProviders(input.watchProviders) : null;

    const item = await prisma.watchlistItem.create({
        data: {
            tmdbId: input.tmdbId,
            title: input.title.trim(),
            posterPath: safePosterPath,
            genres: JSON.stringify(safeGenres),
            runtime: input.runtime && input.runtime > 0 ? input.runtime : null,
            releaseDate: input.releaseDate || null,
            overview: input.overview || null,
            addedById: targetUserId,
            mediaType: resolvedMediaType,
            numberOfSeasons: input.numberOfSeasons ?? null,
            numberOfEpisodes: input.numberOfEpisodes ?? null,
            votedByIds: JSON.stringify(safeVotes),
            watchProviders: safeProviders ? JSON.stringify(safeProviders) : null,
            providersUpdatedAt: safeProviders ? new Date() : null
        }
    });

    revalidatePath("/lista-de-interesse");
    revalidatePath("/");

    return serializeWatchlistItem(item);
}

/** Alterna o voto "Quero ver!" de um usuário em um item da Watchlist (Match do Casal) */
export async function toggleWatchlistVote(
    tmdbId: string,
    mediaType: MediaType,
    userId: string
): Promise<DbWatchlistItem> {
    assert(isNonEmptyString(tmdbId), "ID da obra inválido.");
    assert(isNonEmptyString(userId), "ID do usuário inválido.");

    const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    assert(user, "Usuário não encontrado.");

    const resolvedMediaType: MediaType = mediaType === "tv" ? "tv" : "movie";
    const existing = await prisma.watchlistItem.findUnique({
        where: {
            tmdbId_mediaType: {
                tmdbId,
                mediaType: resolvedMediaType
            }
        }
    });
    assert(existing, "Item não encontrado na lista de interesse.");

    const currentVotes = parseJsonArray<string>(existing.votedByIds);
    const nextVotes = currentVotes.includes(userId)
        ? currentVotes.filter((id) => id !== userId)
        : [...currentVotes, userId];

    const updated = await prisma.watchlistItem.update({
        where: { id: existing.id },
        data: { votedByIds: JSON.stringify(nextVotes) }
    });

    revalidatePath("/lista-de-interesse");
    return serializeWatchlistItem(updated);
}

/** Atualiza os streamings BR (flatrate) cacheados de um item específico da Watchlist */
export async function updateWatchlistProviders(
    tmdbId: string,
    mediaType: MediaType,
    providers: WatchProvider[]
): Promise<DbWatchlistItem> {
    const resolvedMediaType: MediaType = mediaType === "tv" ? "tv" : "movie";
    const existing = await prisma.watchlistItem.findUnique({
        where: {
            tmdbId_mediaType: {
                tmdbId,
                mediaType: resolvedMediaType
            }
        }
    });
    assert(existing, "Item não encontrado na lista de interesse.");

    const cleanProviders = sanitizeWatchProviders(providers);
    const updated = await prisma.watchlistItem.update({
        where: { id: existing.id },
        data: {
            watchProviders: JSON.stringify(cleanProviders),
            providersUpdatedAt: new Date()
        }
    });

    revalidatePath("/lista-de-interesse");
    return serializeWatchlistItem(updated);
}

const PROVIDERS_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 dias

/** Sincroniza os streamings BR (via TMDB) para itens da Watchlist sem cache ou vencidos */
export async function syncWatchlistProviders(force = false): Promise<DbWatchlistItem[]> {
    const items = await prisma.watchlistItem.findMany({
        orderBy: { createdAt: "desc" }
    });

    const now = Date.now();
    const targets = items.filter(
        (item) =>
            force ||
            !item.providersUpdatedAt ||
            now - item.providersUpdatedAt.getTime() > PROVIDERS_TTL_MS
    );

    if (targets.length === 0) {
        return items.map(serializeWatchlistItem);
    }

    await Promise.all(
        targets.map(async (item) => {
            try {
                const mediaType: MediaType = item.mediaType === "tv" ? "tv" : "movie";
                const providers = await getWatchProvidersBr(item.tmdbId, mediaType);
                await prisma.watchlistItem.update({
                    where: { id: item.id },
                    data: {
                        watchProviders: JSON.stringify(sanitizeWatchProviders(providers)),
                        providersUpdatedAt: new Date()
                    }
                });
            } catch {
                // Ignora falhas pontuais da API TMDB sem derrubar os demais itens
            }
        })
    );

    revalidatePath("/lista-de-interesse");
    return getWatchlist();
}

/** Remove um item da watchlist (pelo tmdbId e opcionalmente mediaType para evitar colisão entre filmes e séries) */
export async function removeFromWatchlist(tmdbId: string, mediaType?: MediaType): Promise<void> {
    await prisma.watchlistItem.deleteMany({
        where: mediaType ? { tmdbId, mediaType } : { tmdbId }
    });

    revalidatePath("/lista-de-interesse");
    revalidatePath("/");
}

/* ------------------------------------------------------------------ */
/* Avaliações (Reviews)                                               */
/* ------------------------------------------------------------------ */

/** Busca todas as reviews, incluindo o indicador */
export async function getReviews(): Promise<(DbMovieReview & { recommender: DbUser })[]> {
    const reviews = await prisma.movieReview.findMany({
        include: { recommendedBy: true },
        orderBy: { dateWatched: "desc" }
    });

    return reviews.map((r) => ({
        ...serializeReview(r),
        recommender: {
            id: r.recommendedBy.id,
            name: r.recommendedBy.name,
            avatarUrl: r.recommendedBy.avatarUrl
        }
    }));
}

/**
 * Adiciona um novo registro de filme ou temporada assistida.
 * Permite múltiplas sessões da mesma obra: cada chamada cria um novo registro.
 * A criação e a remoção da watchlist acontecem na mesma transação.
 */
export async function addMovieReview(input: MovieReviewInput): Promise<DbMovieReview> {
    validateReviewInput(input);
    await assertRecommenderExists(input.recommendedById);

    const shouldRemoveWatchlist = input.removeFromWatchlist !== false;

    const resolvedMediaType: MediaType = input.mediaType === "tv" ? "tv" : "movie";
    const review = await prisma.$transaction(async (tx) => {
        if (shouldRemoveWatchlist) {
            await tx.watchlistItem.deleteMany({
                where: { tmdbId: input.tmdbId, mediaType: resolvedMediaType }
            });
        }

        if (input.seriesProgressId) {
            await tx.seriesProgress.updateMany({
                where: { id: input.seriesProgressId },
                data: {
                    status: input.status === "abandoned" ? "abandoned" : "completed",
                    ...(typeof input.episodesWatched === "number"
                        ? { currentEpisode: input.episodesWatched }
                        : {}),
                    updatedAt: new Date()
                }
            });
        }

        const resolvedRuntime =
            input.runtime && input.runtime > 0
                ? input.runtime
                : input.mediaType === "tv" &&
                  (input.episodesWatched || input.totalEpisodes) &&
                  (input.runtimePerEpisode || 45)
                ? Math.max(1, input.episodesWatched ?? input.totalEpisodes ?? 1) *
                  (input.runtimePerEpisode && input.runtimePerEpisode > 0
                      ? input.runtimePerEpisode
                      : 45)
                : null;

        const resolvedTexts = resolveReviewTexts(input);

        return tx.movieReview.create({
            data: {
                tmdbId: input.tmdbId,
                title: input.title,
                posterPath: input.posterPath,
                dateWatched: input.dateWatched,
                ratingUser1: input.ratingUser1,
                ratingUser2: input.ratingUser2,
                textReview: resolvedTexts.textReview,
                textReviewUser1: resolvedTexts.textReviewUser1,
                textReviewUser2: resolvedTexts.textReviewUser2,
                genres: JSON.stringify(input.genres),
                platform: input.platform?.trim() || null,
                runtime: resolvedRuntime,
                releaseDate: input.releaseDate || null,
                overview: input.overview || null,
                directors: Array.isArray(input.directors)
                    ? JSON.stringify(sanitizeStringList(input.directors, 5, 100))
                    : null,
                cast: Array.isArray(input.cast)
                    ? JSON.stringify(sanitizeStringList(input.cast, 10, 100))
                    : null,
                originCountries: Array.isArray(input.originCountries)
                    ? JSON.stringify(sanitizeCountryCodes(input.originCountries))
                    : null,
                originalLanguage: sanitizeLanguageCode(input.originalLanguage),
                recommendedById: input.recommendedById,
                mediaType: input.mediaType || "movie",
                seasonNumber: input.seasonNumber ?? null,
                seasonName: input.seasonName?.trim() || null,
                totalEpisodes: input.totalEpisodes ?? null,
                episodesWatched: input.episodesWatched ?? null,
                runtimePerEpisode: input.runtimePerEpisode ?? null,
                watchedDates: Array.isArray(input.watchedDates)
                    ? JSON.stringify([...input.watchedDates].sort())
                    : (input.watchedDates || null),
                status: input.status || "completed",
                abandonedReason: input.abandonedReason?.trim() || null,
                seriesProgressId: input.seriesProgressId || null
            }
        });
    });

    revalidatePath("/");
    revalidatePath("/lista-de-interesse");
    revalidatePath("/perfis");
    revalidatePath("/perfis/[id]");

    return serializeReview(review);
}

/** Atualiza um registro de filme ou temporada assistida */
export async function updateMovieReview(
    id: string,
    input: MovieReviewInput
): Promise<DbMovieReview> {
    validateReviewInput(input);
    await assertRecommenderExists(input.recommendedById);

    const resolvedRuntime =
        input.runtime && input.runtime > 0
            ? input.runtime
            : input.mediaType === "tv" &&
              (input.episodesWatched || input.totalEpisodes) &&
              (input.runtimePerEpisode || 45)
            ? Math.max(1, input.episodesWatched ?? input.totalEpisodes ?? 1) *
              (input.runtimePerEpisode && input.runtimePerEpisode > 0
                  ? input.runtimePerEpisode
                  : 45)
            : null;

    const resolvedTexts = resolveReviewTexts(input);

    const review = await prisma.movieReview.update({
        where: { id },
        data: {
            tmdbId: input.tmdbId,
            title: input.title,
            posterPath: input.posterPath,
            dateWatched: input.dateWatched,
            ratingUser1: input.ratingUser1,
            ratingUser2: input.ratingUser2,
            textReview: resolvedTexts.textReview,
            textReviewUser1: resolvedTexts.textReviewUser1,
            textReviewUser2: resolvedTexts.textReviewUser2,
            genres: JSON.stringify(input.genres),
            platform: input.platform?.trim() || null,
            runtime: resolvedRuntime,
            releaseDate: input.releaseDate || null,
            overview: input.overview || null,
            ...(input.directors !== undefined
                ? {
                      directors: Array.isArray(input.directors)
                          ? JSON.stringify(sanitizeStringList(input.directors, 5, 100))
                          : null
                  }
                : {}),
            ...(input.cast !== undefined
                ? {
                      cast: Array.isArray(input.cast)
                          ? JSON.stringify(sanitizeStringList(input.cast, 10, 100))
                          : null
                  }
                : {}),
            ...(input.originCountries !== undefined
                ? {
                      originCountries: Array.isArray(input.originCountries)
                          ? JSON.stringify(sanitizeCountryCodes(input.originCountries))
                          : null
                  }
                : {}),
            ...(input.originalLanguage !== undefined
                ? {
                      originalLanguage: sanitizeLanguageCode(input.originalLanguage)
                  }
                : {}),
            recommendedById: input.recommendedById,
            mediaType: input.mediaType || "movie",
            seasonNumber: input.seasonNumber ?? null,
            seasonName: input.seasonName?.trim() || null,
            totalEpisodes: input.totalEpisodes ?? null,
            episodesWatched: input.episodesWatched ?? null,
            runtimePerEpisode: input.runtimePerEpisode ?? null,
            watchedDates: Array.isArray(input.watchedDates)
                ? JSON.stringify([...input.watchedDates].sort())
                : (input.watchedDates || null),
            status: input.status || "completed",
            abandonedReason: input.abandonedReason?.trim() || null,
            seriesProgressId: input.seriesProgressId || null
        }
    });

    revalidatePath("/");
    revalidatePath("/lista-de-interesse");
    revalidatePath("/perfis");
    revalidatePath("/perfis/[id]");

    return serializeReview(review);
}

/** Remove um registro de avaliação */
export async function deleteMovieReview(id: string): Promise<void> {
    await prisma.movieReview.delete({
        where: { id }
    });

    revalidatePath("/");
    revalidatePath("/lista-de-interesse");
    revalidatePath("/perfis");
    revalidatePath("/perfis/[id]");
}

export interface EnrichMetadataResult {
    totalPending: number;
    enrichedReviews: number;
    uniqueTitlesFetched: number;
    failedTitles: number;
    reviews: (DbMovieReview & { recommender: DbUser })[];
}

/**
 * Busca ficha técnica (diretores/criadores, elenco, países de origem e idioma original)
 * no TMDB em lote para registros do histórico que ainda não possuem esses metadados.
 */
export async function enrichReviewsMetadata(force = false): Promise<EnrichMetadataResult> {
    const tmdbStatus = await checkTmdbStatus();
    assert(
        tmdbStatus.configured,
        "Chave TMDB não configurada. Adicione TMDB_API_KEY no arquivo .env para enriquecer o histórico."
    );

    const targets = await prisma.movieReview.findMany({
        where: force
            ? undefined
            : {
                  OR: [
                      { directors: null },
                      { cast: null },
                      { originCountries: null }
                  ]
              },
        select: {
            id: true,
            tmdbId: true,
            mediaType: true
        }
    });

    if (targets.length === 0) {
        return {
            totalPending: 0,
            enrichedReviews: 0,
            uniqueTitlesFetched: 0,
            failedTitles: 0,
            reviews: await getReviews()
        };
    }

    // Deduplica chamadas ao TMDB por (mediaType, tmdbId) para rewatches e múltiplas temporadas
    const groups = new Map<
        string,
        { tmdbId: string; mediaType: MediaType; reviewIds: string[] }
    >();
    for (const row of targets) {
        const mType: MediaType = row.mediaType === "tv" ? "tv" : "movie";
        const key = `${mType}:${row.tmdbId}`;
        const existing = groups.get(key);
        if (existing) {
            existing.reviewIds.push(row.id);
        } else {
            groups.set(key, { tmdbId: row.tmdbId, mediaType: mType, reviewIds: [row.id] });
        }
    }

    const groupList = Array.from(groups.values());
    const CHUNK_SIZE = 5;
    let enrichedReviews = 0;
    let uniqueTitlesFetched = 0;
    let failedTitles = 0;

    for (let i = 0; i < groupList.length; i += CHUNK_SIZE) {
        const chunk = groupList.slice(i, i + CHUNK_SIZE);
        const results = await Promise.allSettled(
            chunk.map(async (group) => {
                const detail =
                    group.mediaType === "tv"
                        ? await getTvDetails(group.tmdbId)
                        : await getMovieDetails(group.tmdbId);

                const directors = sanitizeStringList(detail.directors ?? [], 5, 100);
                const cast = sanitizeStringList(detail.cast ?? [], 10, 100);
                const originCountries = sanitizeCountryCodes(detail.originCountries ?? []);
                const originalLanguage = sanitizeLanguageCode(detail.originalLanguage);

                await prisma.movieReview.updateMany({
                    where: { id: { in: group.reviewIds } },
                    data: {
                        directors: JSON.stringify(directors),
                        cast: JSON.stringify(cast),
                        originCountries: JSON.stringify(originCountries),
                        originalLanguage
                    }
                });

                return group.reviewIds.length;
            })
        );

        for (const res of results) {
            if (res.status === "fulfilled") {
                uniqueTitlesFetched += 1;
                enrichedReviews += res.value;
            } else {
                failedTitles += 1;
            }
        }
    }

    revalidatePath("/");
    revalidatePath("/perfis");
    revalidatePath("/perfis/[id]");
    revalidatePath("/configuracoes");

    return {
        totalPending: targets.length,
        enrichedReviews,
        uniqueTitlesFetched,
        failedTitles,
        reviews: await getReviews()
    };
}

/* ------------------------------------------------------------------ */
/* Séries em Andamento (SeriesProgress & SeriesCheckin)               */
/* ------------------------------------------------------------------ */

/** Busca todas as séries em andamento no topo da Home com seus check-ins */
export async function getSeriesProgressList(): Promise<DbSeriesProgressWithCheckins[]> {
    const list = await prisma.seriesProgress.findMany({
        where: { status: "watching" },
        include: {
            checkins: {
                orderBy: { dateWatched: "desc" }
            }
        },
        orderBy: { updatedAt: "desc" }
    });

    return list.map((item) => ({
        ...item,
        genres: JSON.parse(item.genres || "[]") as string[],
        checkins: item.checkins.map((c) => ({
            id: c.id,
            seriesProgressId: c.seriesProgressId,
            dateWatched: c.dateWatched,
            episodeStart: c.episodeStart,
            episodeEnd: c.episodeEnd,
            episodeTag: c.episodeTag,
            createdAt: c.createdAt
        }))
    }));
}

/** Busca todos os registros de SeriesProgress (incluindo concluídos/abandonados) com seus check-ins para o Calendário */
export async function getAllSeriesProgress(): Promise<DbSeriesProgressWithCheckins[]> {
    const list = await prisma.seriesProgress.findMany({
        include: {
            checkins: {
                orderBy: { dateWatched: "desc" }
            }
        },
        orderBy: { updatedAt: "desc" }
    });

    return list.map((item) => ({
        ...item,
        genres: JSON.parse(item.genres || "[]") as string[],
        checkins: item.checkins.map((c) => ({
            id: c.id,
            seriesProgressId: c.seriesProgressId,
            dateWatched: c.dateWatched,
            episodeStart: c.episodeStart,
            episodeEnd: c.episodeEnd,
            episodeTag: c.episodeTag,
            createdAt: c.createdAt
        }))
    }));
}

/** Adiciona uma série ao bloco 'Assistindo no momento' */
export async function addSeriesProgress(input: AddSeriesProgressInput): Promise<DbSeriesProgress> {
    assert(isNonEmptyString(input.tmdbId), "ID da série inválido.");
    assert(isNonEmptyString(input.title), "Título da série inválido.");
    const poster = typeof input.posterPath === "string" ? input.posterPath : "";
    assert(poster.length <= URL_MAX, `Caminho do pôster excede ${URL_MAX} caracteres.`);
    const genres = input.genres ? validateGenres(input.genres) : [];

    const seasonNum = typeof input.seasonNumber === "number" && input.seasonNumber > 0 ? input.seasonNumber : 1;
    const seasonNm = input.seasonName?.trim() || `${seasonNum}ª Temporada`;
    const totalEps = typeof input.totalEpisodes === "number" && input.totalEpisodes > 0 ? input.totalEpisodes : 1;
    const currentEp = typeof input.currentEpisode === "number" && input.currentEpisode >= 0 ? input.currentEpisode : 0;
    const runtime = typeof input.runtimePerEpisode === "number" && input.runtimePerEpisode > 0 ? input.runtimePerEpisode : 45;

    const shouldRemoveWatchlist = input.removeFromWatchlist !== false;

    const progress = await prisma.$transaction(async (tx) => {
        if (shouldRemoveWatchlist) {
            await tx.watchlistItem.deleteMany({
                where: { tmdbId: input.tmdbId, mediaType: "tv" }
            });
        }

        return tx.seriesProgress.create({
            data: {
                tmdbId: input.tmdbId,
                title: input.title.trim(),
                posterPath: poster,
                backdropPath: input.backdropPath?.trim() || null,
                genres: JSON.stringify(genres),
                overview: input.overview?.trim() || null,
                firstAirDate: input.firstAirDate?.trim() || null,
                seasonNumber: seasonNum,
                seasonName: seasonNm,
                totalEpisodes: totalEps,
                currentEpisode: currentEp,
                runtimePerEpisode: runtime,
                platform: input.platform?.trim() || null,
                status: "watching"
            }
        });
    });

    revalidatePath("/");
    revalidatePath("/lista-de-interesse");

    return {
        ...progress,
        genres: JSON.parse(progress.genres || "[]") as string[]
    };
}

/** Registra uma sessão diária de episódios vistos ('Assistimos hoje') */
export async function addSeriesCheckin(input: AddSeriesCheckinInput): Promise<DbSeriesCheckin> {
    assert(isNonEmptyString(input.seriesProgressId), "ID de progresso da série inválido.");
    assert(isValidDateString(input.dateWatched), "Data do check-in inválida (use AAAA-MM-DD).");
    assert(
        typeof input.episodeStart === "number" && input.episodeStart >= 1,
        "Episódio inicial inválido."
    );
    assert(
        typeof input.episodeEnd === "number" && input.episodeEnd >= input.episodeStart,
        "Episódio final deve ser maior ou igual ao inicial."
    );

    const progress = await prisma.seriesProgress.findUnique({
        where: { id: input.seriesProgressId }
    });
    assert(progress, "Série em andamento não encontrada.");
    assert(
        input.episodeEnd <= progress.totalEpisodes,
        "O episódio final excede o total de episódios da temporada."
    );

    const seasonCode = `S${String(progress.seasonNumber).padStart(2, "0")}`;
    const generatedTag =
        input.episodeStart === input.episodeEnd
            ? `${seasonCode} • Ep ${input.episodeStart}`
            : `${seasonCode} • Eps ${input.episodeStart}-${input.episodeEnd}`;

    const episodeTag = input.episodeTag?.trim() || generatedTag;

    const checkin = await prisma.$transaction(async (tx) => {
        const newCheckin = await tx.seriesCheckin.create({
            data: {
                seriesProgressId: input.seriesProgressId,
                dateWatched: input.dateWatched,
                episodeStart: input.episodeStart,
                episodeEnd: input.episodeEnd,
                episodeTag
            }
        });

        const updatedCurrent = Math.max(progress.currentEpisode, input.episodeEnd);
        await tx.seriesProgress.update({
            where: { id: input.seriesProgressId },
            data: {
                currentEpisode: updatedCurrent,
                updatedAt: new Date()
            }
        });

        return newCheckin;
    });

    revalidatePath("/");
    revalidatePath("/perfis");

    return {
        id: checkin.id,
        seriesProgressId: checkin.seriesProgressId,
        dateWatched: checkin.dateWatched,
        episodeStart: checkin.episodeStart,
        episodeEnd: checkin.episodeEnd,
        episodeTag: checkin.episodeTag,
        createdAt: checkin.createdAt
    };
}

/** Exclui um check-in de episódios e recalcula o episódio atual da série em andamento */
export async function deleteSeriesCheckin(
    id: string
): Promise<{ success: boolean; seriesProgressId: string; currentEpisode: number }> {
    assert(isNonEmptyString(id), "ID do check-in inválido.");

    const result = await prisma.$transaction(async (tx) => {
        const existing = await tx.seriesCheckin.findUnique({
            where: { id },
            select: { id: true, seriesProgressId: true }
        });
        assert(existing, "Check-in não encontrado.");

        await tx.seriesCheckin.delete({
            where: { id }
        });

        const remaining = await tx.seriesCheckin.findMany({
            where: { seriesProgressId: existing.seriesProgressId },
            select: { episodeEnd: true }
        });

        const recalculatedEpisode = remaining.reduce(
            (max, c) => Math.max(max, c.episodeEnd),
            0
        );

        await tx.seriesProgress.update({
            where: { id: existing.seriesProgressId },
            data: {
                currentEpisode: recalculatedEpisode,
                updatedAt: new Date()
            }
        });

        return {
            seriesProgressId: existing.seriesProgressId,
            currentEpisode: recalculatedEpisode
        };
    });

    revalidatePath("/");
    revalidatePath("/perfis");

    return {
        success: true,
        seriesProgressId: result.seriesProgressId,
        currentEpisode: result.currentEpisode
    };
}

/** Cancela e exclui silenciosamente uma série em andamento sem poluir o histórico */
export async function deleteSeriesProgress(id: string): Promise<{ success: boolean }> {
    assert(isNonEmptyString(id), "ID da série inválido.");

    await prisma.seriesProgress.delete({
        where: { id }
    });

    revalidatePath("/");
    revalidatePath("/lista-de-interesse");

    return { success: true };
}

/** Busca ficha técnica opcional de uma série no TMDB sem falhar ou rodar em testes */
async function tryFetchTvCinemaMetadata(tmdbId: string): Promise<{
    directors?: string;
    cast?: string;
    originCountries?: string;
    originalLanguage?: string | null;
}> {
    if (process.env.NODE_ENV === "test" || !/^\d+$/.test(tmdbId)) {
        return {};
    }
    try {
        const status = await checkTmdbStatus();
        if (!status.configured) return {};
        const detail = await getTvDetails(tmdbId);
        return {
            directors: JSON.stringify(sanitizeStringList(detail.directors ?? [], 5, 100)),
            cast: JSON.stringify(sanitizeStringList(detail.cast ?? [], 10, 100)),
            originCountries: JSON.stringify(sanitizeCountryCodes(detail.originCountries ?? [])),
            originalLanguage: sanitizeLanguageCode(detail.originalLanguage)
        };
    } catch {
        return {};
    }
}

/** Marca uma série em andamento como abandonada com avaliação leve */
export async function abandonSeriesProgress(
    id: string,
    input: AbandonSeriesInput
): Promise<DbMovieReview> {
    assert(isNonEmptyString(id), "ID da série inválido.");
    assert(isNonEmptyString(input.abandonedReason), "Motivo do abandono é obrigatório.");

    const progress = await prisma.seriesProgress.findUnique({
        where: { id },
        include: { checkins: { orderBy: { dateWatched: "asc" } } }
    });
    assert(progress, "Série em andamento não encontrada.");

    let recommenderId = input.recommendedById?.trim();
    if (recommenderId) {
        await assertRecommenderExists(recommenderId);
    } else {
        const firstUser = await prisma.user.findFirst({ select: { id: true } });
        assert(firstUser, "Nenhum usuário cadastrado.");
        recommenderId = firstUser.id;
    }

    const checkinDates = progress.checkins.map((c) => c.dateWatched);
    const watchedDates =
        checkinDates.length > 0
            ? Array.from(new Set(checkinDates)).sort()
            : [input.dateWatched || getTodayDateString()];
    const latestDate = watchedDates[watchedDates.length - 1];

    const episodesWatched =
        typeof input.episodesWatched === "number" && input.episodesWatched >= 0
            ? input.episodesWatched
            : progress.currentEpisode;

    const runtimePerEpisode = progress.runtimePerEpisode || 45;
    const totalRuntime = episodesWatched * runtimePerEpisode;

    const ratingUser1 =
        typeof input.ratingUser1 === "number" && Number.isFinite(input.ratingUser1)
            ? Math.max(RATING_MIN, Math.min(RATING_MAX, input.ratingUser1))
            : 2.5;
    const ratingUser2 =
        typeof input.ratingUser2 === "number" && Number.isFinite(input.ratingUser2)
            ? Math.max(RATING_MIN, Math.min(RATING_MAX, input.ratingUser2))
            : 2.5;

    const reviewText =
        input.textReview?.trim() || `Série abandonada: ${input.abandonedReason.trim()}`;
    const tvMetadata = await tryFetchTvCinemaMetadata(progress.tmdbId);

    const review = await prisma.$transaction(async (tx) => {
        await tx.seriesProgress.update({
            where: { id },
            data: {
                status: "abandoned",
                currentEpisode: episodesWatched,
                updatedAt: new Date()
            }
        });

        return tx.movieReview.create({
            data: {
                tmdbId: progress.tmdbId,
                title: progress.title,
                posterPath: progress.posterPath,
                dateWatched: latestDate,
                ratingUser1,
                ratingUser2,
                textReview: reviewText,
                genres: progress.genres,
                platform: input.platform?.trim() || progress.platform,
                runtime: totalRuntime > 0 ? totalRuntime : null,
                releaseDate: progress.firstAirDate,
                overview: progress.overview,
                ...tvMetadata,
                recommendedById: recommenderId,
                mediaType: "tv",
                seasonNumber: progress.seasonNumber,
                seasonName: progress.seasonName,
                totalEpisodes: input.totalEpisodes ?? progress.totalEpisodes,
                episodesWatched,
                runtimePerEpisode,
                watchedDates: JSON.stringify(watchedDates),
                status: "abandoned",
                abandonedReason: input.abandonedReason.trim(),
                seriesProgressId: progress.id
            }
        });
    });

    revalidatePath("/");
    revalidatePath("/perfis");
    revalidatePath("/perfis/[id]");

    return serializeReview(review);
}

/** Conclui uma temporada/série em andamento e cria a avaliação final no Diário */
export async function completeSeriesProgress(
    id: string,
    input: CompleteSeriesInput
): Promise<DbMovieReview> {
    assert(isNonEmptyString(id), "ID da série inválido.");

    const progress = await prisma.seriesProgress.findUnique({
        where: { id },
        include: { checkins: { orderBy: { dateWatched: "asc" } } }
    });
    assert(progress, "Série em andamento não encontrada.");

    let recommenderId = input.recommendedById?.trim();
    if (recommenderId) {
        await assertRecommenderExists(recommenderId);
    } else {
        const firstUser = await prisma.user.findFirst({ select: { id: true } });
        assert(firstUser, "Nenhum usuário cadastrado.");
        recommenderId = firstUser.id;
    }

    for (const rating of [input.ratingUser1, input.ratingUser2]) {
        assert(
            typeof rating === "number" && Number.isFinite(rating),
            "Nota inválida."
        );
        assert(
            rating >= RATING_MIN && rating <= RATING_MAX,
            `As notas devem estar entre ${RATING_MIN} e ${RATING_MAX}.`
        );
    }

    const resolvedTexts = resolveReviewTexts(input);

    const checkinDates = progress.checkins.map((c) => c.dateWatched);
    const watchedDates =
        Array.isArray(input.watchedDates) && input.watchedDates.length > 0
            ? Array.from(new Set(input.watchedDates)).sort()
            : checkinDates.length > 0
            ? Array.from(new Set(checkinDates)).sort()
            : [input.dateWatched || getTodayDateString()];

    const dateWatched = input.dateWatched || watchedDates[watchedDates.length - 1];
    assert(isValidDateString(dateWatched), "Data assistida inválida (use AAAA-MM-DD).");

    const totalEpisodes =
        typeof input.totalEpisodes === "number" && input.totalEpisodes > 0
            ? input.totalEpisodes
            : progress.totalEpisodes;
    const episodesWatched =
        typeof input.episodesWatched === "number" && input.episodesWatched > 0
            ? input.episodesWatched
            : totalEpisodes;
    const runtimePerEpisode =
        typeof input.runtimePerEpisode === "number" && input.runtimePerEpisode > 0
            ? input.runtimePerEpisode
            : progress.runtimePerEpisode || 45;
    const totalRuntime = episodesWatched * runtimePerEpisode;
    const shouldRemoveWatchlist = input.removeFromWatchlist === true;
    const tvMetadata = await tryFetchTvCinemaMetadata(progress.tmdbId);

    const review = await prisma.$transaction(async (tx) => {
        if (shouldRemoveWatchlist) {
            await tx.watchlistItem.deleteMany({
                where: { tmdbId: progress.tmdbId, mediaType: "tv" }
            });
        }

        await tx.seriesProgress.update({
            where: { id },
            data: {
                status: "completed",
                currentEpisode: episodesWatched,
                updatedAt: new Date()
            }
        });

        return tx.movieReview.create({
            data: {
                tmdbId: progress.tmdbId,
                title: progress.title,
                posterPath: progress.posterPath,
                dateWatched,
                ratingUser1: input.ratingUser1,
                ratingUser2: input.ratingUser2,
                textReview: resolvedTexts.textReview,
                textReviewUser1: resolvedTexts.textReviewUser1,
                textReviewUser2: resolvedTexts.textReviewUser2,
                genres: progress.genres,
                platform: input.platform?.trim() || progress.platform,
                runtime: totalRuntime > 0 ? totalRuntime : null,
                releaseDate: progress.firstAirDate,
                overview: progress.overview,
                ...tvMetadata,
                recommendedById: recommenderId,
                mediaType: "tv",
                seasonNumber: progress.seasonNumber,
                seasonName: progress.seasonName,
                totalEpisodes,
                episodesWatched,
                runtimePerEpisode,
                watchedDates: JSON.stringify(watchedDates),
                status: "completed",
                seriesProgressId: progress.id
            }
        });
    });

    revalidatePath("/");
    revalidatePath("/lista-de-interesse");
    revalidatePath("/perfis");
    revalidatePath("/perfis/[id]");

    return serializeReview(review);
}

/* ------------------------------------------------------------------ */
/* Coleções e Maratonas Temáticas                                     */
/* ------------------------------------------------------------------ */

const VALID_COLLECTION_COLORS = new Set<CollectionColor>([
    "indigo",
    "rose",
    "amber",
    "emerald",
    "purple",
    "sky"
]);
const VALID_COLLECTION_ICONS = new Set<CollectionIcon>([
    "folder",
    "film",
    "sparkles",
    "trophy",
    "heart",
    "flame"
]);
const MAX_COLLECTIONS = 100;
const MAX_COLLECTION_ITEMS = 200;

function serializeCollection(col: {
    id: string;
    name: string;
    description: string | null;
    color: string;
    icon: string;
    createdAt: Date;
    updatedAt: Date;
    items: Array<{
        id: string;
        collectionId: string;
        tmdbId: string;
        mediaType: string;
        title: string;
        posterPath: string;
        releaseDate: string | null;
        genres: string;
        runtime: number | null;
        position: number;
        createdAt: Date;
    }>;
}): DbCollectionWithItems {
    return {
        id: col.id,
        name: col.name,
        description: col.description,
        color: VALID_COLLECTION_COLORS.has(col.color as CollectionColor)
            ? (col.color as CollectionColor)
            : "indigo",
        icon: VALID_COLLECTION_ICONS.has(col.icon as CollectionIcon)
            ? (col.icon as CollectionIcon)
            : "folder",
        createdAt: col.createdAt.toISOString(),
        updatedAt: col.updatedAt.toISOString(),
        items: col.items.map((item) => ({
            id: item.id,
            collectionId: item.collectionId,
            tmdbId: item.tmdbId,
            mediaType: (item.mediaType as MediaType) || "movie",
            title: item.title,
            posterPath: item.posterPath,
            releaseDate: item.releaseDate,
            genres: parseJsonArray<string>(item.genres),
            runtime: item.runtime,
            position: item.position,
            createdAt: item.createdAt.toISOString()
        }))
    };
}

/** Lista todas as coleções com seus itens ordenados por posição */
export async function getCollections(): Promise<DbCollectionWithItems[]> {
    const collections = await prisma.collection.findMany({
        include: {
            items: {
                orderBy: [{ position: "asc" }, { createdAt: "asc" }]
            }
        },
        orderBy: { updatedAt: "desc" }
    });

    return collections.map(serializeCollection);
}

/** Cria uma nova coleção (vazia ou pré-preenchida via importação de saga TMDB) */
export async function createCollection(
    input: CreateCollectionInput
): Promise<DbCollectionWithItems> {
    assert(isNonEmptyString(input.name), "Informe um nome para a coleção.");
    assert(input.name.trim().length <= 120, "Nome da coleção deve ter no máximo 120 caracteres.");
    if (input.description !== undefined && input.description !== null) {
        assert(
            typeof input.description === "string" && input.description.length <= 400,
            "Descrição deve ter no máximo 400 caracteres."
        );
    }

    const existingCount = await prisma.collection.count();
    assert(existingCount < MAX_COLLECTIONS, `Limite de ${MAX_COLLECTIONS} coleções atingido.`);

    const color: CollectionColor =
        input.color && VALID_COLLECTION_COLORS.has(input.color) ? input.color : "indigo";
    const icon: CollectionIcon =
        input.icon && VALID_COLLECTION_ICONS.has(input.icon) ? input.icon : "folder";

    const rawItems = Array.isArray(input.items) ? input.items.slice(0, MAX_COLLECTION_ITEMS) : [];
    const seenKeys = new Set<string>();
    const uniqueItems: Array<{
        tmdbId: string;
        mediaType: MediaType;
        title: string;
        posterPath: string;
        releaseDate: string | null;
        genres: string;
        runtime: number | null;
        position: number;
    }> = [];

    rawItems.forEach((it) => {
        if (!isNonEmptyString(it?.tmdbId) || !isNonEmptyString(it?.title)) return;
        const mType: MediaType = it.mediaType === "tv" ? "tv" : "movie";
        const key = `${mType}:${it.tmdbId}`;
        if (seenKeys.has(key)) return;
        seenKeys.add(key);
        uniqueItems.push({
            tmdbId: it.tmdbId.trim().slice(0, 32),
            mediaType: mType,
            title: it.title.trim().slice(0, TITLE_MAX),
            posterPath: typeof it.posterPath === "string" ? it.posterPath.slice(0, URL_MAX) : "",
            releaseDate: it.releaseDate || null,
            genres: JSON.stringify(Array.isArray(it.genres) ? validateGenres(it.genres) : []),
            runtime: typeof it.runtime === "number" && it.runtime > 0 ? it.runtime : null,
            position: uniqueItems.length
        });
    });

    const created = await prisma.collection.create({
        data: {
            name: input.name.trim(),
            description: input.description?.trim() || null,
            color,
            icon,
            items: uniqueItems.length > 0 ? { create: uniqueItems } : undefined
        },
        include: {
            items: {
                orderBy: [{ position: "asc" }, { createdAt: "asc" }]
            }
        }
    });

    revalidatePath("/colecoes");
    return serializeCollection(created);
}

/** Atualiza nome, descrição, cor ou ícone de uma coleção */
export async function updateCollection(
    id: string,
    input: UpdateCollectionInput
): Promise<DbCollectionWithItems> {
    assert(isNonEmptyString(id), "ID de coleção inválido.");
    assert(isNonEmptyString(input.name), "Informe um nome para a coleção.");
    assert(input.name.trim().length <= 120, "Nome da coleção deve ter no máximo 120 caracteres.");
    if (input.description !== undefined && input.description !== null) {
        assert(
            typeof input.description === "string" && input.description.length <= 400,
            "Descrição deve ter no máximo 400 caracteres."
        );
    }

    const color: CollectionColor =
        input.color && VALID_COLLECTION_COLORS.has(input.color) ? input.color : "indigo";
    const icon: CollectionIcon =
        input.icon && VALID_COLLECTION_ICONS.has(input.icon) ? input.icon : "folder";

    const updated = await prisma.collection.update({
        where: { id },
        data: {
            name: input.name.trim(),
            description: input.description?.trim() || null,
            color,
            icon
        },
        include: {
            items: {
                orderBy: [{ position: "asc" }, { createdAt: "asc" }]
            }
        }
    });

    revalidatePath("/colecoes");
    revalidatePath(`/colecoes/${id}`);
    return serializeCollection(updated);
}

/** Exclui uma coleção (mantendo intactas as avaliações do Histórico e a Watchlist) */
export async function deleteCollection(id: string): Promise<void> {
    assert(isNonEmptyString(id), "ID de coleção inválido.");
    await prisma.collection.delete({ where: { id } });
    revalidatePath("/colecoes");
}

/** Adiciona um filme ou série a uma coleção existente */
export async function addCollectionItem(
    collectionId: string,
    input: CollectionItemInput
): Promise<DbCollectionItem> {
    assert(isNonEmptyString(collectionId), "ID de coleção inválido.");
    assert(isNonEmptyString(input.tmdbId), "ID da obra inválido.");
    assert(isNonEmptyString(input.title), "Título da obra inválido.");

    const col = await prisma.collection.findUnique({
        where: { id: collectionId },
        include: { _count: { select: { items: true } } }
    });
    assert(col, "Coleção não encontrada.");
    assert(
        col._count.items < MAX_COLLECTION_ITEMS,
        `Limite de ${MAX_COLLECTION_ITEMS} títulos por coleção atingido.`
    );

    const resolvedMediaType: MediaType = input.mediaType === "tv" ? "tv" : "movie";
    const existing = await prisma.collectionItem.findUnique({
        where: {
            collectionId_tmdbId_mediaType: {
                collectionId,
                tmdbId: input.tmdbId,
                mediaType: resolvedMediaType
            }
        },
        select: { id: true }
    });
    assert(!existing, "Esta obra já está nesta coleção.");

    const safeGenres = Array.isArray(input.genres) ? validateGenres(input.genres) : [];

    const item = await prisma.$transaction(async (tx) => {
        const createdItem = await tx.collectionItem.create({
            data: {
                collectionId,
                tmdbId: input.tmdbId.trim().slice(0, 32),
                mediaType: resolvedMediaType,
                title: input.title.trim().slice(0, TITLE_MAX),
                posterPath: typeof input.posterPath === "string" ? input.posterPath.slice(0, URL_MAX) : "",
                releaseDate: input.releaseDate || null,
                genres: JSON.stringify(safeGenres),
                runtime: typeof input.runtime === "number" && input.runtime > 0 ? input.runtime : null,
                position: col._count.items
            }
        });
        await tx.collection.update({
            where: { id: collectionId },
            data: { updatedAt: new Date() }
        });
        return createdItem;
    });

    revalidatePath("/colecoes");
    revalidatePath(`/colecoes/${collectionId}`);

    return {
        id: item.id,
        collectionId: item.collectionId,
        tmdbId: item.tmdbId,
        mediaType: (item.mediaType as MediaType) || "movie",
        title: item.title,
        posterPath: item.posterPath,
        releaseDate: item.releaseDate,
        genres: parseJsonArray<string>(item.genres),
        runtime: item.runtime,
        position: item.position,
        createdAt: item.createdAt.toISOString()
    };
}

/** Remove um título de uma coleção */
export async function removeCollectionItem(
    collectionId: string,
    tmdbId: string,
    mediaType: MediaType = "movie"
): Promise<void> {
    assert(isNonEmptyString(collectionId), "ID de coleção inválido.");
    const resolvedMediaType: MediaType = mediaType === "tv" ? "tv" : "movie";
    await prisma.collectionItem.deleteMany({
        where: {
            collectionId,
            tmdbId,
            mediaType: resolvedMediaType
        }
    });
    await prisma.collection
        .update({ where: { id: collectionId }, data: { updatedAt: new Date() } })
        .catch(() => undefined);

    revalidatePath("/colecoes");
    revalidatePath(`/colecoes/${collectionId}`);
}

/** Reordena os itens de uma coleção persistindo o campo `position` no banco */
export async function reorderCollectionItems(
    collectionId: string,
    orderedItemIds: string[]
): Promise<DbCollectionWithItems> {
    assert(isNonEmptyString(collectionId), "ID de coleção inválido.");
    assert(Array.isArray(orderedItemIds), "Lista de ordenação inválida.");

    const existing = await prisma.collection.findUnique({
        where: { id: collectionId },
        include: {
            items: {
                orderBy: [{ position: "asc" }, { createdAt: "asc" }]
            }
        }
    });
    assert(existing, "Coleção não encontrada.");

    const validIdSet = new Set(existing.items.map((it) => it.id));
    const seen = new Set<string>();
    const finalOrder: string[] = [];

    for (const rawId of orderedItemIds) {
        if (typeof rawId !== "string") continue;
        assert(validIdSet.has(rawId), "Um ou mais itens não pertencem a esta coleção.");
        if (seen.has(rawId)) continue;
        seen.add(rawId);
        finalOrder.push(rawId);
    }

    // Garante que nenhum item existente fique sem posição caso não tenha sido enviado na lista
    for (const item of existing.items) {
        if (!seen.has(item.id)) {
            finalOrder.push(item.id);
        }
    }

    await prisma.$transaction([
        ...finalOrder.map((itemId, index) =>
            prisma.collectionItem.update({
                where: { id: itemId },
                data: { position: index }
            })
        ),
        prisma.collection.update({
            where: { id: collectionId },
            data: { updatedAt: new Date() }
        })
    ]);

    const updated = await prisma.collection.findUnique({
        where: { id: collectionId },
        include: {
            items: {
                orderBy: [{ position: "asc" }, { createdAt: "asc" }]
            }
        }
    });
    assert(updated, "Coleção não encontrada após reordenação.");

    revalidatePath("/colecoes");
    revalidatePath(`/colecoes/${collectionId}`);
    return serializeCollection(updated);
}

/* ------------------------------------------------------------------ */
/* Exportação / Importação / Backup                                    */
/* ------------------------------------------------------------------ */

export interface ExportData {
    version: number;
    exportedAt: string;
    users: DbUser[];
    reviews: DbMovieReview[];
    watchlist: DbWatchlistItem[];
    seriesProgress?: DbSeriesProgressWithCheckins[];
    collections?: DbCollectionWithItems[];
}

/** Exporta todos os dados da aplicação como JSON (versão 2 com seriesProgress e collections) */
export async function exportData(): Promise<ExportData> {
    const [users, reviews, watchlist, seriesProgress, collections] = await Promise.all([
        getUsers(),
        getReviews(),
        getWatchlist(),
        prisma.seriesProgress.findMany({
            include: {
                checkins: {
                    orderBy: { dateWatched: "asc" }
                }
            },
            orderBy: { createdAt: "desc" }
        }),
        getCollections()
    ]);

    const serializedSeriesProgress: DbSeriesProgressWithCheckins[] = seriesProgress.map((sp) => ({
        id: sp.id,
        tmdbId: sp.tmdbId,
        title: sp.title,
        posterPath: sp.posterPath,
        backdropPath: sp.backdropPath,
        genres: JSON.parse(sp.genres || "[]") as string[],
        overview: sp.overview,
        firstAirDate: sp.firstAirDate,
        seasonNumber: sp.seasonNumber,
        seasonName: sp.seasonName,
        totalEpisodes: sp.totalEpisodes,
        currentEpisode: sp.currentEpisode,
        runtimePerEpisode: sp.runtimePerEpisode,
        platform: sp.platform,
        status: sp.status,
        createdAt: sp.createdAt,
        updatedAt: sp.updatedAt,
        checkins: sp.checkins.map((c) => ({
            id: c.id,
            seriesProgressId: c.seriesProgressId,
            dateWatched: c.dateWatched,
            episodeStart: c.episodeStart,
            episodeEnd: c.episodeEnd,
            episodeTag: c.episodeTag,
            createdAt: c.createdAt
        }))
    }));

    return {
        version: 2,
        exportedAt: new Date().toISOString(),
        users,
        reviews: reviews.map(({ recommender: _recommender, ...review }) => review),
        watchlist,
        seriesProgress: serializedSeriesProgress,
        collections
    };
}

/**
 * Valida completamente um arquivo de importação:
 * estrutura, exatamente dois usuários, IDs únicos, notas (0,5–5), datas válidas,
 * textos (≤280), gêneros, URLs, usuários referenciados e limites de tamanho.
 * Suporta retrocompatibilidade 100% com backups versão 1 (sem seriesProgress).
 */
function validateImportData(raw: unknown): asserts raw is ExportData {
    assert(typeof raw === "object" && raw !== null, "Arquivo de importação com formato inválido.");
    const data = raw as Partial<ExportData>;

    assert(Array.isArray(data.users), "Formato inválido: lista de usuários ausente no arquivo.");
    assert(Array.isArray(data.reviews), "Formato inválido: lista de registros ausente no arquivo.");
    assert(Array.isArray(data.watchlist), "Formato inválido: lista de interesse ausente no arquivo.");

    // Exatamente dois usuários (a aplicação é para um casal)
    assert(data.users!.length === 2, "O arquivo deve conter exatamente dois usuários.");

    // Limites de tamanho
    assert(data.reviews!.length <= MAX_REVIEWS, `Máximo de ${MAX_REVIEWS} registros por arquivo.`);
    assert(data.watchlist!.length <= MAX_WATCHLIST, `Máximo de ${MAX_WATCHLIST} títulos na lista.`);

    // Usuários: IDs únicos, nome e URL válidos
    const userIds = new Set<string>();
    for (const user of data.users!) {
        assert(isNonEmptyString(user?.id), "Usuário com ID inválido.");
        assert(!userIds.has(user.id), `ID de usuário duplicado: "${user.id}".`);
        userIds.add(user.id);

        assert(isNonEmptyString(user.name), "Usuário com nome inválido.");
        assert(user.name.trim().length <= NAME_MAX, `Nome excede ${NAME_MAX} caracteres.`);

        assert(typeof user.avatarUrl === "string", "Usuário com URL de avatar inválida.");
        assert(
            user.avatarUrl === "" || (user.avatarUrl.length <= URL_MAX && isValidHttpUrl(user.avatarUrl)),
            `URL de avatar inválida para "${user.name}".`
        );
    }

    // Reviews: IDs únicos, campos válidos e indicador existente
    for (const review of data.reviews!) {
        assert(isNonEmptyString(review?.id), "Registro com ID inválido.");
        assert(isNonEmptyString(review.tmdbId), `Registro "${review.title ?? ""}" sem ID TMDB.`);
        assert(isNonEmptyString(review.title), "Registro com título inválido.");
        assert(review.title.length <= TITLE_MAX, `Título excede ${TITLE_MAX} caracteres.`);
        assert(
            typeof review.posterPath === "string" && review.posterPath.length <= URL_MAX,
            `Caminho do pôster excede ${URL_MAX} caracteres.`
        );
        assert(isValidDateString(review.dateWatched), `Data inválida em "${review.title}".`);

        for (const rating of [review.ratingUser1, review.ratingUser2]) {
            assert(
                typeof rating === "number" && Number.isFinite(rating) &&
                rating >= RATING_MIN && rating <= RATING_MAX,
                `Nota inválida em "${review.title}" (deve estar entre ${RATING_MIN} e ${RATING_MAX}).`
            );
        }

        const hasIndividual =
            isNonEmptyString(review.textReviewUser1) || isNonEmptyString(review.textReviewUser2);
        if (review.textReviewUser1 !== undefined && review.textReviewUser1 !== null) {
            assert(typeof review.textReviewUser1 === "string", `Avaliação individual inválida em "${review.title}".`);
            assert(
                review.textReviewUser1.length <= TEXT_REVIEW_MAX,
                `Avaliação individual excede ${TEXT_REVIEW_MAX} caracteres em "${review.title}".`
            );
        }
        if (review.textReviewUser2 !== undefined && review.textReviewUser2 !== null) {
            assert(typeof review.textReviewUser2 === "string", `Avaliação individual inválida em "${review.title}".`);
            assert(
                review.textReviewUser2.length <= TEXT_REVIEW_MAX,
                `Avaliação individual excede ${TEXT_REVIEW_MAX} caracteres em "${review.title}".`
            );
        }
        if (!hasIndividual) {
            assert(isNonEmptyString(review.textReview), `Avaliação vazia em "${review.title}".`);
        }
        if (typeof review.textReview === "string") {
            assert(
                review.textReview.length <= TEXT_REVIEW_MAX,
                `Avaliação excede ${TEXT_REVIEW_MAX} caracteres em "${review.title}".`
            );
        }

        validateGenres(review.genres);

        if (review.platform !== undefined && review.platform !== null) {
            assert(typeof review.platform === "string", "Plataforma inválida.");
            assert(review.platform.length <= 100, "Plataforma excede 100 caracteres.");
        }

        assert(
            isNonEmptyString(review.recommendedById) && userIds.has(review.recommendedById),
            `Registro "${review.title}" referencia um usuário inexistente.`
        );
    }

    const reviewIds = new Set(data.reviews!.map((r) => r.id));
    assert(reviewIds.size === data.reviews!.length, "Existem registros com ID duplicado no arquivo.");

    // Watchlist: chaves compostas (mediaType:tmdbId) únicas
    const watchlistKeys = new Set<string>();
    const watchlistMovieTmdbIds = new Set<string>();
    for (const item of data.watchlist!) {
        assert(isNonEmptyString(item?.id), "Item da lista com ID inválido.");
        assert(isNonEmptyString(item.tmdbId), "Item da lista sem ID TMDB.");
        const itemMediaType = item.mediaType === "tv" ? "tv" : "movie";
        const compositeKey = `${itemMediaType}:${item.tmdbId}`;
        assert(!watchlistKeys.has(compositeKey), `Título duplicado na lista de interesse: "${item.title}".`);
        watchlistKeys.add(compositeKey);
        if (itemMediaType === "movie") {
            watchlistMovieTmdbIds.add(item.tmdbId);
        }

        assert(isNonEmptyString(item.title), "Item da lista com título inválido.");
        assert(item.title.length <= TITLE_MAX, `Título excede ${TITLE_MAX} caracteres.`);
        assert(
            typeof item.posterPath === "string" && item.posterPath.length <= URL_MAX,
            `Caminho do pôster excede ${URL_MAX} caracteres.`
        );
        validateGenres(item.genres);
    }

    // Validação retrocompatível: apenas FILMES não podem coexistir simultaneamente na watchlist.
    // Séries de TV podem permanecer na lista mesmo após assistir temporadas (R4).
    for (const review of data.reviews!) {
        const isTv = review.mediaType === "tv";
        if (!isTv && watchlistMovieTmdbIds.has(review.tmdbId)) {
            throw new Error(`O filme "${review.title}" não pode estar simultaneamente assistido e na lista de interesse.`);
        }
    }

    // Validação opcional de seriesProgress (presente na v2, ausente na v1)
    if (data.seriesProgress !== undefined) {
        assert(Array.isArray(data.seriesProgress), "Campo seriesProgress deve ser uma lista.");
        const spIds = new Set<string>();
        for (const sp of data.seriesProgress) {
            assert(isNonEmptyString(sp.id), "Série em andamento com ID inválido.");
            assert(!spIds.has(sp.id), `ID duplicado em seriesProgress: "${sp.id}".`);
            spIds.add(sp.id);
            assert(isNonEmptyString(sp.tmdbId), "Série em andamento sem ID TMDB.");
            assert(isNonEmptyString(sp.title), "Série em andamento sem título.");
            validateGenres(sp.genres);

            if (sp.checkins) {
                assert(Array.isArray(sp.checkins), `Checkins inválidos na série "${sp.title}".`);
                for (const c of sp.checkins) {
                    assert(isValidDateString(c.dateWatched), `Data de checkin inválida em "${sp.title}".`);
                    assert(typeof c.episodeStart === "number" && c.episodeStart >= 1, "Episódio inicial inválido.");
                    assert(typeof c.episodeEnd === "number" && c.episodeEnd >= c.episodeStart, "Episódio final inválido.");
                }
            }
        }
    }

    // Validação opcional de collections (retrocompatível com backups v1/v2 sem coleções)
    if (data.collections !== undefined) {
        assert(Array.isArray(data.collections), "Campo collections deve ser uma lista.");
        const colIds = new Set<string>();
        for (const col of data.collections) {
            assert(isNonEmptyString(col.id), "Coleção com ID inválido.");
            assert(!colIds.has(col.id), `ID duplicado em collections: "${col.id}".`);
            colIds.add(col.id);
            assert(isNonEmptyString(col.name), "Coleção sem nome.");
            assert(Array.isArray(col.items), `Itens inválidos na coleção "${col.name}".`);
        }
    }
}

/**
 * Importa dados de um backup JSON, substituindo todo o conteúdo atual do banco.
 * A operação é atômica: ou tudo é importado, ou nada muda.
 */
export async function importData(
    raw: unknown
): Promise<{ users: number; reviews: number; watchlist: number; seriesProgress: number }> {
    let serialized: string;
    try {
        serialized = JSON.stringify(raw);
    } catch {
        throw new Error("Arquivo de importação inválido.");
    }
    assert(
        Buffer.byteLength(serialized, "utf8") <= MAX_IMPORT_BYTES,
        "Arquivo de importação excede o limite máximo de 10 MB."
    );

    validateImportData(raw);

    const firstUser = raw.users[0];
    const seriesList = Array.isArray(raw.seriesProgress) ? raw.seriesProgress : [];
    const collectionsList = Array.isArray(raw.collections) ? raw.collections : [];

    await prisma.$transaction([
        prisma.collectionItem.deleteMany(),
        prisma.collection.deleteMany(),
        prisma.seriesCheckin.deleteMany(),
        prisma.seriesProgress.deleteMany(),
        prisma.movieReview.deleteMany(),
        prisma.watchlistItem.deleteMany(),
        prisma.user.deleteMany(),
        ...raw.users.map((user) =>
            prisma.user.create({
                data: {
                    id: user.id,
                    name: user.name.trim(),
                    avatarUrl: user.avatarUrl || DEFAULT_AVATAR
                }
            })
        ),
        ...raw.watchlist.map((item) =>
            prisma.watchlistItem.create({
                data: {
                    id: item.id,
                    tmdbId: item.tmdbId,
                    title: item.title,
                    posterPath: item.posterPath,
                    genres: JSON.stringify(item.genres ?? []),
                    runtime: typeof item.runtime === "number" && item.runtime > 0 ? item.runtime : null,
                    releaseDate: item.releaseDate || null,
                    overview: item.overview || null,
                    mediaType: item.mediaType || "movie",
                    numberOfSeasons: item.numberOfSeasons ?? null,
                    numberOfEpisodes: item.numberOfEpisodes ?? null,
                    votedByIds: JSON.stringify(
                        Array.isArray(item.votedByIds)
                            ? item.votedByIds.filter((uid) => raw.users.some((u) => u.id === uid))
                            : []
                    ),
                    watchProviders: Array.isArray(item.watchProviders)
                        ? JSON.stringify(sanitizeWatchProviders(item.watchProviders))
                        : null,
                    providersUpdatedAt: item.providersUpdatedAt
                        ? new Date(item.providersUpdatedAt)
                        : null,
                    addedById: item.addedById && raw.users.some((u) => u.id === item.addedById) ? item.addedById : firstUser.id
                }
            })
        ),
        ...raw.reviews.map((review) =>
            prisma.movieReview.create({
                data: {
                    id: review.id,
                    tmdbId: review.tmdbId,
                    title: review.title,
                    posterPath: review.posterPath,
                    dateWatched: review.dateWatched,
                    ratingUser1: review.ratingUser1,
                    ratingUser2: review.ratingUser2,
                    textReview: review.textReview || (review.textReviewUser1 ?? review.textReviewUser2 ?? ""),
                    textReviewUser1: review.textReviewUser1?.trim() || null,
                    textReviewUser2: review.textReviewUser2?.trim() || null,
                    genres: JSON.stringify(review.genres ?? []),
                    platform: review.platform?.trim() || null,
                    runtime: typeof review.runtime === "number" && review.runtime > 0 ? review.runtime : null,
                    releaseDate: review.releaseDate || null,
                    overview: review.overview || null,
                    directors: Array.isArray(review.directors)
                        ? JSON.stringify(sanitizeStringList(review.directors, 5, 100))
                        : null,
                    cast: Array.isArray(review.cast)
                        ? JSON.stringify(sanitizeStringList(review.cast, 10, 100))
                        : null,
                    originCountries: Array.isArray(review.originCountries)
                        ? JSON.stringify(sanitizeCountryCodes(review.originCountries))
                        : null,
                    originalLanguage: sanitizeLanguageCode(review.originalLanguage),
                    recommendedById: review.recommendedById,
                    mediaType: review.mediaType || "movie",
                    seasonNumber: review.seasonNumber ?? null,
                    seasonName: review.seasonName ?? null,
                    totalEpisodes: review.totalEpisodes ?? null,
                    episodesWatched: review.episodesWatched ?? null,
                    runtimePerEpisode: review.runtimePerEpisode ?? null,
                    watchedDates: Array.isArray(review.watchedDates)
                        ? JSON.stringify([...review.watchedDates].sort())
                        : (review.watchedDates || null),
                    status: review.status || "completed",
                    abandonedReason: review.abandonedReason || null,
                    seriesProgressId: review.seriesProgressId || null
                }
            })
        ),
        ...seriesList.map((sp) =>
            prisma.seriesProgress.create({
                data: {
                    id: sp.id,
                    tmdbId: sp.tmdbId,
                    title: sp.title,
                    posterPath: sp.posterPath,
                    backdropPath: sp.backdropPath || null,
                    genres: JSON.stringify(sp.genres ?? []),
                    overview: sp.overview || null,
                    firstAirDate: sp.firstAirDate || null,
                    seasonNumber: sp.seasonNumber ?? 1,
                    seasonName: sp.seasonName || `${sp.seasonNumber ?? 1}ª Temporada`,
                    totalEpisodes: sp.totalEpisodes ?? 1,
                    currentEpisode: sp.currentEpisode ?? 0,
                    runtimePerEpisode: sp.runtimePerEpisode ?? 45,
                    platform: sp.platform || null,
                    status: sp.status || "watching",
                    checkins: sp.checkins && sp.checkins.length > 0 ? {
                        create: sp.checkins.map((c) => ({
                            id: c.id,
                            dateWatched: c.dateWatched,
                            episodeStart: c.episodeStart,
                            episodeEnd: c.episodeEnd,
                            episodeTag: c.episodeTag
                        }))
                    } : undefined
                }
            })
        ),
        ...collectionsList.map((col) =>
            prisma.collection.create({
                data: {
                    id: col.id,
                    name: col.name.trim(),
                    description: col.description?.trim() || null,
                    color: VALID_COLLECTION_COLORS.has(col.color as CollectionColor)
                        ? col.color
                        : "indigo",
                    icon: VALID_COLLECTION_ICONS.has(col.icon as CollectionIcon)
                        ? col.icon
                        : "folder",
                    items:
                        col.items && col.items.length > 0
                            ? {
                                  create: col.items.map((it, idx) => ({
                                      id: it.id,
                                      tmdbId: it.tmdbId,
                                      mediaType: it.mediaType === "tv" ? "tv" : "movie",
                                      title: it.title,
                                      posterPath: it.posterPath || "",
                                      releaseDate: it.releaseDate || null,
                                      genres: JSON.stringify(it.genres ?? []),
                                      runtime:
                                          typeof it.runtime === "number" && it.runtime > 0
                                              ? it.runtime
                                              : null,
                                      position: typeof it.position === "number" ? it.position : idx
                                  }))
                              }
                            : undefined
                }
            })
        )
    ]);

    revalidatePath("/");
    revalidatePath("/lista-de-interesse");
    revalidatePath("/colecoes");
    revalidatePath("/perfis");
    revalidatePath("/configuracoes");

    return {
        users: raw.users.length,
        reviews: raw.reviews.length,
        watchlist: raw.watchlist.length,
        seriesProgress: seriesList.length
    };
}

/**
 * Gera um backup físico do banco SQLite (via VACUUM INTO) e retorna
 * o conteúdo do arquivo em base64 para download no cliente.
 */
export async function backupDatabase(): Promise<string> {
    const os = await import("os");
    const fs = await import("fs/promises");
    const path = await import("path");

    const target = path.join(os.tmpdir(), `nossosmomentos-backup-${Date.now()}.db`);
    const safeTarget = target.replace(/'/g, "''");

    try {
        await prisma.$executeRawUnsafe(`VACUUM INTO '${safeTarget}'`);
        const buffer = await fs.readFile(target);
        return buffer.toString("base64");
    } finally {
        await fs.unlink(target).catch(() => undefined);
    }
}

/**
 * Mescla dados de um backup JSON com os dados existentes no banco.
 * Mantém os dados atuais e adiciona apenas obras e avaliações que ainda não existem.
 */
export async function mergeData(
    raw: unknown
): Promise<{ addedReviews: number; addedWatchlist: number; addedSeriesProgress: number }> {
    let serialized: string;
    try {
        serialized = JSON.stringify(raw);
    } catch {
        throw new Error("Arquivo de importação inválido.");
    }
    assert(
        Buffer.byteLength(serialized, "utf8") <= MAX_IMPORT_BYTES,
        "Arquivo de importação excede o limite máximo de 10 MB."
    );

    validateImportData(raw);

    const [
        currentUsers,
        currentReviews,
        currentWatchlist,
        currentProgress,
        currentCheckins,
        currentCollections,
        currentCollectionItems
    ] = await Promise.all([
        prisma.user.findMany(),
        prisma.movieReview.findMany(),
        prisma.watchlistItem.findMany(),
        prisma.seriesProgress.findMany(),
        prisma.seriesCheckin.findMany({ select: { id: true } }),
        prisma.collection.findMany({ select: { id: true, name: true } }),
        prisma.collectionItem.findMany({ select: { id: true } })
    ]);

    assert(
        currentUsers.length === 2,
        "A aplicação deve ter dois usuários configurados para mesclar dados."
    );

    const existingReviewIds = new Set(currentReviews.map((r) => r.id));
    const existingWatchlistIds = new Set(currentWatchlist.map((w) => w.id));
    const existingProgressIds = new Set(currentProgress.map((p) => p.id));
    const existingCheckinIds = new Set(currentCheckins.map((c) => c.id));

    const existingReviewKeys = new Set<string>();
    for (const r of currentReviews) {
        existingReviewKeys.add(`${r.tmdbId}_${r.dateWatched}`);
        if (r.mediaType === "tv") {
            existingReviewKeys.add(`${r.tmdbId}_s${r.seasonNumber ?? 0}_${r.dateWatched}`);
        }
    }
    const existingWatchlistKeys = new Set(
        currentWatchlist.map((w) => `${w.mediaType === "tv" ? "tv" : "movie"}:${w.tmdbId}`)
    );
    const allWatchedMovieTmdbIds = new Set(
        currentReviews.filter((r) => r.mediaType !== "tv").map((r) => r.tmdbId)
    );

    const importUser1Id = raw.users[0]?.id;
    const defaultRecommenderId = currentUsers[0].id;
    const secondRecommenderId = currentUsers[1].id;

    const newReviews = raw.reviews.filter((r) => {
        if (r.mediaType === "tv" && r.seasonNumber !== undefined && r.seasonNumber !== null) {
            return !existingReviewKeys.has(`${r.tmdbId}_s${r.seasonNumber}_${r.dateWatched}`);
        }
        return !existingReviewKeys.has(`${r.tmdbId}_${r.dateWatched}`);
    });

    const newWatchlist = raw.watchlist.filter((w) => {
        const key = `${w.mediaType === "tv" ? "tv" : "movie"}:${w.tmdbId}`;
        if (existingWatchlistKeys.has(key)) return false;
        if (w.mediaType !== "tv" && allWatchedMovieTmdbIds.has(w.tmdbId)) return false;
        return true;
    });

    const existingProgressKeys = new Set(
        currentProgress.map((p) => `${p.tmdbId}_s${p.seasonNumber}`)
    );
    const newSeriesProgress = (raw.seriesProgress ?? []).filter(
        (sp) => !existingProgressKeys.has(`${sp.tmdbId}_s${sp.seasonNumber}`)
    );

    const existingCollectionIds = new Set(currentCollections.map((c) => c.id));
    const existingCollectionNames = new Set(
        currentCollections.map((c) => c.name.trim().toLowerCase())
    );
    const existingCollectionItemIds = new Set(currentCollectionItems.map((ci) => ci.id));
    const newCollections = (raw.collections ?? []).filter(
        (c) => !existingCollectionNames.has(c.name.trim().toLowerCase())
    );

    await prisma.$transaction([
        ...newReviews.map((review) => {
            const recommenderId =
                review.recommendedById === importUser1Id
                    ? defaultRecommenderId
                    : secondRecommenderId;
            const safeId = review.id && !existingReviewIds.has(review.id) ? review.id : undefined;
            if (safeId) existingReviewIds.add(safeId);

            return prisma.movieReview.create({
                data: {
                    ...(safeId ? { id: safeId } : {}),
                    tmdbId: review.tmdbId,
                    title: review.title,
                    posterPath: review.posterPath,
                    dateWatched: review.dateWatched,
                    ratingUser1: review.ratingUser1,
                    ratingUser2: review.ratingUser2,
                    textReview: review.textReview || (review.textReviewUser1 ?? review.textReviewUser2 ?? ""),
                    textReviewUser1: review.textReviewUser1?.trim() || null,
                    textReviewUser2: review.textReviewUser2?.trim() || null,
                    genres: JSON.stringify(review.genres ?? []),
                    platform: review.platform?.trim() || null,
                    runtime: typeof review.runtime === "number" && review.runtime > 0 ? review.runtime : null,
                    releaseDate: review.releaseDate || null,
                    overview: review.overview || null,
                    directors: Array.isArray(review.directors)
                        ? JSON.stringify(sanitizeStringList(review.directors, 5, 100))
                        : null,
                    cast: Array.isArray(review.cast)
                        ? JSON.stringify(sanitizeStringList(review.cast, 10, 100))
                        : null,
                    originCountries: Array.isArray(review.originCountries)
                        ? JSON.stringify(sanitizeCountryCodes(review.originCountries))
                        : null,
                    originalLanguage: sanitizeLanguageCode(review.originalLanguage),
                    recommendedById: recommenderId,
                    mediaType: review.mediaType || "movie",
                    seasonNumber: review.seasonNumber ?? null,
                    seasonName: review.seasonName ?? null,
                    totalEpisodes: review.totalEpisodes ?? null,
                    episodesWatched: review.episodesWatched ?? null,
                    runtimePerEpisode: review.runtimePerEpisode ?? null,
                    watchedDates: Array.isArray(review.watchedDates)
                        ? JSON.stringify([...review.watchedDates].sort())
                        : (review.watchedDates || null),
                    status: review.status || "completed",
                    abandonedReason: review.abandonedReason || null,
                    seriesProgressId: review.seriesProgressId || null
                }
            });
        }),
        ...newWatchlist.map((item) => {
            const addedBy =
                item.addedById && item.addedById === importUser1Id
                    ? defaultRecommenderId
                    : item.addedById
                    ? secondRecommenderId
                    : defaultRecommenderId;
            const safeId = item.id && !existingWatchlistIds.has(item.id) ? item.id : undefined;
            if (safeId) existingWatchlistIds.add(safeId);

            return prisma.watchlistItem.create({
                data: {
                    ...(safeId ? { id: safeId } : {}),
                    tmdbId: item.tmdbId,
                    title: item.title,
                    posterPath: item.posterPath,
                    genres: JSON.stringify(item.genres ?? []),
                    runtime: typeof item.runtime === "number" && item.runtime > 0 ? item.runtime : null,
                    releaseDate: item.releaseDate || null,
                    overview: item.overview || null,
                    mediaType: item.mediaType || "movie",
                    numberOfSeasons: item.numberOfSeasons ?? null,
                    numberOfEpisodes: item.numberOfEpisodes ?? null,
                    votedByIds: JSON.stringify(
                        Array.isArray(item.votedByIds)
                            ? Array.from(
                                  new Set(
                                      item.votedByIds.map((uid) =>
                                          uid === importUser1Id
                                              ? defaultRecommenderId
                                              : secondRecommenderId
                                      )
                                  )
                              )
                            : []
                    ),
                    watchProviders: Array.isArray(item.watchProviders)
                        ? JSON.stringify(sanitizeWatchProviders(item.watchProviders))
                        : null,
                    providersUpdatedAt: item.providersUpdatedAt
                        ? new Date(item.providersUpdatedAt)
                        : null,
                    addedById: addedBy
                }
            });
        }),
        ...newSeriesProgress.map((sp) => {
            const safeSpId = sp.id && !existingProgressIds.has(sp.id) ? sp.id : undefined;
            if (safeSpId) existingProgressIds.add(safeSpId);

            return prisma.seriesProgress.create({
                data: {
                    ...(safeSpId ? { id: safeSpId } : {}),
                    tmdbId: sp.tmdbId,
                    title: sp.title,
                    posterPath: sp.posterPath,
                    backdropPath: sp.backdropPath || null,
                    genres: JSON.stringify(sp.genres ?? []),
                    overview: sp.overview || null,
                    firstAirDate: sp.firstAirDate || null,
                    seasonNumber: sp.seasonNumber ?? 1,
                    seasonName: sp.seasonName || `${sp.seasonNumber ?? 1}ª Temporada`,
                    totalEpisodes: sp.totalEpisodes ?? 1,
                    currentEpisode: sp.currentEpisode ?? 0,
                    runtimePerEpisode: sp.runtimePerEpisode ?? 45,
                    platform: sp.platform || null,
                    status: sp.status || "watching",
                    checkins: sp.checkins && sp.checkins.length > 0 ? {
                        create: sp.checkins.map((c) => {
                            const safeCheckinId =
                                c.id && !existingCheckinIds.has(c.id) ? c.id : undefined;
                            if (safeCheckinId) existingCheckinIds.add(safeCheckinId);
                            return {
                                ...(safeCheckinId ? { id: safeCheckinId } : {}),
                                dateWatched: c.dateWatched,
                                episodeStart: c.episodeStart,
                                episodeEnd: c.episodeEnd,
                                episodeTag: c.episodeTag
                            };
                        })
                    } : undefined
                }
            });
        }),
        ...newCollections.map((col) => {
            const safeColId = col.id && !existingCollectionIds.has(col.id) ? col.id : undefined;
            if (safeColId) existingCollectionIds.add(safeColId);
            return prisma.collection.create({
                data: {
                    ...(safeColId ? { id: safeColId } : {}),
                    name: col.name.trim(),
                    description: col.description?.trim() || null,
                    color: VALID_COLLECTION_COLORS.has(col.color as CollectionColor)
                        ? col.color
                        : "indigo",
                    icon: VALID_COLLECTION_ICONS.has(col.icon as CollectionIcon)
                        ? col.icon
                        : "folder",
                    items:
                        col.items && col.items.length > 0
                            ? {
                                  create: col.items.map((it, idx) => {
                                      const safeItemId =
                                          it.id && !existingCollectionItemIds.has(it.id)
                                              ? it.id
                                              : undefined;
                                      if (safeItemId) existingCollectionItemIds.add(safeItemId);
                                      return {
                                          ...(safeItemId ? { id: safeItemId } : {}),
                                          tmdbId: it.tmdbId,
                                          mediaType: it.mediaType === "tv" ? "tv" : "movie",
                                          title: it.title,
                                          posterPath: it.posterPath || "",
                                          releaseDate: it.releaseDate || null,
                                          genres: JSON.stringify(it.genres ?? []),
                                          runtime:
                                              typeof it.runtime === "number" && it.runtime > 0
                                                  ? it.runtime
                                                  : null,
                                          position:
                                              typeof it.position === "number" ? it.position : idx
                                      };
                                  })
                              }
                            : undefined
                }
            });
        })
    ]);

    revalidatePath("/");
    revalidatePath("/lista-de-interesse");
    revalidatePath("/colecoes");
    revalidatePath("/perfis");
    revalidatePath("/configuracoes");

    return {
        addedReviews: newReviews.length,
        addedWatchlist: newWatchlist.length,
        addedSeriesProgress: newSeriesProgress.length
    };
}

/**
 * Remove todos os dados do banco (reviews, watchlist e usuários),
 * permitindo recomeçar o onboarding do zero.
 */
export async function resetDatabase(): Promise<void> {
    await prisma.$transaction([
        prisma.collectionItem.deleteMany(),
        prisma.collection.deleteMany(),
        prisma.seriesCheckin.deleteMany(),
        prisma.seriesProgress.deleteMany(),
        prisma.movieReview.deleteMany(),
        prisma.watchlistItem.deleteMany(),
        prisma.user.deleteMany()
    ]);

    revalidatePath("/");
    revalidatePath("/lista-de-interesse");
    revalidatePath("/colecoes");
    revalidatePath("/perfis");
    revalidatePath("/configuracoes");
}

/**
 * Verifica se a chave do TMDB está configurada no ambiente.
 */
export async function checkTmdbStatus(): Promise<{ configured: boolean; message: string }> {
    const key = process.env.TMDB_API_KEY || process.env.NEXT_PUBLIC_TMDB_API_KEY;
    const token = process.env.TMDB_READ_ACCESS_TOKEN;

    if (key && key !== "sua_chave_tmdb_aqui" && key.trim() !== "") {
        return { configured: true, message: "Chave TMDB API ativa" };
    }
    if (token && token.trim() !== "") {
        return { configured: true, message: "Bearer token TMDB ativo" };
    }

    return { configured: false, message: "Chave TMDB não configurada (usando placeholder)" };
}
