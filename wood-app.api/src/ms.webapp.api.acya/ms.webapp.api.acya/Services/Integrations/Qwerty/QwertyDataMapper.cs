using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using ms.webapp.api.acya.common;
using ms.webapp.api.acya.core.Entities;
using ms.webapp.api.acya.core.Integrations.Qwerty.DTOs;
using ms.webapp.api.acya.core.Integrations.Qwerty.Interfaces;

namespace ms.webapp.api.acya.Services.Integrations.Qwerty
{
    public class QwertyDataMapper : IQwertyDataMapper
    {
        public List<QwertyOperationDto> MapSalesDocuments(IEnumerable<Document> documents)
        {
            var operations = new List<QwertyOperationDto>();

            foreach (var doc in documents)
            {
                var isReturn = doc.Type == DocumentTypes.customerInvoiceReturn;
                var sign = isReturn ? -1m : 1m;

                var op = new QwertyOperationDto
                {
                    DateOperation = doc.CreationDate?.ToString("yyyy-MM-dd") ?? DateTime.UtcNow.ToString("yyyy-MM-dd"),
                    Facture = doc.DocNumber,
                    Reference = doc.DocNumber,
                    Libelle = !string.IsNullOrWhiteSpace(doc.Description) ? doc.Description : (isReturn ? $"Avoir client {doc.DocNumber}" : $"Facture {doc.DocNumber}"),
                    Devise = NormalizeCurrency(doc.Currency),
                    TauxChange = doc.ExchangeRate > 0 && Math.Abs(doc.ExchangeRate - 1.0) > 0.0001 ? (decimal)doc.ExchangeRate : null
                };

                // Parent document linkage (e.g. Bon de commande)
                var parent = doc.ParentDocuments?.FirstOrDefault()?.ParentDocument;
                if (parent != null)
                {
                    op.BonCommande = parent.DocNumber;
                    op.DateBonCommande = parent.CreationDate?.ToString("yyyy-MM-dd");
                }

                // Due date
                var instrument = doc.Payments?.FirstOrDefault(p => p.PaymentInstrument != null)?.PaymentInstrument;
                if (instrument?.DueDate.HasValue == true)
                {
                    op.DateEch = instrument.DueDate.Value.ToString("yyyy-MM-dd");
                }

                // Customer resolution
                if (doc.CounterPart != null)
                {
                    op.Client = ResolveTierCode(doc.CounterPart, "CL");
                    op.ClientCreation = BuildTierCreation(doc.CounterPart, op.Client);
                }

                // Calculate Amounts
                op.Montants = BuildInvoiceAmounts(doc, sign);
                operations.Add(op);
            }

            return operations;
        }

        public List<QwertyOperationDto> MapPurchaseDocuments(IEnumerable<Document> documents)
        {
            var operations = new List<QwertyOperationDto>();

            foreach (var doc in documents)
            {
                var isReturn = doc.Type == DocumentTypes.supplierInvoiceReturn;
                var sign = isReturn ? -1m : 1m;

                var op = new QwertyOperationDto
                {
                    DateOperation = doc.CreationDate?.ToString("yyyy-MM-dd") ?? DateTime.UtcNow.ToString("yyyy-MM-dd"),
                    Facture = !string.IsNullOrWhiteSpace(doc.SupplierReference) ? doc.SupplierReference : doc.DocNumber,
                    Reference = doc.DocNumber,
                    Libelle = !string.IsNullOrWhiteSpace(doc.Description) ? doc.Description : (isReturn ? $"Avoir fournisseur {doc.DocNumber}" : $"Facture fournisseur {doc.SupplierReference ?? doc.DocNumber}"),
                    Devise = NormalizeCurrency(doc.Currency),
                    TauxChange = doc.ExchangeRate > 0 && Math.Abs(doc.ExchangeRate - 1.0) > 0.0001 ? (decimal)doc.ExchangeRate : null
                };

                // Parent document linkage
                var parent = doc.ParentDocuments?.FirstOrDefault()?.ParentDocument;
                if (parent != null)
                {
                    op.BonCommande = parent.DocNumber;
                    op.DateBonCommande = parent.CreationDate?.ToString("yyyy-MM-dd");
                }

                // Due date
                var instrument = doc.Payments?.FirstOrDefault(p => p.PaymentInstrument != null)?.PaymentInstrument;
                if (instrument?.DueDate.HasValue == true)
                {
                    op.DateEch = instrument.DueDate.Value.ToString("yyyy-MM-dd");
                }

                // Supplier resolution
                if (doc.CounterPart != null)
                {
                    op.Fournisseur = ResolveTierCode(doc.CounterPart, "FR");
                    op.FournisseurCreation = BuildTierCreation(doc.CounterPart, op.Fournisseur);
                }

                // Calculate Amounts
                op.Montants = BuildInvoiceAmounts(doc, sign);
                operations.Add(op);
            }

            return operations;
        }

        public List<QwertyOperationDto> MapBankTransactions(IEnumerable<BankTransaction> transactions)
        {
            var operations = new List<QwertyOperationDto>();

            foreach (var tx in transactions)
            {
                var op = new QwertyOperationDto
                {
                    DateOperation = tx.TransactionDate.ToString("yyyy-MM-dd"),
                    DateValeur = tx.TransactionDate.ToString("yyyy-MM-dd"),
                    Reference = tx.Reference,
                    Libelle = !string.IsNullOrWhiteSpace(tx.Description) ? tx.Description : "Opération bancaire",
                    ContrePartie = "580000", // Compte virement interne / contrepartie par défaut
                    Montants = new Dictionary<string, decimal>
                    {
                        ["debit"] = Math.Round(tx.Debit, 3),
                        ["credit"] = Math.Round(tx.Credit, 3)
                    }
                };

                operations.Add(op);
            }

            return operations;
        }

        public List<QwertyOperationDto> MapCaisseMovements(IEnumerable<CaisseMovement> movements)
        {
            return MapCaisseMovements(movements, null, null);
        }

        public List<QwertyOperationDto> MapCaisseMovements(
            IEnumerable<CaisseMovement> movements,
            IReadOnlyDictionary<string, string>? accountMappings,
            IReadOnlyDictionary<int, CaisseMovement>? originalMovementsById = null)
        {
            var movementList = movements.ToList();
            var operations = new List<QwertyOperationDto>();

            // Build combined lookup for resolving original movement on reversal counter-entries
            var lookup = new Dictionary<int, CaisseMovement>();
            if (originalMovementsById != null)
            {
                foreach (var kvp in originalMovementsById)
                {
                    lookup[kvp.Key] = kvp.Value;
                }
            }
            foreach (var cm in movementList)
            {
                if (cm.Id > 0 && !lookup.ContainsKey(cm.Id))
                {
                    lookup[cm.Id] = cm;
                }
            }

            var normalizedMappings = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            if (accountMappings != null)
            {
                foreach (var kvp in accountMappings)
                {
                    if (!string.IsNullOrWhiteSpace(kvp.Key) && !string.IsNullOrWhiteSpace(kvp.Value))
                    {
                        normalizedMappings[kvp.Key.Trim()] = kvp.Value.Trim();
                    }
                }
            }

            foreach (var cm in movementList)
            {
                var isEntree = string.Equals(cm.Type, "ENTREE", StringComparison.OrdinalIgnoreCase);

                var op = new QwertyOperationDto
                {
                    DateOperation = cm.MovementDate.ToString("yyyy-MM-dd"),
                    Reference = cm.Reference,
                    Libelle = !string.IsNullOrWhiteSpace(cm.Notes) ? cm.Notes : (!string.IsNullOrWhiteSpace(cm.Reason) ? cm.Reason : "Mouvement de caisse")
                };

                // Counterparty resolution:
                // 1. Payment-linked movements resolve directly to Customer/Supplier tier.
                // 2. Reversal counter-entries preserve the exact counterpart of the reversed original movement.
                // 3. Manual movements require explicit tenant-configured AppVariables mapping (Nature = "QwertyCaisseAccount").
                CaisseMovement? originalMovement = null;
                if (cm.ReversalOfMovementId.HasValue)
                {
                    lookup.TryGetValue(cm.ReversalOfMovementId.Value, out originalMovement);
                }

                var effectiveCounterpartSource = originalMovement ?? cm;

                if (effectiveCounterpartSource.Payment?.Customer != null)
                {
                    var isSupplier = effectiveCounterpartSource.Payment.Customer.Type == CounterPartType.Supplier;
                    if (isSupplier)
                    {
                        op.Fournisseur = ResolveTierCode(effectiveCounterpartSource.Payment.Customer, "FR");
                        op.FournisseurCreation = BuildTierCreation(effectiveCounterpartSource.Payment.Customer, op.Fournisseur);
                    }
                    else
                    {
                        op.Client = ResolveTierCode(effectiveCounterpartSource.Payment.Customer, "CL");
                        op.ClientCreation = BuildTierCreation(effectiveCounterpartSource.Payment.Customer, op.Client);
                    }
                }
                else
                {
                    op.ContrePartie = ResolveConfiguredCaisseAccount(cm, originalMovement, normalizedMappings);
                }

                var amount = Math.Round(cm.Amount, 3);
                op.Montants = new Dictionary<string, decimal>
                {
                    ["debit"] = isEntree ? amount : 0m,
                    ["credit"] = !isEntree ? amount : 0m
                };

                operations.Add(op);
            }

            return operations;
        }

        private static string ResolveConfiguredCaisseAccount(
            CaisseMovement movement,
            CaisseMovement? originalMovement,
            IReadOnlyDictionary<string, string> mappings)
        {
            string rawReason = (originalMovement?.Reason ?? movement.Reason ?? string.Empty).Trim().ToUpperInvariant();

            // Map specialized reversal reasons back to their canonical origin reason when original wasn't preloaded
            string canonicalReason = rawReason switch
            {
                "REMISE_CENTRALE_ANNULATION" => "REMISE_CENTRALE",
                "APPROVISIONNEMENT_CENTRALE_ANNULATION" => "APPROVISIONNEMENT_CENTRALE",
                _ => rawReason
            };

            if (string.IsNullOrWhiteSpace(canonicalReason))
            {
                throw new InvalidOperationException(
                    $"Configuration comptable Qwerty manquante : le mouvement de caisse #{movement.Id} ne possède aucun motif (Reason).");
            }

            if (mappings.TryGetValue(canonicalReason, out var account) && !string.IsNullOrWhiteSpace(account))
            {
                return account;
            }

            // Central leg of an internal replenishment transfer shares the APPROVISIONNEMENT transit account if not overridden
            if (canonicalReason == "APPROVISIONNEMENT_CENTRALE"
                && mappings.TryGetValue("APPROVISIONNEMENT", out var approAccount)
                && !string.IsNullOrWhiteSpace(approAccount))
            {
                return approAccount;
            }

            throw new InvalidOperationException(
                $"Configuration comptable Qwerty manquante pour le motif de caisse '{canonicalReason}' (mouvement #{movement.Id}). " +
                $"Veuillez configurer une variable applicative active (Nature='QwertyCaisseAccount', Name='{canonicalReason}', ValueText='<code compte validé par le comptable>').");
        }

        public List<QwertyOperationDto> MapHoldingTaxes(IEnumerable<HoldingTax> holdingTaxes)
        {
            var operations = new List<QwertyOperationDto>();

            foreach (var ht in holdingTaxes)
            {
                var doc = ht.Documents?.FirstOrDefault();
                var cp = doc?.CounterPart;
                var isSupplier = doc != null && (doc.Type == DocumentTypes.supplierInvoice || doc.Type == DocumentTypes.supplierReceipt || doc.Type == DocumentTypes.supplierInvoiceReturn) || (cp != null && cp.Type == CounterPartType.Supplier);

                var op = new QwertyOperationDto
                {
                    DateOperation = ht.CreationDate.ToString("yyyy-MM-dd"),
                    Reference = ht.Reference ?? doc?.DocNumber,
                    Facture = doc?.DocNumber ?? ht.Reference,
                    Libelle = !string.IsNullOrWhiteSpace(ht.Description) ? ht.Description : $"Retenue à la source ({ht.TaxPercentage:F1}%) - {doc?.DocNumber ?? ht.Reference}",
                    Type = ht.TaxPercentage.ToString("F1", CultureInfo.InvariantCulture)
                };

                if (cp != null)
                {
                    if (isSupplier)
                    {
                        op.Fournisseur = ResolveTierCode(cp, "FR");
                        op.FournisseurCreation = BuildTierCreation(cp, op.Fournisseur);
                    }
                    else
                    {
                        op.Client = ResolveTierCode(cp, "CL");
                        op.ClientCreation = BuildTierCreation(cp, op.Client);
                    }
                }

                var taxVal = Math.Round((decimal)ht.TaxValue, 3);
                var grossVal = doc != null ? Math.Round((decimal)doc.TotalCostNetTTCDoc, 3) : Math.Round((decimal)(ht.NewAmountDocValue + ht.TaxValue), 3);
                var netVal = Math.Round((decimal)ht.NewAmountDocValue, 3);

                op.Montants = new Dictionary<string, decimal>
                {
                    ["rs"] = taxVal,
                    ["retenue"] = taxVal,
                    ["taux"] = Math.Round((decimal)ht.TaxPercentage, 2),
                    ["ttc"] = grossVal,
                    ["net"] = netVal,
                    ["debit"] = isSupplier ? taxVal : 0m,
                    ["credit"] = !isSupplier ? taxVal : 0m
                };

                operations.Add(op);
            }

            return operations;
        }

        #region Helpers

        private static string? NormalizeCurrency(string? currency)
        {
            if (string.IsNullOrWhiteSpace(currency) || string.Equals(currency, "TND", StringComparison.OrdinalIgnoreCase))
            {
                return null;
            }
            return currency.Trim().ToUpperInvariant();
        }

        private static string ResolveTierCode(CounterPart cp, string defaultPrefix)
        {
            if (!string.IsNullOrWhiteSpace(cp.TaxRegistrationNumber))
            {
                return cp.TaxRegistrationNumber.Trim();
            }
            if (!string.IsNullOrWhiteSpace(cp.IdentityCardNumber))
            {
                return cp.IdentityCardNumber.Trim();
            }
            return $"{defaultPrefix}{cp.Id:D5}";
        }

        private static QwertyTierCreationDto BuildTierCreation(CounterPart cp, string code)
        {
            return new QwertyTierCreationDto
            {
                Nom = !string.IsNullOrWhiteSpace(cp.Name) ? cp.Name : (!string.IsNullOrWhiteSpace(cp.Fullname) ? cp.Fullname : "TIERS INCONNU"),
                Code = code,
                MatriculeFiscal = cp.TaxRegistrationNumber,
                Adresse = cp.Address,
                Telephone = cp.PhoneNumberOne ?? cp.PhoneNumberTwo,
                Email = cp.Email,
                CompteAuxiliaire = cp.Type == CounterPartType.Supplier ? $"401{cp.Id:D3}" : $"411{cp.Id:D3}"
            };
        }

        private static Dictionary<string, decimal> BuildInvoiceAmounts(Document doc, decimal sign)
        {
            var montants = new Dictionary<string, decimal>();

            // NOTE: Qwerty webservice contract expects amounts mapped to slugified parameter names
            // (e.g. ht1, tva1, ht2, tva2, timbre, ttc).
            // Aggregate line items if present
            if (doc.DocumentMerchandises != null && doc.DocumentMerchandises.Any())
            {
                var lines = doc.DocumentMerchandises.ToList();

                // Group by TVA rate (e.g. 19%, 7%, 13%, 0%)
                var tvaGroups = lines
                    .GroupBy(l => ExtractTvaRate(l))
                    .OrderByDescending(g => g.Key) // 19% first, then lower rates
                    .ToList();

                int tierIndex = 1;
                foreach (var group in tvaGroups)
                {
                    var htSum = group.Sum(l => (decimal)l.CostNetHT);
                    // NOTE: Line TvaValue might be 0 if saved through legacy endpoints or without explicit VAT on lines.
                    // ExtractLineTva calculates the true VAT using CostTTC - CostNetHT or the tier VAT rate.
                    var tvaSum = group.Sum(l => ExtractLineTva(l, group.Key));

                    montants[$"ht{tierIndex}"] = Math.Round(htSum * sign, 3);
                    montants[$"tva{tierIndex}"] = Math.Round(tvaSum * sign, 3);
                    tierIndex++;
                }
            }
            else
            {
                // Fallback to document header totals when line items are not loaded or not present
                montants["ht1"] = Math.Round((decimal)doc.TotalCostHTNetDoc * sign, 3);
                var headerTva = (decimal)doc.TotalCostTvaDoc;

                // If header TVA is 0 but TTC > HT, deduce the VAT from header difference (minus timbre)
                if (headerTva == 0m && (decimal)doc.TotalCostNetTTCDoc > (decimal)doc.TotalCostHTNetDoc)
                {
                    var timbreValue = doc.Taxes?.Value ?? 0.0;
                    headerTva = Math.Max(0m, (decimal)doc.TotalCostNetTTCDoc - (decimal)doc.TotalCostHTNetDoc - (decimal)timbreValue);
                }
                montants["tva1"] = Math.Round(headerTva * sign, 3);
            }

            // Timbre fiscal if configured
            decimal timbreAmount = 0m;
            if (doc.Taxes != null && doc.Taxes.Value.HasValue && doc.Taxes.Value.Value > 0)
            {
                timbreAmount = Math.Round((decimal)doc.Taxes.Value.Value * sign, 3);
                montants["timbre"] = timbreAmount;
            }

            // TTC
            montants["ttc"] = Math.Round((decimal)doc.TotalCostNetTTCDoc * sign, 3);

            // Reconcile TVA if tva1 is still 0 but document has TVA on header or TTC > HT + timbre
            if (montants.TryGetValue("tva1", out var currentTva1) && currentTva1 == 0m)
            {
                if (doc.TotalCostTvaDoc > 0)
                {
                    montants["tva1"] = Math.Round((decimal)doc.TotalCostTvaDoc * sign, 3);
                }
                else if ((decimal)doc.TotalCostNetTTCDoc > (decimal)doc.TotalCostHTNetDoc + Math.Abs(timbreAmount))
                {
                    var deducedTva = ((decimal)doc.TotalCostNetTTCDoc - (decimal)doc.TotalCostHTNetDoc - Math.Abs(timbreAmount)) * sign;
                    if (deducedTva > 0m)
                    {
                        montants["tva1"] = Math.Round(deducedTva, 3);
                    }
                }
            }

            return montants;
        }

        /// <summary>
        /// Safely extracts the VAT value of a document merchandise line.
        /// Prioritizes explicit TvaValue, then difference (CostTTC - CostNetHT), then rate percentage.
        /// </summary>
        private static decimal ExtractLineTva(DocumentMerchandise line, decimal rate)
        {
            if (line.TvaValue > 0)
            {
                return (decimal)line.TvaValue;
            }

            if (line.CostTTC > line.CostNetHT)
            {
                return (decimal)(line.CostTTC - line.CostNetHT);
            }

            if (rate > 0 && line.CostNetHT > 0)
            {
                return Math.Round((decimal)line.CostNetHT * (rate / 100m), 3);
            }

            return 0m;
        }

        private static decimal ExtractTvaRate(DocumentMerchandise line)
        {
            var tvaVar = line.Merchandise?.Articles?.TVAs;
            if (tvaVar?.Value.HasValue == true)
            {
                return (decimal)tvaVar.Value.Value;
            }

            // If not directly on article, estimate from line values
            if (line.CostNetHT > 0 && line.TvaValue > 0)
            {
                var calculatedRate = (decimal)(line.TvaValue / line.CostNetHT) * 100m;
                return Math.Round(calculatedRate, 0);
            }

            if (line.CostNetHT > 0 && line.CostTTC > line.CostNetHT)
            {
                var diff = line.CostTTC - line.CostNetHT;
                var calculatedRate = (decimal)(diff / line.CostNetHT) * 100m;
                return Math.Round(calculatedRate, 0);
            }

            return 19m; // Default standard Tunisian VAT
        }

        #endregion
    }
}
