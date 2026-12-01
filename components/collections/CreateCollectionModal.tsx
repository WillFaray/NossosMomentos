"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Download, FolderPlus, Loader2, Search, Sparkles, X } from "lucide-react";
import type {
    CollectionColor,
    CollectionIcon,
    CreateCollectionInput,
    DbCollectionWithItems,
    TmdbCollectionDetail,
    TmdbCollectionSummary,
    UpdateCollectionInput
} from "@/types";
import { Modal } from "@/components/ui/Modal";
import { PosterImage } from "@/components/ui/PosterImage";
import { cn } from "@/lib/cn";
import { COLLECTION_COLORS, COLLECTION_ICONS } from "./collection-theme";

interface CreateCollectionModalProps {
    open: boolean;
    onClose: () => void;
    initialMode?: "manual" | "tmdb";
    editingCollection?: DbCollectionWithItems | null;
    onCreate: (input: CreateCollectionInput) => Promise<DbCollectionWithItems>;
    onUpdate?: (id: string, input: UpdateCollectionInput) => Promise<DbCollectionWithItems>;
    onCreatedNavigate?: (id: string) => void;
}

export function CreateCollectionModal({
    open,
    onClose,
    initialMode = "manual",
    editingCollection = null,
    onCreate,
    onUpdate,
    onCreatedNavigate
}: CreateCollectionModalProps) {
    const isEditing = Boolean(editingCollection);
    const nameInputId = useId();
    const descInputId = useId();
    const tmdbSearchId = useId();

    const [mode, setMode] = useState<"manual" | "tmdb">(initialMode);
    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    const [color, setColor] = useState<CollectionColor>("indigo");
    const [icon, setIcon] = useState<CollectionIcon>("folder");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Importação de saga oficial do TMDB
    const [tmdbQuery, setTmdbQuery] = useState("");
    const [tmdbResults, setTmdbResults] = useState<TmdbCollectionSummary[]>([]);
    const [searchingTmdb, setSearchingTmdb] = useState(false);
    const [selectedSaga, setSelectedSaga] = useState<TmdbCollectionDetail | null>(null);
    const [loadingSaga, setLoadingSaga] = useState(false);
    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        if (!open) return;
        if (editingCollection) {
            setMode("manual");
            setName(editingCollection.name);
            setDescription(editingCollection.description ?? "");
            setColor((editingCollection.color as CollectionColor) || "indigo");
            setIcon((editingCollection.icon as CollectionIcon) || "folder");
        } else {
            setMode(initialMode);
            setName("");
            setDescription("");
            setColor("indigo");
            setIcon(initialMode === "tmdb" ? "film" : "folder");
        }
        setTmdbQuery("");
        setTmdbResults([]);
        setSelectedSaga(null);
        setLoadingSaga(false);
        setError(null);
        setSaving(false);
    }, [open, editingCollection, initialMode]);

    useEffect(() => {
        if (!open || mode !== "tmdb" || isEditing) return;
        if (debounceRef.current) clearTimeout(debounceRef.current);

        const q = tmdbQuery.trim();
        if (q.length < 2) {
            setTmdbResults([]);
            setSearchingTmdb(false);
            return;
        }

        setSearchingTmdb(true);
        debounceRef.current = setTimeout(async () => {
            try {
                const res = await fetch(`/api/collections/search?q=${encodeURIComponent(q)}`);
                if (res.ok) {
                    const data = await res.json();
                    setTmdbResults(Array.isArray(data.results) ? data.results : []);
                }
            } catch {
                setTmdbResults([]);
            } finally {
                setSearchingTmdb(false);
            }
        }, 350);

        return () => {
            if (debounceRef.current) clearTimeout(debounceRef.current);
        };
    }, [tmdbQuery, mode, open, isEditing]);

    const handleSelectSaga = async (summary: TmdbCollectionSummary) => {
        setLoadingSaga(true);
        setError(null);
        try {
            const res = await fetch(`/api/collections/${summary.id}`);
            if (!res.ok) throw new Error("Falha ao carregar saga");
            const data = await res.json();
            if (data.collection) {
                setSelectedSaga(data.collection);
            }
        } catch {
            setError("Não foi possível carregar os filmes desta saga no TMDB.");
        } finally {
            setLoadingSaga(false);
        }
    };

    const handleSubmitManual = async (e: React.FormEvent) => {
        e.preventDefault();
        if (saving) return;
        if (!name.trim()) {
            setError("Informe um nome para a coleção.");
            return;
        }

        setSaving(true);
        setError(null);
        try {
            if (editingCollection && onUpdate) {
                await onUpdate(editingCollection.id, {
                    name: name.trim(),
                    description: description.trim() || null,
                    color,
                    icon
                });
                onClose();
            } else {
                const created = await onCreate({
                    name: name.trim(),
                    description: description.trim() || null,
                    color,
                    icon
                });
                onClose();
                onCreatedNavigate?.(created.id);
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : "Erro ao salvar coleção.");
        } finally {
            setSaving(false);
        }
    };

    const handleImportSaga = async () => {
        if (!selectedSaga || saving) return;
        setSaving(true);
        setError(null);
        try {
            const created = await onCreate({
                name: selectedSaga.name,
                description: selectedSaga.overview?.slice(0, 380) || null,
                color,
                icon: "film",
                items: selectedSaga.parts.map((part) => ({
                    tmdbId: part.id,
                    mediaType: "movie",
                    title: part.title,
                    posterPath: part.poster_path,
                    releaseDate: part.release_date || null,
                    genres: part.genres,
                    runtime: part.runtime ?? null
                }))
            });
            onClose();
            onCreatedNavigate?.(created.id);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Erro ao importar saga.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal open={open} onClose={onClose} maxWidthClass="max-w-xl">
            <div className="max-h-[86vh] overflow-y-auto p-6 sm:p-7">
                <div className="pr-8">
                    <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                        {isEditing ? "Editar Coleção" : "Nova Coleção"}
                    </h3>
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                        {isEditing
                            ? "Atualize nome, descrição, cor ou ícone da coleção."
                            : "Crie uma lista temática manual ou importe uma saga oficial do TMDB em 1 clique."}
                    </p>
                </div>

                {/* Alternância Manual vs Importar Saga TMDB */}
                {!isEditing && (
                    <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1 ring-1 ring-gray-200/70 dark:bg-gray-900/90 dark:ring-gray-800">
                        <button
                            type="button"
                            onClick={() => {
                                setMode("manual");
                                setError(null);
                            }}
                            className={cn(
                                "inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all",
                                mode === "manual"
                                    ? "bg-white text-indigo-600 shadow-sm dark:bg-indigo-600 dark:text-white"
                                    : "text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
                            )}
                        >
                            <FolderPlus size={14} />
                            Lista Manual
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setMode("tmdb");
                                setError(null);
                            }}
                            className={cn(
                                "inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all",
                                mode === "tmdb"
                                    ? "bg-white text-indigo-600 shadow-sm dark:bg-indigo-600 dark:text-white"
                                    : "text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
                            )}
                        >
                            <Sparkles size={14} />
                            Importar Saga TMDB
                        </button>
                    </div>
                )}

                {mode === "manual" ? (
                    <form onSubmit={handleSubmitManual} className="mt-5 space-y-4">
                        <div>
                            <label
                                htmlFor={nameInputId}
                                className="mb-1.5 block text-xs font-semibold text-gray-700 dark:text-gray-300"
                            >
                                Nome da coleção
                            </label>
                            <input
                                id={nameInputId}
                                type="text"
                                maxLength={120}
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Ex: Studio Ghibli, Oscar 2026, Clássicos dos anos 90..."
                                className="w-full rounded-xl border-0 bg-white px-3.5 py-2.5 text-sm text-gray-900 shadow-sm ring-1 ring-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:bg-card-dark dark:text-white dark:ring-gray-700"
                            />
                        </div>

                        <div>
                            <label
                                htmlFor={descInputId}
                                className="mb-1.5 block text-xs font-semibold text-gray-700 dark:text-gray-300"
                            >
                                Descrição{" "}
                                <span className="font-normal text-gray-400">(opcional)</span>
                            </label>
                            <textarea
                                id={descInputId}
                                rows={2}
                                maxLength={400}
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder="Um tema ou objetivo para a maratona do casal..."
                                className="w-full resize-none rounded-xl border-0 bg-white px-3.5 py-2.5 text-sm text-gray-900 shadow-sm ring-1 ring-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:bg-card-dark dark:text-white dark:ring-gray-700"
                            />
                        </div>

                        {/* Cor & Ícone */}
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <span className="mb-2 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                                    Cor de destaque
                                </span>
                                <div className="flex flex-wrap gap-2">
                                    {(Object.keys(COLLECTION_COLORS) as CollectionColor[]).map((c) => (
                                        <button
                                            key={c}
                                            type="button"
                                            onClick={() => setColor(c)}
                                            aria-label={COLLECTION_COLORS[c].label}
                                            title={COLLECTION_COLORS[c].label}
                                            className={cn(
                                                "h-7 w-7 rounded-full transition-transform",
                                                COLLECTION_COLORS[c].swatch,
                                                color === c
                                                    ? "scale-110 ring-2 ring-offset-2 ring-gray-900 dark:ring-white dark:ring-offset-card-dark"
                                                    : "opacity-75 hover:opacity-100"
                                            )}
                                        />
                                    ))}
                                </div>
                            </div>

                            <div>
                                <span className="mb-2 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                                    Ícone
                                </span>
                                <div className="flex flex-wrap gap-1.5">
                                    {(Object.keys(COLLECTION_ICONS) as CollectionIcon[]).map((ic) => {
                                        const IconComp = COLLECTION_ICONS[ic].Icon;
                                        return (
                                            <button
                                                key={ic}
                                                type="button"
                                                onClick={() => setIcon(ic)}
                                                aria-label={COLLECTION_ICONS[ic].label}
                                                title={COLLECTION_ICONS[ic].label}
                                                className={cn(
                                                    "flex h-8 w-8 items-center justify-center rounded-lg transition-all",
                                                    icon === ic
                                                        ? COLLECTION_COLORS[color].badge + " ring-1 ring-inset ring-current"
                                                        : "bg-gray-100 text-gray-500 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700"
                                                )}
                                            >
                                                <IconComp size={15} />
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>

                        {error && (
                            <p
                                role="alert"
                                className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-600 dark:bg-red-500/10 dark:text-red-400"
                            >
                                {error}
                            </p>
                        )}

                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={onClose}
                                className="rounded-xl bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
                            >
                                Cancelar
                            </button>
                            <button
                                type="submit"
                                disabled={saving}
                                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-60"
                            >
                                {saving && <Loader2 size={14} className="animate-spin" />}
                                {isEditing ? "Salvar alterações" : "Criar coleção"}
                            </button>
                        </div>
                    </form>
                ) : (
                    <div className="mt-5 space-y-4">
                        {!selectedSaga ? (
                            <>
                                <div>
                                    <label
                                        htmlFor={tmdbSearchId}
                                        className="mb-1.5 block text-xs font-semibold text-gray-700 dark:text-gray-300"
                                    >
                                        Buscar saga / franquia no TMDB
                                    </label>
                                    <div className="relative">
                                        <Search
                                            size={16}
                                            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                                        />
                                        <input
                                            id={tmdbSearchId}
                                            type="text"
                                            value={tmdbQuery}
                                            onChange={(e) => setTmdbQuery(e.target.value)}
                                            placeholder="Ex: Senhor dos Anéis, Harry Potter, Toy Story, Duna..."
                                            autoComplete="off"
                                            className="w-full rounded-xl border-0 bg-white py-2.5 pl-10 pr-10 text-sm text-gray-900 shadow-sm ring-1 ring-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:bg-card-dark dark:text-white dark:ring-gray-700"
                                        />
                                        <div className="absolute inset-y-0 right-3.5 flex items-center">
                                            {searchingTmdb || loadingSaga ? (
                                                <Loader2
                                                    size={16}
                                                    className="animate-spin text-indigo-500"
                                                />
                                            ) : tmdbQuery ? (
                                                <button
                                                    type="button"
                                                    onClick={() => setTmdbQuery("")}
                                                    className="text-gray-400 transition-colors hover:text-gray-600 dark:hover:text-gray-200"
                                                    aria-label="Limpar busca"
                                                    title="Limpar busca"
                                                >
                                                    <X size={15} />
                                                </button>
                                            ) : null}
                                        </div>
                                    </div>
                                </div>

                                {tmdbResults.length > 0 && (
                                    <ul className="max-h-72 divide-y divide-gray-100 overflow-y-auto rounded-xl border border-gray-200 bg-white dark:divide-gray-800 dark:border-gray-700 dark:bg-card-dark">
                                        {tmdbResults.map((saga) => (
                                            <li key={saga.id}>
                                                <button
                                                    type="button"
                                                    disabled={loadingSaga}
                                                    onClick={() => handleSelectSaga(saga)}
                                                    className="flex w-full items-center gap-3 p-2.5 text-left transition-colors hover:bg-gray-50 disabled:opacity-60 dark:hover:bg-gray-800"
                                                >
                                                    <div className="relative h-14 w-10 shrink-0 overflow-hidden rounded-lg bg-gray-100 dark:bg-gray-800">
                                                        <PosterImage
                                                            posterPath={saga.posterPath}
                                                            alt={saga.name}
                                                            sizes="40px"
                                                            quality="w185"
                                                            compactFallback
                                                        />
                                                    </div>
                                                    <div className="min-w-0 flex-1">
                                                        <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">
                                                            {saga.name}
                                                        </p>
                                                        {saga.overview && (
                                                            <p className="line-clamp-1 text-xs text-gray-500 dark:text-gray-400">
                                                                {saga.overview}
                                                            </p>
                                                        )}
                                                    </div>
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                )}

                                {!searchingTmdb && tmdbQuery.trim().length >= 2 && tmdbResults.length === 0 && (
                                    <p className="rounded-xl bg-gray-50 p-4 text-center text-xs text-gray-500 dark:bg-gray-800/50 dark:text-gray-400">
                                        Nenhuma saga encontrada no TMDB para &ldquo;{tmdbQuery}&rdquo;.
                                    </p>
                                )}
                            </>
                        ) : (
                            <div className="space-y-4">
                                <div className="flex items-start justify-between gap-3 rounded-xl bg-gray-50 p-3.5 dark:bg-gray-800/50">
                                    <div className="min-w-0">
                                        <p className="text-sm font-bold text-gray-900 dark:text-white">
                                            {selectedSaga.name}
                                        </p>
                                        <p className="mt-0.5 text-xs text-indigo-600 dark:text-indigo-400">
                                            {selectedSaga.parts.length}{" "}
                                            {selectedSaga.parts.length === 1 ? "filme" : "filmes"} em ordem cronológica
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setSelectedSaga(null)}
                                        className="shrink-0 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                                    >
                                        Trocar
                                    </button>
                                </div>

                                <div className="grid max-h-56 grid-cols-3 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-4">
                                    {selectedSaga.parts.map((part) => (
                                        <div key={part.id} className="flex flex-col">
                                            <div className="relative aspect-[2/3] overflow-hidden rounded-lg bg-gray-100 ring-1 ring-gray-200 dark:bg-gray-800 dark:ring-gray-700">
                                                <PosterImage
                                                    posterPath={part.poster_path}
                                                    alt={part.title}
                                                    sizes="110px"
                                                    quality="w185"
                                                />
                                            </div>
                                            <p className="mt-1 truncate text-[11px] font-medium text-gray-800 dark:text-gray-200">
                                                {part.title}
                                            </p>
                                            {part.release_date && (
                                                <span className="text-[10px] text-gray-400">
                                                    {part.release_date.slice(0, 4)}
                                                </span>
                                            )}
                                        </div>
                                    ))}
                                </div>

                                <div>
                                    <span className="mb-2 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                                        Cor da coleção
                                    </span>
                                    <div className="flex flex-wrap gap-2">
                                        {(Object.keys(COLLECTION_COLORS) as CollectionColor[]).map((c) => (
                                            <button
                                                key={c}
                                                type="button"
                                                onClick={() => setColor(c)}
                                                aria-label={COLLECTION_COLORS[c].label}
                                                className={cn(
                                                    "h-6 w-6 rounded-full transition-transform",
                                                    COLLECTION_COLORS[c].swatch,
                                                    color === c
                                                        ? "scale-110 ring-2 ring-offset-2 ring-gray-900 dark:ring-white dark:ring-offset-card-dark"
                                                        : "opacity-75 hover:opacity-100"
                                                )}
                                            />
                                        ))}
                                    </div>
                                </div>

                                {error && (
                                    <p
                                        role="alert"
                                        className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-600 dark:bg-red-500/10 dark:text-red-400"
                                    >
                                        {error}
                                    </p>
                                )}

                                <div className="flex justify-end gap-2 pt-1">
                                    <button
                                        type="button"
                                        onClick={onClose}
                                        className="rounded-xl bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300"
                                    >
                                        Cancelar
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleImportSaga}
                                        disabled={saving || selectedSaga.parts.length === 0}
                                        className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-60"
                                    >
                                        {saving ? (
                                            <Loader2 size={15} className="animate-spin" />
                                        ) : (
                                            <Download size={15} />
                                        )}
                                        Importar {selectedSaga.parts.length} filmes
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </Modal>
    );
}
