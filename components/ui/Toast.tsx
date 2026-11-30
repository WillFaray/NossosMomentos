"use client";

import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { cn } from "@/lib/cn";

interface ToastProps {
    open: boolean;
    message: string;
    onClose: () => void;
    variant?: "success" | "error";
}

export function Toast({ open, message, onClose, variant = "success" }: ToastProps) {
    if (!open) return null;

    const isError = variant === "error";

    return (
        <div className="pointer-events-none fixed inset-x-0 top-4 z-[130] flex justify-center px-4">
            <div
                role={isError ? "alert" : "status"}
                className={cn(
                    "pointer-events-auto flex items-center gap-2.5 rounded-full py-2 pl-2.5 pr-4 text-sm font-medium shadow-lg ring-1 animate-slideUp",
                    isError
                        ? "bg-red-600 text-white ring-red-500/40"
                        : "bg-gray-900 text-white ring-black/10 dark:bg-white dark:text-gray-900 dark:ring-white/10"
                )}
            >
                <span
                    className={cn(
                        "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white",
                        isError ? "bg-red-700/80" : "bg-emerald-500"
                    )}
                >
                    {isError ? <AlertCircle size={14} /> : <CheckCircle2 size={14} />}
                </span>
                <span className="max-w-xs truncate sm:max-w-md">{message}</span>
                <button
                    type="button"
                    onClick={onClose}
                    className={cn(
                        "rounded-full p-0.5 transition-colors",
                        isError
                            ? "text-white/80 hover:text-white"
                            : "text-white/60 hover:text-white dark:text-gray-400 dark:hover:text-gray-600"
                    )}
                    aria-label="Fechar notificação"
                >
                    <X size={14} />
                </button>
            </div>
        </div>
    );
}
