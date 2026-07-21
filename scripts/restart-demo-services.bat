@echo off
cd /d c:\Users\kkfah\Documents\codes\stellarbuildstation\stellar-intent-solver
taskkill /F /PID 39556 2>nul
timeout /t 2 /nobreak >nul
start /b npm run start -w @stellar-intent/intent-api
start /b npm run start -w @stellar-intent/reference-solver
timeout /t 6 /nobreak >nul
curl -s http://127.0.0.1:8787/api/v1/demo/status
echo.
curl -s http://127.0.0.1:8787/health
echo.
