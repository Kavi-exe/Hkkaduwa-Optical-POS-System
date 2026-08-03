-- CreateTable
CREATE TABLE "Prescription" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "storeId" INTEGER NOT NULL,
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

-- CreateIndex
CREATE INDEX "Prescription_storeId_createdAt_idx" ON "Prescription"("storeId", "createdAt");

-- CreateIndex
CREATE INDEX "Prescription_storeId_customerId_idx" ON "Prescription"("storeId", "customerId");
