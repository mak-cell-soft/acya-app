using Microsoft.EntityFrameworkCore;
using System.Text.RegularExpressions;
using ms.webapp.api.acya.common;
using ms.webapp.api.acya.core.Entities;
using ms.webapp.api.acya.core.Entities.CustomerDependecies;
using ms.webapp.api.acya.core.Entities.DTOs;

namespace ms.webapp.api.acya.infrastructure.Repositories
{
  public class StockRepository : CoreRepository<Stock, WoodAppContext>
  {
    private readonly DocumentMerchandiseRepository _docMerchRepository;
    public StockRepository(WoodAppContext context, DocumentMerchandiseRepository docMerchRepository) : base(context)
    {
      _docMerchRepository = docMerchRepository;
    }

    public async Task<IEnumerable<StockQuantityDto>> GetStockQuantities(int siteId)
    {
      var query = from s in context.Stocks
                  join m in context.Merchandises on s.MerchandiseId equals m.Id
                  join a in context.Articles on m.ArticleId equals a.Id
                  where s.MerchandiseId != 0 && s.SalesSiteId == siteId
                  orderby m.ArticleId descending
                  select new StockQuantityDto
                  {
                    ArticleId = m.ArticleId,
                    MerchandiseId = s.MerchandiseId,
                    PackageReference = m.PackageReference,
                    StockQuantity = s.Quantity,
                    MinimumStock = s.MinimumStock,
                    SiteId = s.SalesSiteId,
                  };

      return await query.ToListAsync();

    }

    public async Task<IEnumerable<StockDto>> GetStocks()
    {
      var all = await context.Stocks
        .Include(s => s.Merchandises)
          .ThenInclude(s => s!.Articles)
            .ThenInclude(a => a!.Parents)
        .Include(s => s.SalesSites)
        .Include(s => s.AppUsers)
          .ThenInclude(sp => sp!.Persons)
        .ToListAsync();

      var allDtos = all.Select(s => new StockDto(s)).ToList();

      return allDtos;
    }

    public async Task<IEnumerable<StockDto>> GetStocksBySite(SiteDto site)
    {
      var all = await context.Stocks
        .Include(s => s.Merchandises)
          .ThenInclude(s => s!.Articles)
        .Include(s => s.SalesSites)
        .Include(s => s.AppUsers)
        .Where(s => s.SalesSites!.Id == site.id)
        .ToListAsync();

      var allDtos = all.Select(s => new StockDto(s)).ToList();

      return allDtos;
    }

    /**
     * Enhancement of the next method
     * not necessary for now
     */
    #region Enhacement
    public async Task HandleTransactionAsync(List<Stock> transactions)
    {
      if (transactions == null || !transactions.Any())
      {
        throw new ArgumentException("Transactions list is empty or null.");
      }

      foreach (var transaction in transactions)
      {
        var stock = await context.Stocks.FindAsync(transaction.MerchandiseId);

        if (stock == null)
        {
          // Insert the first transaction
          context.Stocks.Add(transaction);
        }
        else
        {
          // Update the existing stock
          stock.Quantity += transaction.Quantity;
          stock.SalesSites = transaction.SalesSites;
          stock.AppUsers = transaction.AppUsers;
        }
      }

      await context.SaveChangesAsync();
    }
    #endregion

    /**
     * Desription : Détermine s'il s'agit d'une première insertion du stock ou une mise à jour. 
     * */
    public async Task HandleTransaction(Stock transaction, bool bypassNegativeCheck = false)
    {
      if (transaction == null)
      {
        throw new ArgumentNullException(nameof(transaction));
      }

      if (transaction.Merchandises == null && transaction.MerchandiseId <= 0)
      {
        throw new ArgumentException("Merchandise information is required.", nameof(transaction));
      }

      if (transaction.SalesSites == null && transaction.SalesSiteId <= 0)
      {
        throw new ArgumentException("Sales Site information is required.", nameof(transaction));
      }

      /**
       * Le Stock qui va être Ajouté ou Modifié doit Appartenir au : 
       * 1- Même Article.
       * 2- Même Marchandise.
       * 3- Même Site de vente.
       */
      var merchId = transaction.MerchandiseId > 0 ? transaction.MerchandiseId : (transaction.Merchandises?.Id ?? 0);
      var siteId = transaction.SalesSiteId > 0 ? transaction.SalesSiteId : (transaction.SalesSites?.Id ?? 0);

      var stock = await context.Stocks
          .Where(s => (s.MerchandiseId == merchId || (s.Merchandises != null && s.Merchandises.Id == merchId)) &&
                      (s.SalesSiteId == siteId || (s.SalesSites != null && s.SalesSites.Id == siteId)))
          .FirstOrDefaultAsync();

      if (stock == null)
      {
        await InsertFirstTransaction(transaction);
      }
      else
      {
        await UpdateStock(stock, transaction, bypassNegativeCheck);
      }
    }

    /**
     * 1 - InsertFirstTransaction
     * 2 - Update Transaction according Type : Add OR Retrieve
     */
    #region Insert First Transaction (Stock)
    private async Task InsertFirstTransaction(Stock transaction)
    {
      if (transaction.Type == TransactionType.Retrieve && transaction.Quantity > 0)
      {
        throw new InvalidOperationException("Cannot retrieve stock from an empty inventory.");
      }

      if (transaction.UpdatedById <= 0)
      {
        if (transaction.AppUsers != null && transaction.AppUsers.Id > 0)
        {
          transaction.UpdatedById = transaction.AppUsers.Id;
        }
      }

      if (transaction.UpdatedById <= 0)
      {
        throw new InvalidOperationException("Un identifiant d'utilisateur valide (UpdatedById) est requis pour enregistrer un mouvement de stock.");
      }

      var userExists = await context.AppUsers.AnyAsync(u => u.Id == transaction.UpdatedById && u.IsActive);
      if (!userExists)
      {
        throw new InvalidOperationException($"L'utilisateur #{transaction.UpdatedById} spécifié pour le mouvement de stock est introuvable ou inactif dans cette entreprise.");
      }

      transaction.CreationDate = DateTime.UtcNow;
      transaction.UpdateDate = DateTime.UtcNow;
      context.Stocks.Add(transaction);
      await context.SaveChangesAsync();
    }
    #endregion

    #region Update Transaction (Stock)
    private async Task UpdateStock(Stock existingStock, Stock transaction, bool bypassNegativeCheck = false)
    {
      const int MaxRetries = 3;
      for (int i = 0; i < MaxRetries; i++)
      {
        try
        {
          if (transaction.Type == TransactionType.Add)
          {
            existingStock.Quantity += transaction.Quantity;
          }
          else if (transaction.Type == TransactionType.Retrieve)
          {
            if (!bypassNegativeCheck && 
                existingStock.Quantity < transaction.Quantity &&
                transaction.Merchandises != null &&
                !transaction.Merchandises.AllowNegativStock)
            {
              throw new InvalidOperationException("Insufficient stock");
            }

            existingStock.Quantity -= transaction.Quantity;
          }

          // Final safety check: if we are NOT bypassing, ensure result is not negative if not allowed
          if (!bypassNegativeCheck && 
              existingStock.Quantity < 0 && 
              transaction.Merchandises != null && 
              !transaction.Merchandises.AllowNegativStock)
          {
            throw new InvalidOperationException("Insufficient stock - operation would result in negative quantity");
          }

          if (existingStock.Quantity == 0)
          {
            context.Stocks.Remove(existingStock);
          }
          else
          {
            existingStock.UpdateDate = DateTime.UtcNow;
            existingStock.Type = transaction.Type;
            if (transaction.UpdatedById > 0)
            {
              existingStock.UpdatedById = transaction.UpdatedById;
            }
            existingStock.SalesSiteId = transaction.SalesSiteId > 0 
              ? transaction.SalesSiteId 
              : (transaction.SalesSites?.Id ?? existingStock.SalesSiteId);
          }
          await context.SaveChangesAsync();
          return; // Success
        }
        catch (DbUpdateConcurrencyException)
        {
          if (i == MaxRetries - 1) throw; // Rethrow if max retries exceeded

          // Reload the entity from the database to get the latest values (including RowVersion)
          await context.Entry(existingStock).ReloadAsync();
        }
      }
    }
    #endregion

    #region Update Transfer Stock

    public async Task<bool> UpdateStockForTransfer(int? id1, int? id2)
    {
      if (!id1.HasValue && !id2.HasValue)
      {
        return false; // or throw an exception if both are null
      }

      Document? exitDoc = null!;
      Document? receiptDoc = null!;

      if (id1.HasValue)
      {
        exitDoc = await context.Documents
            .Include(d => d.DocumentMerchandises)
                .ThenInclude(dm => dm.Merchandise)
            .Include(d => d.SalesSite)
            .FirstOrDefaultAsync(d => d.Id == id1.Value);
            
        if (exitDoc == null)
        {
          return false; // or throw an exception if document not found
        }
      }

      if (id2.HasValue)
      {
        receiptDoc = await context.Documents
            .Include(d => d.DocumentMerchandises)
                .ThenInclude(dm => dm.Merchandise)
            .Include(d => d.SalesSite)
            .FirstOrDefaultAsync(d => d.Id == id2.Value);

        if (receiptDoc == null)
        {
          return false; // or throw an exception if document not found
        }
      }

      // Process documents if they exist
      var exitResult = exitDoc != null ? await HandleDocStock(exitDoc) : true;
      var receiptResult = receiptDoc != null ? await HandleDocStock(receiptDoc) : true;

      return exitResult && receiptResult;
    }

    //public async Task<bool> UpdateStockForTransfer(int id1, int id2)
    //{
    //  var exitDoc = await context.Documents.FindAsync(id1);
    //  var receiptDoc = await context.Documents.FindAsync(id2);

    //  if (exitDoc == null || receiptDoc == null)
    //  {
    //    return false; // or throw an exception if documents not found
    //  }

    //  // Process both documents
    //  var exitResult = await HandleDocStock(exitDoc);
    //  var receiptResult = await HandleDocStock(receiptDoc);

    //  return exitResult && receiptResult; // Only return true if both operations succeeded
    //}
    #endregion

    /**
     * Prépare l'objet Stock pour la mise à jour dans la base.
     * Entité concerné Stock.
     * Ceci est dans le Contexte du Transfer du Stock
     */
    private async Task<bool> HandleDocStock(core.Entities.Document doc)
    {
      if (doc?.DocumentMerchandises?.Any() != true) // Combined null/empty check
        throw new ArgumentException("Document or its merchandises are invalid.");

      var idAppUser = doc.UpdatedById;
      var appuser = await context.AppUsers
                          .Where(u => u.Id == idAppUser)
                          .FirstOrDefaultAsync();

      foreach (var merchandise in doc.DocumentMerchandises)
      {
        var stockTransaction = new Stock
        {
          Id = 0,
          Quantity = merchandise.Quantity,
          Type = (TransactionType)doc.StockTransactionType!,  // Use the determined type : Add or Retrieve
          Merchandises = merchandise.Merchandise,
          SalesSites = doc.SalesSite,
          AppUsers = appuser,
          UpdatedById = appuser?.Id ?? doc.UpdatedById ?? 0
        };

        await HandleTransaction(stockTransaction);
      }
      return true;
    }

    public async Task<bool> DocTransferRefExists(string ref1, string ref2)
    {
      var query = context.StockTransfers
          .Include(st => st.ExitDocument)
          .Include(st => st.ReceiptDocument)
          .AsQueryable();

      if (!string.IsNullOrEmpty(ref1))
      {
        query = query.Where(st => st.ExitDocument!.DocNumber == ref1);
      }
      if (!string.IsNullOrEmpty(ref2))
      {
        query = query.Where(st => st.ReceiptDocument!.DocNumber == ref2);
      }

      var transfer = await query.FirstOrDefaultAsync();
      return transfer != null;
    }

    public async Task<StockTransferInfoDto?> GetStockTransferInfoById(int transferId)
    {
      var query = from st in context.StockTransfers
                  join docexit in context.Documents on st.ExitDocumentId equals docexit.Id
                  join docreceipt in context.Documents on st.ReceiptDocumentId equals docreceipt.Id
                  join ssexit in context.SalesSites on docexit.SalesSiteId equals ssexit.Id
                  join ssreceipt in context.SalesSites on docreceipt.SalesSiteId equals ssreceipt.Id
                  join tr in context.Transporters on st.TransporterId equals tr.Id into trGroup
                  from tr in trGroup.DefaultIfEmpty()
                  join vehicle in context.Vehicles on (tr != null ? tr.VehicleId : null) equals vehicle.Id into vehicleGroup
                  from vehicle in vehicleGroup.DefaultIfEmpty()
                  where st.Id == transferId
                  select new StockTransferInfoDto
                  {
                    Id = st.Id,
                    DocSortie = docexit.DocNumber ?? string.Empty,
                    DocReception = docreceipt.DocNumber ?? string.Empty,
                    Origine = (!string.IsNullOrEmpty(ssexit.Gouvernorate) && !string.IsNullOrEmpty(ssexit.Address))
                        ? ssexit.Gouvernorate + " - " + ssexit.Address
                        : (ssexit.Address ?? ssexit.Gouvernorate ?? string.Empty),
                    Destination = (!string.IsNullOrEmpty(ssreceipt.Gouvernorate) && !string.IsNullOrEmpty(ssreceipt.Address))
                        ? ssreceipt.Gouvernorate + " - " + ssreceipt.Address
                        : (ssreceipt.Address ?? ssreceipt.Gouvernorate ?? string.Empty),
                    OriginGov = ssexit.Gouvernorate,
                    OriginAddress = ssexit.Address,
                    DestinationGov = ssreceipt.Gouvernorate,
                    DestinationAddress = ssreceipt.Address,
                    OriginSiteId = docexit.SalesSiteId,
                    DestinationSiteId = docreceipt.SalesSiteId,
                    TransferDate = st.TransferDate,
                    Transporter = tr != null ? (tr.FullName ?? (tr.FirstName + " " + tr.LastName)) : string.Empty,
                    VehicleSerialNumber = vehicle != null ? vehicle.SerialNumber : null,
                    RefPaquet = string.Empty,
                    Status = st.Status,
                    ConfirmationCode = st.ConfirmationCode,
                    Notes = st.Notes,
                    Reference = st.Reference,
                    RevisionNumber = st.RevisionNumber,
                    UpdateDate = st.UpdateDate,
                    RejectionReason = st.RejectionReason
                  };

      return await query.FirstOrDefaultAsync();
    }

    /**
     * Retourner les détails du Transfert : les marchandises transférés
     */
    public async Task<IEnumerable<StockTransferInfoDto>> GetStockTransfersInfos(int? siteId = null)
    {
      var lastMonth = DateTime.Now.AddMonths(-1);
      var query = from st in context.StockTransfers
                  join docexit in context.Documents on st.ExitDocumentId equals docexit.Id
                  join docreceipt in context.Documents on st.ReceiptDocumentId equals docreceipt.Id
                  join ssexit in context.SalesSites on docexit.SalesSiteId equals ssexit.Id
                  join ssreceipt in context.SalesSites on docreceipt.SalesSiteId equals ssreceipt.Id
                  join tr in context.Transporters on st.TransporterId equals tr.Id into trGroup
                  from tr in trGroup.DefaultIfEmpty()
                  join vehicle in context.Vehicles on (tr != null ? tr.VehicleId : null) equals vehicle.Id into vehicleGroup
                  from vehicle in vehicleGroup.DefaultIfEmpty()
                  join merexit in context.DocumentMerchandises on docexit.Id equals merexit.DocumentId
                  where st.TransferDate > lastMonth
                  select new { st, docexit, docreceipt, ssexit, ssreceipt, tr, vehicle, merexit };

      if (siteId.HasValue)
      {
        query = query.Where(x => x.docexit.SalesSiteId == siteId.Value || x.docreceipt.SalesSiteId == siteId.Value);
      }

      var selectQuery = query.Select(x => new StockTransferInfoDto
      {
        Id = x.st.Id,
        DocSortie = x.docexit.DocNumber!,
        DocReception = x.docreceipt.DocNumber!,
        Origine = (!string.IsNullOrEmpty(x.ssexit.Gouvernorate) && !string.IsNullOrEmpty(x.ssexit.Address))
            ? x.ssexit.Gouvernorate + " - " + x.ssexit.Address
            : (x.ssexit.Address ?? x.ssexit.Gouvernorate ?? string.Empty),
        Destination = (!string.IsNullOrEmpty(x.ssreceipt.Gouvernorate) && !string.IsNullOrEmpty(x.ssreceipt.Address))
            ? x.ssreceipt.Gouvernorate + " - " + x.ssreceipt.Address
            : (x.ssreceipt.Address ?? x.ssreceipt.Gouvernorate ?? string.Empty),
        OriginGov = x.ssexit.Gouvernorate,
        OriginAddress = x.ssexit.Address,
        DestinationGov = x.ssreceipt.Gouvernorate,
        DestinationAddress = x.ssreceipt.Address,
        OriginSiteId = x.docexit.SalesSiteId,
        DestinationSiteId = x.docreceipt.SalesSiteId,
        TransferDate = x.st.TransferDate,
        Transporter = x.tr != null ? (x.tr.FullName ?? (x.tr.FirstName + " " + x.tr.LastName)) : string.Empty,
        VehicleSerialNumber = x.vehicle != null ? x.vehicle.SerialNumber : null,
        RefPaquet = x.merexit.Merchandise!.PackageReference!,
        Status = x.st.Status,
        ConfirmationCode = x.st.ConfirmationCode,
        Notes = x.st.Notes,
        Reference = x.st.Reference,
        RevisionNumber = x.st.RevisionNumber,
        UpdateDate = x.st.UpdateDate,
        RejectionReason = x.st.RejectionReason
      });

      // Group by DocSortie and DocReception and select the first item from each group
      var groupedQuery = selectQuery
          .GroupBy(x => new { x.DocSortie, x.DocReception })
          .Select(g => g.First());
      return await groupedQuery.ToListAsync();
    }

    public async Task<IEnumerable<StockTransferDetailsDto>> GetStockTransfersInfosDetails(string? originDoc = null, string? receipt_Doc = null)
    {
      // First get the basic transfer info grouped by merchandise and quantity
      var groupedQuery = from st in context.StockTransfers
                         join exitDoc in context.Documents on st.ExitDocumentId equals exitDoc.Id
                         join receiptDoc in context.Documents on st.ReceiptDocumentId equals receiptDoc.Id
                         join exitSite in context.SalesSites on exitDoc.SalesSiteId equals exitSite.Id
                         join receiptSite in context.SalesSites on receiptDoc.SalesSiteId equals receiptSite.Id
                         join transporter in context.Transporters on st.TransporterId equals transporter.Id into transporterGroup
                         from transporter in transporterGroup.DefaultIfEmpty()
                         join vehicle in context.Vehicles on (transporter != null ? transporter.VehicleId : null) equals vehicle.Id into vehicleGroup
                         from vehicle in vehicleGroup.DefaultIfEmpty()
                         join exitMerch in context.DocumentMerchandises on exitDoc.Id equals exitMerch.DocumentId
                         join merchandise in context.Merchandises on exitMerch.MerchandiseId equals merchandise.Id
                         join article in context.Articles on merchandise.ArticleId equals article.Id
                         join category in context.Parents on article.ParentId equals category.Id into catGroup
                         from category in catGroup.DefaultIfEmpty()
                         join subcategory in context.FirstChildren on article.FirstChildId equals subcategory.Id into subGroup
                         from subcategory in subGroup.DefaultIfEmpty()
                         join thickness in context.AppVariables on article.ThicknessId equals thickness.Id into thickGroup
                         from thickness in thickGroup.DefaultIfEmpty()
                         join width in context.AppVariables on article.WidthId equals width.Id into widthGroup
                         from width in widthGroup.DefaultIfEmpty()
                         where (string.IsNullOrEmpty(originDoc) || exitDoc.DocNumber == originDoc) &&
                               (string.IsNullOrEmpty(receipt_Doc) || receiptDoc.DocNumber == receipt_Doc)
                         group new { exitMerch, exitDoc, receiptDoc, exitSite, receiptSite, st, transporter, vehicle, merchandise, article, category, subcategory, thickness, width }
                         by new { st.Id, exitMerch.MerchandiseId, exitMerch.Quantity } into grouped
                         select new
                         {
                           ExitMerch = grouped.First().exitMerch,
                           ExitDoc = grouped.First().exitDoc,
                           ReceiptDoc = grouped.First().receiptDoc,
                           ExitSite = grouped.First().exitSite,
                           ReceiptSite = grouped.First().receiptSite,
                           St = grouped.First().st,
                           Transporter = grouped.First().transporter,
                           VehicleSerialNumber = grouped.First().vehicle != null ? grouped.First().vehicle.SerialNumber : null,
                           Merchandise = grouped.First().merchandise,
                           Article = grouped.First().article,
                           Category = grouped.First().category,
                           SubCategory = grouped.First().subcategory,
                           Thickness = grouped.First().thickness,
                           Width = grouped.First().width,
                           ConfirmationCode = grouped.First().st.ConfirmationCode,
                           RejectionReason = grouped.First().st.RejectionReason,
                           Quantity = grouped.Key.Quantity
                         };

      var results = await groupedQuery.ToListAsync();

      // Get all lengths for exit documents using repository method
      var exitLengthsDict = new Dictionary<int, IEnumerable<ListOflengthDto>>();

      foreach (var result in results)
      {
        // Use the repository method to get lengths by document ID
        var docLengths = await _docMerchRepository.GetListOfLengthsByDoc(result.ExitDoc.Id);

        // Filter lengths to only include those for this specific document-merchandise
        exitLengthsDict[result.ExitMerch.Id] = docLengths?
            .Where(l => context.QuantityMovements
                .Any(qm => qm.DocumentMerchandiseId == result.ExitMerch.Id &&
                           qm.ListOfLengths.Any(lol => lol.Id == l.id)))
            .ToList() ?? Enumerable.Empty<ListOflengthDto>();
      }

      // Build the final result
      return results.Select(r => new StockTransferDetailsDto
      {
        Id = r.St.Id,
        DocSortie = r.ExitDoc.DocNumber!,
        DocReception = r.ReceiptDoc.DocNumber!,
        Origine = (!string.IsNullOrEmpty(r.ExitSite.Gouvernorate) && !string.IsNullOrEmpty(r.ExitSite.Address))
            ? r.ExitSite.Gouvernorate + " - " + r.ExitSite.Address
            : (r.ExitSite.Address ?? r.ExitSite.Gouvernorate ?? string.Empty),
        Destination = (!string.IsNullOrEmpty(r.ReceiptSite.Gouvernorate) && !string.IsNullOrEmpty(r.ReceiptSite.Address))
            ? r.ReceiptSite.Gouvernorate + " - " + r.ReceiptSite.Address
            : (r.ReceiptSite.Address ?? r.ReceiptSite.Gouvernorate ?? string.Empty),
        OriginGov = r.ExitSite.Gouvernorate,
        OriginAddress = r.ExitSite.Address,
        DestinationGov = r.ReceiptSite.Gouvernorate,
        DestinationAddress = r.ReceiptSite.Address,
        OriginSiteId = r.ExitDoc.SalesSiteId,
        DestinationSiteId = r.ReceiptDoc.SalesSiteId,
        TransferDate = r.St.TransferDate,
        Transporter = r.Transporter != null ? (r.Transporter.FullName ?? (r.Transporter.FirstName + " " + r.Transporter.LastName)) : null,
        VehicleSerialNumber = r.VehicleSerialNumber,
        RefPaquet = r.Merchandise.PackageReference,
        ArticleId = r.Article.Id,
        MerchandiseId = r.Merchandise.Id,
        RefMerchandise = r.Article?.Reference ?? string.Empty,
        Description = r.Article?.Description ?? string.Empty,
        CategoryName = r.Category?.Reference,
        SubCategoryName = r.SubCategory?.Reference,
        Thickness = r.Thickness?.Name,
        Width = r.Width?.Name,
        Unit = r.Article?.Unit ?? string.Empty,
        IsWood = r.Article?.IsWood ?? false,
        Quantity = r.Quantity,
        ConfirmationCode = r.ConfirmationCode,
        Notes = r.St.Notes,
        Reference = r.St.Reference,
        RevisionNumber = r.St.RevisionNumber,
        UpdateDate = r.St.UpdateDate,
        RejectionReason = r.RejectionReason,
        ExitDocLengths = exitLengthsDict.TryGetValue(r.ExitMerch.Id, out var lengths) ? lengths : Enumerable.Empty<ListOflengthDto>(),
      }).ToList();
    }

    public async Task<bool> RestoreStockForTransfer(int exitDocId)
    {
      var exitDoc = await context.Documents
          .Include(d => d.DocumentMerchandises)
              .ThenInclude(dm => dm.Merchandise)
          .Include(d => d.SalesSite)
          .FirstOrDefaultAsync(d => d.Id == exitDocId);

      if (exitDoc == null) return false;

      // To restore stock that was "Retrieved", we need to perform an "Add" transaction
      foreach (var dm in exitDoc.DocumentMerchandises)
      {
        var stockTransaction = new Stock
        {
          Id = 0,
          Quantity = dm.Quantity,
          Type = TransactionType.Add, // Correcting the previous "Retrieve"
          Merchandises = dm.Merchandise,
          SalesSites = exitDoc.SalesSite,
          AppUsers = await context.AppUsers.FindAsync(exitDoc.UpdatedById)
        };

        await HandleTransaction(stockTransaction);
      }

      return true;
    }


    public async Task<IEnumerable<StockTransferInfoDto>> GetFilteredStockInfosTransfers(DateTime? fromDate = null, DateTime? toDate = null,
    int? originSiteId = null, int? destinationSiteId = null)
    {
      var query = from st in context.StockTransfers
                  join docexit in context.Documents on st.ExitDocumentId equals docexit.Id
                  join docreceipt in context.Documents on st.ReceiptDocumentId equals docreceipt.Id
                  join ssexit in context.SalesSites on docexit.SalesSiteId equals ssexit.Id
                  join ssreceipt in context.SalesSites on docreceipt.SalesSiteId equals ssreceipt.Id
                  join tr in context.Transporters on st.TransporterId equals tr.Id into trGroup
                  from tr in trGroup.DefaultIfEmpty()
                  join vehicle in context.Vehicles on (tr != null ? tr.VehicleId : null) equals vehicle.Id into vehicleGroup
                  from vehicle in vehicleGroup.DefaultIfEmpty()
                  join merexit in context.DocumentMerchandises on docexit.Id equals merexit.DocumentId
                  select new
                  {
                    StockTransfer = st,
                    ExitDoc = docexit,
                    ReceiptDoc = docreceipt,
                    OriginSite = ssexit,
                    DestinationSite = ssreceipt,
                    Transporter = tr,
                    Vehicle = vehicle,
                    Merchandise = merexit
                  };

      // Apply filters
      if (fromDate.HasValue)
      {
        query = query.Where(x => x.StockTransfer.TransferDate >= fromDate.Value);
      }

      if (toDate.HasValue)
      {
        query = query.Where(x => x.StockTransfer.TransferDate <= toDate.Value);
      }

      if (originSiteId.HasValue)
      {
        query = query.Where(x => x.ExitDoc.SalesSiteId == originSiteId.Value);
      }

      if (destinationSiteId.HasValue)
      {
        query = query.Where(x => x.ReceiptDoc.SalesSiteId == destinationSiteId.Value);
      }

      var result = await query.Select(x => new StockTransferInfoDto
      {
        Id = x.StockTransfer.Id,
        DocSortie = x.ExitDoc.DocNumber!,
        DocReception = x.ReceiptDoc.DocNumber!,
        Origine = (!string.IsNullOrEmpty(x.OriginSite.Gouvernorate) && !string.IsNullOrEmpty(x.OriginSite.Address))
            ? x.OriginSite.Gouvernorate + " - " + x.OriginSite.Address
            : (x.OriginSite.Address ?? x.OriginSite.Gouvernorate ?? string.Empty),
        Destination = (!string.IsNullOrEmpty(x.DestinationSite.Gouvernorate) && !string.IsNullOrEmpty(x.DestinationSite.Address))
            ? x.DestinationSite.Gouvernorate + " - " + x.DestinationSite.Address
            : (x.DestinationSite.Address ?? x.DestinationSite.Gouvernorate ?? string.Empty),
        OriginGov = x.OriginSite.Gouvernorate,
        OriginAddress = x.OriginSite.Address,
        DestinationGov = x.DestinationSite.Gouvernorate,
        DestinationAddress = x.DestinationSite.Address,
        OriginSiteId = x.ExitDoc.SalesSiteId,
        DestinationSiteId = x.ReceiptDoc.SalesSiteId,
        TransferDate = x.StockTransfer.TransferDate,
        Transporter = x.Transporter != null ? (x.Transporter.FullName ?? (x.Transporter.FirstName + " " + x.Transporter.LastName)) : string.Empty,
        VehicleSerialNumber = x.Vehicle != null ? x.Vehicle.SerialNumber : null,
        RefPaquet = x.Merchandise.Merchandise!.PackageReference!,
        Status = x.StockTransfer.Status,
        ConfirmationCode = x.StockTransfer.ConfirmationCode,
        Notes = x.StockTransfer.Notes,
        Reference = x.StockTransfer.Reference,
        RevisionNumber = x.StockTransfer.RevisionNumber,
        UpdateDate = x.StockTransfer.UpdateDate,
        RejectionReason = x.StockTransfer.RejectionReason
      }).ToListAsync();

      return result;
    }

    public async Task<PagedStockTransfersDto> SearchStockTransfersAsync(
        StockTransferFilterDto filter,
        int? callerSiteId = null,
        bool isAdmin = false)
    {
      int page = filter.Page < 1 ? 1 : filter.Page;
      int pageSize = Math.Clamp(filter.PageSize <= 0 ? 20 : filter.PageSize, 1, 100);
      int olderThanDays = filter.OlderThanDays < 1 ? 30 : filter.OlderThanDays;

      // Fail-closed: non-admin callers without a resolved site cannot enumerate transfers
      if (!isAdmin && (!callerSiteId.HasValue || callerSiteId.Value <= 0))
      {
        return new PagedStockTransfersDto
        {
          Items = Enumerable.Empty<StockTransferInfoDto>(),
          TotalCount = 0,
          Page = page,
          PageSize = pageSize,
          TotalPages = 0,
          HistoricalPendingCount = 0
        };
      }

      var utcNow = DateTime.UtcNow;
      var historicalCutoff = utcNow.AddDays(-olderThanDays);

      // Base query scoped to tenant schema via WoodAppContext, 1 row per transfer (no DocumentMerchandises fan-out)
      var baseQuery = from st in context.StockTransfers.AsNoTracking()
                      join docexit in context.Documents.AsNoTracking() on st.ExitDocumentId equals docexit.Id
                      join docreceipt in context.Documents.AsNoTracking() on st.ReceiptDocumentId equals docreceipt.Id
                      join ssexit in context.SalesSites.AsNoTracking() on docexit.SalesSiteId equals ssexit.Id
                      join ssreceipt in context.SalesSites.AsNoTracking() on docreceipt.SalesSiteId equals ssreceipt.Id
                      join tr in context.Transporters.AsNoTracking() on st.TransporterId equals tr.Id into trGroup
                      from tr in trGroup.DefaultIfEmpty()
                      join vehicle in context.Vehicles.AsNoTracking() on (tr != null ? tr.VehicleId : null) equals vehicle.Id into vehicleGroup
                      from vehicle in vehicleGroup.DefaultIfEmpty()
                      select new { st, docexit, docreceipt, ssexit, ssreceipt, tr, vehicle };

      // Enforce site visibility
      int? effectiveSiteId = isAdmin ? filter.SiteId : callerSiteId;
      if (effectiveSiteId.HasValue && effectiveSiteId.Value > 0)
      {
        int sId = effectiveSiteId.Value;
        baseQuery = baseQuery.Where(x => x.docexit.SalesSiteId == sId || x.docreceipt.SalesSiteId == sId);
      }

      // Compute historical pending badge count for this caller's site visibility
      int historicalPendingCount = await baseQuery
          .Where(x => x.st.Status == TransferStatus.Pending && x.st.TransferDate < historicalCutoff)
          .CountAsync();

      var filteredQuery = baseQuery;

      bool hasExplicitSearch =
          filter.OlderPendingOnly ||
          !string.IsNullOrWhiteSpace(filter.Reference) ||
          filter.Status.HasValue ||
          filter.FromDate.HasValue ||
          filter.ToDate.HasValue;

      if (filter.OlderPendingOnly)
      {
        // Retrieve ALL dispatched, unreceived, non-rejected/non-cancelled transfers older than threshold
        filteredQuery = filteredQuery.Where(x =>
            x.st.Status == TransferStatus.Pending &&
            x.st.TransferDate < historicalCutoff);
      }
      else if (!hasExplicitSearch)
      {
        // Preserve default recent-transfers register behavior (last 30 days UTC)
        var recentCutoff = utcNow.AddDays(-30);
        filteredQuery = filteredQuery.Where(x => x.st.TransferDate >= recentCutoff);
      }

      if (!filter.OlderPendingOnly && filter.Status.HasValue)
      {
        var targetStatus = filter.Status.Value;
        filteredQuery = filteredQuery.Where(x => x.st.Status == targetStatus);
      }

      if (!string.IsNullOrWhiteSpace(filter.Reference))
      {
        var searchLower = filter.Reference.Trim().ToLower();
        filteredQuery = filteredQuery.Where(x =>
            (x.st.Reference != null && x.st.Reference.ToLower().Contains(searchLower)) ||
            (x.docexit.DocNumber != null && x.docexit.DocNumber.ToLower().Contains(searchLower)) ||
            (x.docreceipt.DocNumber != null && x.docreceipt.DocNumber.ToLower().Contains(searchLower)));
      }

      if (filter.FromDate.HasValue)
      {
        var fromUtc = DateTime.SpecifyKind(filter.FromDate.Value.Date, DateTimeKind.Utc);
        filteredQuery = filteredQuery.Where(x => x.st.TransferDate >= fromUtc);
      }

      if (filter.ToDate.HasValue)
      {
        var toUtcExclusive = DateTime.SpecifyKind(filter.ToDate.Value.Date.AddDays(1), DateTimeKind.Utc);
        filteredQuery = filteredQuery.Where(x => x.st.TransferDate < toUtcExclusive);
      }

      int totalCount = await filteredQuery.CountAsync();
      int totalPages = totalCount == 0 ? 0 : (int)Math.Ceiling(totalCount / (double)pageSize);

      var items = await filteredQuery
          .OrderByDescending(x => x.st.TransferDate)
          .ThenByDescending(x => x.st.Id)
          .Skip((page - 1) * pageSize)
          .Take(pageSize)
          .Select(x => new StockTransferInfoDto
          {
            Id = x.st.Id,
            DocSortie = x.docexit.DocNumber ?? string.Empty,
            DocReception = x.docreceipt.DocNumber ?? string.Empty,
            Origine = (!string.IsNullOrEmpty(x.ssexit.Gouvernorate) && !string.IsNullOrEmpty(x.ssexit.Address))
                ? x.ssexit.Gouvernorate + " - " + x.ssexit.Address
                : (x.ssexit.Address ?? x.ssexit.Gouvernorate ?? string.Empty),
            Destination = (!string.IsNullOrEmpty(x.ssreceipt.Gouvernorate) && !string.IsNullOrEmpty(x.ssreceipt.Address))
                ? x.ssreceipt.Gouvernorate + " - " + x.ssreceipt.Address
                : (x.ssreceipt.Address ?? x.ssreceipt.Gouvernorate ?? string.Empty),
            OriginGov = x.ssexit.Gouvernorate,
            OriginAddress = x.ssexit.Address,
            DestinationGov = x.ssreceipt.Gouvernorate,
            DestinationAddress = x.ssreceipt.Address,
            OriginSiteId = x.docexit.SalesSiteId,
            DestinationSiteId = x.docreceipt.SalesSiteId,
            ItemsCount = context.DocumentMerchandises.Count(dm => dm.DocumentId == x.docexit.Id),
            TransferDate = x.st.TransferDate,
            Transporter = x.tr != null ? (x.tr.FullName ?? (x.tr.FirstName + " " + x.tr.LastName)) : string.Empty,
            VehicleSerialNumber = x.vehicle != null ? x.vehicle.SerialNumber : null,
            RefPaquet = string.Empty,
            Status = x.st.Status,
            // Server-side validation code protection: expose ONLY to Admin or origin-site user
            ConfirmationCode = (isAdmin || (callerSiteId.HasValue && callerSiteId.Value == x.docexit.SalesSiteId))
                ? x.st.ConfirmationCode
                : null,
            Notes = x.st.Notes,
            Reference = x.st.Reference,
            RevisionNumber = x.st.RevisionNumber,
            UpdateDate = x.st.UpdateDate,
            RejectionReason = x.st.RejectionReason
          })
          .ToListAsync();

      return new PagedStockTransfersDto
      {
        Items = items,
        TotalCount = totalCount,
        Page = page,
        PageSize = pageSize,
        TotalPages = totalPages,
        HistoricalPendingCount = historicalPendingCount
      };
    }

    /**
     * Methode pour retourner le reste du stock bois (iswood == true) en détails
     * détails : nombre de pièces restantes pour chaque Longueur (Length).
     */
    public async Task<StockWithLengthDetailsDto> GetWoodMerchandiseStockWithLengthDetails(int merchandiseId, int salesSiteId)
    {
      var query = from stock in context.Stocks
                  join merchandise in context.Merchandises on stock.MerchandiseId equals merchandise.Id
                  join article in context.Articles on merchandise.ArticleId equals article.Id
                  join quantityMovement in context.QuantityMovements on merchandise.Id equals quantityMovement.DocumentMerchandiseId
                  where stock.MerchandiseId == merchandiseId
                        && stock.SalesSiteId == salesSiteId
                        && article.IsWood
                  select new
                  {
                    Stock = stock,
                    Merchandise = merchandise,
                    Article = article,
                    QuantityMovement = quantityMovement
                  };

      var result = await query.FirstOrDefaultAsync();

      if (result == null)
      {
        return null!;
      }

      // Now get the length details and calculate remaining pieces
      var lengthDetails = await context.ListOfLengths
          .Where(l => l.QuantityMovementId == result.QuantityMovement.Id)
          .Join(context.AppVariables,
                length => length.AppVarLengthId,
                appVar => appVar.Id,
                (length, appVar) => new LengthDetailDto
                {
                  LengthId = length.Id,
                  AppVarLengthId = appVar.Id,
                  LengthName = appVar.Name, // Adjust based on your actual property
                  NumberOfPieces = length.NumberOfPieces,
                  Quantity = length.Quantity,
                  RemainingPieces = (int)Math.Floor((double)(length!.NumberOfPieces! *
                                        (result.Stock!.Quantity! / result.QuantityMovement!.Quantity!)))
                })
          .ToListAsync();

      return new StockWithLengthDetailsDto
      {
        StockId = result.Stock.Id,
        MerchandiseId = result.Merchandise.Id,
        ArticleId = result.Article.Id,
        ArticleReference = result.Article.Reference,
        ArticleDescription = result.Article.Description,
        SalesSiteId = result.Stock.SalesSiteId,
        TotalQuantity = result.Stock.Quantity,
        QuantityMovementId = result.QuantityMovement.Id,
        LengthDetails = lengthDetails
      };
    }

    /**
     * 1. First Query: Gets all merchandise IDs for the specified wood article reference.
     * 2. Second Query: Retrieves all length movements (ListOfLengths) for:
     *  The specified merchandise(s)
     *  In the specified sales site
     *  Includes related data (AppVarLength, QuantityMovements, DocumentMerchandise, Document)
     *  Excludes deleted documents
     * 3. Calculation:
     *  Groups the results by length (ID and Name)
     *  Sums the pieces, adding for "Add" transactions and subtracting for "Retrieve" transactions
     *  Filters to only show lengths with remaining pieces (> 0)
     *  Orders by length name.
     */
    public async Task<List<WoodArticleStockDetail>> GetWoodArticleStockDetails(string articleReference, int salesSiteId, int merchandiseId)
    {
      // Normalize input
      var normalizedRef = (articleReference ?? string.Empty).Trim().ToLowerInvariant();

      // If a specific merchandiseId was provided, validate it directly first.
      List<int> merchandiseIds;
      if (merchandiseId > 0)
      {
        var merch = await context.Merchandises
            .Include(m => m.Articles)
            .FirstOrDefaultAsync(m => m.Id == merchandiseId);

        // Not found or invalid -> return empty list
        if (merch == null)
          return new List<WoodArticleStockDetail>();

        // Validate article reference, IsWood and not deleted
        var art = merch.Articles;
        if (merch.IsDeleted || art == null || !art.IsWood ||
            !string.Equals((art.Reference ?? string.Empty).Trim().ToLowerInvariant(), normalizedRef, StringComparison.OrdinalIgnoreCase))
        {
          return new List<WoodArticleStockDetail>();
        }

        merchandiseIds = new List<int> { merch.Id };
      }
      else
      {
        // No specific merchandise id: find all matching merchandises by article reference
        merchandiseIds = await context.Merchandises
            .Where(m => m.Articles != null &&
                        !m.IsDeleted &&
                        m.Articles.IsWood &&
                        (m.Articles.Reference ?? string.Empty).Trim().ToLower() == normalizedRef)
            .Select(m => m.Id)
            .ToListAsync();

        if (!merchandiseIds.Any())
          return new List<WoodArticleStockDetail>();
      }

      // Get all length movements for this merchandise in the specified sales site
      var lengthMovements = await context.ListOfLengths
          .Include(l => l.AppVarLength)
          .Include(l => l.QuantityMovements)
              .ThenInclude(qm => qm!.DocumentMerchandise)
                  .ThenInclude(dm => dm!.Document)
          .Where(l => l.QuantityMovements!.DocumentMerchandise!.MerchandiseId.HasValue &&
                     merchandiseIds.Contains(l.QuantityMovements.DocumentMerchandise.MerchandiseId.Value) &&
                     l.QuantityMovements.DocumentMerchandise.Document!.SalesSiteId == salesSiteId)
          .Select(l => new
          {
            LengthName = l.AppVarLength != null ? l.AppVarLength.Name : (l.CustomLengthCm.HasValue ? $"{l.CustomLengthCm}" : "Sur mesure"),
            LengthId = l.AppVarLengthId ?? 0,
            CustomLengthCm = l.CustomLengthCm,
            TotalWidthCm = l.TotalWidthCm,
            NumberOfPieces = l.NumberOfPieces,
            TransactionType = l.QuantityMovements!.DocumentMerchandise!.Document!.StockTransactionType,
            IsDeleted = l.QuantityMovements.DocumentMerchandise.Document.IsDeleted
          })
          .Where(x => !x.IsDeleted) // Exclude deleted documents
          .ToListAsync();

      // Calculate the remaining pieces by length
      var result = lengthMovements
          .GroupBy(x => new { x.LengthId, x.LengthName, x.CustomLengthCm, x.TotalWidthCm })
          .Select(g => new WoodArticleStockDetail
          {
            LengthId = g.Key.LengthId,
            LengthName = g.Key.LengthName,
            CustomLengthCm = g.Key.CustomLengthCm,
            TotalWidthCm = g.Key.TotalWidthCm,
            // Only add pieces for Add (supplier receipts) and subtract for Retrieve (sales delivery notes / invoices).
            // Do not sum/subtract pieces for TransactionType.None (e.g. Orders/Quotes).
            RemainingPieces = g.Sum(x => x.TransactionType == TransactionType.Add 
              ? x.NumberOfPieces 
              : (x.TransactionType == TransactionType.Retrieve ? -x.NumberOfPieces : 0))
          })
          .Where(x => x.RemainingPieces > 0) // Only show lengths with remaining pieces
          .OrderBy(x => x.LengthName)
          .ToList();

      return result!;
    }


  }



}
