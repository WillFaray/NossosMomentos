"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, FolderHeart, Loader2, Plus } from "lucide-react";
import type { CollectionItemInput, MediaType } from "@/types";
import { useReviews } from "@/components/reviews/ReviewProvider";
import { getCollectionTheme } from "@/components/collections/collection-theme";
import { getMediaKey } from "@/lib/utils";
import { cn } from "@/lib/cn";

interface AddToCollectionPopoverProps {
    item: CollectionItemInput;
    className?: string;
    align?: "left" | "right";
    preferPlacement?: "auto" | "top" | "bottom";
}

interface PopoverCoords {
    top: number;
    left: number;
    width: number;
}

const POPOVER_WIDTH = 272;
const VIEWPORT_MARGIN = 12;

export function AddToCollectionPopover({
    item,
    className,
    align = "right",
    preferPlacement = "auto"
}: AddToCollectionPopoverProps) {
    const {
        collections,
        addCollectionItem,
        removeCollectionItem,
        createCollection
    } = useReviews();

    const [open, setOpen] = useState(false);
    const [coords, setCoords] = useState<PopoverCoords | null>(null);
    const [busyCollectionId, setBusyCollectionId] = useState<string | null>(null);
    const [creatingNew, setCreatingNew] = useState(false);
    const [newName, setNewName] = useState("");
    const [savingNew, setSavingNew] = useState(false);

    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const popoverRef = useRef<HTMLDivElement | null>(null);
    const newInputRef = useRef<HTMLInputElement | null>(null);
    const isOpenRef = useRef(false);
    isOpenRef.current = open;

    const mediaType: MediaType = item.mediaType === "tv" ? "tv" : "movie";
    const targetKey = getMediaKey(item.tmdbId, mediaType);

    const memberCollectionIds = useMemo(() => {
        const set = new Set<string>();
        for (const col of collections) {
            if (col.items.some((it) => getMediaKey(it.tmdbId, it.mediaType) === targetKey)) {
                set.add(col.id);
            }
        }
        return set;
    }, [collections, targetKey]);

    const updatePosition = useCallback(() => {
        const trigger = triggerRef.current;
        if (!trigger) return;
        const rect = trigger.getBoundingClientRect();
        const measuredHeight = popoverRef.current?.offsetHeight;
        const popoverHeight =
            measuredHeight && measuredHeight > 0
                ? measuredHeight
                : Math.min(340, 118 + Math.max(1, collections.length) * 48);

        const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_MARGIN;
        const spaceAbove = rect.top - VIEWPORT_MARGIN;
        const openAbove =
            preferPlacement === "top"
                ? spaceAbove >= popoverHeight || spaceAbove > spaceBelow
                : preferPlacement === "bottom"
                ? false
                : spaceBelow < popoverHeight && spaceAbove > spaceBelow;

        const width = Math.min(POPOVER_WIDTH, window.innerWidth - VIEWPORT_MARGIN * 2);
        let left = align === "right" ? rect.right - width : rect.left;
        left = Math.max(
            VIEWPORT_MARGIN,
            Math.min(left, window.innerWidth - width - VIEWPORT_MARGIN)
        );

        const top = openAbove
            ? Math.max(VIEWPORT_MARGIN, rect.top - popoverHeight - 6)
            : Math.min(window.innerHeight - popoverHeight - VIEWPORT_MARGIN, rect.bottom + 6);

        setCoords({ top, left, width });
    }, [align, preferPlacement, collections.length]);

    // Fecha ao alternar item
    useEffect(() => {
        isOpenRef.current = false;
        setOpen(false);
        setCreatingNew(false);
        setNewName("");
    }, [targetKey]);

    // Posicionamento, clique fora e Escape em fase de captura (não fecha o modal pai)
    useEffect(() => {
        if (!open) return;

        updatePosition();
        const rafId = window.requestAnimationFrame(updatePosition);

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape" && isOpenRef.current) {
                isOpenRef.current = false;
                e.preventDefault();
                e.stopImmediatePropagation();
                setOpen(false);
                triggerRef.current?.focus();
            }
        };

        const handlePointerDown = (e: MouseEvent | TouchEvent) => {
            const target = e.target as Node | null;
            if (!target) return;
            if (triggerRef.current?.contains(target)) return;
            if (popoverRef.current?.contains(target)) return;
            isOpenRef.current = false;
            setOpen(false);
        };

        const handleViewportChange = (e: Event) => {
            if (e.type === "scroll" && popoverRef.current?.contains(e.target as Node)) {
                return;
            }
            updatePosition();
        };

        document.addEventListener("keydown", handleKeyDown, true);
        document.addEventListener("mousedown", handlePointerDown);
        document.addEventListener("touchstart", handlePointerDown);
        window.addEventListener("resize", handleViewportChange);
        window.addEventListener("scroll", handleViewportChange, true);

        return () => {
            window.cancelAnimationFrame(rafId);
            document.removeEventListener("keydown", handleKeyDown, true);
            document.removeEventListener("mousedown", handlePointerDown);
            document.removeEventListener("touchstart", handlePointerDown);
            window.removeEventListener("resize", handleViewportChange);
            window.removeEventListener("scroll", handleViewportChange, true);
        };
    }, [open, updatePosition]);

    useEffect(() => {
        if (creatingNew) {
            newInputRef.current?.focus();
        }
    }, [creatingNew]);

    const handleToggleCollection = async (collectionId: string) => {
        if (busyCollectionId) return;
        setBusyCollectionId(collectionId);
        try {
            if (memberCollectionIds.has(collectionId)) {
                await removeCollectionItem(collectionId, item.tmdbId, mediaType);
            } else {
                await addCollectionItem(collectionId, {
                    ...item,
                    mediaType
                });
            }
        } finally {
            setBusyCollectionId(null);
        }
    };

    const handleQuickCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = newName.trim();
        if (!trimmed || savingNew) return;
        setSavingNew(true);
        try {
            await createCollection({
                name: trimmed,
                color: "indigo",
                icon: "folder",
                items: [{ ...item, mediaType }]
            });
            setNewName("");
            setCreatingNew(false);
        } finally {
            setSavingNew(false);
        }
    };

    const count = memberCollectionIds.size;

    return (
        <>
            <button
                ref={triggerRef}
                type="button"
                onClick={() => setOpen((prev) => !prev)}
                aria-expanded={open}
                aria-haspopup="menu"
                className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors",
                    count > 0
                        ? "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-500/30 dark:hover:bg-indigo-500/25"
                        : "bg-gray-100 text-gray-700 hover:bg-gray-200/80 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700",
                    className
                )}
                title="Adicionar ou remover de coleções"
            >
                <FolderHeart size={13} />
                <span>Coleções</span>
                {count > 0 && (
                    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-bold text-white tabular-nums dark:bg-indigo-500">
                        {count}
                    </span>
                )}
            </button>

            {open &&
                coords &&
                typeof document !== "undefined" &&
                createPortal(
                    <div
                        ref={popoverRef}
                        role="menu"
                        aria-label="Salvar em coleções"
                        style={{
                            position: "fixed",
                            top: coords.top,
                            left: coords.left,
                            width: coords.width
                        }}
                        className="z-[120] overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl shadow-gray-950/15 dark:border-gray-700 dark:bg-card-dark dark:shadow-black/50"
                    >
                        <div className="flex items-center justify-between border-b border-gray-100 px-3.5 py-2.5 dark:border-gray-800">
                            <span className="text-xs font-bold text-gray-900 dark:text-white">
                                Salvar em coleções
                            </span>
                            {count > 0 && (
                                <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                                    Em {count} {count === 1 ? "coleção" : "coleções"}
                                </span>
                            )}
                        </div>

                        {collections.length > 0 ? (
                            <ul className="max-h-56 divide-y divide-gray-100 overflow-y-auto py-1 dark:divide-gray-800/80">
                                {collections.map((col) => {
                                    const isMember = memberCollectionIds.has(col.id);
                                    const isBusy = busyCollectionId === col.id;
                                    const { theme, Icon } = getCollectionTheme(col.color, col.icon);

                                    return (
                                        <li key={col.id}>
                                            <button
                                                type="button"
                                                role="menuitemcheckbox"
                                                aria-checked={isMember}
                                                disabled={Boolean(busyCollectionId)}
                                                onClick={() => handleToggleCollection(col.id)}
                                                className="flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors hover:bg-gray-50 disabled:opacity-60 dark:hover:bg-gray-800/60"
                                            >
                                                <span
                                                    className={cn(
                                                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
                                                        theme.badge
                                                    )}
                                                >
                                                    <Icon size={14} />
                                                </span>
                                                <div className="min-w-0 flex-1">
                                                    <p className="truncate text-xs font-semibold text-gray-800 dark:text-gray-100">
                                                        {col.name}
                                                    </p>
                                                    <p className="text-[10px] text-gray-400 dark:text-gray-500">
                                                        {col.items.length}{" "}
                                                        {col.items.length === 1 ? "título" : "títulos"}
                                                    </p>
                                                </div>
                                                <span
                                                    className={cn(
                                                        "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                                                        isMember
                                                            ? "border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-500"
                                                            : "border-gray-300 bg-white text-transparent dark:border-gray-600 dark:bg-gray-900"
                                                    )}
                                                >
                                                    {isBusy ? (
                                                        <Loader2
                                                            size={11}
                                                            className="animate-spin text-current"
                                                        />
                                                    ) : (
                                                        <Check size={11} />
                                                    )}
                                                </span>
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        ) : (
                            <p className="px-3.5 py-4 text-center text-xs text-gray-400 dark:text-gray-500">
                                Nenhuma coleção criada ainda.
                            </p>
                        )}

                        <div className="border-t border-gray-100 bg-gray-50/70 p-2.5 dark:border-gray-800 dark:bg-gray-900/40">
                            {creatingNew ? (
                                <form onSubmit={handleQuickCreate} className="flex items-center gap-1.5">
                                    <input
                                        ref={newInputRef}
                                        type="text"
                                        value={newName}
                                        onChange={(e) => setNewName(e.target.value)}
                                        maxLength={120}
                                        placeholder="Nome da nova coleção..."
                                        disabled={savingNew}
                                        className="min-w-0 flex-1 rounded-lg border-0 bg-white px-2.5 py-1.5 text-xs text-gray-900 ring-1 ring-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:bg-gray-800 dark:text-white dark:ring-gray-700"
                                    />
                                    <button
                                        type="submit"
                                        disabled={!newName.trim() || savingNew}
                                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                                    >
                                        {savingNew ? (
                                            <Loader2 size={12} className="animate-spin" />
                                        ) : (
                                            "Criar"
                                        )}
                                    </button>
                                </form>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setCreatingNew(true)}
                                    className="flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold text-indigo-600 transition-colors hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-500/10"
                                >
                                    <Plus size={13} />
                                    Criar nova coleção com este título
                                </button>
                            )}
                        </div>
                    </div>,
                    document.body
                )}
        </>
    );
}
