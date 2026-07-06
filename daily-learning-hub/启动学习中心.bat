@echo off
title Daily Learning Hub
cd /d "D:\Daily Learning\daily-learning-hub"

echo 正在启动 Daily Learning Hub...
start /b npm run dev

timeout /t 5 /nobreak >nul

start http://localhost:5173

echo.
echo ========================================
echo   Daily Learning Hub 已启动！
echo   浏览器已自动打开。
echo   按任意键关闭此窗口...
echo ========================================
pause >nul
