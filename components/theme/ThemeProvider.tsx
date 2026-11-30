"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

type Theme = "light" | "dark";

interface ThemeContextValue {
    theme: Theme;
    setTheme: (next: Theme) => void;
    toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
    theme: "light",
    setTheme: () => {},
    toggleTheme: () => {}
});

function getSystemTheme(): Theme {
    if (typeof window === "undefined") return "light";
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function readStoredTheme(): Theme | null {
    try {
        const stored = localStorage.getItem("theme");
        return stored === "dark" || stored === "light" ? stored : null;
    } catch {
        return null;
    }
}

function applyThemeToDocument(resolved: Theme, storedOverride: Theme | null) {
    document.documentElement.classList.toggle("dark", resolved === "dark");
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
        meta.setAttribute("content", storedOverride ?? "light dark");
    }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
    const [theme, setThemeState] = useState<Theme>("light");

    useEffect(() => {
        const syncFromStorageOrSystem = () => {
            const stored = readStoredTheme();
            const resolved = stored ?? getSystemTheme();
            setThemeState(resolved);
            applyThemeToDocument(resolved, stored);
        };

        syncFromStorageOrSystem();

        // Sincroniza quando o tema é alterado em outra aba
        const handleStorage = (event: StorageEvent) => {
            if (event.key === "theme" || event.key === null) {
                syncFromStorageOrSystem();
            }
        };

        // Atualiza automaticamente com o SO apenas quando não há override salvo
        const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
        const handleMediaChange = () => {
            const stored = readStoredTheme();
            if (!stored) {
                const resolved = getSystemTheme();
                setThemeState(resolved);
                applyThemeToDocument(resolved, null);
            }
        };

        window.addEventListener("storage", handleStorage);
        mediaQuery.addEventListener("change", handleMediaChange);
        return () => {
            window.removeEventListener("storage", handleStorage);
            mediaQuery.removeEventListener("change", handleMediaChange);
        };
    }, []);

    const setTheme = useCallback((target: Theme) => {
        const system = getSystemTheme();
        const shouldPin = target !== system;
        const storedOverride = shouldPin ? target : null;

        try {
            if (shouldPin) {
                localStorage.setItem("theme", target);
            } else {
                localStorage.removeItem("theme");
            }
        } catch {
            // Aplica o tema mesmo se localStorage estiver bloqueado
        }

        setThemeState(target);
        applyThemeToDocument(target, storedOverride);
    }, []);

    const toggleTheme = useCallback(() => {
        setTheme(theme === "light" ? "dark" : "light");
    }, [theme, setTheme]);

    const value = useMemo(
        () => ({ theme, setTheme, toggleTheme }),
        [theme, setTheme, toggleTheme]
    );

    return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
    return useContext(ThemeContext);
}
