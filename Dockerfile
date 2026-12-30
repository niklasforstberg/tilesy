# Klienten
FROM node:24-alpine AS frontend-build
WORKDIR /app
COPY clientapp/package*.json ./
RUN npm ci
COPY clientapp/ ./
RUN npm run build

# API:t
FROM mcr.microsoft.com/dotnet/sdk:11.0 AS build
WORKDIR /src
COPY ["Tilesy.csproj", "./"]
RUN dotnet restore
COPY . .
RUN dotnet publish Tilesy.csproj -c Release -o /app/publish

FROM mcr.microsoft.com/dotnet/aspnet:11.0 AS final
WORKDIR /app
COPY --from=build /app/publish .
COPY --from=frontend-build /app/dist ./wwwroot
ENTRYPOINT ["dotnet", "Tilesy.dll"]
