Unicode true
!include "MUI2.nsh"

!define APPNAME "PackAuto 八边封自动排版"
!define APPVER "1.0.0"
!define BUNDLEID "com.packauto.dieline"
!define CEPDIR "$APPDATA\Adobe\CEP\extensions\${BUNDLEID}"

!define MUI_ICON "assets/icon.ico"
!define MUI_UNICON "assets/icon.ico"

Name "${APPNAME}"
OutFile "..\dist\PackAuto-Setup-${APPVER}.exe"
InstallDir "${CEPDIR}"
InstallDirRegKey HKCU "Software\PackAuto" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
ShowInstDetails show
ShowUninstDetails show

!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "安装 ${APPNAME}"
!define MUI_WELCOMEPAGE_TEXT "将安装 Illustrator 八边封袋自动排版面板。$\r$\n$\r$\n适用版本：Illustrator 2020（CEP 9）。$\r$\n安装前请先关闭 Illustrator。$\r$\n$\r$\n安装完成后重启 Illustrator，在“窗口 > 扩展功能 > 自动排版”打开面板。"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TITLE "安装完成"
!define MUI_FINISHPAGE_TEXT "请重启 Illustrator，然后打开：窗口 > 扩展功能 > 自动排版。$\r$\n$\r$\n首次使用时输入袋型参数，点击“生成 / 更新”即可在画布生成刀模。"
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_LANGUAGE "SimpChinese"

Section "Install"
    SetOutPath "${CEPDIR}"
    File /r "..\dist\extension\*.*"

    ; Illustrator 2020 使用 CEP 9（CSXS.9），2021 使用 CEP 10/11
    ; 未签名扩展需要在各 CEP 版本下开启 PlayerDebugMode
    WriteRegStr HKCU "Software\Adobe\CSXS.9" "PlayerDebugMode" "1"
    WriteRegStr HKCU "Software\Adobe\CSXS.10" "PlayerDebugMode" "1"
    WriteRegStr HKCU "Software\Adobe\CSXS.11" "PlayerDebugMode" "1"
    WriteRegStr HKCU "Software\Adobe\CSXS.12" "PlayerDebugMode" "1"
    WriteRegStr HKCU "Software\PackAuto" "InstallDir" "${CEPDIR}"
    WriteRegStr HKCU "Software\PackAuto" "Version" "${APPVER}"

    CreateDirectory "$APPDATA\PackAuto"
    WriteUninstaller "$APPDATA\PackAuto\uninstall.exe"

    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PackAuto" "DisplayName" "${APPNAME}"
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PackAuto" "DisplayVersion" "${APPVER}"
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PackAuto" "Publisher" "PackAuto"
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PackAuto" "UninstallString" '"$APPDATA\PackAuto\uninstall.exe"'
    WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PackAuto" "NoModify" 1
    WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PackAuto" "NoRepair" 1
SectionEnd

Section "Uninstall"
    RMDir /r "${CEPDIR}"
    Delete "$APPDATA\PackAuto\uninstall.exe"
    RMDir "$APPDATA\PackAuto"
    DeleteRegKey HKCU "Software\PackAuto"
    DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PackAuto"
    ; 保留 HKCU\Software\Adobe\CSXS.9\PlayerDebugMode，避免影响其他未签名 CEP 扩展
SectionEnd
