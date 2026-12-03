/**
 * Helpers para traduzir códigos ISO de países (ISO-3166-1 alpha-2) e idiomas (ISO-639-1)
 * para português do Brasil + bandeiras emoji com fallback seguro via Intl.DisplayNames.
 */

const COUNTRY_OVERRIDES: Record<string, string> = {
    US: "Estados Unidos",
    GB: "Reino Unido",
    BR: "Brasil",
    JP: "Japão",
    KR: "Coreia do Sul",
    FR: "França",
    DE: "Alemanha",
    IT: "Itália",
    ES: "Espanha",
    CA: "Canadá",
    AU: "Austrália",
    MX: "México",
    AR: "Argentina",
    SE: "Suécia",
    DK: "Dinamarca",
    NO: "Noruega",
    IE: "Irlanda",
    NZ: "Nova Zelândia",
    IN: "Índia",
    CN: "China",
    HK: "Hong Kong",
    TW: "Taiwan",
    PL: "Polônia",
    BE: "Bélgica",
    NL: "Países Baixos",
    CH: "Suíça",
    AT: "Áustria",
    PT: "Portugal",
    RU: "Rússia",
    TR: "Turquia",
    IR: "Irã",
    CL: "Chile",
    CO: "Colômbia",
    UY: "Uruguai",
    ZA: "África do Sul",
    TH: "Tailândia",
    CZ: "República Tcheca",
    HU: "Hungria",
    GR: "Grécia",
    FI: "Finlândia",
    IS: "Islândia"
};

const LANGUAGE_OVERRIDES: Record<string, string> = {
    en: "Inglês",
    pt: "Português",
    ja: "Japonês",
    ko: "Coreano",
    fr: "Francês",
    es: "Espanhol",
    de: "Alemão",
    it: "Italiano",
    zh: "Mandarim",
    cn: "Cantonês",
    hi: "Hindi",
    ru: "Russo",
    sv: "Sueco",
    da: "Dinamarquês",
    no: "Norueguês",
    pl: "Polonês",
    tr: "Turco",
    fa: "Persa",
    th: "Tailandês",
    nl: "Holandês",
    ar: "Árabe",
    cs: "Tcheco",
    hu: "Húngaro",
    fi: "Finlandês",
    el: "Grego",
    he: "Hebraico"
};

let regionDisplayNames: Intl.DisplayNames | null = null;
let languageDisplayNames: Intl.DisplayNames | null = null;

function getRegionFormatter(): Intl.DisplayNames | null {
    if (regionDisplayNames) return regionDisplayNames;
    try {
        if (typeof Intl !== "undefined" && typeof Intl.DisplayNames === "function") {
            regionDisplayNames = new Intl.DisplayNames(["pt-BR"], { type: "region" });
        }
    } catch {
        regionDisplayNames = null;
    }
    return regionDisplayNames;
}

function getLanguageFormatter(): Intl.DisplayNames | null {
    if (languageDisplayNames) return languageDisplayNames;
    try {
        if (typeof Intl !== "undefined" && typeof Intl.DisplayNames === "function") {
            languageDisplayNames = new Intl.DisplayNames(["pt-BR"], { type: "language" });
        }
    } catch {
        languageDisplayNames = null;
    }
    return languageDisplayNames;
}

/** Converte um código ISO-3166-1 alpha-2 (ex: "JP") em bandeira emoji (ex: "🇯🇵"). */
export function getCountryFlag(code: string): string {
    const clean = code.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(clean)) return "🌍";
    const base = 0x1f1e6;
    return String.fromCodePoint(
        base + clean.charCodeAt(0) - 65,
        base + clean.charCodeAt(1) - 65
    );
}

/** Retorna o nome em português de um código ISO-3166-1 alpha-2 (ex: "JP" -> "Japão"). */
export function getCountryName(code: string): string {
    const clean = code.trim().toUpperCase();
    if (!clean) return "";
    if (COUNTRY_OVERRIDES[clean]) return COUNTRY_OVERRIDES[clean];
    try {
        const formatted = getRegionFormatter()?.of(clean);
        if (formatted && formatted !== clean) return formatted;
    } catch {
        // fallback para o próprio código
    }
    return clean;
}

/** Retorna código, bandeira e nome em português para exibição. */
export function getCountryInfo(code: string): { code: string; name: string; flag: string } {
    const clean = code.trim().toUpperCase();
    return {
        code: clean,
        name: getCountryName(clean),
        flag: getCountryFlag(clean)
    };
}

/** Retorna o nome em português de um idioma ISO-639-1 (ex: "ja" -> "Japonês"). */
export function getLanguageName(code?: string | null): string {
    if (!code) return "";
    const clean = code.trim().toLowerCase();
    if (!clean) return "";
    if (LANGUAGE_OVERRIDES[clean]) return LANGUAGE_OVERRIDES[clean];
    try {
        const formatted = getLanguageFormatter()?.of(clean);
        if (formatted && formatted !== clean) {
            return formatted.charAt(0).toUpperCase() + formatted.slice(1);
        }
    } catch {
        // fallback
    }
    return clean.toUpperCase();
}
