-- CreateEnum
CREATE TYPE "SearchStatus" AS ENUM ('pending', 'running', 'completed');

-- CreateEnum
CREATE TYPE "ProviderStatus" AS ENUM ('pending', 'running', 'success', 'empty', 'error');

-- CreateEnum
CREATE TYPE "ResultSource" AS ENUM ('live', 'cache');

-- CreateTable
CREATE TABLE "Search" (
    "id" TEXT NOT NULL,
    "query" TEXT NOT NULL,
    "normalizedQuery" TEXT NOT NULL,
    "zipCode" TEXT NOT NULL,
    "status" "SearchStatus" NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "Search_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProviderResult" (
    "id" TEXT NOT NULL,
    "searchId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "normalizedQuery" TEXT NOT NULL,
    "zipCode" TEXT NOT NULL,
    "status" "ProviderStatus" NOT NULL DEFAULT 'pending',
    "source" "ResultSource",
    "products" JSONB,
    "errorCode" TEXT,
    "error" TEXT,
    "sourceUrl" TEXT,
    "fetchMethod" TEXT,
    "extractionMethod" TEXT,
    "durationMs" INTEGER,
    "retrievedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProviderResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RawPageCache" (
    "key" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "fetchMethod" TEXT NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RawPageCache_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "Search_normalizedQuery_zipCode_createdAt_idx" ON "Search"("normalizedQuery", "zipCode", "createdAt");

-- CreateIndex
CREATE INDEX "ProviderResult_provider_normalizedQuery_zipCode_status_retr_idx" ON "ProviderResult"("provider", "normalizedQuery", "zipCode", "status", "retrievedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ProviderResult_searchId_provider_key" ON "ProviderResult"("searchId", "provider");

-- CreateIndex
CREATE INDEX "RawPageCache_expiresAt_idx" ON "RawPageCache"("expiresAt");

-- AddForeignKey
ALTER TABLE "ProviderResult" ADD CONSTRAINT "ProviderResult_searchId_fkey" FOREIGN KEY ("searchId") REFERENCES "Search"("id") ON DELETE CASCADE ON UPDATE CASCADE;
