import type { DeepStringRecord, Locale, NestedKeyOf } from "../types";
import { commonEn, commonFr } from "./common";
import { dashboardEn, dashboardFr } from "./dashboard";
import { monitoringEn, monitoringFr } from "./monitoring";
import { supportEn, supportFr } from "./support";
import { billingEn, billingFr } from "./billing";
import { enterprisesEn, enterprisesFr } from "./enterprises";
import { mobileEn, mobileFr } from "./mobile";
import { crmEn, crmFr } from "./crm";

export const enDictionary = {
  ...commonEn,
  ...dashboardEn,
  ...monitoringEn,
  ...supportEn,
  ...billingEn,
  ...enterprisesEn,
  ...mobileEn,
  ...crmEn,
} as const;

export type TranslationDictionary = DeepStringRecord<typeof enDictionary>;

export const frDictionary: TranslationDictionary = {
  ...commonFr,
  ...dashboardFr,
  ...monitoringFr,
  ...supportFr,
  ...billingFr,
  ...enterprisesFr,
  ...mobileFr,
  ...crmFr,
};

export const dictionaries: Record<Locale, TranslationDictionary> = {
  en: enDictionary,
  fr: frDictionary,
};

export type TranslationKey = NestedKeyOf<typeof enDictionary>;
