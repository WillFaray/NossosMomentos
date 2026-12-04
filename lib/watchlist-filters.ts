export type DurationFilter = "all" | "short" | "medium" | "long";
export type RouletteMediaFilter = "all" | "movie" | "tv";

export function matchesDuration(
    runtime: number | undefined,
    filter: DurationFilter
): boolean {
    if (filter === "all") return true;
    if (!runtime || runtime <= 0) return false;
    if (filter === "short") return runtime <= 105;
    if (filter === "medium") return runtime <= 120;
    if (filter === "long") return runtime > 120;
    return true;
}
