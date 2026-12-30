!ifndef BUILD_UNINSTALLER
!include nsDialogs.nsh
!include LogicLib.nsh
Var privacyDialog
Var appUpdates
Var listUpdates
Var siteIcons
Var usagePrompt
Var appChoice
Var listChoice
Var iconChoice
Var askChoice

!macro customPageAfterChangeDir
  Page custom ShowPrivacy SavePrivacy

Function ShowPrivacy
  !insertmacro MUI_HEADER_TEXT "Axeron Browser  |  Privacy" "Xolzp Code Labs   ·   Settings apply to this Windows account."
  nsDialogs::Create 1018
  Pop $privacyDialog
  ${If} $privacyDialog == error
    Abort
  ${EndIf}
  InitPluginsDir
  File /oname=$PLUGINSDIR\privacy.txt "${PROJECT_DIR}\dist\privacy-setup.txt"
  nsDialogs::CreateControl EDIT "${DEFAULT_STYLES}|${WS_VSCROLL}|${WS_TABSTOP}|${ES_MULTILINE}|${ES_READONLY}" "${WS_EX_CLIENTEDGE}" 0 0 100% 73u ""
  Pop $0
  FileOpen $1 "$PLUGINSDIR\privacy.txt" r
  SendMessage $0 0x00CF 0 0
  readPolicy:
    ClearErrors
    FileReadUTF16LE $1 $2
    IfErrors endPolicy
    SendMessage $0 0x00C2 0 "STR:$2"
    Goto readPolicy
  endPolicy:
  FileClose $1
  SendMessage $0 0x00CF 1 0
  SendMessage $0 0x00B1 0 0
  SendMessage $0 0x00B7 0 0
  ${NSD_CreateCheckbox} 0 77u 100% 12u "Automatically check for and install updates from GitHub"
  Pop $appUpdates
  ${NSD_CreateCheckbox} 0 91u 100% 12u "Automatically update EasyList and EasyPrivacy filters"
  Pop $listUpdates
  ${NSD_CreateCheckbox} 0 105u 100% 12u "Load website icons, including icons for saved shortcuts"
  Pop $siteIcons
  ${NSD_CreateCheckbox} 0 119u 100% 12u "Ask each profile whether to share usage statistics"
  Pop $usagePrompt
  ${NSD_CreateLabel} 0 135u 100% 15u "Statistics stay off until you agree. Change options in Settings > Privacy."
  Pop $3
  ${If} $appChoice == ""
    StrCpy $appChoice 1
    StrCpy $listChoice 1
    StrCpy $iconChoice 0
    StrCpy $askChoice 0
  ${EndIf}
  ${NSD_SetState} $appUpdates $appChoice
  ${NSD_SetState} $listUpdates $listChoice
  ${NSD_SetState} $siteIcons $iconChoice
  ${NSD_SetState} $usagePrompt $askChoice
  nsDialogs::Show
FunctionEnd

Function SavePrivacy
  ${NSD_GetState} $appUpdates $appChoice
  ${NSD_GetState} $listUpdates $listChoice
  ${NSD_GetState} $siteIcons $iconChoice
  ${NSD_GetState} $usagePrompt $askChoice
FunctionEnd
!macroend

!macro privacyBool choice
  ${If} ${choice} == 1
    FileWrite $1 "true"
  ${Else}
    FileWrite $1 "false"
  ${EndIf}
!macroend

!macro customInstall
  ; Per-user registration only. Windows owns the user's actual default choice.
  WriteRegStr HKCU "Software\Classes\XCL.Axeron.Web" "" "Axeron Browser"
  WriteRegStr HKCU "Software\Classes\XCL.Axeron.Web" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\XCL.Axeron.Web\DefaultIcon" "" '"$INSTDIR\Axeron Browser.exe",0'
  WriteRegStr HKCU "Software\Classes\XCL.Axeron.Web\shell\open\command" "" '"$INSTDIR\Axeron Browser.exe" -- "%1"'
  WriteRegStr HKCU "Software\Xolzp Code Labs\Axeron\Capabilities" "ApplicationName" "Axeron Browser"
  WriteRegStr HKCU "Software\Xolzp Code Labs\Axeron\Capabilities" "ApplicationDescription" "Open HTTP and HTTPS links with Axeron Browser"
  WriteRegStr HKCU "Software\Xolzp Code Labs\Axeron\Capabilities" "ApplicationIcon" '"$INSTDIR\Axeron Browser.exe",0'
  WriteRegStr HKCU "Software\Xolzp Code Labs\Axeron\Capabilities\URLAssociations" "http" "XCL.Axeron.Web"
  WriteRegStr HKCU "Software\Xolzp Code Labs\Axeron\Capabilities\URLAssociations" "https" "XCL.Axeron.Web"
  WriteRegStr HKCU "Software\RegisteredApplications" "Axeron Browser" "Software\Xolzp Code Labs\Axeron\Capabilities"
  ${IfNot} ${Silent}
  ${AndIf} $appChoice != ""
    SetShellVarContext current
    CreateDirectory "$APPDATA\Axeron Privacy"
    ClearErrors
    FileOpen $1 "$APPDATA\Axeron Privacy\install.json" w
    FileWrite $1 '{"updates":'
    !insertmacro privacyBool $appChoice
    FileWrite $1 ',"filters":'
    !insertmacro privacyBool $listChoice
    FileWrite $1 ',"icons":'
    !insertmacro privacyBool $iconChoice
    FileWrite $1 ',"ask":'
    !insertmacro privacyBool $askChoice
    FileWrite $1 '}'
    FileClose $1
    ${If} ${Errors}
      MessageBox MB_ICONSTOP "Could not save your privacy settings. Check access to AppData and run setup again."
      Abort
    ${EndIf}
  ${EndIf}
!macroend
!endif

!ifdef BUILD_UNINSTALLER
!macro customUnInstall
  ReadRegStr $0 HKCU "Software\Classes\XCL.Axeron.Web\shell\open\command" ""
  StrCmp $0 '"$INSTDIR\Axeron Browser.exe" -- "%1"' 0 axeronKeepRegistration
    DeleteRegValue HKCU "Software\RegisteredApplications" "Axeron Browser"
    DeleteRegKey HKCU "Software\Xolzp Code Labs\Axeron\Capabilities"
    DeleteRegKey HKCU "Software\Classes\XCL.Axeron.Web"
  axeronKeepRegistration:
!macroend
!endif
