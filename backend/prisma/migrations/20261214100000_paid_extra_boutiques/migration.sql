-- Extra boutiques are no longer free: each one pays its own BUSINESS subscription at 9 900 FCFA.
-- Boutiques that were included in their parent get their own subscription, valid until the
-- parent's current period (or trial) ends; after that they must be paid like any other boutique.
INSERT INTO "subscriptions" ("id", "plan", "status", "priceMonthly", "startDate", "endDate", "trialEndsAt", "tenantId", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text,
       'BUSINESS',
       CASE
         WHEN ps."status" = 'TRIAL' AND ps."trialEndsAt" > now() THEN 'TRIAL'::"SubscriptionStatus"
         WHEN ps."status" = 'ACTIVE' AND ps."endDate" > now() THEN 'ACTIVE'::"SubscriptionStatus"
         ELSE 'EXPIRED'::"SubscriptionStatus"
       END,
       9900,
       now(),
       CASE
         WHEN ps."status" = 'TRIAL' AND ps."trialEndsAt" > now() THEN ps."trialEndsAt"
         WHEN ps."status" = 'ACTIVE' AND ps."endDate" > now() THEN ps."endDate"
         ELSE now()
       END,
       CASE WHEN ps."status" = 'TRIAL' AND ps."trialEndsAt" > now() THEN ps."trialEndsAt" END,
       t."id",
       now(),
       now()
FROM "tenants" t
LEFT JOIN "subscriptions" ps ON ps."tenantId" = t."parentTenantId"
WHERE t."includedInParent" = true
  AND t."parentTenantId" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "subscriptions" s WHERE s."tenantId" = t."id");

UPDATE "tenants" SET "includedInParent" = false, "plan" = 'BUSINESS'
WHERE "includedInParent" = true AND "parentTenantId" IS NOT NULL;
