Unicode true
ManifestDPIAware true
RequestExecutionLevel user
SetCompressor /SOLID zlib
!include "MUI2.nsh"
!include "x64.nsh"
!include "WinVer.nsh"

!define PAYLOAD "..\dist\self-contained"
!define WEBVIEW "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
!ifdef QA
  !define ID "VRMPeekSetupQA"
  !define TITLE "VRM Peek Setup QA"
  !define EXT ".vrmpeekqa"
  OutFile "..\dist\Setup-QA.exe"
!else
  !define ID "VRMPeek"
  !define TITLE "VRM Peek"
  !define EXT ".vrm"
  OutFile "..\dist\VRMPeek-${VERSION}-Setup-x64.exe"
!endif
!define PROG "${ID}.Avatar"
!define CAP "Software\${ID}\Capabilities"
!define ARP "Software\Microsoft\Windows\CurrentVersion\Uninstall\${ID}"
!define HOME "$LOCALAPPDATA\Programs\${ID}"
Name "${TITLE}"
InstallDir "${HOME}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${TITLE}"
VIAddVersionKey "FileDescription" "${TITLE} Setup"
VIAddVersionKey "LegalCopyright" "Copyright (c) 2026 ishiki-emo"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
!define MUI_ICON "..\Peek\peek.ico"
!define MUI_UNICON "..\Peek\peek.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "${TITLE} ${VERSION} へようこそ"
!define MUI_WELCOMEPAGE_TEXT "このユーザー向けに VRM Peek をインストールし、スタートメニューに追加します。$\r$\n$\r$\n更新の場合は、先に VRM Peek を閉じてください。$\r$\n$\r$\nVRM ファイルの既定アプリは、インストール後にご自身で選択できます。"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\VRMPeek.exe"
!define MUI_FINISHPAGE_RUN_TEXT "VRM Peek を起動する"
!define MUI_FINISHPAGE_TEXT "インストールが完了しました。$\r$\n$\r$\nダブルクリックで開くには、VRM Peek の「既定のアプリを設定」から Windows の設定を開き、.vrm に VRM Peek を指定してください。"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Japanese"

!macro CheckClosed
  IfFileExists "$INSTDIR\VRMPeek.exe" 0 unlocked
  System::Call 'kernel32::CreateFileW(w "$INSTDIR\VRMPeek.exe",i 0x40000000,i 0,p 0,i 3,i 0,p 0)p.r0'
  ${If} $0 == -1
    MessageBox MB_OK|MB_ICONEXCLAMATION "VRM Peek を閉じてから、もう一度お試しください。" /SD IDOK
    SetErrorLevel 32
    Quit
  ${EndIf}
  System::Call 'kernel32::CloseHandle(p r0)'
  unlocked:
!macroend

Function .onInit
  ${IfNot} ${IsNativeAMD64}
  ${OrIfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONSTOP "Windows 10 以降の x64 環境が必要です。" /SD IDOK
    SetErrorLevel 2
    Quit
  ${EndIf}
  SetShellVarContext current
  StrCpy $INSTDIR "${HOME}"
  SetRegView 32
  ReadRegStr $0 HKLM "${WEBVIEW}" "pv"
  ${If} $0 == ""
  ${OrIf} $0 == "0.0.0.0"
    ReadRegStr $0 HKCU "${WEBVIEW}" "pv"
  ${EndIf}
  ${If} $0 == ""
  ${OrIf} $0 == "0.0.0.0"
    MessageBox MB_YESNO|MB_ICONQUESTION "Microsoft Edge WebView2 Runtime が必要です。Microsoft のダウンロードページを開きますか？$\r$\n導入後にセットアップを再実行してください。" /SD IDNO IDNO missing
    ExecShell "open" "https://developer.microsoft.com/microsoft-edge/webview2/#download"
    missing:
    SetErrorLevel 3
    Quit
  ${EndIf}
  SetRegView 64
  !insertmacro CheckClosed
FunctionEnd

Section
  SetOutPath "$INSTDIR"
  SetOverwrite on
  File "${PAYLOAD}\VRMPeek.exe"
  File "${PAYLOAD}\WebView2Loader.dll"
  File "${PAYLOAD}\LICENSE"
  File "${PAYLOAD}\README.md"
  File "${PAYLOAD}\THIRD_PARTY_NOTICES.txt"
  File "${PAYLOAD}\Microsoft.NETCore.App.Runtime.win-x64-LICENSE.TXT"
  File "${PAYLOAD}\Microsoft.NETCore.App.Runtime.win-x64-THIRD-PARTY-NOTICES.TXT"
  File "${PAYLOAD}\Microsoft.WindowsDesktop.App.Runtime.win-x64-LICENSE"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\${TITLE}.lnk" "$INSTDIR\VRMPeek.exe"
  WriteRegStr HKCU "Software\Classes\${PROG}" "" "VRM Avatar"
  WriteRegStr HKCU "Software\Classes\${PROG}" "FriendlyTypeName" "VRM Avatar"
  WriteRegStr HKCU "Software\Classes\${PROG}\DefaultIcon" "" '"$INSTDIR\VRMPeek.exe",0'
  WriteRegStr HKCU "Software\Classes\${PROG}\shell\open\command" "" '"$INSTDIR\VRMPeek.exe" "%1"'
  WriteRegStr HKCU "Software\Classes\${EXT}\OpenWithProgids" "${PROG}" ""
  WriteRegStr HKCU "${CAP}" "ApplicationName" "${TITLE}"
  WriteRegStr HKCU "${CAP}" "ApplicationDescription" "VRM 0.x / 1.0 アバターのプレビュー"
  WriteRegStr HKCU "${CAP}" "ApplicationIcon" '"$INSTDIR\VRMPeek.exe",0'
  WriteRegStr HKCU "${CAP}\FileAssociations" "${EXT}" "${PROG}"
  WriteRegStr HKCU "Software\RegisteredApplications" "${ID}" "${CAP}"
  WriteRegStr HKCU "${ARP}" "DisplayName" "${TITLE}"
  WriteRegStr HKCU "${ARP}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${ARP}" "Publisher" "ishiki-emo"
  WriteRegStr HKCU "${ARP}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${ARP}" "DisplayIcon" "$INSTDIR\VRMPeek.exe"
  WriteRegStr HKCU "${ARP}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${ARP}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${ARP}" "NoModify" 1
  WriteRegDWORD HKCU "${ARP}" "NoRepair" 1
  WriteRegDWORD HKCU "${ARP}" "EstimatedSize" ${SIZE_KB}
  System::Call 'shell32::SHChangeNotify(i 0x08000000,i 0,p 0,p 0)'
SectionEnd

Function un.onInit
  SetShellVarContext current
  SetRegView 64
  StrCmp $INSTDIR "${HOME}" +3
  SetErrorLevel 4
  Quit
  !insertmacro CheckClosed
FunctionEnd

Section "Uninstall"
  Delete "$SMPROGRAMS\${TITLE}.lnk"
  DeleteRegValue HKCU "Software\RegisteredApplications" "${ID}"
  DeleteRegValue HKCU "Software\Classes\${EXT}\OpenWithProgids" "${PROG}"
  DeleteRegKey /ifempty HKCU "Software\Classes\${EXT}\OpenWithProgids"
  DeleteRegKey /ifempty HKCU "Software\Classes\${EXT}"
  DeleteRegKey HKCU "Software\Classes\${PROG}"
  DeleteRegKey HKCU "${CAP}"
  DeleteRegKey /ifempty HKCU "Software\${ID}"
  DeleteRegKey HKCU "${ARP}"
  Delete "$INSTDIR\VRMPeek.exe"
  Delete "$INSTDIR\WebView2Loader.dll"
  Delete "$INSTDIR\LICENSE"
  Delete "$INSTDIR\README.md"
  Delete "$INSTDIR\THIRD_PARTY_NOTICES.txt"
  Delete "$INSTDIR\Microsoft.NETCore.App.Runtime.win-x64-LICENSE.TXT"
  Delete "$INSTDIR\Microsoft.NETCore.App.Runtime.win-x64-THIRD-PARTY-NOTICES.TXT"
  Delete "$INSTDIR\Microsoft.WindowsDesktop.App.Runtime.win-x64-LICENSE"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  System::Call 'shell32::SHChangeNotify(i 0x08000000,i 0,p 0,p 0)'
SectionEnd
