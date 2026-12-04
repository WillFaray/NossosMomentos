import type { Metadata } from "next";
import { Fraunces, Inter } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { ReviewProvider } from "@/components/reviews/ReviewProvider";
import { AppShell } from "@/components/layout/AppShell";
import { SetupRedirect } from "@/components/setup/SetupRedirect";
import {
    getAllSeriesProgress,
    getCollections,
    getReviews,
    getUsers,
    getWatchlist
} from "@/lib/actions";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const fraunces = Fraunces({
    subsets: ["latin"],
    weight: ["500", "600", "700"],
    style: ["normal", "italic"],
    variable: "--font-serif"
});

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
    title: "NossosMomentos",
    description: "Registre os momentos do casal: filmes e séries assistidos juntos"
};

// Script inline minimalista para prevenir FOUC (flash de tema errado antes da hidratação)
const THEME_INIT_SCRIPT = `(function(){try{var s=localStorage.getItem("theme");var m=document.querySelector('meta[name="color-scheme"]');var d=s==="dark"||(s!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);if(m)m.content=s==="dark"||s==="light"?s:"light dark";}catch(e){}})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
    const [users, reviews, watchlist, seriesProgress, collections] = await Promise.all([
        getUsers(),
        getReviews(),
        getWatchlist(),
        getAllSeriesProgress(),
        getCollections()
    ]);

    // Remove o objeto `recommender` duplicado de cada review antes de serializar no payload RSC
    const serializedReviews = reviews.map(({ recommender: _recommender, ...review }) => review);
    const needsSetup = users.length !== 2;

    return (
        <html lang="pt-BR" className={`${inter.variable} ${fraunces.variable}`} suppressHydrationWarning>
            <head>
                <meta name="color-scheme" content="light dark" />
                <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
            </head>
            <body className={inter.className}>
                <ThemeProvider>
                    <ReviewProvider
                        initialUsers={users}
                        initialReviews={serializedReviews}
                        initialWatchlist={watchlist}
                        initialSeriesProgress={seriesProgress}
                        initialCollections={collections}
                    >
                        <SetupRedirect userCount={users.length}>
                            {needsSetup ? (
                                <main className="min-h-screen">{children}</main>
                            ) : (
                                <AppShell>{children}</AppShell>
                            )}
                        </SetupRedirect>
                    </ReviewProvider>
                </ThemeProvider>
            </body>
        </html>
    );
}
