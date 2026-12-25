Unicode true
ManifestDPIAware true
RequestExecutionLevel user
SetCompressor /SOLID zlib
!include "MUI2.nsh"
!include "x64.nsh"
!include "WinVer.nsh"
!include "Win\COM.nsh"

!define PAYLOAD "..\dist\self-contained"
!define WEBVIEW "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
!ifdef QA
  !define ID "VRMPeekSetupQA"
  !define TITLE "VRM Pippi Setup QA"
  !define OLD_TITLE "VRM Peek Setup QA"
  !define EXT ".vrmpeekqa"
  OutFile "..\dist\Setup-QA.exe"
!else
  !define ID "VRMPeek"
  !define TITLE "VRM Pippi"
  !define OLD_TITLE "VRM Peek"
  !define EXT ".vrm"
  OutFile "..\dist\VRMPippi-${VERSION}-Setup-x64.exe"
!endif
!define PROG "${ID}.Avatar"
!define CAP "Software\${ID}\Capabilities"
!define ARP "Software\Microsoft\Windows\CurrentVersion\Uninstall\${ID}"
!define HOME "$LOCALAPPDATA\Programs\${ID}"
!include "explorer.nsh"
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
!define MUI_WELCOMEPAGE_TEXT "このユーザー向けに VRM Pippi をインストールします。$\r$\n$\r$\nVRM Peek からの更新は、旧版を閉じてそのまま進めてください。アンインストールは不要です。$\r$\n$\r$\n設定は引き継がれ、Windows の既定アプリは変更されません。"
!insertmacro MUI_PAGE_WELCOME
!define MUI_PAGE_HEADER_TEXT "エクスプローラー連携の選択"
!define MUI_PAGE_HEADER_SUBTEXT "必要な機能を選択してください。後から同じセットアップで変更できます。"
!define MUI_COMPONENTSPAGE_TEXT_TOP "チェックを外した機能は解除されます。他のアプリが登録済みの項目は選択できません。"
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\VRMPeek.exe"
!define MUI_FINISHPAGE_RUN_TEXT "VRM Pippi を起動する"
!define MUI_FINISHPAGE_TEXT "インストールが完了しました。$\r$\n$\r$\n旧版で関連付け済みの場合は、そのままお使いいただけます。初めて関連付ける場合は、VRM Pippi の「既定のアプリを設定」から .vrm に VRM Pippi を指定してください。"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Japanese"

!macro CheckClosed
  IfFileExists "$INSTDIR\VRMPeek.exe" 0 unlocked
  System::Call 'kernel32::CreateFileW(w "$INSTDIR\VRMPeek.exe",i 0x40000000,i 0,p 0,i 3,i 0,p 0)p.r0'
  ${If} $0 == -1
    MessageBox MB_OK|MB_ICONEXCLAMATION "VRM Pippi または旧版の VRM Peek を閉じてから、もう一度お試しください。" /SD IDOK
    SetErrorLevel 32
    Quit
  ${EndIf}
  System::Call 'kernel32::CloseHandle(p r0)'
  unlocked:
!macroend

; Only retire the legacy shortcut when it actually targets this installation.
Function RetireOldShortcut
  IfFileExists "$SMPROGRAMS\${OLD_TITLE}.lnk" 0 done
  !insertmacro ComHlpr_CreateInProcInstance ${CLSID_ShellLink} ${IID_IShellLink} r0 ""
  ${If} $0 P<> 0
    ${IUnknown::QueryInterface} $0 '("${IID_IPersistFile}",.r1)'
    ${If} $1 P<> 0
      ${IPersistFile::Load} $1 '("$SMPROGRAMS\${OLD_TITLE}.lnk",0).r2'
      ${If} $2 = 0
        ${IShellLink::GetPath} $0 '(.r3,${NSIS_MAX_STRLEN},0,0).r2'
        ${If} $2 = 0
        ${AndIf} $3 == "$INSTDIR\VRMPeek.exe"
          Delete "$SMPROGRAMS\${OLD_TITLE}.lnk"
        ${EndIf}
      ${EndIf}
      ${IUnknown::Release} $1 ""
    ${EndIf}
    ${IUnknown::Release} $0 ""
  ${EndIf}
  done:
FunctionEnd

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
  ReadRegStr $0 HKCU "${ARP}" "Publisher"
  ReadRegStr $1 HKCU "${ARP}" "InstallLocation"
  ${If} $0 != ""
  ${OrIf} $1 != ""
  ${OrIf} ${FileExists} "$INSTDIR\VRMPeek.exe"
    ${If} $0 != "ishiki-emo"
    ${OrIf} $1 != "$INSTDIR"
      MessageBox MB_OK|MB_ICONSTOP "インストール先に別のアプリがある可能性があります。上書きせずに終了します。$\r$\n$INSTDIR" /SD IDOK
      SetErrorLevel 5
      Quit
    ${EndIf}
  ${EndIf}
  !insertmacro CheckClosed
  Call InitChoices
FunctionEnd

Section "VRM Pippi 本体（必須）" Viewer
  SectionIn RO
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
  ClearErrors
  CreateShortcut "$SMPROGRAMS\${TITLE}.lnk" "$INSTDIR\VRMPeek.exe"
  IfErrors +2
  Call RetireOldShortcut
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
SectionEnd

!include "components.nsh"

Function un.onInit
  SetShellVarContext current
  SetRegView 64
  StrCmp $INSTDIR "${HOME}" +3
  SetErrorLevel 4
  Quit
  ReadRegStr $0 HKCU "${ARP}" "Publisher"
  ReadRegStr $1 HKCU "${ARP}" "InstallLocation"
  ReadRegStr $2 HKCU "${ARP}" "DisplayVersion"
  ${If} $0 != "ishiki-emo"
  ${OrIf} $1 != "$INSTDIR"
  ${OrIf} $2 != "${VERSION}"
    MessageBox MB_OK|MB_ICONSTOP "現在のインストール情報と一致しないため、削除を中止しました。" /SD IDOK
    SetErrorLevel 5
    Quit
  ${EndIf}
  !insertmacro CheckClosed
FunctionEnd

Section "Uninstall"
  !insertmacro RemoveIntegration
  ; Early local builds used .Model as the extension default.
  ReadRegStr $0 HKCU "${TYPES}\${ID}.Model\shell\open\command" ""
  ${If} $0 == '"$INSTDIR\VRMPeek.exe" "%1"'
    ReadRegStr $1 HKCU "${TYPES}\${EXT}" ""
    ${If} $1 == "${ID}.Model"
      DeleteRegValue HKCU "${TYPES}\${EXT}" ""
    ${EndIf}
    DeleteRegValue HKCU "${TYPES}\${ID}.Model\shell\open\command" ""
    DeleteRegKey /ifempty HKCU "${TYPES}\${ID}.Model\shell\open\command"
    DeleteRegKey /ifempty HKCU "${TYPES}\${ID}.Model\shell\open"
    DeleteRegKey /ifempty HKCU "${TYPES}\${ID}.Model\shell"
    DeleteRegKey /ifempty HKCU "${TYPES}\${ID}.Model"
  ${EndIf}
  Delete "$SMPROGRAMS\${TITLE}.lnk"
  DeleteRegValue HKCU "Software\RegisteredApplications" "${ID}"
  DeleteRegValue HKCU "Software\Classes\${EXT}\OpenWithProgids" "${PROG}"
  DeleteRegKey /ifempty HKCU "Software\Classes\${EXT}\OpenWithProgids"
  DeleteRegKey /ifempty HKCU "Software\Classes\${EXT}"
  DeleteRegKey HKCU "Software\Classes\${PROG}\shell\open"
  DeleteRegKey /ifempty HKCU "Software\Classes\${PROG}\shell"
  DeleteRegKey HKCU "Software\Classes\${PROG}\DefaultIcon"
  DeleteRegValue HKCU "Software\Classes\${PROG}" "FriendlyTypeName"
  DeleteRegValue HKCU "Software\Classes\${PROG}" ""
  DeleteRegKey /ifempty HKCU "Software\Classes\${PROG}"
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
