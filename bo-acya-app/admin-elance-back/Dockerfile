FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /app

# Copy csproj files and restore
COPY src/ms.admin.api.acya/ms.admin.api.acya.csproj src/ms.admin.api.acya/
COPY src/ms.admin.api.acya.core/ms.admin.api.acya.core.csproj src/ms.admin.api.acya.core/
COPY src/ms.admin.api.acya.infrastructure/ms.admin.api.acya.infrastructure.csproj src/ms.admin.api.acya.infrastructure/
COPY src/ms.admin.api.acya.common/ms.admin.api.acya.common.csproj src/ms.admin.api.acya.common/
RUN dotnet restore src/ms.admin.api.acya/ms.admin.api.acya.csproj

# Copy everything else and build
COPY . .
RUN dotnet publish src/ms.admin.api.acya/ms.admin.api.acya.csproj -c Release -o /out

# Runtime stage
FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends postgresql-client && rm -rf /var/lib/apt/lists/*
RUN groupadd -g 10001 appuser && useradd -u 10001 -g 10001 -m -s /usr/sbin/nologin appuser \
    && mkdir -p /home/appuser/.aspnet/DataProtection-Keys /app/backups /app/welcome-emails /data/acya/tenant-assets \
    && chown -R 10001:10001 /home/appuser /app/backups /app/welcome-emails /data/acya/tenant-assets
COPY --from=build /out .
COPY db/ /app/db/
ENV HOME=/home/appuser
USER 10001:10001
EXPOSE 80
ENTRYPOINT ["dotnet", "ms.admin.api.acya.dll"]
