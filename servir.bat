@echo off
REM Abre el portafolio en http://localhost:5500 (con doble clic en index.html los modulos 3D no cargan)
cd /d "%~dp0"
start "" http://localhost:5500
npx --yes serve -l 5500 . || py -m http.server 5500 || python -m http.server 5500
