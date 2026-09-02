@echo off
setlocal
echo === Task App environment check ===
echo.

where java >nul 2>nul
if errorlevel 1 (echo [MISSING] java) else (echo [FOUND] java & java --version)
echo.
where javac >nul 2>nul
if errorlevel 1 (echo [MISSING] javac) else (echo [FOUND] javac & javac --version)
echo.
where mvn >nul 2>nul
if errorlevel 1 (echo [MISSING] mvn) else (echo [FOUND] mvn & call mvn --version)
echo.
where node >nul 2>nul
if errorlevel 1 (echo [MISSING] node) else (echo [FOUND] node & node --version)
echo.
where npm >nul 2>nul
if errorlevel 1 (echo [MISSING] npm) else (echo [FOUND] npm & call npm --version)
echo.
where git >nul 2>nul
if errorlevel 1 (echo [OPTIONAL MISSING] git) else (echo [FOUND] git & git --version)

echo.
echo JAVA_HOME=%JAVA_HOME%
echo.
echo Required: Java 21, Maven 3.9 or later, Node.js 22 LTS.
echo Compare the displayed versions with README.md. FOUND does not mean the version is correct.
echo If Maven uses a different Java version, correct JAVA_HOME and open a new terminal.
exit /b 0