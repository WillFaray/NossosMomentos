"use client";

import { useId } from "react";
import type { User } from "@/types";
import { Avatar } from "@/components/ui/Avatar";
import { cn } from "@/lib/cn";

interface DualReviewInputProps {
    users: User[];
    splitMode: boolean;
    onToggleSplit: (next: boolean) => void;
    textReview: string;
    onChangeTextReview: (val: string) => void;
    textReviewUser1: string;
    onChangeTextReviewUser1: (val: string) => void;
    textReviewUser2: string;
    onChangeTextReviewUser2: (val: string) => void;
    label?: string;
    optionalHint?: string;
    placeholder?: string;
    disabled?: boolean;
    maxLength?: number;
}

export function DualReviewInput({
    users,
    splitMode,
    onToggleSplit,
    textReview,
    onChangeTextReview,
    textReviewUser1,
    onChangeTextReviewUser1,
    textReviewUser2,
    onChangeTextReviewUser2,
    label = "Avaliação curta",
    optionalHint,
    placeholder = "O que acharam da obra?",
    disabled = false,
    maxLength = 280
}: DualReviewInputProps) {
    const sharedId = useId();
    const splitCheckId = useId();
    const user1Id = useId();
    const user2Id = useId();

    const user1 = users[0];
    const user2 = users[1];

    const handleToggle = (checked: boolean) => {
        if (!checked && !textReview.trim()) {
            const fallback =
                textReviewUser1.trim() && textReviewUser2.trim()
                    ? `${textReviewUser1.trim()} / ${textReviewUser2.trim()}`.slice(0, maxLength)
                    : textReviewUser1.trim() || textReviewUser2.trim();
            if (fallback) {
                onChangeTextReview(fallback);
            }
        }
        onToggleSplit(checked);
    };

    return (
        <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <label
                    htmlFor={splitMode ? user1Id : sharedId}
                    className="block text-sm font-medium text-gray-700 dark:text-gray-200"
                >
                    {label}{" "}
                    {optionalHint && (
                        <span className="text-xs font-normal text-gray-400 dark:text-gray-500">
                            {optionalHint}
                        </span>
                    )}
                </label>

                {user1 && user2 && (
                    <label
                        htmlFor={splitCheckId}
                        className={cn(
                            "inline-flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs font-medium transition-colors select-none",
                            splitMode
                                ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                                : "text-gray-500 hover:bg-gray-100 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200",
                            disabled && "cursor-not-allowed opacity-60"
                        )}
                    >
                        <input
                            id={splitCheckId}
                            type="checkbox"
                            checked={splitMode}
                            disabled={disabled}
                            onChange={(e) => handleToggle(e.target.checked)}
                            className="h-3.5 w-3.5 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 dark:border-gray-600 dark:bg-gray-800"
                        />
                        Dividir por pessoa
                    </label>
                )}
            </div>

            {!splitMode || !user1 || !user2 ? (
                <>
                    <textarea
                        id={sharedId}
                        value={textReview}
                        onChange={(e) => onChangeTextReview(e.target.value)}
                        disabled={disabled}
                        rows={3}
                        maxLength={maxLength}
                        placeholder={placeholder}
                        className="w-full resize-none rounded-xl border-0 bg-white px-3.5 py-2.5 text-sm text-gray-900 shadow-sm ring-1 ring-gray-200 transition placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60 dark:bg-card-dark dark:text-gray-100 dark:ring-gray-700"
                    />
                    <p className="mt-1 text-right text-xs text-gray-400 dark:text-gray-500">
                        {textReview.length}/{maxLength}
                    </p>
                </>
            ) : (
                <div className="space-y-2">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {/* Pessoa 1 */}
                        <div className="rounded-xl bg-gray-50/90 p-3 ring-1 ring-gray-200/70 dark:bg-gray-800/40 dark:ring-gray-700/60">
                            <label
                                htmlFor={user1Id}
                                className="mb-2 flex items-center gap-2 text-xs font-semibold text-gray-700 dark:text-gray-200"
                            >
                                <Avatar
                                    src={user1.avatar}
                                    name={user1.name}
                                    size="sm"
                                    className="h-5 w-5 text-[8px]"
                                />
                                {user1.name.split(" ")[0]}
                            </label>
                            <textarea
                                id={user1Id}
                                value={textReviewUser1}
                                onChange={(e) => onChangeTextReviewUser1(e.target.value)}
                                disabled={disabled}
                                rows={3}
                                maxLength={maxLength}
                                placeholder={`O que ${user1.name.split(" ")[0]} achou?`}
                                className="w-full resize-none rounded-lg border-0 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm ring-1 ring-gray-200 transition placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60 dark:bg-card-dark dark:text-gray-100 dark:ring-gray-700"
                            />
                            <p className="mt-1 text-right text-[11px] text-gray-400 dark:text-gray-500">
                                {textReviewUser1.length}/{maxLength}
                            </p>
                        </div>

                        {/* Pessoa 2 */}
                        <div className="rounded-xl bg-gray-50/90 p-3 ring-1 ring-gray-200/70 dark:bg-gray-800/40 dark:ring-gray-700/60">
                            <label
                                htmlFor={user2Id}
                                className="mb-2 flex items-center gap-2 text-xs font-semibold text-gray-700 dark:text-gray-200"
                            >
                                <Avatar
                                    src={user2.avatar}
                                    name={user2.name}
                                    size="sm"
                                    className="h-5 w-5 text-[8px]"
                                />
                                {user2.name.split(" ")[0]}
                            </label>
                            <textarea
                                id={user2Id}
                                value={textReviewUser2}
                                onChange={(e) => onChangeTextReviewUser2(e.target.value)}
                                disabled={disabled}
                                rows={3}
                                maxLength={maxLength}
                                placeholder={`O que ${user2.name.split(" ")[0]} achou?`}
                                className="w-full resize-none rounded-lg border-0 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm ring-1 ring-gray-200 transition placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60 dark:bg-card-dark dark:text-gray-100 dark:ring-gray-700"
                            />
                            <p className="mt-1 text-right text-[11px] text-gray-400 dark:text-gray-500">
                                {textReviewUser2.length}/{maxLength}
                            </p>
                        </div>
                    </div>
                    <p className="text-[11px] text-gray-400 dark:text-gray-500">
                        Basta preencher pelo menos uma das avaliações (até {maxLength} caracteres cada).
                    </p>
                </div>
            )}
        </div>
    );
}
