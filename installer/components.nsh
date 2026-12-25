Section "VRM 一覧のサムネイル" Thumbnail
SectionEnd
Section "右側のプレビュー（画像・モデル情報）" SecPreview
SectionEnd
Section "右クリックに「VRM Pippi で開く」を追加" Context
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${Viewer} "VRM Pippi 本体と、既定のアプリの候補を登録します。"
  !insertmacro MUI_DESCRIPTION_TEXT ${Thumbnail} "VRM に埋め込まれたサムネイルを一覧に表示します。画像がない場合は通常のアイコンになります。"
  !insertmacro MUI_DESCRIPTION_TEXT ${SecPreview} "Alt＋P で表示するプレビューに静止画、モデル情報、VRChat・cluster の非公式な目安を表示します。"
  !insertmacro MUI_DESCRIPTION_TEXT ${Context} "既定のアプリを変えずに VRM Pippi を起動できます。Windows 11 では「その他のオプションを確認」に表示される場合があります。"
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Function InitChoices
  ${GetParameters} $Options
  !insertmacro RestoreChoice ${Thumbnail} THUMB
  !insertmacro RestoreChoice ${SecPreview} PREVIEW
  !insertmacro RestoreChoice ${Context} MENU
  !insertmacro CheckProvider "${THUMBSLOT}" "${THUMB}"
  !insertmacro DisableConflict ${Thumbnail}
  !insertmacro CheckProvider "${PREVIEWSLOT}" "${PREVIEW}"
  !insertmacro DisableConflict ${SecPreview}
  !insertmacro CheckMenu
  !insertmacro DisableConflict ${Context}
FunctionEnd

Section -Integration
  SetRegView 64
  SectionGetFlags ${Thumbnail} $ThumbOn
  IntOp $ThumbOn $ThumbOn & ${SF_SELECTED}
  SectionGetFlags ${SecPreview} $PaneOn
  IntOp $PaneOn $PaneOn & ${SF_SELECTED}
  SectionGetFlags ${Context} $MenuOn
  IntOp $MenuOn $MenuOn & ${SF_SELECTED}
  !insertmacro CheckProvider "${THUMBSLOT}" "${THUMB}"
  ${If} $Conflict != 0
    StrCpy $ThumbOn 0
  ${EndIf}
  !insertmacro CheckProvider "${PREVIEWSLOT}" "${PREVIEW}"
  ${If} $Conflict != 0
    StrCpy $PaneOn 0
  ${EndIf}
  !insertmacro CheckMenu
  ${If} $Conflict != 0
    StrCpy $MenuOn 0
  ${EndIf}

  ${If} $ThumbOn = 1
  ${OrIf} $PaneOn = 1
    SetOutPath "$INSTDIR"
    ; A running preview host can keep this version mapped across reinstalls.
    SetOverwrite off
    File /oname=${DLLNAME} "..\dist\shell\PippiShell.dll"
    SetOverwrite on
  ${EndIf}
  ${If} $ThumbOn = 1
    !insertmacro SetProvider "${THUMBSLOT}" "${THUMB}" "Thumbnail"
  ${Else}
    !insertmacro ClearProvider "${THUMBSLOT}" "${THUMB}"
  ${EndIf}
  ${If} $PaneOn = 1
    !insertmacro SetProvider "${PREVIEWSLOT}" "${PREVIEW}" "Preview"
  ${Else}
    !insertmacro ClearProvider "${PREVIEWSLOT}" "${PREVIEW}"
  ${EndIf}
  ${If} $MenuOn = 1
    WriteRegStr HKCU "${TYPES}\${VERB}" "" "VRM Pippi で開く"
    WriteRegStr HKCU "${TYPES}\${VERB}" "Icon" '"$INSTDIR\VRMPeek.exe",0'
    WriteRegStr HKCU "${TYPES}\${VERB}" "MultiSelectModel" "Single"
    WriteRegStr HKCU "${TYPES}\${VERB}\command" "" '"$INSTDIR\VRMPeek.exe" "%1"'
  ${Else}
    !insertmacro ClearMenu
  ${EndIf}
  WriteRegDWORD HKCU "${ARP}" "THUMB" $ThumbOn
  WriteRegDWORD HKCU "${ARP}" "PREVIEW" $PaneOn
  WriteRegDWORD HKCU "${ARP}" "MENU" $MenuOn
  !insertmacro Retire030
  ${If} $ThumbOn = 0
  ${AndIf} $PaneOn = 0
    Delete "${SERVER}"
    DeleteRegValue HKCU "${ARP}" "ExplorerServer"
  ${Else}
    WriteRegStr HKCU "${ARP}" "ExplorerServer" "${SERVER}"
  ${EndIf}
  System::Call 'shell32::SHChangeNotify(i 0x08000000,i 0,p 0,p 0)'
SectionEnd
