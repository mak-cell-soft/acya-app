export type Locale = "en" | "fr";

export type IntlLocale = "en-US" | "fr-FR";

export type TranslationParams = Record<string, string | number>;

/**
 * Recursively maps a readonly `as const` dictionary shape into a mutable string record
 * with identical keys, enforcing compile-time parity between English and French dictionaries.
 */
export type DeepStringRecord<T> = {
  readonly [K in keyof T]: T[K] extends string
    ? string
    : T[K] extends Record<string, unknown>
      ? DeepStringRecord<T[K]>
      : never;
};

/**
 * Flattens nested object keys into dot-separated string literal paths.
 */
export type NestedKeyOf<T> = T extends Record<string, unknown>
  ? {
      [K in Extract<keyof T, string>]: T[K] extends string
        ? K
        : T[K] extends Record<string, unknown>
          ? `${K}.${NestedKeyOf<T[K]>}`
          : never;
    }[Extract<keyof T, string>]
  : never;
