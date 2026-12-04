import type {
    MediaType,
    Movie,
    TmdbCollectionDetail,
    TmdbCollectionSummary,
    TrailerVideo,
    TvSeason,
    TvShow,
    WatchProvider
} from "@/types";
import { dedupeWatchProviders } from "@/lib/providers";

const TMDB_API_KEY = process.env.TMDB_API_KEY || process.env.NEXT_PUBLIC_TMDB_API_KEY;
const TMDB_READ_ACCESS_TOKEN = process.env.TMDB_READ_ACCESS_TOKEN;
const TMDB_BASE_URL = "https://api.themoviedb.org/3";

interface TMDBCreditsPayload {
    cast?: Array<{
        id?: number;
        name?: string;
        order?: number;
    }>;
    crew?: Array<{
        id?: number;
        name?: string;
        job?: string;
        department?: string;
    }>;
}

interface TMDBMovieResult {
    id: number;
    title: string;
    poster_path: string | null;
    backdrop_path?: string | null;
    release_date: string;
    overview?: string;
    genre_ids?: number[];
    genres?: { id: number; name: string }[];
    runtime?: number;
    original_language?: string;
    origin_country?: string[];
    production_countries?: Array<{ iso_3166_1: string; name?: string }>;
    credits?: TMDBCreditsPayload;
}

interface TMDBTvResult {
    id: number;
    name: string;
    original_name?: string;
    poster_path: string | null;
    backdrop_path?: string | null;
    first_air_date: string;
    overview?: string;
    genre_ids?: number[];
    genres?: { id: number; name: string }[];
    number_of_seasons?: number;
    number_of_episodes?: number;
    episode_run_time?: number[];
    original_language?: string;
    origin_country?: string[];
    production_countries?: Array<{ iso_3166_1: string; name?: string }>;
    created_by?: Array<{ id?: number; name?: string }>;
    credits?: TMDBCreditsPayload;
    last_episode_to_air?: {
        id: number;
        name: string;
        runtime?: number | null;
        episode_number: number;
        season_number: number;
    } | null;
    next_episode_to_air?: {
        id: number;
        name: string;
        runtime?: number | null;
        episode_number: number;
        season_number: number;
    } | null;
    seasons?: Array<{
        id: number;
        name: string;
        overview: string;
        poster_path: string | null;
        season_number: number;
        episode_count: number;
        air_date?: string | null;
    }>;
}

interface TMDBMultiResult {
    id: number;
    media_type: "movie" | "tv" | "person";
    title?: string;
    name?: string;
    poster_path: string | null;
    backdrop_path?: string | null;
    release_date?: string;
    first_air_date?: string;
    overview?: string;
    genre_ids?: number[];
    genres?: { id: number; name: string }[];
}

const GENRE_MAP: Record<number, string> = {
    // Filmes & Geral
    28: "Ação",
    12: "Aventura",
    16: "Animação",
    35: "Comédia",
    80: "Crime",
    99: "Documentário",
    18: "Drama",
    10751: "Família",
    14: "Fantasia",
    36: "História",
    27: "Terror",
    10402: "Música",
    9648: "Mistério",
    10749: "Romance",
    878: "Ficção Científica",
    10770: "Cinema TV",
    53: "Suspense",
    10752: "Guerra",
    37: "Faroeste",
    // Séries de TV (IDs 10759..10768)
    10759: "Ação e Aventura",
    10762: "Infantil",
    10763: "Notícias",
    10764: "Reality Show",
    10765: "Ficção Científica e Fantasia",
    10766: "Novela",
    10767: "Talk Show",
    10768: "Guerra e Política"
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const inFlightTmdbRequests = new Map<string, Promise<any>>();
const TMDB_TIMEOUT_MS = 10_000;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function tmdbFetch(path: string, params: Record<string, string> = {}): Promise<any> {
    const url = new URL(`${TMDB_BASE_URL}${path}`);
    Object.entries(params)
        .sort(([a], [b]) => a.localeCompare(b))
        .forEach(([key, value]) => url.searchParams.set(key, value));

    const headers: Record<string, string> = {
        accept: "application/json"
    };

    // Preferimos a API Key (v3) que está funcionando; usamos o Bearer token apenas como fallback
    if (TMDB_API_KEY) {
        url.searchParams.set("api_key", TMDB_API_KEY);
    } else if (TMDB_READ_ACCESS_TOKEN) {
        headers.authorization = `Bearer ${TMDB_READ_ACCESS_TOKEN}`;
    }

    const requestKey = url.toString();
    const existing = inFlightTmdbRequests.get(requestKey);
    if (existing) {
        return existing;
    }

    const promise = (async () => {
        const res = await fetch(url, {
            headers,
            signal: AbortSignal.timeout(TMDB_TIMEOUT_MS),
            next: { revalidate: 3600 }
        });

        if (!res.ok) {
            throw new Error(`TMDB API error: ${res.status} ${res.statusText}`);
        }

        return res.json();
    })().finally(() => {
        inFlightTmdbRequests.delete(requestKey);
    });

    inFlightTmdbRequests.set(requestKey, promise);
    return promise;
}

function extractUniqueStrings(values: Array<string | undefined | null>, limit: number): string[] {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const raw of values) {
        const clean = raw?.trim();
        if (!clean) continue;
        const key = clean.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        result.push(clean);
        if (result.length >= limit) break;
    }
    return result;
}

function extractCountries(
    originCountry?: string[],
    productionCountries?: Array<{ iso_3166_1: string }>
): string[] {
    const fromProd = (productionCountries ?? []).map((c) => c.iso_3166_1?.toUpperCase());
    const fromOrigin = (originCountry ?? []).map((c) => c?.toUpperCase());
    const raw = fromProd.length > 0 ? fromProd : fromOrigin;
    return extractUniqueStrings(
        raw.filter((c): c is string => Boolean(c && /^[A-Z]{2}$/.test(c))),
        5
    );
}

function mapMovie(movie: TMDBMovieResult): Movie {
    const genres = movie.genres
        ? movie.genres.map((g) => g.name)
        : (movie.genre_ids ?? [])
            .map((id) => GENRE_MAP[id])
            .filter((name): name is string => Boolean(name));

    const directors = movie.credits?.crew
        ? extractUniqueStrings(
              movie.credits.crew
                  .filter((c) => c.job === "Director")
                  .map((c) => c.name),
              3
          )
        : undefined;

    const cast = movie.credits?.cast
        ? extractUniqueStrings(
              [...movie.credits.cast]
                  .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
                  .map((c) => c.name),
              6
          )
        : undefined;

    const originCountries =
        movie.production_countries || movie.origin_country
            ? extractCountries(movie.origin_country, movie.production_countries)
            : undefined;

    return {
        id: String(movie.id),
        title: movie.title,
        poster_path: movie.poster_path ?? "",
        backdrop_path: movie.backdrop_path ?? null,
        release_date: movie.release_date || "",
        genres,
        overview: movie.overview || undefined,
        runtime: typeof movie.runtime === "number" && movie.runtime > 0 ? movie.runtime : undefined,
        directors,
        cast,
        originCountries,
        originalLanguage: movie.original_language || null,
        mediaType: "movie"
    };
}

function mapTv(tv: TMDBTvResult): TvShow {
    const genres = tv.genres
        ? tv.genres.map((g) => g.name)
        : (tv.genre_ids ?? [])
            .map((id) => GENRE_MAP[id])
            .filter((name): name is string => Boolean(name));

    let runtimePerEpisode: number | undefined = undefined;
    if (Array.isArray(tv.episode_run_time) && tv.episode_run_time.length > 0 && tv.episode_run_time[0] > 0) {
        runtimePerEpisode = tv.episode_run_time[0];
    } else if (tv.last_episode_to_air?.runtime && tv.last_episode_to_air.runtime > 0) {
        runtimePerEpisode = tv.last_episode_to_air.runtime;
    } else if (tv.next_episode_to_air?.runtime && tv.next_episode_to_air.runtime > 0) {
        runtimePerEpisode = tv.next_episode_to_air.runtime;
    }

    const seasons: TvSeason[] | undefined = tv.seasons
        ? tv.seasons
              .map((s) => ({
                  id: s.id,
                  name: s.name || `Temporada ${s.season_number}`,
                  overview: s.overview || "",
                  poster_path: s.poster_path ?? tv.poster_path ?? "",
                  season_number: s.season_number,
                  episode_count: s.episode_count ?? 0,
                  air_date: s.air_date ?? null
              }))
              .sort((a, b) => a.season_number - b.season_number)
        : undefined;

    const creators = tv.created_by
        ? extractUniqueStrings(
              tv.created_by.map((c) => c.name),
              3
          )
        : undefined;
    const directorsFromCrew =
        (!creators || creators.length === 0) && tv.credits?.crew
            ? extractUniqueStrings(
                  tv.credits.crew
                      .filter((c) => c.job === "Director" || c.job === "Executive Producer")
                      .map((c) => c.name),
                  3
              )
            : undefined;
    const directors = creators && creators.length > 0 ? creators : directorsFromCrew;

    const cast = tv.credits?.cast
        ? extractUniqueStrings(
              [...tv.credits.cast]
                  .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
                  .map((c) => c.name),
              6
          )
        : undefined;

    const originCountries =
        tv.origin_country || tv.production_countries
            ? extractCountries(tv.origin_country, tv.production_countries)
            : undefined;

    return {
        id: String(tv.id),
        title: tv.name,
        name: tv.name,
        poster_path: tv.poster_path ?? "",
        backdrop_path: tv.backdrop_path ?? null,
        release_date: tv.first_air_date || "",
        first_air_date: tv.first_air_date || "",
        genres,
        overview: tv.overview || undefined,
        directors,
        cast,
        originCountries,
        originalLanguage: tv.original_language || null,
        mediaType: "tv",
        numberOfSeasons: tv.number_of_seasons,
        numberOfEpisodes: tv.number_of_episodes,
        runtimePerEpisode,
        runtime: runtimePerEpisode ?? 45,
        seasons
    };
}

/**
 * Busca filmes pelo nome (search)
 */
export async function searchMovies(query: string): Promise<Movie[]> {
    if (!query.trim()) return [];

    const data = await tmdbFetch("/search/movie", {
        query: query.trim(),
        language: "pt-BR",
        include_adult: "false",
        page: "1"
    });

    return (data.results ?? []).slice(0, 8).map(mapMovie);
}

/**
 * Retorna os detalhes de um filme específico pelo ID (incluindo créditos: direção e elenco)
 */
export async function getMovieDetails(id: string | number): Promise<Movie> {
    const data = await tmdbFetch(`/movie/${id}`, {
        language: "pt-BR",
        append_to_response: "credits"
    });

    return mapMovie(data);
}

/**
 * Busca séries pelo nome (search)
 */
export async function searchTv(query: string): Promise<TvShow[]> {
    if (!query.trim()) return [];

    const data = await tmdbFetch("/search/tv", {
        query: query.trim(),
        language: "pt-BR",
        include_adult: "false",
        page: "1"
    });

    return (data.results ?? []).slice(0, 8).map(mapTv);
}

/**
 * Retorna os detalhes de uma série específica pelo ID (incluindo temporadas, duração por episódio e créditos)
 */
export async function getTvDetails(id: string | number): Promise<TvShow> {
    const data = await tmdbFetch(`/tv/${id}`, {
        language: "pt-BR",
        append_to_response: "credits"
    });

    return mapTv(data);
}

/**
 * Busca combinada (filmes e séries), filtrando pessoas
 */
export async function searchMulti(query: string): Promise<Movie[]> {
    if (!query.trim()) return [];

    const data = await tmdbFetch("/search/multi", {
        query: query.trim(),
        language: "pt-BR",
        include_adult: "false",
        page: "1"
    });

    const items: Movie[] = [];
    for (const item of (data.results ?? []) as TMDBMultiResult[]) {
        if (item.media_type === "movie") {
            items.push(mapMovie(item as TMDBMovieResult));
        } else if (item.media_type === "tv") {
            items.push(mapTv(item as TMDBTvResult));
        }
        if (items.length >= 8) break;
    }

    return items;
}

interface TMDBWatchProviderItem {
    provider_id: number;
    provider_name: string;
    logo_path: string | null;
    display_priority?: number;
}

/**
 * Retorna apenas os streamings de assinatura (flatrate) disponíveis no Brasil via TMDB.
 */
export async function getWatchProvidersBr(
    id: string | number,
    mediaType: MediaType = "movie"
): Promise<WatchProvider[]> {
    const endpoint = mediaType === "tv" ? `/tv/${id}/watch/providers` : `/movie/${id}/watch/providers`;
    const data = await tmdbFetch(endpoint);
    const br = data?.results?.BR;
    const flatrate: TMDBWatchProviderItem[] = Array.isArray(br?.flatrate) ? br.flatrate : [];

    // Ordena por prioridade e remove variantes duplicadas (ex: Amazon Channel, Premium, with Ads)
    const sorted = [...flatrate].sort(
        (a, b) => (a.display_priority ?? 999) - (b.display_priority ?? 999)
    );
    const mapped: WatchProvider[] = sorted
        .filter((p): p is TMDBWatchProviderItem & { logo_path: string } =>
            Boolean(p.logo_path && p.provider_name)
        )
        .map((p) => ({
            id: p.provider_id,
            name: p.provider_name,
            logoPath: p.logo_path
        }));

    return dedupeWatchProviders(mapped);
}

interface TMDBVideoItem {
    key: string;
    name: string;
    site: string;
    type: string;
    official?: boolean;
    iso_639_1?: string;
}

function pickBestYoutubeTrailer(videos: TMDBVideoItem[]): TrailerVideo | null {
    const yt = videos.filter(
        (v) => v.site === "YouTube" && typeof v.key === "string" && /^[A-Za-z0-9_-]{6,20}$/.test(v.key)
    );
    if (yt.length === 0) return null;

    const score = (v: TMDBVideoItem): number => {
        let s = 0;
        if (v.type === "Trailer") s += 100;
        else if (v.type === "Teaser") s += 50;
        if (v.official) s += 20;
        return s;
    };

    const best = [...yt].sort((a, b) => score(b) - score(a))[0];
    return {
        key: best.key,
        name: best.name,
        site: best.site,
        type: best.type,
        language: best.iso_639_1
    };
}

/**
 * Busca o melhor trailer oficial no YouTube (prioriza pt-BR e faz fallback para en-US).
 */
export async function getTrailerVideo(
    id: string | number,
    mediaType: MediaType = "movie"
): Promise<TrailerVideo | null> {
    const endpoint = mediaType === "tv" ? `/tv/${id}/videos` : `/movie/${id}/videos`;

    const ptData = await tmdbFetch(endpoint, { language: "pt-BR" });
    const ptBest = pickBestYoutubeTrailer(Array.isArray(ptData?.results) ? ptData.results : []);
    if (ptBest) return ptBest;

    const enData = await tmdbFetch(endpoint, { language: "en-US" });
    return pickBestYoutubeTrailer(Array.isArray(enData?.results) ? enData.results : []);
}

/**
 * Busca coleções/sagas oficiais de filmes no TMDB (ex: "Senhor dos Anéis", "Harry Potter")
 */
export async function searchCollections(query: string): Promise<TmdbCollectionSummary[]> {
    if (!query.trim()) return [];

    const data = await tmdbFetch("/search/collection", {
        query: query.trim(),
        language: "pt-BR",
        include_adult: "false",
        page: "1"
    });

    interface TMDBCollectionResult {
        id: number;
        name: string;
        overview?: string;
        poster_path: string | null;
        backdrop_path?: string | null;
    }

    return ((data.results ?? []) as TMDBCollectionResult[]).slice(0, 8).map((c) => ({
        id: String(c.id),
        name: c.name,
        overview: c.overview || undefined,
        posterPath: c.poster_path ?? "",
        backdropPath: c.backdrop_path ?? null
    }));
}

/**
 * Busca os detalhes e todos os filmes de uma coleção oficial do TMDB, ordenados por lançamento.
 */
export async function getCollectionDetails(id: string | number): Promise<TmdbCollectionDetail> {
    const data = await tmdbFetch(`/collection/${id}`, {
        language: "pt-BR"
    });

    const parts = ((data.parts ?? []) as TMDBMovieResult[])
        .map(mapMovie)
        .sort((a, b) => {
            if (!a.release_date && !b.release_date) return 0;
            if (!a.release_date) return 1;
            if (!b.release_date) return -1;
            return a.release_date.localeCompare(b.release_date);
        });

    return {
        id: String(data.id),
        name: data.name || "Coleção",
        overview: data.overview || undefined,
        posterPath: data.poster_path ?? "",
        backdropPath: data.backdrop_path ?? null,
        parts
    };
}

/**
 * Busca recomendações TMDB (em pt-BR) a partir de um filme ou série,
 * com fallback automático para `/similar` quando houver poucos resultados.
 */
export async function getMediaRecommendations(
    id: string | number,
    mediaType: MediaType = "movie",
    limit = 12
): Promise<Movie[]> {
    const base = mediaType === "tv" ? `/tv/${id}` : `/movie/${id}`;
    const mapItem = (raw: TMDBMovieResult | TMDBTvResult): Movie =>
        mediaType === "tv"
            ? mapTv(raw as TMDBTvResult)
            : mapMovie(raw as TMDBMovieResult);

    const seen = new Set<string>();
    const results: Movie[] = [];

    const appendList = (list: unknown) => {
        if (!Array.isArray(list)) return;
        for (const raw of list) {
            if (!raw || typeof raw !== "object") continue;
            const mapped = mapItem(raw as TMDBMovieResult | TMDBTvResult);
            if (!mapped.id || !mapped.title?.trim()) continue;
            if (seen.has(mapped.id)) continue;
            seen.add(mapped.id);
            results.push(mapped);
            if (results.length >= limit) break;
        }
    };

    try {
        const recData = await tmdbFetch(`${base}/recommendations`, {
            language: "pt-BR",
            page: "1"
        });
        appendList(recData?.results);
    } catch {
        // Fallback para /similar abaixo
    }

    if (results.length < Math.min(4, limit)) {
        try {
            const simData = await tmdbFetch(`${base}/similar`, {
                language: "pt-BR",
                page: "1"
            });
            appendList(simData?.results);
        } catch {
            // Retorna o que já foi obtido
        }
    }

    return results;
}
