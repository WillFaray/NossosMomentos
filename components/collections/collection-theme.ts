import { Film, Flame, FolderHeart, Heart, Sparkles, Trophy } from "lucide-react";
import type { CollectionColor, CollectionIcon } from "@/types";

export const COLLECTION_COLORS: Record<
    CollectionColor,
    {
        label: string;
        badge: string;
        bar: string;
        ring: string;
        swatch: string;
    }
> = {
    indigo: {
        label: "Índigo",
        badge: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400",
        bar: "bg-indigo-600 dark:bg-indigo-500",
        ring: "ring-indigo-400/50",
        swatch: "bg-indigo-500"
    },
    rose: {
        label: "Rosa",
        badge: "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400",
        bar: "bg-rose-500 dark:bg-rose-400",
        ring: "ring-rose-400/50",
        swatch: "bg-rose-500"
    },
    amber: {
        label: "Dourado",
        badge: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400",
        bar: "bg-amber-500 dark:bg-amber-400",
        ring: "ring-amber-400/50",
        swatch: "bg-amber-500"
    },
    emerald: {
        label: "Esmeralda",
        badge: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400",
        bar: "bg-emerald-600 dark:bg-emerald-500",
        ring: "ring-emerald-400/50",
        swatch: "bg-emerald-500"
    },
    purple: {
        label: "Roxo",
        badge: "bg-purple-50 text-purple-600 dark:bg-purple-500/15 dark:text-purple-400",
        bar: "bg-purple-600 dark:bg-purple-500",
        ring: "ring-purple-400/50",
        swatch: "bg-purple-500"
    },
    sky: {
        label: "Azul",
        badge: "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400",
        bar: "bg-sky-500 dark:bg-sky-400",
        ring: "ring-sky-400/50",
        swatch: "bg-sky-500"
    }
};

export const COLLECTION_ICONS: Record<
    CollectionIcon,
    { label: string; Icon: typeof FolderHeart }
> = {
    folder: { label: "Pasta", Icon: FolderHeart },
    film: { label: "Cinema", Icon: Film },
    sparkles: { label: "Mágica", Icon: Sparkles },
    trophy: { label: "Prêmios", Icon: Trophy },
    heart: { label: "Favoritos", Icon: Heart },
    flame: { label: "Maratona", Icon: Flame }
};

export function getCollectionTheme(color?: string, icon?: string) {
    const colorKey = (color && color in COLLECTION_COLORS
        ? color
        : "indigo") as CollectionColor;
    const iconKey = (icon && icon in COLLECTION_ICONS
        ? icon
        : "folder") as CollectionIcon;

    return {
        colorKey,
        iconKey,
        theme: COLLECTION_COLORS[colorKey],
        Icon: COLLECTION_ICONS[iconKey].Icon
    };
}
