using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using ms.webapp.api.acya.infrastructure;

#nullable disable

namespace ms.webapp.api.acya.infrastructure.Migrations
{
    /// <inheritdoc />
    [DbContext(typeof(WoodAppContext))]
    [Migration("20261208100000_AddMerchandiseFlagsDefaultsAndIndex")]
    public partial class AddMerchandiseFlagsDefaultsAndIndex : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Strictly idempotent and schema-aware (resolves current_schema() from tenant SearchPath).
            // Synchronized with wood-app.api/db/wood/v0.47/01_merchandise_flags_defaults_and_index.sql.
            // Zero data mutations: never modifies existing FALSE values or backfills historical rows.
            migrationBuilder.Sql(@"
DO $$
DECLARE
    v_schema TEXT := current_schema();
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = v_schema
          AND table_name = 'tbl_merchandise'
    ) THEN
        EXECUTE format('
            ALTER TABLE %I.tbl_merchandise
                ALTER COLUMN isinvoicible SET DEFAULT TRUE,
                ALTER COLUMN allownegativstock SET DEFAULT FALSE;
        ', v_schema);

        EXECUTE format('
            CREATE INDEX IF NOT EXISTS idx_tbl_merchandise_settings_flags
            ON %I.tbl_merchandise (isdeleted, isinvoicible, allownegativstock);
        ', v_schema);
    END IF;
END $$;
");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"
DO $$
DECLARE
    v_schema TEXT := current_schema();
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = v_schema
          AND table_name = 'tbl_merchandise'
    ) THEN
        EXECUTE format('
            DROP INDEX IF EXISTS %I.idx_tbl_merchandise_settings_flags;
        ', v_schema);

        EXECUTE format('
            ALTER TABLE %I.tbl_merchandise
                ALTER COLUMN isinvoicible DROP DEFAULT,
                ALTER COLUMN allownegativstock DROP DEFAULT;
        ', v_schema);
    END IF;
END $$;
");
        }
    }
}
