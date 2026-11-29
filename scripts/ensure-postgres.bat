@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0.."
node "%~dp0ensure-postgres-password.mjs"
if errorlevel 1 exit /b 1

REM A DATABASE_URL on 127.0.0.1 or localhost is the bundled compose Postgres.
REM Any other postgres URL is user-supplied: skip Docker.
set "DEFAULT_URL=postgresql://reelfire:reelfirepassword@127.0.0.1:5432/reelfire?schema=public"
set "DEFAULT_URL_LOCAL=postgresql://reelfire:reelfirepassword@localhost:5432/reelfire?schema=public"
set "DBURL="
set "DBHOST="
if exist ".env" (
  for /f "usebackq tokens=1* delims==" %%A in (".env") do (
    if /I "%%A"=="DATABASE_URL" set "DBURL=%%B"
  )
)
set "DBURL=!DBURL:"=!"
if not "!DBURL!"=="" (
  set "HOSTPART=!DBURL:*@=!"
  for /f "tokens=1 delims=:/" %%H in ("!HOSTPART!") do set "DBHOST=%%H"
  if /I not "!DBHOST!"=="127.0.0.1" if /I not "!DBHOST!"=="localhost" (
    echo !DBURL! | findstr /I /R "^postgres" >nul
    if not errorlevel 1 (
      echo [DB] DATABASE_URL points at an existing Postgres. Skipping Docker.
      exit /b 0
    )
  )
)

where docker >nul 2>nul
if errorlevel 1 goto nodocker
docker compose version >nul 2>nul
if errorlevel 1 goto nodocker
goto startdocker

:nodocker
if not "!DBURL!"=="" if /I not "!DBURL!"=="!DEFAULT_URL!" if /I not "!DBURL!"=="!DEFAULT_URL_LOCAL!" (
  echo [DB] Docker was not found. Using the DATABASE_URL already set.
  exit /b 0
)
echo [ERROR] Docker was not found, so Postgres cannot be started.
echo [ERROR] Install Docker Desktop and leave it running,
echo [ERROR] or set DATABASE_URL in .env to an existing Postgres and run this again.
exit /b 1

:startdocker
echo [DB] docker compose up -d postgres
docker compose up -d postgres
if errorlevel 1 exit /b 1

set /a TRIES=0
:waitpg
set /a TRIES+=1
docker compose exec -T postgres pg_isready -U reelfire -d reelfire >nul 2>nul
if not errorlevel 1 (
  echo [DB] Postgres is healthy
  exit /b 0
)
if !TRIES! GEQ 30 (
  echo [ERROR] Postgres did not become healthy in time.
  exit /b 1
)
timeout /t 2 /nobreak >nul
goto waitpg
