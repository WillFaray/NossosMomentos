import { Suspense } from "react";
import { DiscoverySpotlight } from "@/components/discovery/DiscoverySpotlight";

export default function DiscoverPage() {
    return (
        <Suspense
            fallback={
                <div className="space-y-6">
                    <div className="h-14 w-64 animate-pulse rounded-2xl bg-gray-200/70 dark:bg-gray-800/70" />
                    <div className="h-[520px] animate-pulse rounded-3xl bg-white ring-1 ring-gray-200 dark:bg-card-dark dark:ring-gray-800" />
                </div>
            }
        >
            <DiscoverySpotlight />
        </Suspense>
    );
}
