/*
  Warnings:

  - Added the required column `prescriptionNumber` to the `Prescription` table without a default value. This is not possible if the table is not empty.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Prescription" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "storeId" INTEGER NOT NULL,
    "prescriptionNumber" TEXT NOT NULL,
    "customerId" INTEGER,
    "invoiceId" INTEGER,
    "patientName" TEXT NOT NULL,
    "patientAge" INTEGER,
    "date" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "odSphere" REAL,
    "odCylinder" REAL,
    "odAxis" INTEGER,
    "osSphere" REAL,
    "osCylinder" REAL,
    "osAxis" INTEGER,
    "addValue" REAL,
    "pd" REAL,
    "notes" TEXT,
    "optician" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Prescription_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Prescription_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Prescription_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Prescription" ("addValue", "createdAt", "customerId", "date", "id", "invoiceId", "notes", "odAxis", "odCylinder", "odSphere", "optician", "osAxis", "osCylinder", "osSphere", "patientAge", "patientName", "pd", "storeId", "updatedAt") SELECT "addValue", "createdAt", "customerId", "date", "id", "invoiceId", "notes", "odAxis", "odCylinder", "odSphere", "optician", "osAxis", "osCylinder", "osSphere", "patientAge", "patientName", "pd", "storeId", "updatedAt" FROM "Prescription";
DROP TABLE "Prescription";
ALTER TABLE "new_Prescription" RENAME TO "Prescription";
CREATE INDEX "Prescription_storeId_createdAt_idx" ON "Prescription"("storeId", "createdAt");
CREATE INDEX "Prescription_storeId_customerId_idx" ON "Prescription"("storeId", "customerId");
CREATE UNIQUE INDEX "Prescription_storeId_prescriptionNumber_key" ON "Prescription"("storeId", "prescriptionNumber");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
