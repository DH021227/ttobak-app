@echo off
title 또박 TTOBAK (관리자 모드)
cd /d "%~dp0"

where python >nul 2>nul
if errorlevel 1 goto nopython

rem 이전에 켜 둔 또박 서버가 있으면 먼저 정리 (옛 버전이 대신 응답하는 것 방지)
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { $p = Get-CimInstance Win32_Process -Filter ('ProcessId=' + $_.OwningProcess); if ($p -and $p.CommandLine -match 'server\.py') { Stop-Process -Id $p.ProcessId -Force } }"
timeout /t 1 /nobreak >nul

echo.
echo   관리자 모드로 또박 앱을 여는 중이에요 (결제하기 = 결제 없이 프리미엄 적용)...
echo   발표가 끝나면 이 검은 창을 닫으면 돼요.
echo.

rem 서버가 켜질 시간을 2초 준 뒤 브라우저를 연다
start "" /min cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:5173"

python server.py --admin

echo.
echo   [!] 서버가 멈췄어요. 위의 안내를 확인해 주세요.
pause
exit /b

:nopython
echo.
echo   [!] 파이썬이 설치되어 있지 않아요.
echo       https://www.python.org/downloads/ 에서 설치한 뒤 다시 실행해 주세요.
echo.
pause
