Unicode true
!include "MUI2.nsh"

!define APPNAME "PackAuto 八边封自动排版"
!define APPVER "1.0.0"
!define BUNDLEID "com.packauto.dieline"
!define CEPDIR "$COMMONFILES32\Adobe\CEP\extensions\${BUNDLEID}"
!define USERCEP "$APPDATA\Adobe\CEP\extensions\${BUNDLEID}"

!define MUI_ICON "assets/icon.ico"
!define MUI_UNICON "assets/icon.ico"

Name "${APPNAME}（系统级）"
OutFile "..\dist\PackAuto-Setup-${APPVER}-admin.exe"
InstallDir "${CEPDIR}"
InstallDirRegKey HKLM "Software\PackAuto" "InstallDir"
RequestExecutionLevel admin
SetCompressor /SOLID lzma
ShowInstDetails show
ShowUninstDetails show

!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "系统级安装 ${APPNAME}"
!define MUI_WELCOMEPAGE_TEXT "将安装到所有用户可用的 CEP 目录：$\r$\n$COMMONFILES32\Adobe\CEP\extensions。$\r$\n$\r$\n需要管理员权限（会弹出 UAC 确认）。$\r$\n安装前请先关闭 Illustrator。$\r$\n$\r$\n此版本用于解决中文用户名路径导致的面板空白问题。"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TITLE "安装完成"
!define MUI_FINISHPAGE_TEXT "请彻底退出并重启 Illustrator，然后打开：窗口 > 扩展功能 > 自动排版。"
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_LANGUAGE "SimpChinese"

Section "Install"
    ; 清理旧的用户级安装，避免同一扩展出现两个版本
    RMDir /r "${USERCEP}"

    SetOutPath "${CEPDIR}"
    File /r "..\dist\extension\*.*"

    ; 未签名扩展需要在各 CEP 版本下开启 PlayerDebugMode
    WriteRegStr HKCU "Software\Adobe\CSXS.9" "PlayerDebugMode" "1"
    WriteRegStr HKCU "Software\Adobe\CSXS.10" "PlayerDebugMode" "1"
    WriteRegStr HKCU "Software\Adobe\CSXS.11" "PlayerDebugMode" "1"
    WriteRegStr HKCU "Software\Adobe\CSXS.12" "PlayerDebugMode" "1"

    WriteRegStr HKLM "Software\PackAuto" "InstallDir" "${CEPDIR}"
    WriteRegStr HKLM "Software\PackAuto" "Version" "${APPVER}"

    CreateDirectory "$COMMONFILES32\PackAuto"
    WriteUninstaller "$COMMONFILES32\PackAuto\uninstall.exe"

    WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\PackAuto" "DisplayName" "${APPNAME}"
    WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\PackAuto" "DisplayVersion" "${APPVER}"
    WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\PackAuto" "Publisher" "PackAuto"
    WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\PackAuto" "UninstallString" '"$COMMONFILES32\PackAuto\uninstall.exe"'
    WriteRegDWORD HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\PackAuto" "NoModify" 1
    WriteRegDWORD HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\PackAuto" "NoRepair" 1
SectionEnd

Section "Uninstall"
    RMDir /r "${CEPDIR}"
    RMDir /r "${USERCEP}"
    Delete "$COMMONFILES32\PackAuto\uninstall.exe"
    RMDir "$COMMONFILES32\PackAuto"
    DeleteRegKey HKLM "Software\PackAuto"
    DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\PackAuto"
    ; 保留 PlayerDebugMode，避免影响其他未签名 CEP 扩展
SectionEnd
