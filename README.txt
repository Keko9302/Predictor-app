PREDICTOR – Football Analytics prototype + real API layer

1. API provider
   API-FOOTBALL v3 (API-SPORTS)
   Base URL: https://v3.football.api-sports.io

2. Get an API key
   Create an API-FOOTBALL/API-SPORTS account and copy your key.

3. macOS/Linux start
   cd predictor-prototype
   API_FOOTBALL_KEY="YOUR_KEY" npm start

4. Windows PowerShell
   cd predictor-prototype
   $env:API_FOOTBALL_KEY="YOUR_KEY"
   npm start

5. Open
   http://localhost:8787

Without a key, the app starts in demo fallback mode.

Implemented backend endpoints:
- GET /api/status
- GET /api/today?date=YYYY-MM-DD
- GET /api/live
- GET /api/fixture/:id/analysis

The API key stays on the server and is not exposed in browser JavaScript.
Live fixture cache: 15 sec. Daily fixtures cache: 5 min. Predictions/odds cache: 10 min.

Important: API availability, odds markets and prediction coverage depend on league/provider coverage and account quota.
