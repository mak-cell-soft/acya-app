using ms.webapp.api.acya.common;
using ms.webapp.api.acya.core.Interfaces;

namespace ms.webapp.api.acya.api.Services
{
    /// <summary>
    /// Authoritative server-side invoice monetary engine (Revision 1.5 §7.1).
    /// Strictly uses decimal arithmetic rounded to 3 Tunisian millimes (MidpointRounding.AwayFromZero)
    /// and guarantees Sum(Line NetHT) == Header NetHT, Sum(Line TVA) == Header TVA,
    /// and Header TTC == Header NetHT + Header TVA + FiscalStamp.
    /// </summary>
    public static class InvoiceCalculationEngine
    {
        public const decimal DefaultTransportFeeTvaRate = 19m;

        public static decimal Round3(decimal value)
            => Math.Round(value, 3, MidpointRounding.AwayFromZero);

        public static decimal Round2(decimal value)
            => Math.Round(value, 2, MidpointRounding.AwayFromZero);

        public static CalculatedInvoiceSummary Calculate(
            IReadOnlyList<InvoiceLineCalculationInput> lines,
            decimal groupedDiscountPercent = 0m,
            decimal fiscalStampAmount = 0m)
        {
            if (lines == null) throw new ArgumentNullException(nameof(lines));
            if (groupedDiscountPercent < 0m || groupedDiscountPercent > 100m)
                throw new ArgumentOutOfRangeException(nameof(groupedDiscountPercent), "Grouped discount must be between 0 and 100.");
            if (fiscalStampAmount < 0m)
                throw new ArgumentOutOfRangeException(nameof(fiscalStampAmount), "Fiscal stamp amount cannot be negative.");

            var calculatedLines = new List<CalculatedInvoiceLine>(lines.Count);
            decimal totalHt = 0m;
            decimal totalDiscount = 0m;
            decimal totalNetHt = 0m;
            decimal totalTva = 0m;

            foreach (var line in lines)
            {
                if (line.Quantity <= 0m)
                    throw new ArgumentOutOfRangeException(nameof(lines), $"Line quantity must be positive (line {line.SourceBlLineId}).");
                if (line.UnitPriceHt < 0m)
                    throw new ArgumentOutOfRangeException(nameof(lines), $"Line unit price cannot be negative (line {line.SourceBlLineId}).");
                if (line.LineDiscountPercentage < 0m || line.LineDiscountPercentage > 100m)
                    throw new ArgumentOutOfRangeException(nameof(lines), $"Line discount must be between 0 and 100 (line {line.SourceBlLineId}).");

                decimal costHt = Round3(line.Quantity * line.UnitPriceHt);

                // Propagate optional grouped discount proportionally into each line
                // so header and line totals never diverge (eliminates DiscountDivergent).
                decimal effectiveDiscountPct = groupedDiscountPercent > 0m
                    ? Round2(100m - (100m - line.LineDiscountPercentage) * (1m - groupedDiscountPercent / 100m))
                    : Round2(line.LineDiscountPercentage);

                decimal discountValue = Round3(costHt * effectiveDiscountPct / 100m);
                decimal netHt = Round3(costHt - discountValue);

                decimal tvaRate = line.LineType == LineType.TransportFee && line.TvaRatePercentage <= 0m
                    ? DefaultTransportFeeTvaRate
                    : Math.Max(0m, line.TvaRatePercentage);

                decimal tvaValue = Round3(netHt * tvaRate / 100m);
                decimal costTtc = Round3(netHt + tvaValue);

                calculatedLines.Add(new CalculatedInvoiceLine
                {
                    SourceBlDocumentId = line.SourceBlDocumentId,
                    SourceBlLineId = line.SourceBlLineId,
                    MerchandiseId = line.MerchandiseId,
                    LineType = line.LineType,
                    Quantity = line.Quantity,
                    UnitPriceHt = line.UnitPriceHt,
                    EffectiveDiscountPercentage = effectiveDiscountPct,
                    CostHt = costHt,
                    CostDiscountValue = discountValue,
                    CostNetHt = netHt,
                    TvaRatePercentage = tvaRate,
                    TvaValue = tvaValue,
                    CostTtc = costTtc
                });

                totalHt += costHt;
                totalDiscount += discountValue;
                totalNetHt += netHt;
                totalTva += tvaValue;
            }

            decimal roundedStamp = Round3(fiscalStampAmount);
            decimal headerNetHt = Round3(totalNetHt);
            decimal headerDiscount = Round3(totalDiscount);
            decimal headerTva = Round3(totalTva);
            decimal headerNetTtc = Round3(headerNetHt + headerTva + roundedStamp);

            return new CalculatedInvoiceSummary
            {
                Lines = calculatedLines,
                TotalCostHt = Round3(totalHt),
                TotalCostDiscountDoc = headerDiscount,
                TotalCostHtNetDoc = headerNetHt,
                TotalCostTvaDoc = headerTva,
                FiscalStampAmount = roundedStamp,
                TotalCostNetTtcDoc = headerNetTtc
            };
        }
    }
}
