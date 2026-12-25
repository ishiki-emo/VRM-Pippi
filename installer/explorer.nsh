; Explorer integration is per-user. The QA installer never registers .vrm.
!include "Sections.nsh"
!include "FileFunc.nsh"
!ifdef QA
  !define THUMB "{D247132A-8ED4-404C-B9DB-44320CF361E9}"
  !define PREVIEW "{4A316598-D759-41A3-8F09-EEA3C7C17330}"
!else
  !define THUMB "{B80880E8-3AC6-4527-B19A-D3D7DB8A88C1}"
  !define PREVIEW "{8DCCF3D2-2C14-432C-B70D-1C77D28A4C10}"
!endif
!define THUMBSLOT "{E357FCCD-A995-4576-B01F-234630154E96}"
!define PREVIEWSLOT "{8895B1C6-B41F-4C1C-A562-0D564250836F}"
!define PH "Software\Microsoft\Windows\CurrentVersion\PreviewHandlers"
!define TYPES "Software\Classes"
!define SYS "SystemFileAssociations\${EXT}"
!define VERB "${SYS}\shell\VRMPippi.Open"
!define DLLNAME "PippiShell-${VERSION}.dll"
!define SERVER "$INSTDIR\${DLLNAME}"
Var Conflict
Var Options
Var ThumbOn
Var PaneOn
Var MenuOn

; Only retire the known 0.3.0 server after both handler registrations moved.
; A locked DLL is harmless once unregistered. Retry on a later setup run.
!macro Retire030
  ReadRegStr $0 HKCU "${ARP}" "ExplorerServer"
  ReadRegDWORD $1 HKCU "${ARP}" "Retire030"
  ${If} $0 == "$INSTDIR\PippiShell-0.3.0.dll"
  ${OrIf} $1 == 1
    ReadRegStr $2 HKCR "CLSID\${THUMB}\InprocServer32" ""
    ReadRegStr $3 HKCR "CLSID\${PREVIEW}\InprocServer32" ""
    ${If} $2 != "$INSTDIR\PippiShell-0.3.0.dll"
    ${AndIf} $3 != "$INSTDIR\PippiShell-0.3.0.dll"
      Delete "$INSTDIR\PippiShell-0.3.0.dll"
      ${If} ${FileExists} "$INSTDIR\PippiShell-0.3.0.dll"
        WriteRegDWORD HKCU "${ARP}" "Retire030" 1
      ${Else}
        DeleteRegValue HKCU "${ARP}" "Retire030"
      ${EndIf}
    ${EndIf}
  ${EndIf}
!macroend

; Check the effective handler, including any existing default app, without
; writing to another app's ProgID or changing Windows UserChoice.
!macro CheckLocation LOCATION SLOT CLS
  ReadRegStr $2 HKCR "${LOCATION}\ShellEx\${SLOT}" ""
  ${If} $2 != ""
  ${AndIf} $2 != "${CLS}"
    StrCpy $Conflict 1
  ${EndIf}
!macroend

!macro CheckServer CLS
  StrCpy $Conflict 0
  ReadRegStr $2 HKCR "CLSID\${CLS}\InprocServer32" ""
  ${If} $2 != ""
  ${AndIf} $2 != "${SERVER}"
  ${AndIf} $2 != "$LOCALAPPDATA\Programs\${ID}Explorer\VRMPeekShell.2.dll"
  ${AndIf} $2 != "$LOCALAPPDATA\Programs\${ID}Explorer\VRMPeekShell.3.dll"
  ${AndIf} $2 != "$LOCALAPPDATA\Programs\${ID}Explorer\VRMPeekShell.4.dll"
    ReadRegStr $3 HKCU "${ARP}" "ExplorerServer"
    ${If} $2 != $3
      StrCpy $Conflict 1
    ${EndIf}
  ${EndIf}
!macroend

!macro CheckProvider SLOT CLS
  !insertmacro CheckServer "${CLS}"
  !insertmacro CheckLocation "${EXT}" "${SLOT}" "${CLS}"
  !insertmacro CheckLocation "${SYS}" "${SLOT}" "${CLS}"
  !insertmacro CheckLocation "${PROG}" "${SLOT}" "${CLS}"
  ReadRegStr $4 HKCR "${EXT}" ""
  ${If} $4 != ""
    !insertmacro CheckLocation "$4" "${SLOT}" "${CLS}"
  ${EndIf}
  ReadRegStr $4 HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\${EXT}\UserChoice" "ProgId"
  ${If} $4 != ""
    !insertmacro CheckLocation "$4" "${SLOT}" "${CLS}"
  ${EndIf}
!macroend

!macro CheckMenu
  StrCpy $Conflict 0
  ReadRegStr $2 HKCR "${VERB}\command" ""
  ${If} $2 != ""
  ${AndIf} $2 != '"$INSTDIR\VRMPeek.exe" "%1"'
    StrCpy $Conflict 1
  ${EndIf}
!macroend

!macro SetProvider SLOT CLS NAME
  WriteRegStr HKCU "${TYPES}\CLSID\${CLS}" "" "${TITLE} ${NAME}"
  WriteRegStr HKCU "${TYPES}\CLSID\${CLS}\InprocServer32" "" "${SERVER}"
  WriteRegStr HKCU "${TYPES}\CLSID\${CLS}\InprocServer32" "ThreadingModel" "Apartment"
  !if "${CLS}" == "${PREVIEW}"
    WriteRegStr HKCU "${TYPES}\CLSID\${CLS}" "AppID" "{6D2B5079-2F0B-48DD-AB7F-97CEC514D30B}"
    WriteRegStr HKCU "${TYPES}\CLSID\${CLS}" "DisplayName" "${TITLE} Preview"
    WriteRegStr HKCU "${PH}" "${CLS}" "${TITLE} Preview"
  !endif
  WriteRegStr HKCU "${TYPES}\${EXT}\ShellEx\${SLOT}" "" "${CLS}"
  WriteRegStr HKCU "${TYPES}\${SYS}\ShellEx\${SLOT}" "" "${CLS}"
  WriteRegStr HKCU "${TYPES}\${PROG}\ShellEx\${SLOT}" "" "${CLS}"
!macroend

!macro ClearLocation LOCATION SLOT CLS
  ReadRegStr $2 HKCU "${TYPES}\${LOCATION}\ShellEx\${SLOT}" ""
  ${If} $2 == "${CLS}"
    DeleteRegValue HKCU "${TYPES}\${LOCATION}\ShellEx\${SLOT}" ""
    DeleteRegKey /ifempty HKCU "${TYPES}\${LOCATION}\ShellEx\${SLOT}"
    DeleteRegKey /ifempty HKCU "${TYPES}\${LOCATION}\ShellEx"
    DeleteRegKey /ifempty HKCU "${TYPES}\${LOCATION}"
  ${EndIf}
!macroend

!macro ClearProvider SLOT CLS
  !insertmacro CheckServer "${CLS}"
  ${If} $Conflict == 0
    !insertmacro ClearLocation "${EXT}" "${SLOT}" "${CLS}"
    !insertmacro ClearLocation "${SYS}" "${SLOT}" "${CLS}"
    !insertmacro ClearLocation "${PROG}" "${SLOT}" "${CLS}"
    !insertmacro ClearLocation "${ID}.Model" "${SLOT}" "${CLS}"
    !if "${CLS}" == "${PREVIEW}"
      DeleteRegValue HKCU "${PH}" "${CLS}"
    !endif
    DeleteRegKey HKCU "${TYPES}\CLSID\${CLS}"
  ${EndIf}
!macroend

!macro ClearMenu
  ReadRegStr $2 HKCU "${TYPES}\${VERB}\command" ""
  ${If} $2 == '"$INSTDIR\VRMPeek.exe" "%1"'
    DeleteRegKey HKCU "${TYPES}\${VERB}"
    DeleteRegKey /ifempty HKCU "${TYPES}\${SYS}\shell"
    DeleteRegKey /ifempty HKCU "${TYPES}\${SYS}"
  ${EndIf}
!macroend

!macro RemoveIntegration
  !insertmacro ClearProvider "${THUMBSLOT}" "${THUMB}"
  !insertmacro ClearProvider "${PREVIEWSLOT}" "${PREVIEW}"
  !insertmacro ClearMenu
  !insertmacro Retire030
  Delete "${SERVER}"
!macroend

!macro RestoreChoice IDX KEY
  ClearErrors
  ReadRegDWORD $0 HKCU "${ARP}" "${KEY}"
  ${IfNot} ${Errors}
  ${AndIf} $0 = 0
    !insertmacro UnselectSection ${IDX}
  ${EndIf}
  ClearErrors
  ${GetOptions} "$Options" "/${KEY}=" $0
  ${IfNot} ${Errors}
    ${If} $0 == 0
      !insertmacro UnselectSection ${IDX}
    ${ElseIf} $0 == 1
      !insertmacro SelectSection ${IDX}
    ${EndIf}
  ${EndIf}
!macroend

!macro DisableConflict IDX
  ${If} $Conflict != 0
    SectionSetFlags ${IDX} ${SF_RO}
    SectionGetText ${IDX} $0
    SectionSetText ${IDX} "$0（他の登録あり）"
  ${EndIf}
!macroend
