-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Project" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "phase" TEXT NOT NULL DEFAULT 'INITIAL_BUILD',
    "plName" TEXT,
    "status" TEXT NOT NULL DEFAULT 'IN_PROGRESS',
    "lastReportedAt" DATETIME,
    "memo" TEXT NOT NULL DEFAULT '',
    "nextMeetingDate" TEXT,
    "category" TEXT NOT NULL DEFAULT 'WORK',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_Project" ("createdAt", "id", "lastReportedAt", "memo", "name", "nextMeetingDate", "phase", "plName", "status", "updatedAt") SELECT "createdAt", "id", "lastReportedAt", "memo", "name", "nextMeetingDate", "phase", "plName", "status", "updatedAt" FROM "Project";
DROP TABLE "Project";
ALTER TABLE "new_Project" RENAME TO "Project";
CREATE UNIQUE INDEX "Project_name_key" ON "Project"("name");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
