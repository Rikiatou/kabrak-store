-- AlterTable
ALTER TABLE "products" ADD COLUMN "expiryDate" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "products_tenantId_expiryDate_idx" ON "products"("tenantId", "expiryDate");
