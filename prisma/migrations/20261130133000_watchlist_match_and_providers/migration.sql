-- AlterTable
ALTER TABLE "WatchlistItem" ADD COLUMN "votedByIds" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "WatchlistItem" ADD COLUMN "watchProviders" TEXT;
ALTER TABLE "WatchlistItem" ADD COLUMN "providersUpdatedAt" DATETIME;
