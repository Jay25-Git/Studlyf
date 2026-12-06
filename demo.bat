@echo off
rem STUDLYF demo: backend on a temporary in-memory database with demo accounts, plus the website.
rem No MongoDB or .env needed. Double-click, then open http://localhost:3000
cd /d "%~dp0"
where python >nul 2>nul || (echo Install Python 3.12+ from https://www.python.org/downloads/ & pause & exit /b 1)
where npm >nul 2>nul || (echo Install Node.js 20+ from https://nodejs.org/ & pause & exit /b 1)
cd services\api
if not exist .venv\Scripts\python.exe python -m venv .venv
.venv\Scripts\python -c "import mongomock_motor, fastapi" 2>nul || .venv\Scripts\pip install -q -r requirements-dev.txt
start "STUDLYF demo API" cmd /k ".venv\Scripts\python scripts\demo\demo_server.py"
cd ..\..\apps\web
if not exist node_modules call npm install --no-audit --no-fund
echo Website: http://localhost:3000   (close both windows to stop)
call npx vite --port 3000
