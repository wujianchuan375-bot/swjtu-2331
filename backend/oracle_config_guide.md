# Oracle 12c 配置指南

## 一、环境要求

### 1. 安装Oracle Instant Client
下载并安装Oracle Instant Client：
- Windows: https://www.oracle.com/database/technologies/instant-client/winx64-64-downloads.html
- Linux: https://www.oracle.com/database/technologies/instant-client/linux-x86-64-downloads.html

### 2. 设置环境变量

**Windows:**
```bash
set ORACLE_HOME=C:\path\to\instantclient_12_2
set PATH=%ORACLE_HOME%;%PATH%
```

**Linux/Mac:**
```bash
export ORACLE_HOME=/path/to/instantclient_12_2
export LD_LIBRARY_PATH=$ORACLE_HOME:$LD_LIBRARY_PATH
```

## 二、数据库配置

### 1. 创建数据库用户和表空间
使用SQL*Plus以SYSDBA身份执行 `oracle_setup.sql`:

```bash
sqlplus sys/password@orcl as sysdba
@oracle_setup.sql
```

### 2. 修改连接配置
编辑 `.env` 文件：

```ini
DATABASE_URL=oracle+cx_oracle://model_platform_user:your_password@localhost:1521/orcl
```

连接字符串格式:
```
oracle+cx_oracle://username:password@host:port/service_name
```

## 三、cx_Oracle 安装

### 方式1: 使用pip安装
```bash
pip install cx-oracle==8.3.0
```

### 方式2: 手动编译（如果pip安装失败）
```bash
pip install cx-oracle --no-binary :all:
```

## 四、常见问题

### 1. ORA-12154: TNS:could not resolve the connect identifier specified
- 确保Oracle Instant Client已正确安装
- 检查 `TNS_ADMIN` 环境变量
- 确认连接字符串格式正确

### 2. ImportError: DLL load failed
- 确保安装的cx_Oracle版本与Oracle Instant Client版本兼容
- 确保所有依赖的DLL文件都在PATH中

### 3. ORA-01031: insufficient privileges
- 确保用户具有足够的权限（参考oracle_setup.sql）

## 五、验证连接

```python
import cx_Oracle

dsn = cx_Oracle.makedsn("localhost", 1521, service_name="orcl")
connection = cx_Oracle.connect("model_platform_user", "password", dsn)
print("Connected to Oracle!")
connection.close()
```

## 六、Oracle 12c 连接信息示例

| 参数 | 默认值 | 说明 |
|------|--------|------|
| 主机 | localhost | 数据库服务器地址 |
| 端口 | 1521 | Oracle默认端口 |
| 服务名 | orcl | 数据库服务名 |
| 用户名 | model_platform_user | 应用用户 |
| 密码 | your_password | 用户密码 |