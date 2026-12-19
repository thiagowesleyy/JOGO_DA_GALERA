@echo off
chcp 65001 > nul
cd /d "%~dp0"
where node > nul 2>&1
if errorlevel 1 (
 echo Node.js nao encontrado. Instale a versao 20 ou superior em https://nodejs.org/
 pause
 exit /b 1
)
echo.
echo ============================================
echo  JOGOS FAMILIA - TV + CELULAR
 echo ============================================
echo.
echo Abrir na TV: http://localhost:3000
 echo Celulares: http://IP-DO-COMPUTADOR:3000
 echo.
node server.mjs
pause
