// Zewar's identity comes from brand/brand.config.json; its colours from brand/theme.css.
import config from "../brand/brand.config.json" with { type: "json" };

export const product = {
  name: config.name,
  nameAr: config.nameAr,
  fullName: config.fullName,
  tagline: config.tagline,
  description: config.description,
  brand: config.brand,
  currency: config.currency,
  storagePrefix: config.storagePrefix,
  themeStorageKey: `${config.storagePrefix}-theme`,
} as const;
