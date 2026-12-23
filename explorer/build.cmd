@echo off
setlocal
cd /d "%~dp0" || exit /b 1
for /f "usebackq tokens=*" %%i in (`"%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do set "VSROOT=%%i"
if not defined VSROOT exit /b 1
call "%VSROOT%\VC\Auxiliary\Build\vcvars64.bat" >nul || exit /b 1
if not exist "..\dist\shell" mkdir "..\dist\shell"
set "FLAGS="
if "%~1"=="qa" set "FLAGS=/DPIPPI_QA"
cl /nologo /std:c++20 /utf-8 /EHsc /MT /O2 /guard:cf /LD %FLAGS% shell.cpp /Fo:..\dist\shell\shell.obj /Fe:..\dist\shell\PippiShell.dll /link /GUARD:CF /DYNAMICBASE /NXCOMPAT /export:DllGetClassObject,PRIVATE /export:DllCanUnloadNow,PRIVATE windowsapp.lib ole32.lib user32.lib gdi32.lib msimg32.lib comctl32.lib windowscodecs.lib
exit /b %errorlevel%
