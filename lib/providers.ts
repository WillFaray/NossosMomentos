import type { WatchProvider } from "@/types";

/**
 * Normaliza o nome de um serviço de streaming para uma chave canônica de marca,
 * agrupando variantes do TMDB como "Paramount Plus", "Paramount+ Amazon Channel",
 * "Paramount Plus Premium", "Netflix Standard with Ads", "Max Amazon Channel", etc.
 */
export function normalizeProviderBrandKey(name: string): string {
    return name
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\b(amazon|apple\s*tv|roku|prime\s*video|claro\s*video|mercado\s*play)\s*(premium\s*)?channels?\b/gi, "")
        .replace(/\b(standard|basic|premium|essential|ultimate|pro|vip)\b/gi, "")
        .replace(/\bwith\s+ads\b/gi, "")
        .replace(/\bplus\b/gi, "+")
        .replace(/\s*\+\s*/g, "+")
        .replace(/[^a-z0-9+]+/g, " ")
        .trim();
}

/**
 * Pontua quão "limpo/principal" é o nome do provedor (menor = melhor).
 * Garante que "Paramount Plus" / "Netflix" vençam "Paramount+ Amazon Channel" ou "Netflix Standard with Ads".
 */
function providerVariantPenalty(name: string): number {
    let penalty = 0;
    if (/channel/i.test(name)) penalty += 100;
    if (/with\s+ads/i.test(name)) penalty += 50;
    if (/\b(premium|standard|basic|essential|ultimate)\b/i.test(name)) penalty += 25;
    return penalty;
}

/**
 * Limpa sufixos poluídos caso o único provedor disponível para uma marca seja uma variante (ex: "Standard with Ads").
 */
export function cleanProviderDisplayName(name: string): string {
    return name
        .replace(/\s+(Standard|Basic)\s+with\s+Ads$/i, "")
        .replace(/\s+with\s+Ads$/i, "")
        .trim();
}

/**
 * Deduplica provedores de streaming pela marca canônica, preservando a ordem de prioridade
 * e escolhendo sempre a variante mais limpa de cada serviço.
 */
export function dedupeWatchProviders(providers: WatchProvider[]): WatchProvider[] {
    if (!Array.isArray(providers) || providers.length === 0) return [];

    const byBrand = new Map<
        string,
        { provider: WatchProvider; firstIndex: number; penalty: number }
    >();

    providers.forEach((p, idx) => {
        if (!p?.name || !p?.logoPath) return;
        const key = normalizeProviderBrandKey(p.name);
        if (!key) return;
        const penalty = providerVariantPenalty(p.name);
        const existing = byBrand.get(key);

        if (!existing) {
            byBrand.set(key, {
                provider: { ...p, name: cleanProviderDisplayName(p.name) },
                firstIndex: idx,
                penalty
            });
        } else if (penalty < existing.penalty) {
            byBrand.set(key, {
                provider: { ...p, name: cleanProviderDisplayName(p.name) },
                firstIndex: existing.firstIndex,
                penalty
            });
        }
    });

    return Array.from(byBrand.values())
        .sort((a, b) => a.firstIndex - b.firstIndex)
        .map((entry) => entry.provider);
}
