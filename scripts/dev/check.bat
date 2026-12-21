@echo off
rem Runs every automated check before you commit or push. Usage (repo root): scripts\dev\check.bat
cd /d "%~dp0..\.."
if exist ".venv\Scripts\python.exe" (set "PY=.venv\Scripts\python.exe") else (set "PY=py -3.12")

echo [1/3] Backend tests
%PY% -m pytest backend/tests -q || goto :fail

echo [2/3] Frontend unit tests
node --test tests/js/tryon-engine.test.mjs || goto :fail

echo [3/3] Static build
node scripts/build-pages.js || goto :fail

echo.
echo All checks passed. Safe to commit and push.
echo For the full browser test, start the server, then run: node tests/e2e/smoke.mjs
exit /b 0

:fail
echo.
echo CHECK FAILED - fix the error above before pushing.
exit /b 1
