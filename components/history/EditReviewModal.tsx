"use client";

import { useId, useMemo, useState } from "react";
import { Clock, FlagOff, Loader2, Save, Tv } from "lucide-react";
import type { Movie, Review, User } from "@/types";
import { Modal } from "@/components/ui/Modal";
import { Avatar } from "@/components/ui/Avatar";
import { DatePicker } from "@/components/ui/DatePicker";
import { StarRatingInput } from "@/components/ui/StarRatingInput";
import { DualReviewInput } from "@/components/common/DualReviewInput";
import { WatchedDatesPicker } from "@/components/common/WatchedDatesPicker";
import { cn } from "@/lib/cn";
import { PLATFORM_OPTIONS, TV_PLATFORM_OPTIONS } from "@/lib/constants";
import { formatDuration, parseRuntimeInput } from "@/lib/runtime";
import type { EntryInput } from "@/components/reviews/ReviewProvider";

interface EditReviewModalProps {
    open: boolean;
    onClose: () => void;
    review: Review;
    movie: Movie;
    users: User[];
    onSave: (id: string, entry: EntryInput) => Promise<void>;
}

function parseInitialWatchedDates(review: Review): string[] {
    if (Array.isArray(review.watchedDates) && review.watchedDates.length > 0) {
        return [...review.watchedDates].sort();
    }
    if (typeof review.watchedDates === "string" && review.watchedDates.trim()) {
        try {
            const parsed = JSON.parse(review.watchedDates);
            if (Array.isArray(parsed) && parsed.length > 0) {
                return [...parsed].sort() as string[];
            }
        } catch {
            // fallback para dateWatched
        }
    }
    return review.dateWatched ? [review.dateWatched] : [];
}

export function EditReviewModal({
    open,
    onClose,
    review,
    movie,
    users,
    onSave
}: EditReviewModalProps) {
    const isTv = review.mediaType === "tv" || movie.mediaType === "tv";
    const isAbandoned = review.status === "abandoned";

    const dateInputId = useId();
    const runtimeInputId = useId();
    const episodesInputId = useId();
    const epRuntimeInputId = useId();
    const abandonedReasonId = useId();

    const [dateWatched, setDateWatched] = useState(review.dateWatched);
    const [watchedDates, setWatchedDates] = useState<string[]>(() =>
        parseInitialWatchedDates(review)
    );
    const [episodesWatched, setEpisodesWatched] = useState<number>(
        review.episodesWatched ?? review.totalEpisodes ?? 1
    );
    const [runtimePerEpisode, setRuntimePerEpisode] = useState<string>(
        String(review.runtimePerEpisode ?? movie.runtimePerEpisode ?? 45)
    );
    const [abandonedReason, setAbandonedReason] = useState<string>(
        review.abandonedReason ?? ""
    );
    const [ratingUser1, setRatingUser1] = useState(review.ratingUser1);
    const [ratingUser2, setRatingUser2] = useState(review.ratingUser2);
    const [splitReview, setSplitReview] = useState(
        Boolean(review.textReviewUser1?.trim() || review.textReviewUser2?.trim())
    );
    const [textReview, setTextReview] = useState(review.textReview);
    const [textReviewUser1, setTextReviewUser1] = useState(review.textReviewUser1 ?? "");
    const [textReviewUser2, setTextReviewUser2] = useState(review.textReviewUser2 ?? "");
    const [platform, setPlatform] = useState(review.platform ?? "");
    const [runtime, setRuntime] = useState<string>(
        review.runtime ? String(review.runtime) : movie.runtime ? String(movie.runtime) : ""
    );
    const [recommendedBy, setRecommendedBy] = useState(review.recommendedBy);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const parsedEpRuntime = useMemo(
        () => parseRuntimeInput(runtimePerEpisode, review.runtimePerEpisode ?? 45),
        [runtimePerEpisode, review.runtimePerEpisode]
    );
    const tvTotalMinutes = Math.max(1, episodesWatched) * parsedEpRuntime;
    const activePlatformOptions = isTv ? TV_PLATFORM_OPTIONS : PLATFORM_OPTIONS;

    const handleSave = async () => {
        if (isTv) {
            if (watchedDates.length === 0) {
                setError("Selecione pelo menos um dia assistido no calendário.");
                return;
            }
            if (!Number.isFinite(episodesWatched) || episodesWatched < 1) {
                setError("Informe a quantidade de episódios assistidos (mínimo 1).");
                return;
            }
        } else if (!dateWatched) {
            setError("Informe a data assistida.");
            return;
        }

        if (ratingUser1 === 0) {
            setError("Dê uma nota para o Usuário 1.");
            return;
        }
        if (ratingUser2 === 0) {
            setError("Dê uma nota para o Usuário 2.");
            return;
        }
        const hasReview = splitReview
            ? Boolean(textReviewUser1.trim() || textReviewUser2.trim())
            : Boolean(textReview.trim());
        if (!hasReview) {
            setError(
                splitReview
                    ? "Preencha pelo menos uma avaliação individual."
                    : "Escreva uma avaliação curta."
            );
            return;
        }

        const payloadTextReview = splitReview ? "" : textReview.trim();
        const payloadTextReviewUser1 = splitReview ? textReviewUser1.trim() || null : null;
        const payloadTextReviewUser2 = splitReview ? textReviewUser2.trim() || null : null;

        setSaving(true);
        setError(null);

        try {
            if (isTv) {
                const sortedDates = [...watchedDates].sort();
                const safeEpisodes = Math.max(1, Math.round(episodesWatched));
                const resolvedTotalEpisodes = review.totalEpisodes
                    ? Math.max(review.totalEpisodes, safeEpisodes)
                    : safeEpisodes;
                const totalRuntime = safeEpisodes * parsedEpRuntime;

                await onSave(review.id, {
                    movie: {
                        ...movie,
                        runtime: totalRuntime,
                        runtimePerEpisode: parsedEpRuntime
                    },
                    dateWatched: sortedDates[sortedDates.length - 1],
                    ratingUser1,
                    ratingUser2,
                    textReview: payloadTextReview,
                    textReviewUser1: payloadTextReviewUser1,
                    textReviewUser2: payloadTextReviewUser2,
                    platform: platform.trim() || undefined,
                    recommendedBy,
                    mediaType: "tv",
                    seasonNumber: review.seasonNumber,
                    seasonName: review.seasonName,
                    totalEpisodes: resolvedTotalEpisodes,
                    episodesWatched: safeEpisodes,
                    runtimePerEpisode: parsedEpRuntime,
                    watchedDates: sortedDates,
                    status: review.status,
                    abandonedReason: isAbandoned
                        ? abandonedReason.trim() || review.abandonedReason
                        : review.abandonedReason,
                    seriesProgressId: review.seriesProgressId
                });
            } else {
                const parsedRuntime = runtime.trim() ? parseInt(runtime, 10) : undefined;
                await onSave(review.id, {
                    movie: {
                        ...movie,
                        runtime: parsedRuntime && parsedRuntime > 0 ? parsedRuntime : undefined
                    },
                    dateWatched,
                    ratingUser1,
                    ratingUser2,
                    textReview: payloadTextReview,
                    textReviewUser1: payloadTextReviewUser1,
                    textReviewUser2: payloadTextReviewUser2,
                    platform: platform.trim() || undefined,
                    recommendedBy,
                    mediaType: review.mediaType,
                    seasonNumber: review.seasonNumber,
                    seasonName: review.seasonName,
                    totalEpisodes: review.totalEpisodes,
                    episodesWatched: review.episodesWatched,
                    runtimePerEpisode: review.runtimePerEpisode,
                    watchedDates: review.watchedDates,
                    status: review.status,
                    abandonedReason: review.abandonedReason,
                    seriesProgressId: review.seriesProgressId
                });
            }
            onClose();
        } catch (err) {
            console.error("Erro ao salvar edição:", err);
            setError("Não foi possível salvar as alterações. Tente novamente.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal open={open} onClose={onClose} maxWidthClass="max-w-xl">
            <div className="max-h-[85vh] overflow-y-auto p-6 sm:p-7 animate-slideUp">
                <div className="pr-8">
                    <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                            Editar Registro
                        </h3>
                        {isTv && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                                <Tv size={11} />
                                {review.seasonName ||
                                    (review.seasonNumber
                                        ? `${review.seasonNumber}ª Temporada`
                                        : "Série")}
                            </span>
                        )}
                    </div>
                    <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                        {movie.title}
                    </p>
                </div>

                <div className="mt-5 space-y-5">
                    {/* Data(s) assistida(s) */}
                    {isTv ? (
                        <WatchedDatesPicker
                            selectedDates={watchedDates}
                            onChange={(dates) => {
                                setWatchedDates(dates);
                                if (error) setError(null);
                            }}
                            label="Dias assistidos"
                        />
                    ) : (
                        <div>
                            <label
                                htmlFor={dateInputId}
                                className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-200"
                            >
                                Data assistida
                            </label>
                            <DatePicker
                                id={dateInputId}
                                value={dateWatched}
                                onChange={setDateWatched}
                                disabled={saving}
                                ariaLabel="Data assistida"
                            />
                        </div>
                    )}

                    {/* Duração / Episódios */}
                    {isTv ? (
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label
                                    htmlFor={episodesInputId}
                                    className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-200"
                                >
                                    Episódios assistidos
                                </label>
                                <input
                                    id={episodesInputId}
                                    type="number"
                                    min={1}
                                    max={500}
                                    value={episodesWatched}
                                    onChange={(e) => setEpisodesWatched(Number(e.target.value))}
                                    disabled={saving}
                                    className="w-full rounded-xl border-0 bg-white px-3.5 py-2.5 text-sm text-gray-900 shadow-sm ring-1 ring-gray-200 transition focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:bg-card-dark dark:text-gray-100 dark:ring-gray-700"
                                />
                            </div>
                            <div>
                                <div className="mb-1.5 flex items-center justify-between">
                                    <label
                                        htmlFor={epRuntimeInputId}
                                        className="flex items-center gap-1.5 text-sm font-medium text-gray-700 dark:text-gray-200"
                                    >
                                        <Clock size={14} className="text-gray-400" />
                                        Min / episódio
                                    </label>
                                    <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                                        Total: {formatDuration(tvTotalMinutes)}
                                    </span>
                                </div>
                                <div className="relative">
                                    <input
                                        id={epRuntimeInputId}
                                        type="number"
                                        min={1}
                                        max={300}
                                        value={runtimePerEpisode}
                                        onChange={(e) => setRuntimePerEpisode(e.target.value)}
                                        disabled={saving}
                                        className="w-full rounded-xl border-0 bg-white py-2.5 pl-3.5 pr-12 text-sm text-gray-900 shadow-sm ring-1 ring-gray-200 transition [appearance:textfield] focus:outline-none focus:ring-2 focus:ring-indigo-500 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none dark:bg-card-dark dark:text-gray-100 dark:ring-gray-700"
                                    />
                                    <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-gray-400">
                                        min
                                    </span>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div>
                            <div className="mb-1.5 flex items-center justify-between">
                                <label
                                    htmlFor={runtimeInputId}
                                    className="flex items-center gap-1.5 text-sm font-medium text-gray-700 dark:text-gray-200"
                                >
                                    <Clock size={14} className="text-gray-400" />
                                    Duração
                                </label>
                                {runtime && parseInt(runtime, 10) > 0 && (
                                    <span className="text-xs text-gray-400 dark:text-gray-500">
                                        {formatDuration(parseInt(runtime, 10))}
                                    </span>
                                )}
                            </div>
                            <div className="relative">
                                <input
                                    id={runtimeInputId}
                                    type="number"
                                    min={1}
                                    max={1440}
                                    value={runtime}
                                    onChange={(e) => setRuntime(e.target.value)}
                                    disabled={saving}
                                    placeholder="Duração em minutos (ex: 120)"
                                    className="w-full rounded-xl border-0 bg-white py-2.5 pl-3.5 pr-12 text-sm text-gray-900 shadow-sm ring-1 ring-gray-200 transition [appearance:textfield] focus:outline-none focus:ring-2 focus:ring-indigo-500 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none dark:bg-card-dark dark:text-gray-100 dark:ring-gray-700"
                                />
                                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-gray-400">
                                    min
                                </span>
                            </div>
                        </div>
                    )}

                    {/* Motivo de abandono (se aplicável) */}
                    {isTv && isAbandoned && (
                        <div>
                            <label
                                htmlFor={abandonedReasonId}
                                className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-amber-700 dark:text-amber-300"
                            >
                                <FlagOff size={14} />
                                Motivo do abandono
                            </label>
                            <input
                                id={abandonedReasonId}
                                type="text"
                                maxLength={80}
                                value={abandonedReason}
                                onChange={(e) => setAbandonedReason(e.target.value)}
                                disabled={saving}
                                placeholder="Ex: Ritmo muito lento..."
                                className="w-full rounded-xl border-0 bg-white px-3.5 py-2.5 text-sm text-gray-900 shadow-sm ring-1 ring-amber-200 transition focus:outline-none focus:ring-2 focus:ring-amber-500 dark:bg-card-dark dark:text-gray-100 dark:ring-amber-500/30"
                            />
                        </div>
                    )}

                    {/* Onde assistiram? (Opcional) */}
                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <label className="flex items-center gap-1.5 text-sm font-medium text-gray-700 dark:text-gray-200">
                                <Tv size={15} className="text-gray-400" />
                                Onde assistiram?{" "}
                                <span className="text-xs font-normal text-gray-400 dark:text-gray-500">
                                    (opcional)
                                </span>
                            </label>
                            {platform && (
                                <button
                                    type="button"
                                    onClick={() => setPlatform("")}
                                    className="text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                                >
                                    Limpar
                                </button>
                            )}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {activePlatformOptions.map((item) => {
                                const isSelected = platform === item;
                                return (
                                    <button
                                        key={item}
                                        type="button"
                                        disabled={saving}
                                        onClick={() => setPlatform(isSelected ? "" : item)}
                                        className={cn(
                                            "rounded-xl px-2.5 py-1 text-xs font-medium transition-all",
                                            isSelected
                                                ? "bg-indigo-600 text-white shadow-sm ring-2 ring-indigo-600"
                                                : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
                                        )}
                                    >
                                        {item}
                                    </button>
                                );
                            })}
                        </div>
                        <input
                            type="text"
                            placeholder="Ou digite outro local/streaming..."
                            value={
                                (activePlatformOptions as readonly string[]).includes(platform)
                                    ? ""
                                    : platform
                            }
                            onChange={(e) => setPlatform(e.target.value)}
                            disabled={saving}
                            maxLength={50}
                            className="mt-1 w-full rounded-xl border-0 bg-white px-3.5 py-2 text-xs text-gray-900 shadow-sm ring-1 ring-gray-200 transition placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:bg-card-dark dark:text-gray-100 dark:ring-gray-700"
                        />
                    </div>

                    {/* Notas dos dois perfis */}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="rounded-xl bg-gray-50 p-4 dark:bg-gray-800/50">
                            <div className="mb-2 flex items-center gap-2">
                                <Avatar
                                    src={users[0]?.avatar}
                                    name={users[0]?.name ?? "Usuário 1"}
                                    size="sm"
                                />
                                <span className="text-xs font-medium text-gray-700 dark:text-gray-200">
                                    {users[0]?.name}
                                </span>
                            </div>
                            <StarRatingInput
                                value={ratingUser1}
                                onChange={setRatingUser1}
                                label="Nota"
                            />
                        </div>
                        <div className="rounded-xl bg-gray-50 p-4 dark:bg-gray-800/50">
                            <div className="mb-2 flex items-center gap-2">
                                <Avatar
                                    src={users[1]?.avatar}
                                    name={users[1]?.name ?? "Usuário 2"}
                                    size="sm"
                                />
                                <span className="text-xs font-medium text-gray-700 dark:text-gray-200">
                                    {users[1]?.name}
                                </span>
                            </div>
                            <StarRatingInput
                                value={ratingUser2}
                                onChange={setRatingUser2}
                                label="Nota"
                            />
                        </div>
                    </div>

                    {/* Avaliação em texto (unificada ou dividida por pessoa) */}
                    <DualReviewInput
                        users={users}
                        splitMode={splitReview}
                        onToggleSplit={setSplitReview}
                        textReview={textReview}
                        onChangeTextReview={setTextReview}
                        textReviewUser1={textReviewUser1}
                        onChangeTextReviewUser1={setTextReviewUser1}
                        textReviewUser2={textReviewUser2}
                        onChangeTextReviewUser2={setTextReviewUser2}
                        disabled={saving}
                        placeholder={
                            isTv
                                ? "O que acharam da temporada / série?"
                                : "O que acharam do filme?"
                        }
                    />

                    {/* Quem indicou? */}
                    <div>
                        <span className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-200">
                            Quem indicou?
                        </span>
                        <div className="flex gap-3">
                            {users.map((user) => (
                                <label
                                    key={user.id}
                                    className={cn(
                                        "flex cursor-pointer items-center gap-2 rounded-xl border-2 px-4 py-2.5 transition-colors",
                                        recommendedBy === user.id
                                            ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-500/10"
                                            : "border-gray-200 hover:border-gray-300 dark:border-gray-700 dark:hover:border-gray-600"
                                    )}
                                >
                                    <input
                                        type="radio"
                                        name="editRecommendedBy"
                                        value={user.id}
                                        checked={recommendedBy === user.id}
                                        onChange={() => setRecommendedBy(user.id)}
                                        disabled={saving}
                                        className="sr-only"
                                    />
                                    <Avatar src={user.avatar} name={user.name} size="sm" />
                                    <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
                                        {user.name}
                                    </span>
                                </label>
                            ))}
                        </div>
                    </div>
                </div>

                {error && (
                    <div
                        role="alert"
                        className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-400"
                    >
                        {error}
                    </div>
                )}

                <div className="mt-6 flex justify-end gap-3">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={saving}
                        className="rounded-xl bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-200 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
                    >
                        Cancelar
                    </button>
                    <button
                        type="button"
                        onClick={handleSave}
                        disabled={saving}
                        className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        {saving ? (
                            <>
                                <Loader2 size={15} className="animate-spin" />
                                Salvando...
                            </>
                        ) : (
                            <>
                                <Save size={15} />
                                Salvar
                            </>
                        )}
                    </button>
                </div>
            </div>
        </Modal>
    );
}
