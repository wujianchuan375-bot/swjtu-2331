@echo off
chcp 65001 > nul

echo ==============================================
echo       启动实验室集成模型服务
echo ==============================================
echo 当前目录: %cd%
echo.

echo [1/3] 启动后端服务...
start "后端服务" cmd /k "cd backend && echo 当前目录: %%cd%% && conda activate wjc && python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload"

echo 等待4秒...
timeout /t 4 /nobreak > nul

echo [2/3] 启动前端服务...
start "前端服务" cmd /k "cd frontend && echo 当前目录: %%cd%% && npm start"

echo 等待4秒...
timeout /t 4 /nobreak > nul

echo [3/3] 启动反向代理...
start "反向代理" cmd /k "cd frp_0.68.1_windows_amd64 && echo 当前目录: %%cd%% && frpc.exe -c frpc.toml"

echo.
echo ==============================================
echo              所有服务已启动
echo ==============================================
echo 后端服务: http://localhost:8000
echo 前端服务: http://localhost:3001
echo.
echo 注意: 请确保已在本目录运行此脚本
echo 按任意键关闭此窗口...
pause > nul