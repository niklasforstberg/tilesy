# Tilesy

En personlig dashboard där varje projekt är en ruta i en 3D-värld. Himlen följer den verkliga solen.

Repot innehåller bara kod. Regioner, projekt, texter, beslut och aktivitet ligger i databasen.

- **API:** ASP.NET Core 11 Minimal API, EF Core, PostgreSQL
- **Klient** (`clientapp/`): React, Vite, TypeScript, TanStack Query, Three.js

## Utveckla

Skapa `appsettings.Development.json`, som aldrig checkas in:

```json
{
  "ConnectionStrings": { "DefaultConnection": "Host=...;Database=tilesy_dev;Username=tilesy;Password=..." },
  "Jwt": { "Key": "<openssl rand -base64 64>" }
}
```

```bash
dotnet run                                    # API på http://localhost:5080, Swagger på /swagger
cd clientapp && npm install && npm run dev    # klienten på http://localhost:5173
```

Migrationer körs vid start. Skapa en ny med `ASPNETCORE_ENVIRONMENT=Development dotnet ef migrations add <namn>`.

Kontot skapas första gången sidan öppnas. Därefter är registreringen stängd. I drift krävs koden i `Setup__Code`.

## Fyll kartan

Från den dator där projekten ligger, i `clientapp/`:

```bash
npm run tilesy login [adress]    # sparar en egen token för datorn
npm run tilesy seed <fil.json>   # bara i en tom databas
npm run tilesy scan              # antal filer, commits och datum
```

`scan` letar efter projekten i mappen ovanför repot. Ange en annan mapp med `TILESY_PROJECTS`.

Seedfilen har samma form som `GET /api/world` svarar med:

```json
{
  "place": { "latitude": 59.3, "longitude": 18.1 },
  "ignore": ["tmp"],
  "regions": [{ "id": "home", "name": "Hemma", "x": -5, "z": -5, "color": "#4dff8f", "style": "houses" }],
  "projects": [{
    "id": "example", "name": "Exempel", "region": "home", "col": 0, "row": 0, "paths": ["example"],
    "about": "Vad det är.", "why": "Varför det finns.", "recent": "Vad som gjordes senast.", "recentAt": "2026-01-31",
    "decisions": [{ "question": "Vad ska vi välja?", "options": ["A", "B"], "source": "README.md" }],
    "landmark": [["box", "#f4f1e8", [0, 0.25, 0], [0.5, 0.5, 0.5]]]
  }]
}
```

- Kartan är gjord för åtta regioner, i två rader om fyra. Varje region har sex rutor: `col` 0–1 på `row` 0 och 2, och `col` 0 eller 2 på `row` 1.
- `place` avgör var solen står på himlen.
- `style` är `houses`, `banks`, `crystals`, `servers`, `glass`, `domes`, `workshops` eller `terraces`.

## Drift

`deploy.sh` bygger och startar containern. `ConnectionStrings__DefaultConnection`, `Jwt__Key` och `Setup__Code` läses från `/home/deploy/.env.tilesy`.
