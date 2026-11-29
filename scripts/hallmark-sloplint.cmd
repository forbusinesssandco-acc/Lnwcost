@echo off
setlocal
cd /d "%~dp0.."
set NODE=%CD%\node_modules\.bin\node
if not exist "%NODE%" set NODE=node
REM Render pass on Operate routes (--scope app skips landing-page gates). Needs puppeteer-core + Chrome for --render.
"%NODE%" "%CD%\.agents\skills\hallmark\scripts\sloplint.mjs" --scope app --genre modern-minimal --render --url http://localhost:3000/ --url http://localhost:3000/review --url http://localhost:3000/settings %*
if errorlevel 1 exit /b 1
REM Optional: static pass on files you pass (e.g. scripts\hallmark-sloplint.cmd src\components\foo.tsx). Do not pass globals.css wholesale (gate 48 expects Hallmark token CSS, not Tailwind :root).
endlocal