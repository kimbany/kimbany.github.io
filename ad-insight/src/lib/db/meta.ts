// 자동 생성 파일 — 직접 고치지 마세요. 원본: prisma/schema.prisma, 생성: node scripts/gen-db-meta.mjs
export interface FieldMeta {
  kind: "scalar" | "enum" | "relation";
  type: string;
  list: boolean;
  optional: boolean;
  updatedAt?: boolean;
  /** Decimal 소수 자리수 (@db.Decimal(p, s)) */
  scale?: number;
  /** @db.Date — 날짜만 (UTC 자정) */
  dateOnly?: boolean;
  default?: { fn?: "cuid" | "now"; value?: unknown };
  fields?: string[];
  references?: string[];
}
export interface ModelMeta {
  name: string;
  idField: string;
  fields: Record<string, FieldMeta>;
  uniques: string[][];
}
export const MODELS: Record<string, ModelMeta> = {
  "User": {
    "name": "User",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "email": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "name": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "passwordHash": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "createdAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      },
      "lastLoginAt": {
        "type": "DateTime",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "memberships": {
        "type": "OrganizationMember",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "conversations": {
        "type": "AiConversation",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "auditLogs": {
        "type": "AuditLog",
        "list": true,
        "optional": false,
        "kind": "relation"
      }
    },
    "uniques": [
      [
        "email"
      ]
    ]
  },
  "Organization": {
    "name": "Organization",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "name": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "createdAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      },
      "members": {
        "type": "OrganizationMember",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "brands": {
        "type": "Brand",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "settings": {
        "type": "Json",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": {}
        }
      }
    },
    "uniques": []
  },
  "OrganizationMember": {
    "name": "OrganizationMember",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "organizationId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "userId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "role": {
        "type": "Role",
        "list": false,
        "optional": false,
        "kind": "enum",
        "default": {
          "value": "VIEWER"
        }
      },
      "brandIds": {
        "type": "String",
        "list": true,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": []
        }
      },
      "organization": {
        "type": "Organization",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "organizationId"
        ],
        "references": [
          "id"
        ]
      },
      "user": {
        "type": "User",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "userId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": [
      [
        "organizationId",
        "userId"
      ]
    ]
  },
  "Brand": {
    "name": "Brand",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "organizationId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "name": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "nameEn": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "color": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": "#2563EB"
        }
      },
      "positioning": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "targetRoas": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 4
      },
      "targetMarginRate": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 4
      },
      "targetDailySales": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "adSpendIncludesVat": {
        "type": "Boolean",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": false
        }
      },
      "agencyFeeRate": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 4
      },
      "taxFree": {
        "type": "Boolean",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": true
        }
      },
      "externalAds": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "naverAds": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "sortOrder": {
        "type": "Int",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": 0
        }
      },
      "createdAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      },
      "organization": {
        "type": "Organization",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "organizationId"
        ],
        "references": [
          "id"
        ]
      },
      "stores": {
        "type": "Store",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "adAccounts": {
        "type": "AdAccount",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "credentials": {
        "type": "ApiCredential",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "products": {
        "type": "Product",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "productGroups": {
        "type": "ProductGroup",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "promotions": {
        "type": "Promotion",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "goals": {
        "type": "Goal",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "budgets": {
        "type": "Budget",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "alertRules": {
        "type": "AlertRule",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "alerts": {
        "type": "Alert",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "agencyReports": {
        "type": "AgencyReport",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "generatedReports": {
        "type": "GeneratedReport",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "competitors": {
        "type": "Competitor",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "storeDailyStats": {
        "type": "StoreDailyStat",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "periodStats": {
        "type": "PeriodStat",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "trafficStats": {
        "type": "TrafficChannelDailyStat",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "dataImports": {
        "type": "DataImport",
        "list": true,
        "optional": false,
        "kind": "relation"
      }
    },
    "uniques": []
  },
  "Store": {
    "name": "Store",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "brandId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "name": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "platform": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": "SMARTSTORE"
        }
      },
      "channelNo": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "credentialId": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "freshness": {
        "type": "DataFreshness",
        "list": false,
        "optional": false,
        "kind": "enum",
        "default": {
          "value": "DISCONNECTED"
        }
      },
      "lastSyncedAt": {
        "type": "DateTime",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "brand": {
        "type": "Brand",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "brandId"
        ],
        "references": [
          "id"
        ]
      },
      "orders": {
        "type": "Order",
        "list": true,
        "optional": false,
        "kind": "relation"
      }
    },
    "uniques": []
  },
  "AdAccount": {
    "name": "AdAccount",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "brandId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "platform": {
        "type": "AdPlatform",
        "list": false,
        "optional": false,
        "kind": "enum"
      },
      "name": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "externalId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "credentialId": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "freshness": {
        "type": "DataFreshness",
        "list": false,
        "optional": false,
        "kind": "enum",
        "default": {
          "value": "DISCONNECTED"
        }
      },
      "lastSyncedAt": {
        "type": "DateTime",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "brand": {
        "type": "Brand",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "brandId"
        ],
        "references": [
          "id"
        ]
      },
      "campaigns": {
        "type": "Campaign",
        "list": true,
        "optional": false,
        "kind": "relation"
      }
    },
    "uniques": [
      [
        "platform",
        "externalId"
      ]
    ]
  },
  "ApiCredential": {
    "name": "ApiCredential",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "brandId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "kind": {
        "type": "CredentialKind",
        "list": false,
        "optional": false,
        "kind": "enum"
      },
      "label": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "publicId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "encryptedSecret": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "lastTestedAt": {
        "type": "DateTime",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "lastTestOk": {
        "type": "Boolean",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "lastTestMessage": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "createdAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      },
      "updatedAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "updatedAt": true
      },
      "brand": {
        "type": "Brand",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "brandId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": []
  },
  "Campaign": {
    "name": "Campaign",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "adAccountId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "externalId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "name": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "type": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "subType": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "status": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": "ON"
        }
      },
      "dailyBudget": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "sharedBudgetId": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "source": {
        "type": "DataSourceKind",
        "list": false,
        "optional": false,
        "kind": "enum"
      },
      "collectedAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      },
      "adAccount": {
        "type": "AdAccount",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "adAccountId"
        ],
        "references": [
          "id"
        ]
      },
      "adGroups": {
        "type": "AdGroup",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "snapshots": {
        "type": "CampaignSnapshot",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "changes": {
        "type": "CampaignChange",
        "list": true,
        "optional": false,
        "kind": "relation"
      }
    },
    "uniques": [
      [
        "adAccountId",
        "externalId"
      ]
    ]
  },
  "AdGroup": {
    "name": "AdGroup",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "campaignId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "externalId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "name": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "status": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": "ON"
        }
      },
      "bidAmount": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "campaign": {
        "type": "Campaign",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "campaignId"
        ],
        "references": [
          "id"
        ]
      },
      "creatives": {
        "type": "AdCreative",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "keywords": {
        "type": "Keyword",
        "list": true,
        "optional": false,
        "kind": "relation"
      }
    },
    "uniques": [
      [
        "campaignId",
        "externalId"
      ]
    ]
  },
  "AdCreative": {
    "name": "AdCreative",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "adGroupId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "externalId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "name": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "imageUrl": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "productId": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "firstServedAt": {
        "type": "DateTime",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "dateOnly": true
      },
      "adGroup": {
        "type": "AdGroup",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "adGroupId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": [
      [
        "adGroupId",
        "externalId"
      ]
    ]
  },
  "Keyword": {
    "name": "Keyword",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "adGroupId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "externalId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "text": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "bidAmount": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "status": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": "ON"
        }
      },
      "adGroup": {
        "type": "AdGroup",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "adGroupId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": [
      [
        "adGroupId",
        "externalId"
      ]
    ]
  },
  "SearchTerm": {
    "name": "SearchTerm",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "brandId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "text": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "category": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "categoryManual": {
        "type": "Boolean",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": false
        }
      },
      "stats": {
        "type": "SearchTermDailyStat",
        "list": true,
        "optional": false,
        "kind": "relation"
      }
    },
    "uniques": [
      [
        "brandId",
        "text"
      ]
    ]
  },
  "AdDailyStat": {
    "name": "AdDailyStat",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "brandId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "adAccountId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "platform": {
        "type": "AdPlatform",
        "list": false,
        "optional": false,
        "kind": "enum"
      },
      "statDate": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "dateOnly": true
      },
      "level": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "entityId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "entityName": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "parentName": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "parentId": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "breakdown": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": ""
        }
      },
      "breakdownValue": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": ""
        }
      },
      "impressions": {
        "type": "BigInt",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": 0
        }
      },
      "clicks": {
        "type": "BigInt",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": 0
        }
      },
      "spend": {
        "type": "Decimal",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "scale": 2,
        "default": {
          "value": "0"
        }
      },
      "conversions": {
        "type": "Decimal",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "scale": 4,
        "default": {
          "value": "0"
        }
      },
      "conversionRevenue": {
        "type": "Decimal",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "scale": 2,
        "default": {
          "value": "0"
        }
      },
      "purchaseConversions": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 4
      },
      "purchaseRevenue": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "clickConversions": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 4
      },
      "clickRevenue": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "viewConversions": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 4
      },
      "viewRevenue": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "avgRank": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "reach": {
        "type": "BigInt",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "attributionNote": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "source": {
        "type": "DataSourceKind",
        "list": false,
        "optional": false,
        "kind": "enum"
      },
      "freshness": {
        "type": "DataFreshness",
        "list": false,
        "optional": false,
        "kind": "enum",
        "default": {
          "value": "FRESH"
        }
      },
      "importId": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "collectedAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      }
    },
    "uniques": [
      [
        "platform",
        "adAccountId",
        "statDate",
        "level",
        "entityId",
        "breakdown",
        "breakdownValue"
      ]
    ]
  },
  "SearchTermDailyStat": {
    "name": "SearchTermDailyStat",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "searchTermId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "adAccountId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "statDate": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "dateOnly": true
      },
      "keywordId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": ""
        }
      },
      "impressions": {
        "type": "BigInt",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": 0
        }
      },
      "clicks": {
        "type": "BigInt",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": 0
        }
      },
      "spend": {
        "type": "Decimal",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "scale": 2,
        "default": {
          "value": "0"
        }
      },
      "conversions": {
        "type": "Decimal",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "scale": 4,
        "default": {
          "value": "0"
        }
      },
      "conversionRevenue": {
        "type": "Decimal",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "scale": 2,
        "default": {
          "value": "0"
        }
      },
      "source": {
        "type": "DataSourceKind",
        "list": false,
        "optional": false,
        "kind": "enum"
      },
      "collectedAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      },
      "searchTerm": {
        "type": "SearchTerm",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "searchTermId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": [
      [
        "searchTermId",
        "adAccountId",
        "statDate",
        "keywordId"
      ]
    ]
  },
  "CreativeDailyStat": {
    "name": "CreativeDailyStat",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "creativeId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "statDate": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "dateOnly": true
      },
      "impressions": {
        "type": "BigInt",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": 0
        }
      },
      "clicks": {
        "type": "BigInt",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": 0
        }
      },
      "spend": {
        "type": "Decimal",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "scale": 2,
        "default": {
          "value": "0"
        }
      },
      "conversions": {
        "type": "Decimal",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "scale": 4,
        "default": {
          "value": "0"
        }
      },
      "conversionRevenue": {
        "type": "Decimal",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "scale": 2,
        "default": {
          "value": "0"
        }
      },
      "reach": {
        "type": "BigInt",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "frequency": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 4
      },
      "source": {
        "type": "DataSourceKind",
        "list": false,
        "optional": false,
        "kind": "enum"
      },
      "collectedAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      }
    },
    "uniques": [
      [
        "creativeId",
        "statDate"
      ]
    ]
  },
  "CampaignSnapshot": {
    "name": "CampaignSnapshot",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "campaignId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "takenAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      },
      "data": {
        "type": "Json",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "campaign": {
        "type": "Campaign",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "campaignId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": []
  },
  "CampaignChange": {
    "name": "CampaignChange",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "brandId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "campaignId": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "changeType": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "description": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "before": {
        "type": "Json",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "after": {
        "type": "Json",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "changedAt": {
        "type": "DateTime",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "detectedAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      },
      "effectiveDate": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "dateOnly": true
      },
      "source": {
        "type": "DataSourceKind",
        "list": false,
        "optional": false,
        "kind": "enum"
      },
      "campaign": {
        "type": "Campaign",
        "list": false,
        "optional": true,
        "kind": "relation",
        "fields": [
          "campaignId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": []
  },
  "ProductGroup": {
    "name": "ProductGroup",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "brandId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "name": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "matchKeywords": {
        "type": "String",
        "list": true,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": []
        }
      },
      "brand": {
        "type": "Brand",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "brandId"
        ],
        "references": [
          "id"
        ]
      },
      "products": {
        "type": "Product",
        "list": true,
        "optional": false,
        "kind": "relation"
      }
    },
    "uniques": [
      [
        "brandId",
        "name"
      ]
    ]
  },
  "Product": {
    "name": "Product",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "brandId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "groupId": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "externalId": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "name": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "status": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": "SALE"
        }
      },
      "groupManual": {
        "type": "Boolean",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": false
        }
      },
      "source": {
        "type": "DataSourceKind",
        "list": false,
        "optional": false,
        "kind": "enum"
      },
      "collectedAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      },
      "brand": {
        "type": "Brand",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "brandId"
        ],
        "references": [
          "id"
        ]
      },
      "group": {
        "type": "ProductGroup",
        "list": false,
        "optional": true,
        "kind": "relation",
        "fields": [
          "groupId"
        ],
        "references": [
          "id"
        ]
      },
      "options": {
        "type": "ProductOption",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "priceHistory": {
        "type": "ProductPriceHistory",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "inventory": {
        "type": "InventorySnapshot",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "promotionProducts": {
        "type": "PromotionProduct",
        "list": true,
        "optional": false,
        "kind": "relation"
      }
    },
    "uniques": [
      [
        "brandId",
        "name"
      ]
    ]
  },
  "ProductOption": {
    "name": "ProductOption",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "productId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "externalId": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "name": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "weightGram": {
        "type": "Int",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "product": {
        "type": "Product",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "productId"
        ],
        "references": [
          "id"
        ]
      },
      "costs": {
        "type": "ProductCostHistory",
        "list": true,
        "optional": false,
        "kind": "relation"
      }
    },
    "uniques": [
      [
        "productId",
        "name"
      ]
    ]
  },
  "ProductCostHistory": {
    "name": "ProductCostHistory",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "optionId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "validFrom": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "dateOnly": true
      },
      "validTo": {
        "type": "DateTime",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "dateOnly": true
      },
      "salePrice": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "purchaseCost": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "shippingCost": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "customerShippingFee": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "boxCost": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "packagingCost": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "icePackCost": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "cushionCost": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "laborCost": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "platformFeeRate": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 4
      },
      "paymentFeeRate": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 4
      },
      "sellerCoupon": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "otherVariableCost": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "wasteRate": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 4
      },
      "otherCost": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "feesAlreadyInSettlement": {
        "type": "Boolean",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": false
        }
      },
      "isActual": {
        "type": "Boolean",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": false
        }
      },
      "memo": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "createdAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      },
      "createdBy": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "option": {
        "type": "ProductOption",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "optionId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": []
  },
  "ProductPriceHistory": {
    "name": "ProductPriceHistory",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "productId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "optionName": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": ""
        }
      },
      "observedAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "listPrice": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "salePrice": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "source": {
        "type": "DataSourceKind",
        "list": false,
        "optional": false,
        "kind": "enum"
      },
      "product": {
        "type": "Product",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "productId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": []
  },
  "InventorySnapshot": {
    "name": "InventorySnapshot",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "productId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "optionName": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": ""
        }
      },
      "takenAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "stock": {
        "type": "Int",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "soldOut": {
        "type": "Boolean",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": false
        }
      },
      "source": {
        "type": "DataSourceKind",
        "list": false,
        "optional": false,
        "kind": "enum"
      },
      "product": {
        "type": "Product",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "productId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": []
  },
  "Order": {
    "name": "Order",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "storeId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "orderNo": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "customerHash": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "paidAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "totalPayment": {
        "type": "Decimal",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "scale": 2
      },
      "shippingFee": {
        "type": "Decimal",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "scale": 2,
        "default": {
          "value": "0"
        }
      },
      "source": {
        "type": "DataSourceKind",
        "list": false,
        "optional": false,
        "kind": "enum"
      },
      "collectedAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      },
      "store": {
        "type": "Store",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "storeId"
        ],
        "references": [
          "id"
        ]
      },
      "items": {
        "type": "OrderItem",
        "list": true,
        "optional": false,
        "kind": "relation"
      }
    },
    "uniques": [
      [
        "storeId",
        "orderNo"
      ]
    ]
  },
  "OrderItem": {
    "name": "OrderItem",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "orderId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "productOrderNo": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "productId": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "productName": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "optionName": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": ""
        }
      },
      "quantity": {
        "type": "Int",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "unitPrice": {
        "type": "Decimal",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "scale": 2
      },
      "totalAmount": {
        "type": "Decimal",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "scale": 2
      },
      "sellerDiscount": {
        "type": "Decimal",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "scale": 2,
        "default": {
          "value": "0"
        }
      },
      "platformDiscount": {
        "type": "Decimal",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "scale": 2,
        "default": {
          "value": "0"
        }
      },
      "couponDiscount": {
        "type": "Decimal",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "scale": 2,
        "default": {
          "value": "0"
        }
      },
      "status": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "order": {
        "type": "Order",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "orderId"
        ],
        "references": [
          "id"
        ]
      },
      "refunds": {
        "type": "Refund",
        "list": true,
        "optional": false,
        "kind": "relation"
      }
    },
    "uniques": [
      [
        "productOrderNo"
      ]
    ]
  },
  "Refund": {
    "name": "Refund",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "orderItemId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "kind": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "amount": {
        "type": "Decimal",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "scale": 2
      },
      "quantity": {
        "type": "Int",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": 0
        }
      },
      "occurredAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "source": {
        "type": "DataSourceKind",
        "list": false,
        "optional": false,
        "kind": "enum"
      },
      "orderItem": {
        "type": "OrderItem",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "orderItemId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": [
      [
        "orderItemId",
        "kind",
        "occurredAt"
      ]
    ]
  },
  "Settlement": {
    "name": "Settlement",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "storeId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "settleDate": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "dateOnly": true
      },
      "productOrderNo": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "saleAmount": {
        "type": "Decimal",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "scale": 2
      },
      "feeAmount": {
        "type": "Decimal",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "scale": 2
      },
      "settleAmount": {
        "type": "Decimal",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "scale": 2
      },
      "source": {
        "type": "DataSourceKind",
        "list": false,
        "optional": false,
        "kind": "enum"
      },
      "collectedAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      }
    },
    "uniques": [
      [
        "storeId",
        "settleDate",
        "productOrderNo"
      ]
    ]
  },
  "CommerceProductOrder": {
    "name": "CommerceProductOrder",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "brandId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "orderDate": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "orderDay": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "dateOnly": true
      },
      "status": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "productName": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "optionName": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "quantity": {
        "type": "Int",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": 0
        }
      },
      "totalPayment": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "sellerDiscount": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "customerKey": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "collectedAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      }
    },
    "uniques": []
  },
  "StoreChannelStat": {
    "name": "StoreChannelStat",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "brandId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "periodStart": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "dateOnly": true
      },
      "periodEnd": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "dateOnly": true
      },
      "basis": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "path1": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "path2": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "path3": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "visits": {
        "type": "Int",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "payments": {
        "type": "Int",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "sales": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "importId": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "collectedAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      }
    },
    "uniques": [
      [
        "brandId",
        "periodStart",
        "periodEnd",
        "basis",
        "path1",
        "path2",
        "path3"
      ]
    ]
  },
  "StoreDailyStat": {
    "name": "StoreDailyStat",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "brandId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "statDate": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "dateOnly": true
      },
      "grossSales": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "netSales": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "refundAmount": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "orderCount": {
        "type": "Int",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "paymentCount": {
        "type": "Int",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "quantity": {
        "type": "Int",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "visits": {
        "type": "Int",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "conversionRate": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 4
      },
      "sellerDiscount": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "platformDiscount": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "newCustomers": {
        "type": "Int",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "source": {
        "type": "DataSourceKind",
        "list": false,
        "optional": false,
        "kind": "enum"
      },
      "freshness": {
        "type": "DataFreshness",
        "list": false,
        "optional": false,
        "kind": "enum",
        "default": {
          "value": "FRESH"
        }
      },
      "importId": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "collectedAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      },
      "brand": {
        "type": "Brand",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "brandId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": [
      [
        "brandId",
        "statDate",
        "source"
      ]
    ]
  },
  "PeriodStat": {
    "name": "PeriodStat",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "brandId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "periodStart": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "dateOnly": true
      },
      "periodEnd": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "dateOnly": true
      },
      "scope": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "entityName": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": ""
        }
      },
      "basis": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "metrics": {
        "type": "Json",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "source": {
        "type": "DataSourceKind",
        "list": false,
        "optional": false,
        "kind": "enum"
      },
      "note": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "collectedAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      },
      "brand": {
        "type": "Brand",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "brandId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": [
      [
        "brandId",
        "periodStart",
        "periodEnd",
        "scope",
        "entityName",
        "basis",
        "source"
      ]
    ]
  },
  "TrafficChannelDailyStat": {
    "name": "TrafficChannelDailyStat",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "brandId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "statDate": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "dateOnly": true
      },
      "channel": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "channelDetail": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": ""
        }
      },
      "visits": {
        "type": "Int",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "purchases": {
        "type": "Int",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "revenue": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "source": {
        "type": "DataSourceKind",
        "list": false,
        "optional": false,
        "kind": "enum"
      },
      "importId": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "collectedAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      },
      "brand": {
        "type": "Brand",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "brandId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": [
      [
        "brandId",
        "statDate",
        "channel",
        "channelDetail",
        "source"
      ]
    ]
  },
  "CustomerCohort": {
    "name": "CustomerCohort",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "brandId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "cohortMonth": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "dateOnly": true
      },
      "customers": {
        "type": "Int",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "repeat7": {
        "type": "Int",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "repeat30": {
        "type": "Int",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "repeat60": {
        "type": "Int",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "repeat90": {
        "type": "Int",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "reliable": {
        "type": "Boolean",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": true
        }
      },
      "computedAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      }
    },
    "uniques": [
      [
        "brandId",
        "cohortMonth"
      ]
    ]
  },
  "Promotion": {
    "name": "Promotion",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "brandId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "name": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "startDate": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "dateOnly": true
      },
      "endDate": {
        "type": "DateTime",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "dateOnly": true
      },
      "couponInfo": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "sellerDiscount": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "platformDiscount": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "extraAdSpend": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "participationCost": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "targetSales": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "targetOrders": {
        "type": "Int",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "targetRoas": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 4
      },
      "targetProfit": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "bannerUrl": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "eventUrl": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "memo": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "comparison": {
        "type": "Json",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": {}
        }
      },
      "source": {
        "type": "DataSourceKind",
        "list": false,
        "optional": false,
        "kind": "enum",
        "default": {
          "value": "MANUAL"
        }
      },
      "createdAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      },
      "brand": {
        "type": "Brand",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "brandId"
        ],
        "references": [
          "id"
        ]
      },
      "products": {
        "type": "PromotionProduct",
        "list": true,
        "optional": false,
        "kind": "relation"
      },
      "dailyStats": {
        "type": "PromotionDailyStat",
        "list": true,
        "optional": false,
        "kind": "relation"
      }
    },
    "uniques": [
      [
        "brandId",
        "name",
        "startDate"
      ]
    ]
  },
  "PromotionProduct": {
    "name": "PromotionProduct",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "promotionId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "productId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "priceBefore": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "priceDuring": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "discountRate": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 4
      },
      "promotion": {
        "type": "Promotion",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "promotionId"
        ],
        "references": [
          "id"
        ]
      },
      "product": {
        "type": "Product",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "productId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": [
      [
        "promotionId",
        "productId"
      ]
    ]
  },
  "PromotionDailyStat": {
    "name": "PromotionDailyStat",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "promotionId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "statDate": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "dateOnly": true
      },
      "grossSales": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "netSales": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "orders": {
        "type": "Int",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "adSpend": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "source": {
        "type": "DataSourceKind",
        "list": false,
        "optional": false,
        "kind": "enum"
      },
      "promotion": {
        "type": "Promotion",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "promotionId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": [
      [
        "promotionId",
        "statDate"
      ]
    ]
  },
  "Budget": {
    "name": "Budget",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "brandId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "month": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "dateOnly": true
      },
      "platform": {
        "type": "AdPlatform",
        "list": false,
        "optional": true,
        "kind": "enum"
      },
      "amount": {
        "type": "Decimal",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "scale": 2
      },
      "brand": {
        "type": "Brand",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "brandId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": [
      [
        "brandId",
        "month",
        "platform"
      ]
    ]
  },
  "Goal": {
    "name": "Goal",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "brandId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "month": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "dateOnly": true
      },
      "targetSales": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "targetRoas": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 4
      },
      "targetMarginRate": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 4
      },
      "brand": {
        "type": "Brand",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "brandId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": [
      [
        "brandId",
        "month"
      ]
    ]
  },
  "Competitor": {
    "name": "Competitor",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "brandId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "name": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "memo": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "brand": {
        "type": "Brand",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "brandId"
        ],
        "references": [
          "id"
        ]
      },
      "products": {
        "type": "CompetitorProduct",
        "list": true,
        "optional": false,
        "kind": "relation"
      }
    },
    "uniques": [
      [
        "brandId",
        "name"
      ]
    ]
  },
  "CompetitorProduct": {
    "name": "CompetitorProduct",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "competitorId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "url": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "name": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "imageUrl": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "optionName": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "weightGram": {
        "type": "Int",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "origin": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "variety": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "grade": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "sizeInfo": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "brix": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "packaging": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "isGift": {
        "type": "Boolean",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": false
        }
      },
      "competitor": {
        "type": "Competitor",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "competitorId"
        ],
        "references": [
          "id"
        ]
      },
      "prices": {
        "type": "CompetitorPriceHistory",
        "list": true,
        "optional": false,
        "kind": "relation"
      }
    },
    "uniques": []
  },
  "CompetitorPriceHistory": {
    "name": "CompetitorPriceHistory",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "productId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "checkedAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "dateOnly": true
      },
      "price": {
        "type": "Decimal",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "scale": 2
      },
      "salePrice": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "shippingFee": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "reviewCount": {
        "type": "Int",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "rating": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 2
      },
      "couponInfo": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "source": {
        "type": "DataSourceKind",
        "list": false,
        "optional": false,
        "kind": "enum"
      },
      "product": {
        "type": "CompetitorProduct",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "productId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": [
      [
        "productId",
        "checkedAt"
      ]
    ]
  },
  "AlertRule": {
    "name": "AlertRule",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "brandId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "kind": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "params": {
        "type": "Json",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": {}
        }
      },
      "enabled": {
        "type": "Boolean",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": true
        }
      },
      "channels": {
        "type": "String",
        "list": true,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": [
            "WEB"
          ]
        }
      },
      "brand": {
        "type": "Brand",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "brandId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": [
      [
        "brandId",
        "kind"
      ]
    ]
  },
  "Alert": {
    "name": "Alert",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "brandId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "ruleKind": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "severity": {
        "type": "AlertSeverity",
        "list": false,
        "optional": false,
        "kind": "enum"
      },
      "title": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "message": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "evidence": {
        "type": "Json",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": {}
        }
      },
      "expectedImpact": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "recommendation": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "checked": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "criterion": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "productName": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "dedupeKey": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "occurredAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      },
      "acknowledgedAt": {
        "type": "DateTime",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "snoozeUntil": {
        "type": "DateTime",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "brand": {
        "type": "Brand",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "brandId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": [
      [
        "brandId",
        "dedupeKey"
      ]
    ]
  },
  "AiAnalysis": {
    "name": "AiAnalysis",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "brandId": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "kind": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "cacheKey": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "input": {
        "type": "Json",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "output": {
        "type": "Json",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "provider": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "model": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "inputTokens": {
        "type": "Int",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "outputTokens": {
        "type": "Int",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "costUsd": {
        "type": "Decimal",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "scale": 6
      },
      "createdAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      }
    },
    "uniques": [
      [
        "cacheKey"
      ]
    ]
  },
  "AiConversation": {
    "name": "AiConversation",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "userId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "brandId": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "title": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "context": {
        "type": "Json",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": {}
        }
      },
      "createdAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      },
      "updatedAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "updatedAt": true
      },
      "user": {
        "type": "User",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "userId"
        ],
        "references": [
          "id"
        ]
      },
      "messages": {
        "type": "AiMessage",
        "list": true,
        "optional": false,
        "kind": "relation"
      }
    },
    "uniques": []
  },
  "AiMessage": {
    "name": "AiMessage",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "conversationId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "role": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "content": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "data": {
        "type": "Json",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "provider": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "inputTokens": {
        "type": "Int",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "outputTokens": {
        "type": "Int",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "createdAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      },
      "conversation": {
        "type": "AiConversation",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "conversationId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": []
  },
  "AgencyReport": {
    "name": "AgencyReport",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "brandId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "title": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "inputType": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "extractedText": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "fileName": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "periodStart": {
        "type": "DateTime",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "dateOnly": true
      },
      "periodEnd": {
        "type": "DateTime",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "dateOnly": true
      },
      "compareStart": {
        "type": "DateTime",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "dateOnly": true
      },
      "compareEnd": {
        "type": "DateTime",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "dateOnly": true
      },
      "isSample": {
        "type": "Boolean",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": false
        }
      },
      "createdAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      },
      "brand": {
        "type": "Brand",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "brandId"
        ],
        "references": [
          "id"
        ]
      },
      "verifications": {
        "type": "AgencyReportVerification",
        "list": true,
        "optional": false,
        "kind": "relation"
      }
    },
    "uniques": []
  },
  "AgencyReportVerification": {
    "name": "AgencyReportVerification",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "reportId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "result": {
        "type": "Json",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "provider": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "createdAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      },
      "report": {
        "type": "AgencyReport",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "reportId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": []
  },
  "GeneratedReport": {
    "name": "GeneratedReport",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "brandId": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "kind": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "periodStart": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "dateOnly": true
      },
      "periodEnd": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "dateOnly": true
      },
      "provisional": {
        "type": "Boolean",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": false
        }
      },
      "content": {
        "type": "Json",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "createdAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      },
      "brand": {
        "type": "Brand",
        "list": false,
        "optional": true,
        "kind": "relation",
        "fields": [
          "brandId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": []
  },
  "DataSource": {
    "name": "DataSource",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "name": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "kind": {
        "type": "DataSourceKind",
        "list": false,
        "optional": false,
        "kind": "enum"
      },
      "priority": {
        "type": "Int",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": 0
        }
      },
      "description": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      }
    },
    "uniques": []
  },
  "DataImport": {
    "name": "DataImport",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "brandId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "reportType": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "fileName": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "fileHash": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "encoding": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "rowCount": {
        "type": "Int",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": 0
        }
      },
      "errorRows": {
        "type": "Json",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": []
        }
      },
      "columnMapping": {
        "type": "Json",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": {}
        }
      },
      "periodStart": {
        "type": "DateTime",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "dateOnly": true
      },
      "periodEnd": {
        "type": "DateTime",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "dateOnly": true
      },
      "status": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": "ACTIVE"
        }
      },
      "createdAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      },
      "createdBy": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "cancelledAt": {
        "type": "DateTime",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "brand": {
        "type": "Brand",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "brandId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": []
  },
  "SyncJob": {
    "name": "SyncJob",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "kind": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "brandId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "targetId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "rangeStart": {
        "type": "DateTime",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "dateOnly": true
      },
      "rangeEnd": {
        "type": "DateTime",
        "list": false,
        "optional": true,
        "kind": "scalar",
        "dateOnly": true
      },
      "status": {
        "type": "JobStatus",
        "list": false,
        "optional": false,
        "kind": "enum",
        "default": {
          "value": "QUEUED"
        }
      },
      "attempts": {
        "type": "Int",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": 0
        }
      },
      "maxAttempts": {
        "type": "Int",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": 5
        }
      },
      "runAfter": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      },
      "progress": {
        "type": "Int",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "value": 0
        }
      },
      "lastError": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "dedupeKey": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "lockedBy": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "lockedAt": {
        "type": "DateTime",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "createdAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      },
      "finishedAt": {
        "type": "DateTime",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "logs": {
        "type": "SyncLog",
        "list": true,
        "optional": false,
        "kind": "relation"
      }
    },
    "uniques": []
  },
  "SyncLog": {
    "name": "SyncLog",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "jobId": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "level": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "message": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "createdAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      },
      "job": {
        "type": "SyncJob",
        "list": false,
        "optional": false,
        "kind": "relation",
        "fields": [
          "jobId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": []
  },
  "AuditLog": {
    "name": "AuditLog",
    "idField": "id",
    "fields": {
      "id": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "cuid"
        }
      },
      "userId": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "action": {
        "type": "String",
        "list": false,
        "optional": false,
        "kind": "scalar"
      },
      "target": {
        "type": "String",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "detail": {
        "type": "Json",
        "list": false,
        "optional": true,
        "kind": "scalar"
      },
      "createdAt": {
        "type": "DateTime",
        "list": false,
        "optional": false,
        "kind": "scalar",
        "default": {
          "fn": "now"
        }
      },
      "user": {
        "type": "User",
        "list": false,
        "optional": true,
        "kind": "relation",
        "fields": [
          "userId"
        ],
        "references": [
          "id"
        ]
      }
    },
    "uniques": []
  }
};
