using System.Globalization;
using System.Text;

namespace ms.webapp.api.acya.common
{
    public sealed record MeasurementUnitDefinition(
        string Code,
        string Label,
        string DisplaySymbol,
        string Category,
        bool AllowsDecimals,
        bool IsServiceUnit = false
    );

    /// <summary>
    /// Centralized source of truth for article measurement units (merchandise and services).
    /// </summary>
    public static class MeasurementUnits
    {
        public static readonly IReadOnlyList<MeasurementUnitDefinition> MerchandiseUnits = new List<MeasurementUnitDefinition>
        {
            // Unitaire
            new("PCS", "Pièce", "PCS", "Unitaire", AllowsDecimals: false),

            // Dimensions (Volume, Surface, Longueur)
            new("M3", "Mètre cube", "M³", "Dimensions", AllowsDecimals: true),
            new("M2", "Mètre carré", "M²", "Dimensions", AllowsDecimals: true),
            new("ML", "Mètre linéaire", "ML", "Dimensions", AllowsDecimals: true),

            // Poids
            new("T", "Tonne", "T", "Poids", AllowsDecimals: true),
            new("KG", "Kilogramme", "KG", "Poids", AllowsDecimals: true),
            new("Q", "Quintal", "Q", "Poids", AllowsDecimals: true),

            // Conditionnement
            new("SAC", "Sac", "SAC", "Conditionnement", AllowsDecimals: false),
            new("BIGBAG", "Big Bag", "BIGBAG", "Conditionnement", AllowsDecimals: false),
            new("PALETTE", "Palette", "PALETTE", "Conditionnement", AllowsDecimals: false),
            new("BOITE", "Boîte", "BOITE", "Conditionnement", AllowsDecimals: false),
            new("CARTON", "Carton", "CARTON", "Conditionnement", AllowsDecimals: false),
            new("BIDON", "Bidon", "BIDON", "Conditionnement", AllowsDecimals: false),
            new("SEAU", "Seau", "SEAU", "Conditionnement", AllowsDecimals: false),
            new("ROULEAU", "Rouleau", "ROULEAU", "Conditionnement", AllowsDecimals: false),

            // Liquides
            new("L", "Litre", "L", "Liquides", AllowsDecimals: true),
        };

        public static readonly IReadOnlyList<MeasurementUnitDefinition> ServiceUnits = new List<MeasurementUnitDefinition>
        {
            new("FORFAIT", "Forfait", "FORFAIT", "Services", AllowsDecimals: false, IsServiceUnit: true),
            new("HEURE", "Heure", "HEURE", "Services", AllowsDecimals: true, IsServiceUnit: true),
            new("JOUR", "Jour", "JOUR", "Services", AllowsDecimals: true, IsServiceUnit: true),
            new("PCS", "Pièce", "PCS", "Services", AllowsDecimals: false, IsServiceUnit: true),
            new("PRESTATION", "Prestation", "PRESTATION", "Services", AllowsDecimals: false, IsServiceUnit: true),
            new("MOIS", "Mois", "MOIS", "Services", AllowsDecimals: true, IsServiceUnit: true),
            new("KM", "Kilomètre", "KM", "Services", AllowsDecimals: true, IsServiceUnit: true),
        };

        private static readonly HashSet<string> MerchandiseCodes = new(
            MerchandiseUnits.Select(u => u.Code),
            StringComparer.OrdinalIgnoreCase);

        private static readonly HashSet<string> ServiceCodes = new(
            ServiceUnits.Select(u => u.Code),
            StringComparer.OrdinalIgnoreCase);

        private static readonly HashSet<string> IntegerUnitCodes = new(
            MerchandiseUnits.Concat(ServiceUnits)
                .Where(u => !u.AllowsDecimals)
                .Select(u => u.Code)
                .Concat(new[] { "U", "UNIT", "UNITE", "PCE", "PC", "PIECE", "COLIS", "LOT" }),
            StringComparer.OrdinalIgnoreCase);

        /// <summary>
        /// Recognized aliases mapped to canonical uppercase ASCII codes.
        /// Keys must be uppercase, trimmed, single-spaced, and diacritic-free.
        /// </summary>
        private static readonly Dictionary<string, string> Aliases = new(StringComparer.OrdinalIgnoreCase)
        {
            // PCS
            ["PCS"] = "PCS",
            ["PC"] = "PCS",
            ["PCE"] = "PCS",
            ["PIECE"] = "PCS",
            ["PIECES"] = "PCS",
            ["U"] = "PCS",
            ["UN"] = "PCS",
            ["UNIT"] = "PCS",
            ["UNITE"] = "PCS",
            ["UNITES"] = "PCS",
            ["PCS - PIECES"] = "PCS",
            ["PCS - PIECE"] = "PCS",

            // M3
            ["M3"] = "M3",
            ["M³"] = "M3",
            ["METRE 3"] = "M3",
            ["METRE CUBE"] = "M3",
            ["METRES CUBES"] = "M3",
            ["M3 - METRE 3"] = "M3",
            ["M3 - METRE CUBE"] = "M3",

            // M2
            ["M2"] = "M2",
            ["M²"] = "M2",
            ["METRE 2"] = "M2",
            ["METRE CARRE"] = "M2",
            ["METRES CARRES"] = "M2",
            ["M2 - METRE 2"] = "M2",
            ["M2 - METRE CARRE"] = "M2",

            // ML
            ["ML"] = "ML",
            ["METRE LINEAIRE"] = "ML",
            ["METRES LINEAIRES"] = "ML",
            ["ML - METRE LINEAIRE"] = "ML",

            // T
            ["T"] = "T",
            ["TONNE"] = "T",
            ["TONNES"] = "T",
            ["TON"] = "T",

            // KG
            ["KG"] = "KG",
            ["KILO"] = "KG",
            ["KILOS"] = "KG",
            ["KILOGRAMME"] = "KG",
            ["KILOGRAMMES"] = "KG",

            // Q
            ["Q"] = "Q",
            ["QX"] = "Q",
            ["QUINTAL"] = "Q",
            ["QUINTAUX"] = "Q",

            // SAC
            ["SAC"] = "SAC",
            ["SACS"] = "SAC",

            // BIGBAG
            ["BIGBAG"] = "BIGBAG",
            ["BIG BAG"] = "BIGBAG",
            ["BIG-BAG"] = "BIGBAG",
            ["BIGBAGS"] = "BIGBAG",
            ["BIG BAGS"] = "BIGBAG",
            ["BIG-BAGS"] = "BIGBAG",

            // PALETTE
            ["PALETTE"] = "PALETTE",
            ["PALETTES"] = "PALETTE",
            ["PAL"] = "PALETTE",

            // BOITE
            ["BOITE"] = "BOITE",
            ["BOITES"] = "BOITE",

            // CARTON
            ["CARTON"] = "CARTON",
            ["CARTONS"] = "CARTON",
            ["CTN"] = "CARTON",

            // L
            ["L"] = "L",
            ["LT"] = "L",
            ["LITRE"] = "L",
            ["LITRES"] = "L",

            // BIDON
            ["BIDON"] = "BIDON",
            ["BIDONS"] = "BIDON",

            // SEAU
            ["SEAU"] = "SEAU",
            ["SEAUX"] = "SEAU",

            // ROULEAU
            ["ROULEAU"] = "ROULEAU",
            ["ROULEAUX"] = "ROULEAU",
            ["RLX"] = "ROULEAU",

            // Service units
            ["FORFAIT"] = "FORFAIT",
            ["FORFAITS"] = "FORFAIT",
            ["HEURE"] = "HEURE",
            ["HEURES"] = "HEURE",
            ["H"] = "HEURE",
            ["JOUR"] = "JOUR",
            ["JOURS"] = "JOUR",
            ["J"] = "JOUR",
            ["PRESTATION"] = "PRESTATION",
            ["PRESTATIONS"] = "PRESTATION",
            ["MOIS"] = "MOIS",
            ["KM"] = "KM",
            ["KILOMETRE"] = "KM",
            ["KILOMETRES"] = "KM",
        };

        /// <summary>
        /// Cleans whitespace, removes diacritics, and uppercases the input while preserving superscripts ² and ³.
        /// </summary>
        public static string CleanKey(string? raw)
        {
            if (string.IsNullOrWhiteSpace(raw))
                return string.Empty;

            var trimmed = raw.Trim();
            // Collapse multiple whitespace characters into single spaces
            var sb = new StringBuilder(trimmed.Length);
            bool prevSpace = false;
            foreach (char c in trimmed)
            {
                if (char.IsWhiteSpace(c))
                {
                    if (!prevSpace)
                    {
                        sb.Append(' ');
                        prevSpace = true;
                    }
                }
                else
                {
                    sb.Append(c);
                    prevSpace = false;
                }
            }

            // Strip diacritics (e.g. È -> E, Î -> I, É -> E) without altering ² or ³
            var decomposed = sb.ToString().Normalize(NormalizationForm.FormD);
            var clean = new StringBuilder(decomposed.Length);
            foreach (char c in decomposed)
            {
                var cat = CharUnicodeInfo.GetUnicodeCategory(c);
                if (cat != UnicodeCategory.NonSpacingMark)
                {
                    clean.Append(c);
                }
            }

            return clean.ToString().Normalize(NormalizationForm.FormC).ToUpperInvariant();
        }

        /// <summary>
        /// Attempts to normalize a raw unit string (including recognized aliases) for the given ArticleType.
        /// </summary>
        public static bool TryNormalize(string? raw, ArticleType articleType, out string normalizedCode)
        {
            normalizedCode = string.Empty;
            var key = CleanKey(raw);
            if (string.IsNullOrEmpty(key))
                return false;

            if (!Aliases.TryGetValue(key, out var canonical))
                return false;

            if (articleType == ArticleType.Service)
            {
                if (!ServiceCodes.Contains(canonical))
                    return false;
            }
            else
            {
                if (!MerchandiseCodes.Contains(canonical))
                    return false;
            }

            normalizedCode = canonical;
            return true;
        }

        /// <summary>
        /// Attempts to normalize a raw unit string across both merchandise and service vocabularies.
        /// </summary>
        public static bool TryNormalizeAny(string? raw, out string normalizedCode)
        {
            normalizedCode = string.Empty;
            var key = CleanKey(raw);
            if (string.IsNullOrEmpty(key))
                return false;

            if (!Aliases.TryGetValue(key, out var canonical))
                return false;

            normalizedCode = canonical;
            return true;
        }

        public static bool IsValid(string? code, ArticleType articleType)
            => TryNormalize(code, articleType, out _);

        public static bool IsIntegerUnit(string? unit)
        {
            var key = CleanKey(unit);
            if (string.IsNullOrEmpty(key))
                return false;

            if (Aliases.TryGetValue(key, out var canonical))
                return IntegerUnitCodes.Contains(canonical);

            return IntegerUnitCodes.Contains(key);
        }

        public static string GetDefaultUnit(ArticleType articleType, bool isWood)
        {
            if (articleType == ArticleType.Service)
                return "FORFAIT";
            return isWood ? "M3" : "PCS";
        }
    }
}
