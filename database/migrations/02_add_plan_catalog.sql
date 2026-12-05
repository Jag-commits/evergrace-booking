-- The Plan model was added to schema.prisma upstream without a migration,
-- so `prisma migrate deploy` never created this table. Added so a fresh
-- database migrates cleanly before the meeting booking migration.

-- CreateTable
CREATE TABLE "Plan" (
    "key" TEXT NOT NULL,
    "price" TEXT NOT NULL,
    "perks" TEXT NOT NULL DEFAULT '[]',
    "unlocks" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Plan_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "Plan_order_idx" ON "Plan"("order");
