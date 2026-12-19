-- CreateTable
CREATE TABLE "GoogleAccount" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "refreshToken" TEXT,
    "scope" TEXT,
    "connectedAt" DATETIME,
    "invalidAt" DATETIME,
    "calendarId" TEXT,
    "lastSyncAt" DATETIME,
    "lastSyncError" TEXT
);
