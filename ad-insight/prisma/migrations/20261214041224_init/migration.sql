-- CreateEnum
CREATE TYPE "Role" AS ENUM ('SUPER_ADMIN', 'ADMIN', 'ANALYST', 'VIEWER');

-- CreateEnum
CREATE TYPE "DataSourceKind" AS ENUM ('API', 'UPLOAD', 'MANUAL', 'DEMO');

-- CreateEnum
CREATE TYPE "AdPlatform" AS ENUM ('NAVER_SA', 'NAVER_GFA');

-- CreateEnum
CREATE TYPE "DataFreshness" AS ENUM ('FRESH', 'SYNCING', 'PROVISIONAL', 'DELAYED', 'ERROR', 'DISCONNECTED');

-- CreateEnum
CREATE TYPE "CredentialKind" AS ENUM ('NAVER_SEARCHAD', 'NAVER_COMMERCE', 'NAVER_GFA');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AlertSeverity" AS ENUM ('URGENT', 'WARNING', 'INFO', 'OPPORTUNITY');

-- CreateEnum
CREATE TYPE "VerificationVerdict" AS ENUM ('MATCH', 'CALC_ERROR', 'BASIS_DIFF', 'INSUFFICIENT_EXPLANATION', 'NEEDS_CHECK', 'WELL_SUPPORTED', 'UNVERIFIABLE', 'EXAGGERATED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastLoginAt" TIMESTAMP(3),

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "settings" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrganizationMember" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'VIEWER',
    "brandIds" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "OrganizationMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Brand" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameEn" TEXT,
    "color" TEXT NOT NULL DEFAULT '#2563EB',
    "positioning" TEXT,
    "targetRoas" DECIMAL(12,4),
    "targetMarginRate" DECIMAL(12,4),
    "targetDailySales" DECIMAL(16,2),
    "adSpendIncludesVat" BOOLEAN NOT NULL DEFAULT false,
    "agencyFeeRate" DECIMAL(12,4),
    "taxFree" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Brand_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Store" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "platform" TEXT NOT NULL DEFAULT 'SMARTSTORE',
    "channelNo" TEXT,
    "credentialId" TEXT,
    "freshness" "DataFreshness" NOT NULL DEFAULT 'DISCONNECTED',
    "lastSyncedAt" TIMESTAMP(3),

    CONSTRAINT "Store_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdAccount" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "platform" "AdPlatform" NOT NULL,
    "name" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "credentialId" TEXT,
    "freshness" "DataFreshness" NOT NULL DEFAULT 'DISCONNECTED',
    "lastSyncedAt" TIMESTAMP(3),

    CONSTRAINT "AdAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApiCredential" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "kind" "CredentialKind" NOT NULL,
    "label" TEXT NOT NULL,
    "publicId" TEXT NOT NULL,
    "encryptedSecret" TEXT NOT NULL,
    "lastTestedAt" TIMESTAMP(3),
    "lastTestOk" BOOLEAN,
    "lastTestMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApiCredential_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Campaign" (
    "id" TEXT NOT NULL,
    "adAccountId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT,
    "subType" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ON',
    "dailyBudget" DECIMAL(16,2),
    "sharedBudgetId" TEXT,
    "source" "DataSourceKind" NOT NULL,
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Campaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdGroup" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ON',
    "bidAmount" DECIMAL(16,2),

    CONSTRAINT "AdGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdCreative" (
    "id" TEXT NOT NULL,
    "adGroupId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "imageUrl" TEXT,
    "productId" TEXT,
    "firstServedAt" DATE,

    CONSTRAINT "AdCreative_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Keyword" (
    "id" TEXT NOT NULL,
    "adGroupId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "bidAmount" DECIMAL(16,2),
    "status" TEXT NOT NULL DEFAULT 'ON',

    CONSTRAINT "Keyword_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SearchTerm" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "category" TEXT,
    "categoryManual" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "SearchTerm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdDailyStat" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "adAccountId" TEXT NOT NULL,
    "platform" "AdPlatform" NOT NULL,
    "statDate" DATE NOT NULL,
    "level" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "entityName" TEXT NOT NULL,
    "breakdown" TEXT NOT NULL DEFAULT '',
    "breakdownValue" TEXT NOT NULL DEFAULT '',
    "impressions" BIGINT NOT NULL DEFAULT 0,
    "clicks" BIGINT NOT NULL DEFAULT 0,
    "spend" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "conversions" DECIMAL(16,4) NOT NULL DEFAULT 0,
    "conversionRevenue" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "purchaseConversions" DECIMAL(16,4),
    "purchaseRevenue" DECIMAL(16,2),
    "avgRank" DECIMAL(8,2),
    "reach" BIGINT,
    "attributionNote" TEXT,
    "source" "DataSourceKind" NOT NULL,
    "freshness" "DataFreshness" NOT NULL DEFAULT 'FRESH',
    "importId" TEXT,
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdDailyStat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SearchTermDailyStat" (
    "id" TEXT NOT NULL,
    "searchTermId" TEXT NOT NULL,
    "adAccountId" TEXT NOT NULL,
    "statDate" DATE NOT NULL,
    "keywordId" TEXT NOT NULL DEFAULT '',
    "impressions" BIGINT NOT NULL DEFAULT 0,
    "clicks" BIGINT NOT NULL DEFAULT 0,
    "spend" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "conversions" DECIMAL(16,4) NOT NULL DEFAULT 0,
    "conversionRevenue" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "source" "DataSourceKind" NOT NULL,
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SearchTermDailyStat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CreativeDailyStat" (
    "id" TEXT NOT NULL,
    "creativeId" TEXT NOT NULL,
    "statDate" DATE NOT NULL,
    "impressions" BIGINT NOT NULL DEFAULT 0,
    "clicks" BIGINT NOT NULL DEFAULT 0,
    "spend" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "conversions" DECIMAL(16,4) NOT NULL DEFAULT 0,
    "conversionRevenue" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "reach" BIGINT,
    "frequency" DECIMAL(10,4),
    "source" "DataSourceKind" NOT NULL,
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CreativeDailyStat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignSnapshot" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "takenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "data" JSONB NOT NULL,

    CONSTRAINT "CampaignSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignChange" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "campaignId" TEXT,
    "changeType" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "changedAt" TIMESTAMP(3),
    "detectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effectiveDate" DATE NOT NULL,
    "source" "DataSourceKind" NOT NULL,

    CONSTRAINT "CampaignChange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductGroup" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "matchKeywords" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "ProductGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "groupId" TEXT,
    "externalId" TEXT,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SALE',
    "groupManual" BOOLEAN NOT NULL DEFAULT false,
    "source" "DataSourceKind" NOT NULL,
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductOption" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "externalId" TEXT,
    "name" TEXT NOT NULL,
    "weightGram" INTEGER,

    CONSTRAINT "ProductOption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductCostHistory" (
    "id" TEXT NOT NULL,
    "optionId" TEXT NOT NULL,
    "validFrom" DATE NOT NULL,
    "validTo" DATE,
    "salePrice" DECIMAL(16,2),
    "purchaseCost" DECIMAL(16,2),
    "shippingCost" DECIMAL(16,2),
    "customerShippingFee" DECIMAL(16,2),
    "boxCost" DECIMAL(16,2),
    "packagingCost" DECIMAL(16,2),
    "icePackCost" DECIMAL(16,2),
    "cushionCost" DECIMAL(16,2),
    "laborCost" DECIMAL(16,2),
    "platformFeeRate" DECIMAL(12,4),
    "paymentFeeRate" DECIMAL(12,4),
    "sellerCoupon" DECIMAL(16,2),
    "otherVariableCost" DECIMAL(16,2),
    "wasteRate" DECIMAL(12,4),
    "otherCost" DECIMAL(16,2),
    "feesAlreadyInSettlement" BOOLEAN NOT NULL DEFAULT false,
    "isActual" BOOLEAN NOT NULL DEFAULT false,
    "memo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT,

    CONSTRAINT "ProductCostHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductPriceHistory" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "optionName" TEXT NOT NULL DEFAULT '',
    "observedAt" TIMESTAMP(3) NOT NULL,
    "listPrice" DECIMAL(16,2),
    "salePrice" DECIMAL(16,2),
    "source" "DataSourceKind" NOT NULL,

    CONSTRAINT "ProductPriceHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventorySnapshot" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "optionName" TEXT NOT NULL DEFAULT '',
    "takenAt" TIMESTAMP(3) NOT NULL,
    "stock" INTEGER,
    "soldOut" BOOLEAN NOT NULL DEFAULT false,
    "source" "DataSourceKind" NOT NULL,

    CONSTRAINT "InventorySnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Order" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "orderNo" TEXT NOT NULL,
    "customerHash" TEXT,
    "paidAt" TIMESTAMP(3) NOT NULL,
    "totalPayment" DECIMAL(16,2) NOT NULL,
    "shippingFee" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "source" "DataSourceKind" NOT NULL,
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderItem" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "productOrderNo" TEXT NOT NULL,
    "productId" TEXT,
    "productName" TEXT NOT NULL,
    "optionName" TEXT NOT NULL DEFAULT '',
    "quantity" INTEGER NOT NULL,
    "unitPrice" DECIMAL(16,2) NOT NULL,
    "totalAmount" DECIMAL(16,2) NOT NULL,
    "sellerDiscount" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "platformDiscount" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "couponDiscount" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL,

    CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Refund" (
    "id" TEXT NOT NULL,
    "orderItemId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "amount" DECIMAL(16,2) NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 0,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "source" "DataSourceKind" NOT NULL,

    CONSTRAINT "Refund_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Settlement" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "settleDate" DATE NOT NULL,
    "productOrderNo" TEXT,
    "saleAmount" DECIMAL(16,2) NOT NULL,
    "feeAmount" DECIMAL(16,2) NOT NULL,
    "settleAmount" DECIMAL(16,2) NOT NULL,
    "source" "DataSourceKind" NOT NULL,
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Settlement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreDailyStat" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "statDate" DATE NOT NULL,
    "grossSales" DECIMAL(16,2),
    "netSales" DECIMAL(16,2),
    "refundAmount" DECIMAL(16,2),
    "orderCount" INTEGER,
    "paymentCount" INTEGER,
    "quantity" INTEGER,
    "visits" INTEGER,
    "conversionRate" DECIMAL(12,4),
    "sellerDiscount" DECIMAL(16,2),
    "platformDiscount" DECIMAL(16,2),
    "newCustomers" INTEGER,
    "source" "DataSourceKind" NOT NULL,
    "freshness" "DataFreshness" NOT NULL DEFAULT 'FRESH',
    "importId" TEXT,
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoreDailyStat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PeriodStat" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "scope" TEXT NOT NULL,
    "entityName" TEXT NOT NULL DEFAULT '',
    "basis" TEXT NOT NULL,
    "metrics" JSONB NOT NULL,
    "source" "DataSourceKind" NOT NULL,
    "note" TEXT,
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PeriodStat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrafficChannelDailyStat" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "statDate" DATE NOT NULL,
    "channel" TEXT NOT NULL,
    "channelDetail" TEXT NOT NULL DEFAULT '',
    "visits" INTEGER,
    "purchases" INTEGER,
    "revenue" DECIMAL(16,2),
    "source" "DataSourceKind" NOT NULL,
    "importId" TEXT,
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrafficChannelDailyStat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerCohort" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "cohortMonth" DATE NOT NULL,
    "customers" INTEGER NOT NULL,
    "repeat7" INTEGER,
    "repeat30" INTEGER,
    "repeat60" INTEGER,
    "repeat90" INTEGER,
    "reliable" BOOLEAN NOT NULL DEFAULT true,
    "computedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerCohort_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Promotion" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "couponInfo" TEXT,
    "sellerDiscount" DECIMAL(16,2),
    "platformDiscount" DECIMAL(16,2),
    "extraAdSpend" DECIMAL(16,2),
    "participationCost" DECIMAL(16,2),
    "targetSales" DECIMAL(16,2),
    "targetOrders" INTEGER,
    "targetRoas" DECIMAL(12,4),
    "targetProfit" DECIMAL(16,2),
    "bannerUrl" TEXT,
    "eventUrl" TEXT,
    "memo" TEXT,
    "comparison" JSONB NOT NULL DEFAULT '{}',
    "source" "DataSourceKind" NOT NULL DEFAULT 'MANUAL',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Promotion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PromotionProduct" (
    "id" TEXT NOT NULL,
    "promotionId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "priceBefore" DECIMAL(16,2),
    "priceDuring" DECIMAL(16,2),
    "discountRate" DECIMAL(12,4),

    CONSTRAINT "PromotionProduct_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PromotionDailyStat" (
    "id" TEXT NOT NULL,
    "promotionId" TEXT NOT NULL,
    "statDate" DATE NOT NULL,
    "grossSales" DECIMAL(16,2),
    "netSales" DECIMAL(16,2),
    "orders" INTEGER,
    "adSpend" DECIMAL(16,2),
    "source" "DataSourceKind" NOT NULL,

    CONSTRAINT "PromotionDailyStat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Budget" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "month" DATE NOT NULL,
    "platform" "AdPlatform",
    "amount" DECIMAL(16,2) NOT NULL,

    CONSTRAINT "Budget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Goal" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "month" DATE NOT NULL,
    "targetSales" DECIMAL(16,2),
    "targetRoas" DECIMAL(12,4),
    "targetMarginRate" DECIMAL(12,4),

    CONSTRAINT "Goal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Competitor" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "memo" TEXT,

    CONSTRAINT "Competitor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompetitorProduct" (
    "id" TEXT NOT NULL,
    "competitorId" TEXT NOT NULL,
    "url" TEXT,
    "name" TEXT NOT NULL,
    "imageUrl" TEXT,
    "optionName" TEXT,
    "weightGram" INTEGER,
    "origin" TEXT,
    "variety" TEXT,
    "grade" TEXT,
    "sizeInfo" TEXT,
    "brix" DECIMAL(6,2),
    "packaging" TEXT,
    "isGift" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "CompetitorProduct_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompetitorPriceHistory" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "checkedAt" DATE NOT NULL,
    "price" DECIMAL(16,2) NOT NULL,
    "salePrice" DECIMAL(16,2),
    "shippingFee" DECIMAL(16,2),
    "reviewCount" INTEGER,
    "rating" DECIMAL(4,2),
    "couponInfo" TEXT,
    "source" "DataSourceKind" NOT NULL,

    CONSTRAINT "CompetitorPriceHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AlertRule" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "params" JSONB NOT NULL DEFAULT '{}',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "channels" TEXT[] DEFAULT ARRAY['WEB']::TEXT[],

    CONSTRAINT "AlertRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Alert" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "ruleKind" TEXT NOT NULL,
    "severity" "AlertSeverity" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "evidence" JSONB NOT NULL DEFAULT '{}',
    "expectedImpact" TEXT,
    "recommendation" TEXT,
    "productName" TEXT,
    "dedupeKey" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acknowledgedAt" TIMESTAMP(3),
    "snoozeUntil" TIMESTAMP(3),

    CONSTRAINT "Alert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiAnalysis" (
    "id" TEXT NOT NULL,
    "brandId" TEXT,
    "kind" TEXT NOT NULL,
    "cacheKey" TEXT NOT NULL,
    "input" JSONB NOT NULL,
    "output" JSONB NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "costUsd" DECIMAL(12,6),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiAnalysis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiConversation" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "brandId" TEXT,
    "title" TEXT NOT NULL,
    "context" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiConversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiMessage" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "data" JSONB,
    "provider" TEXT,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgencyReport" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "inputType" TEXT NOT NULL,
    "extractedText" TEXT NOT NULL,
    "fileName" TEXT,
    "periodStart" DATE,
    "periodEnd" DATE,
    "compareStart" DATE,
    "compareEnd" DATE,
    "isSample" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgencyReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgencyReportVerification" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "result" JSONB NOT NULL,
    "provider" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgencyReportVerification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GeneratedReport" (
    "id" TEXT NOT NULL,
    "brandId" TEXT,
    "kind" TEXT NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "provisional" BOOLEAN NOT NULL DEFAULT false,
    "content" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GeneratedReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DataSource" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "DataSourceKind" NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "description" TEXT,

    CONSTRAINT "DataSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DataImport" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "reportType" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileHash" TEXT NOT NULL,
    "encoding" TEXT,
    "rowCount" INTEGER NOT NULL DEFAULT 0,
    "errorRows" JSONB NOT NULL DEFAULT '[]',
    "columnMapping" JSONB NOT NULL DEFAULT '{}',
    "periodStart" DATE,
    "periodEnd" DATE,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT,
    "cancelledAt" TIMESTAMP(3),

    CONSTRAINT "DataImport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyncJob" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "rangeStart" DATE,
    "rangeEnd" DATE,
    "status" "JobStatus" NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 5,
    "runAfter" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "progress" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "dedupeKey" TEXT NOT NULL,
    "lockedBy" TEXT,
    "lockedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "SyncJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyncLog" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SyncLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "target" TEXT,
    "detail" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "OrganizationMember_organizationId_userId_key" ON "OrganizationMember"("organizationId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "AdAccount_platform_externalId_key" ON "AdAccount"("platform", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "Campaign_adAccountId_externalId_key" ON "Campaign"("adAccountId", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "AdGroup_campaignId_externalId_key" ON "AdGroup"("campaignId", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "AdCreative_adGroupId_externalId_key" ON "AdCreative"("adGroupId", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "Keyword_adGroupId_externalId_key" ON "Keyword"("adGroupId", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "SearchTerm_brandId_text_key" ON "SearchTerm"("brandId", "text");

-- CreateIndex
CREATE INDEX "AdDailyStat_brandId_statDate_idx" ON "AdDailyStat"("brandId", "statDate");

-- CreateIndex
CREATE INDEX "AdDailyStat_adAccountId_statDate_idx" ON "AdDailyStat"("adAccountId", "statDate");

-- CreateIndex
CREATE UNIQUE INDEX "AdDailyStat_platform_adAccountId_statDate_level_entityId_br_key" ON "AdDailyStat"("platform", "adAccountId", "statDate", "level", "entityId", "breakdown", "breakdownValue");

-- CreateIndex
CREATE INDEX "SearchTermDailyStat_statDate_idx" ON "SearchTermDailyStat"("statDate");

-- CreateIndex
CREATE UNIQUE INDEX "SearchTermDailyStat_searchTermId_adAccountId_statDate_keywo_key" ON "SearchTermDailyStat"("searchTermId", "adAccountId", "statDate", "keywordId");

-- CreateIndex
CREATE UNIQUE INDEX "CreativeDailyStat_creativeId_statDate_key" ON "CreativeDailyStat"("creativeId", "statDate");

-- CreateIndex
CREATE INDEX "CampaignSnapshot_campaignId_takenAt_idx" ON "CampaignSnapshot"("campaignId", "takenAt");

-- CreateIndex
CREATE INDEX "CampaignChange_brandId_effectiveDate_idx" ON "CampaignChange"("brandId", "effectiveDate");

-- CreateIndex
CREATE UNIQUE INDEX "ProductGroup_brandId_name_key" ON "ProductGroup"("brandId", "name");

-- CreateIndex
CREATE INDEX "Product_brandId_groupId_idx" ON "Product"("brandId", "groupId");

-- CreateIndex
CREATE UNIQUE INDEX "Product_brandId_name_key" ON "Product"("brandId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "ProductOption_productId_name_key" ON "ProductOption"("productId", "name");

-- CreateIndex
CREATE INDEX "ProductCostHistory_optionId_validFrom_idx" ON "ProductCostHistory"("optionId", "validFrom");

-- CreateIndex
CREATE INDEX "ProductPriceHistory_productId_observedAt_idx" ON "ProductPriceHistory"("productId", "observedAt");

-- CreateIndex
CREATE INDEX "InventorySnapshot_productId_takenAt_idx" ON "InventorySnapshot"("productId", "takenAt");

-- CreateIndex
CREATE INDEX "Order_storeId_paidAt_idx" ON "Order"("storeId", "paidAt");

-- CreateIndex
CREATE INDEX "Order_customerHash_idx" ON "Order"("customerHash");

-- CreateIndex
CREATE UNIQUE INDEX "Order_storeId_orderNo_key" ON "Order"("storeId", "orderNo");

-- CreateIndex
CREATE UNIQUE INDEX "OrderItem_productOrderNo_key" ON "OrderItem"("productOrderNo");

-- CreateIndex
CREATE UNIQUE INDEX "Refund_orderItemId_kind_occurredAt_key" ON "Refund"("orderItemId", "kind", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "Settlement_storeId_settleDate_productOrderNo_key" ON "Settlement"("storeId", "settleDate", "productOrderNo");

-- CreateIndex
CREATE INDEX "StoreDailyStat_brandId_statDate_idx" ON "StoreDailyStat"("brandId", "statDate");

-- CreateIndex
CREATE UNIQUE INDEX "StoreDailyStat_brandId_statDate_source_key" ON "StoreDailyStat"("brandId", "statDate", "source");

-- CreateIndex
CREATE UNIQUE INDEX "PeriodStat_brandId_periodStart_periodEnd_scope_entityName_b_key" ON "PeriodStat"("brandId", "periodStart", "periodEnd", "scope", "entityName", "basis", "source");

-- CreateIndex
CREATE UNIQUE INDEX "TrafficChannelDailyStat_brandId_statDate_channel_channelDet_key" ON "TrafficChannelDailyStat"("brandId", "statDate", "channel", "channelDetail", "source");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerCohort_brandId_cohortMonth_key" ON "CustomerCohort"("brandId", "cohortMonth");

-- CreateIndex
CREATE UNIQUE INDEX "Promotion_brandId_name_startDate_key" ON "Promotion"("brandId", "name", "startDate");

-- CreateIndex
CREATE UNIQUE INDEX "PromotionProduct_promotionId_productId_key" ON "PromotionProduct"("promotionId", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "PromotionDailyStat_promotionId_statDate_key" ON "PromotionDailyStat"("promotionId", "statDate");

-- CreateIndex
CREATE UNIQUE INDEX "Budget_brandId_month_platform_key" ON "Budget"("brandId", "month", "platform");

-- CreateIndex
CREATE UNIQUE INDEX "Goal_brandId_month_key" ON "Goal"("brandId", "month");

-- CreateIndex
CREATE UNIQUE INDEX "Competitor_brandId_name_key" ON "Competitor"("brandId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "CompetitorPriceHistory_productId_checkedAt_key" ON "CompetitorPriceHistory"("productId", "checkedAt");

-- CreateIndex
CREATE UNIQUE INDEX "AlertRule_brandId_kind_key" ON "AlertRule"("brandId", "kind");

-- CreateIndex
CREATE INDEX "Alert_brandId_occurredAt_idx" ON "Alert"("brandId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "Alert_brandId_dedupeKey_key" ON "Alert"("brandId", "dedupeKey");

-- CreateIndex
CREATE UNIQUE INDEX "AiAnalysis_cacheKey_key" ON "AiAnalysis"("cacheKey");

-- CreateIndex
CREATE INDEX "DataImport_brandId_createdAt_idx" ON "DataImport"("brandId", "createdAt");

-- CreateIndex
CREATE INDEX "DataImport_fileHash_idx" ON "DataImport"("fileHash");

-- CreateIndex
CREATE INDEX "SyncJob_status_runAfter_idx" ON "SyncJob"("status", "runAfter");

-- CreateIndex
CREATE INDEX "SyncJob_dedupeKey_status_idx" ON "SyncJob"("dedupeKey", "status");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- AddForeignKey
ALTER TABLE "OrganizationMember" ADD CONSTRAINT "OrganizationMember_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationMember" ADD CONSTRAINT "OrganizationMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Brand" ADD CONSTRAINT "Brand_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Store" ADD CONSTRAINT "Store_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdAccount" ADD CONSTRAINT "AdAccount_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApiCredential" ADD CONSTRAINT "ApiCredential_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_adAccountId_fkey" FOREIGN KEY ("adAccountId") REFERENCES "AdAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdGroup" ADD CONSTRAINT "AdGroup_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdCreative" ADD CONSTRAINT "AdCreative_adGroupId_fkey" FOREIGN KEY ("adGroupId") REFERENCES "AdGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Keyword" ADD CONSTRAINT "Keyword_adGroupId_fkey" FOREIGN KEY ("adGroupId") REFERENCES "AdGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SearchTermDailyStat" ADD CONSTRAINT "SearchTermDailyStat_searchTermId_fkey" FOREIGN KEY ("searchTermId") REFERENCES "SearchTerm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignSnapshot" ADD CONSTRAINT "CampaignSnapshot_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignChange" ADD CONSTRAINT "CampaignChange_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductGroup" ADD CONSTRAINT "ProductGroup_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "ProductGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductOption" ADD CONSTRAINT "ProductOption_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductCostHistory" ADD CONSTRAINT "ProductCostHistory_optionId_fkey" FOREIGN KEY ("optionId") REFERENCES "ProductOption"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductPriceHistory" ADD CONSTRAINT "ProductPriceHistory_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventorySnapshot" ADD CONSTRAINT "InventorySnapshot_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_orderItemId_fkey" FOREIGN KEY ("orderItemId") REFERENCES "OrderItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreDailyStat" ADD CONSTRAINT "StoreDailyStat_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeriodStat" ADD CONSTRAINT "PeriodStat_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrafficChannelDailyStat" ADD CONSTRAINT "TrafficChannelDailyStat_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Promotion" ADD CONSTRAINT "Promotion_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromotionProduct" ADD CONSTRAINT "PromotionProduct_promotionId_fkey" FOREIGN KEY ("promotionId") REFERENCES "Promotion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromotionProduct" ADD CONSTRAINT "PromotionProduct_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromotionDailyStat" ADD CONSTRAINT "PromotionDailyStat_promotionId_fkey" FOREIGN KEY ("promotionId") REFERENCES "Promotion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Budget" ADD CONSTRAINT "Budget_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Goal" ADD CONSTRAINT "Goal_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Competitor" ADD CONSTRAINT "Competitor_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitorProduct" ADD CONSTRAINT "CompetitorProduct_competitorId_fkey" FOREIGN KEY ("competitorId") REFERENCES "Competitor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitorPriceHistory" ADD CONSTRAINT "CompetitorPriceHistory_productId_fkey" FOREIGN KEY ("productId") REFERENCES "CompetitorProduct"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AlertRule" ADD CONSTRAINT "AlertRule_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiConversation" ADD CONSTRAINT "AiConversation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiMessage" ADD CONSTRAINT "AiMessage_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "AiConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgencyReport" ADD CONSTRAINT "AgencyReport_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgencyReportVerification" ADD CONSTRAINT "AgencyReportVerification_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "AgencyReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeneratedReport" ADD CONSTRAINT "GeneratedReport_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataImport" ADD CONSTRAINT "DataImport_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SyncLog" ADD CONSTRAINT "SyncLog_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "SyncJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
