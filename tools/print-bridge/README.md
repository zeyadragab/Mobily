# Print bridge (store PC)

Run on the PC with both USB printers (needs Node 18+): `node bridge.mjs` (or double-click `start-bridge.bat`).
Chrome must be started with `--kiosk-printing` so printing needs no dialog, e.g.
`chrome.exe --kiosk-printing --app=https://<your-admin-url>`.

Endpoints (127.0.0.1:9100, only the app origin is allowed; set PRINT_BRIDGE_ORIGINS=https://your-admin-url):
`GET /health`, `GET /printers`, `POST /default {printer}`, `POST /drawer {printer}`.
Then in the app: Settings > Printing > choose the receipt printer (XP-Q802K) and label printer (XP-235B).
