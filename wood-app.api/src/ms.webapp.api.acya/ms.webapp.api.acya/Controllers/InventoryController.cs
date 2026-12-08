using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ms.webapp.api.acya.api.Controllers;
using ms.webapp.api.acya.api.Interfaces;
using ms.webapp.api.acya.common;
using ms.webapp.api.acya.core.Entities;
using ms.webapp.api.acya.core.Entities.DTOs;
using ms.webapp.api.acya.infrastructure;
using ms.webapp.api.acya.infrastructure.Repositories;
using ms.webapp.api.acya.core.Entities.Product;
using ms.webapp.api.acya.core.Entities.DTOs.Config;
using Document = ms.webapp.api.acya.core.Entities.Document;

namespace ms.webapp.api.acya.api.Controllers
{
    public class InventoryController : BaseApiController
    {
        private readonly WoodAppContext _context;
        private readonly DocumentRepository _documentRepository;
        private readonly MerchandiseRepository _merchandiseRepository;

        public InventoryController(WoodAppContext context, DocumentRepository documentRepository, MerchandiseRepository merchandiseRepository)
        {
            _context = context;
            _documentRepository = documentRepository;
            _merchandiseRepository = merchandiseRepository;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<DocumentDto>>> GetInventories()
        {
            var inventories = await _context.Documents
                .Include(d => d.SalesSite)
                .Include(d => d.AppUsers)
                    .ThenInclude(u => u!.Persons)
                .Include(d => d.DocumentMerchandises)
                    .ThenInclude(dm => dm.Merchandise)
                        .ThenInclude(m => m!.Articles)
                .Include(d => d.DocumentMerchandises)
                    .ThenInclude(dm => dm.QuantityMovements)
                        .ThenInclude(qm => qm!.ListOfLengths)
                            .ThenInclude(ll => ll.AppVarLength)
                .Where(d => d.Type == DocumentTypes.inventory && !d.IsDeleted)
                .OrderByDescending(d => d.CreationDate)
                .ToListAsync();

            var dtos = inventories.Select(d =>
            {
                var dto = new DocumentDto(d);
                dto.merchandises = d.DocumentMerchandises.Select(dm => {
                    var mDto = new MerchandiseDto
                    {
                        id = dm.MerchandiseId,
                        packagereference = dm.Merchandise?.PackageReference,
                        quantity = dm.Quantity,
                        article = dm.Merchandise?.Articles != null ? new ArticleDto(dm.Merchandise.Articles) : null,
                        lisoflengths = dm.QuantityMovements?.ListOfLengths?
                            .Select(ll => new ListOflengthDto
                            {
                                id = ll.Id,
                                nbpieces = ll.NumberOfPieces,
                                quantity = ll.Quantity,
                                customLength = ll.CustomLengthCm,
                                totalWidth = ll.TotalWidthCm,
                                length = ll.AppVarLength != null ? new AppVariableDto(ll.AppVarLength) : null
                            }).ToArray()
                    };
                    
                    // Fetch current stock
                    var stock = _context.Stocks.FirstOrDefault(s => s.MerchandiseId == dm.MerchandiseId && s.SalesSiteId == d.SalesSiteId);
                    mDto.stock_quantity = stock?.Quantity ?? 0;
                    
                    return mDto;
                }).ToArray();
                return dto;
            }).ToList();

            return Ok(dtos);
        }

        [HttpGet("{id}")]
        public async Task<ActionResult<DocumentDto>> GetInventoryById(int id)
        {
            var doc = await _context.Documents
                .Include(d => d.SalesSite)
                .Include(d => d.AppUsers)
                    .ThenInclude(u => u!.Persons)
                .Include(d => d.DocumentMerchandises)
                    .ThenInclude(dm => dm.Merchandise)
                        .ThenInclude(m => m!.Articles)
                .Include(d => d.DocumentMerchandises)
                    .ThenInclude(dm => dm.QuantityMovements)
                        .ThenInclude(qm => qm!.ListOfLengths)
                            .ThenInclude(ll => ll.AppVarLength)
                .FirstOrDefaultAsync(d => d.Id == id && d.Type == DocumentTypes.inventory && !d.IsDeleted);

            if (doc == null)
            {
                return NotFound("Inventory document not found.");
            }

            var dto = new DocumentDto(doc);
            dto.merchandises = doc.DocumentMerchandises.Select(dm => {
                var mDto = new MerchandiseDto
                {
                    id = dm.MerchandiseId,
                    packagereference = dm.Merchandise?.PackageReference,
                    quantity = dm.Quantity,
                    article = dm.Merchandise?.Articles != null ? new ArticleDto(dm.Merchandise.Articles) : null,
                    lisoflengths = dm.QuantityMovements?.ListOfLengths?
                        .Select(ll => new ListOflengthDto
                        {
                            id = ll.Id,
                            nbpieces = ll.NumberOfPieces,
                            quantity = ll.Quantity,
                            customLength = ll.CustomLengthCm,
                            totalWidth = ll.TotalWidthCm,
                            length = ll.AppVarLength != null ? new AppVariableDto(ll.AppVarLength) : null
                        }).ToArray()
                };
                
                var stock = _context.Stocks.FirstOrDefault(s => s.MerchandiseId == dm.MerchandiseId && s.SalesSiteId == doc.SalesSiteId);
                mDto.stock_quantity = stock?.Quantity ?? 0;
                
                return mDto;
            }).ToArray();

            return Ok(dto);
        }

        [HttpPost]
        public async Task<ActionResult> AddInventory(DocumentDto dto)
        {
            if (dto == null || dto.merchandises == null || !dto.merchandises.Any())
            {
                return BadRequest("Invalid inventory data.");
            }

            // Generate Inventory Number using enterprise numbering config
            var user = await _context.AppUsers
                .Include(u => u.Enterprise)
                .FirstOrDefaultAsync(u => u.Id == dto.updatedbyid);

            var numberingConfig = new DocumentNumberingConfigDto();
            if (!string.IsNullOrEmpty(user?.Enterprise?.DocumentNumberingConfig))
            {
                try
                {
                    var options = new System.Text.Json.JsonSerializerOptions
                    {
                        PropertyNameCaseInsensitive = true,
                        NumberHandling = System.Text.Json.Serialization.JsonNumberHandling.AllowReadingFromString
                    };
                    numberingConfig = System.Text.Json.JsonSerializer.Deserialize<DocumentNumberingConfigDto>(user.Enterprise.DocumentNumberingConfig, options) ?? new DocumentNumberingConfigDto();
                }
                catch
                {
                    // Fallback to defaults on error
                }
            }

            string prefix = Helpers.GetPrefixForDocumentType(DocumentTypes.inventory, numberingConfig.Prefixes);
            if (string.IsNullOrEmpty(prefix))
            {
                prefix = "INV";
            }

            string newDocNumber;
            lock (_documentRepository)
            {
                string? lastDocNumber = _documentRepository.GetLastDocNumberByPrefix(prefix);
                newDocNumber = Helpers.GenerateNewDocNumber(prefix, lastDocNumber, numberingConfig.YearFormat, numberingConfig.IncrementLength);
            }

            using (var transaction = await _context.Database.BeginTransactionAsync())
            {
                try
                {
                    var doc = new Document
                    {
                        DocNumber = newDocNumber,
                        Type = DocumentTypes.inventory,
                        StockTransactionType = TransactionType.None, // Inventory doesn't move stock until validated
                        Description = dto.description,
                        SupplierReference = newDocNumber, // Using doc number as reference
                        CreationDate = DateTime.UtcNow,
                        UpdateDate = DateTime.UtcNow,
                        UpdatedById = dto.updatedbyid,
                        DocStatus = DocStatus.Pending, // 1: Pending, 2: Validated? Check DocStatus enum if exists
                        SalesSiteId = dto.sales_site!.id,
                        IsDeleted = false
                    };

                    _context.Documents.Add(doc);
                    await _context.SaveChangesAsync();

                    foreach (var mDto in dto.merchandises)
                    {
                        // Similar to DocumentController, find or create merchandise
                        var cleanDtoRef = mDto.packagereference?.Replace("\"", "").Trim();
                        var merchandise = await _context.Merchandises
                            .FirstOrDefaultAsync(m => m.ArticleId == mDto.article!.id && 
                                (m.PackageReference == cleanDtoRef || 
                                 m.PackageReference == "\"" + cleanDtoRef + "\""));

                        if (merchandise == null)
                        {
                            merchandise = new Merchandise
                            {
                                ArticleId = mDto.article!.id!.Value,
                                PackageReference = mDto.packagereference ?? "Standard",
                                Description = mDto.description,
                                IsInvoicible = true,
                                AllowNegativStock = false,
                                UpdatedById = dto.updatedbyid,
                                IsDeleted = false
                            };
                            _context.Merchandises.Add(merchandise);
                            await _context.SaveChangesAsync();
                        }

                        var docMerch = new DocumentMerchandise
                        {
                            DocumentId = doc.Id,
                            MerchandiseId = merchandise.Id,
                            Quantity = mDto.quantity,
                            CreationDate = DateTime.UtcNow,
                            UpdateDate = DateTime.UtcNow
                        };

                        // Handle QuantityMovement if lengths exist
                        if (mDto.lisoflengths != null && mDto.lisoflengths.Any())
                        {
                            var newQtyMovement = new QuantityMovement
                            {
                                Quantity = mDto.quantity,
                                LengthIds = string.Join(",", mDto.lisoflengths.Select(l => l.length?.id)),
                                CreationDate = DateTime.UtcNow,
                                UpdateDate = DateTime.UtcNow,
                                DocumentMerchandise = docMerch
                            };

                            foreach (var lengthDto in mDto.lisoflengths)
                            {
                                var newLength = new ListOfLength
                                {
                                    NumberOfPieces = lengthDto.nbpieces!,
                                    Quantity = lengthDto.quantity,
                                    QuantityMovements = newQtyMovement
                                };

                                if (lengthDto.length != null && lengthDto.length.id > 0)
                                {
                                    newLength.AppVarLength = await _context.AppVariables.FindAsync(lengthDto.length.id);
                                    if (newLength.AppVarLength != null)
                                    {
                                        _context.Entry(newLength.AppVarLength).State = EntityState.Unchanged;
                                    }
                                }

                                if (newLength.NumberOfPieces > 0)
                                {
                                    newQtyMovement.ListOfLengths.Add(newLength);
                                }
                            }

                            docMerch.QuantityMovements = newQtyMovement;
                        }

                        _context.DocumentMerchandises.Add(docMerch);
                    }

                    await _context.SaveChangesAsync();
                    await transaction.CommitAsync();

                    return Ok(new { docRef = doc.DocNumber, message = "Inventory created successfully" });
                }
                catch (Exception ex)
                {
                    await transaction.RollbackAsync();
                    return StatusCode(500, $"An error occurred: {ex.Message}");
                }
            }
        }

        [HttpPut("{id}")]
        public async Task<ActionResult> UpdateInventory(int id, DocumentDto dto)
        {
            if (dto == null || dto.merchandises == null || !dto.merchandises.Any())
            {
                return BadRequest("Invalid inventory data.");
            }

            var doc = await _context.Documents
                .Include(d => d.DocumentMerchandises)
                    .ThenInclude(dm => dm.QuantityMovements)
                        .ThenInclude(qm => qm!.ListOfLengths)
                .FirstOrDefaultAsync(d => d.Id == id && d.Type == DocumentTypes.inventory && !d.IsDeleted);

            if (doc == null)
            {
                return NotFound("Inventory document not found.");
            }

            if (doc.DocStatus == DocStatus.Validated)
            {
                return BadRequest("Cannot update a validated inventory.");
            }

            using (var transaction = await _context.Database.BeginTransactionAsync())
            {
                try
                {
                    doc.Description = dto.description;
                    doc.UpdateDate = DateTime.UtcNow;
                    if (dto.updatedbyid > 0)
                    {
                        doc.UpdatedById = dto.updatedbyid;
                    }

                    // Remove existing DocumentMerchandises and related QuantityMovements & ListOfLengths
                    foreach (var existingDm in doc.DocumentMerchandises.ToList())
                    {
                        if (existingDm.QuantityMovements != null)
                        {
                            if (existingDm.QuantityMovements.ListOfLengths != null && existingDm.QuantityMovements.ListOfLengths.Any())
                            {
                                _context.ListOfLengths.RemoveRange(existingDm.QuantityMovements.ListOfLengths);
                            }
                            _context.QuantityMovements.Remove(existingDm.QuantityMovements);
                        }
                        _context.DocumentMerchandises.Remove(existingDm);
                    }
                    await _context.SaveChangesAsync();

                    // Re-insert new merchandise records
                    foreach (var mDto in dto.merchandises)
                    {
                        var cleanDtoRef = mDto.packagereference?.Replace("\"", "").Trim();
                        var merchandise = await _context.Merchandises
                            .FirstOrDefaultAsync(m => m.ArticleId == mDto.article!.id && 
                                (m.PackageReference == cleanDtoRef || 
                                 m.PackageReference == "\"" + cleanDtoRef + "\""));

                        if (merchandise == null)
                        {
                            merchandise = new Merchandise
                            {
                                ArticleId = mDto.article!.id!.Value,
                                PackageReference = mDto.packagereference ?? "Standard",
                                Description = mDto.description,
                                IsInvoicible = true,
                                AllowNegativStock = false,
                                UpdatedById = doc.UpdatedById ?? 1,
                                IsDeleted = false
                            };
                            _context.Merchandises.Add(merchandise);
                            await _context.SaveChangesAsync();
                        }

                        var docMerch = new DocumentMerchandise
                        {
                            DocumentId = doc.Id,
                            MerchandiseId = merchandise.Id,
                            Quantity = mDto.quantity,
                            CreationDate = DateTime.UtcNow,
                            UpdateDate = DateTime.UtcNow
                        };

                        if (mDto.lisoflengths != null && mDto.lisoflengths.Any())
                        {
                            var newQtyMovement = new QuantityMovement
                            {
                                Quantity = mDto.quantity,
                                LengthIds = string.Join(",", mDto.lisoflengths.Select(l => l.length?.id)),
                                CreationDate = DateTime.UtcNow,
                                UpdateDate = DateTime.UtcNow,
                                DocumentMerchandise = docMerch
                            };

                            foreach (var lengthDto in mDto.lisoflengths)
                            {
                                var newLength = new ListOfLength
                                {
                                    NumberOfPieces = lengthDto.nbpieces!,
                                    Quantity = lengthDto.quantity,
                                    CustomLengthCm = lengthDto.customLength,
                                    TotalWidthCm = lengthDto.totalWidth,
                                    QuantityMovements = newQtyMovement
                                };

                                if (lengthDto.length != null && lengthDto.length.id > 0)
                                {
                                    newLength.AppVarLength = await _context.AppVariables.FindAsync(lengthDto.length.id);
                                    if (newLength.AppVarLength != null)
                                    {
                                        _context.Entry(newLength.AppVarLength).State = EntityState.Unchanged;
                                    }
                                }

                                if (newLength.NumberOfPieces > 0)
                                {
                                    newQtyMovement.ListOfLengths.Add(newLength);
                                }
                            }

                            docMerch.QuantityMovements = newQtyMovement;
                        }

                        _context.DocumentMerchandises.Add(docMerch);
                    }

                    await _context.SaveChangesAsync();
                    await transaction.CommitAsync();

                    return Ok(new { docRef = doc.DocNumber, message = "Inventory updated successfully" });
                }
                catch (Exception ex)
                {
                    await transaction.RollbackAsync();
                    return StatusCode(500, $"An error occurred: {ex.Message}");
                }
            }
        }

        [HttpPut("{id}/validate")]
        public async Task<ActionResult> ValidateInventory(int id)
        {
            var doc = await _context.Documents
                .Include(d => d.DocumentMerchandises)
                    .ThenInclude(dm => dm.Merchandise)
                .FirstOrDefaultAsync(d => d.Id == id && d.Type == DocumentTypes.inventory);

            if (doc == null) return NotFound("Inventory document not found.");
            if (doc.DocStatus == DocStatus.Validated) return BadRequest("Inventory already validated.");

            using (var transaction = await _context.Database.BeginTransactionAsync())
            {
                try
                {
                    foreach (var dm in doc.DocumentMerchandises)
                    {
                        if (dm.MerchandiseId.HasValue)
                        {
                            var stock = await _context.Stocks
                                .FirstOrDefaultAsync(s => s.MerchandiseId == dm.MerchandiseId.Value && s.SalesSiteId == doc.SalesSiteId);

                            if (stock == null)
                            {
                                stock = new Stock
                                {
                                    MerchandiseId = dm.MerchandiseId.Value,
                                    SalesSiteId = doc.SalesSiteId,
                                    Quantity = dm.Quantity,
                                    CreationDate = DateTime.UtcNow,
                                    UpdateDate = DateTime.UtcNow,
                                    UpdatedById = doc.UpdatedById ?? 0,
                                    Type = TransactionType.Add
                                };
                                _context.Stocks.Add(stock);
                            }
                            else
                            {
                                stock.Quantity = dm.Quantity;
                                stock.UpdateDate = DateTime.UtcNow;
                                stock.UpdatedById = doc.UpdatedById ?? 0;
                            }
                        }
                    }

                    doc.DocStatus = DocStatus.Validated;
                    doc.StockTransactionType = TransactionType.Add;
                    doc.UpdateDate = DateTime.UtcNow;

                    await _context.SaveChangesAsync();
                    await transaction.CommitAsync();

                    return Ok(new { message = "Inventory validated and stock updated." });
                }
                catch (Exception ex)
                {
                    await transaction.RollbackAsync();
                    return StatusCode(500, $"An error occurred: {ex.Message}");
                }
            }
        }
    }
}
