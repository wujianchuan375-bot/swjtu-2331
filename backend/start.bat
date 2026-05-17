@echo off
echo 启动模型集成平台后端服务...
echo.

:: 检查Python是否安装
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo 错误: 未找到Python，请先安装Python 3.11+
    pause
    exit /b 1
)

:: 安装依赖
echo 正在安装依赖包...
pip install -r requirements.txt
if %errorlevel% neq 0 (
    echo 错误: 依赖安装失败
    pause
    exit /b 1
)

echo.
echo 依赖安装成功！
echo.

:: 设置环境变量（如果需要）
:: set ORACLE_HOME=C:\path\to\instantclient_12_2
:: set PATH=%ORACLE_HOME%;%PATH%

:: 创建必要的目录
if not exist "models" mkdir models
if not exist "data" mkdir data

echo 启动FastAPI服务...
echo 服务地址: http://localhost:8000
echo API文档: http://localhost:8000/docs
echo.

:: 启动FastAPI
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

pause