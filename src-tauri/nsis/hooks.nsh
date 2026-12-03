; Windows 10/11 Open With & Default Apps capability registration for all PhotoPeak formats

!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr SHCTX "Software\PhotoPeak\Capabilities" "ApplicationName" "${PRODUCTNAME}"
  WriteRegStr SHCTX "Software\PhotoPeak\Capabilities" "ApplicationDescription" "Fast, lightweight photo viewer and non-destructive photo editor for Windows."
  WriteRegStr SHCTX "Software\RegisteredApplications" "PhotoPeak" "Software\PhotoPeak\Capabilities"

  ${ForEach} $R0 0 17 + 1
    ${Switch} $R0
      ${Case} 0
        StrCpy $R1 ".jpg"
      ${Case} 1
        StrCpy $R1 ".jpeg"
      ${Case} 2
        StrCpy $R1 ".jpe"
      ${Case} 3
        StrCpy $R1 ".jfif"
      ${Case} 4
        StrCpy $R1 ".png"
      ${Case} 5
        StrCpy $R1 ".apng"
      ${Case} 6
        StrCpy $R1 ".webp"
      ${Case} 7
        StrCpy $R1 ".avif"
      ${Case} 8
        StrCpy $R1 ".aviv"
      ${Case} 9
        StrCpy $R1 ".gif"
      ${Case} 10
        StrCpy $R1 ".bmp"
      ${Case} 11
        StrCpy $R1 ".dib"
      ${Case} 12
        StrCpy $R1 ".tif"
      ${Case} 13
        StrCpy $R1 ".tiff"
      ${Case} 14
        StrCpy $R1 ".ico"
      ${Case} 15
        StrCpy $R1 ".svg"
      ${Case} 16
        StrCpy $R1 ".tga"
      ${Case} 17
        StrCpy $R1 ".qoi"
    ${EndSwitch}
    WriteRegStr SHCTX "Software\PhotoPeak\Capabilities\FileAssociations" "$R1" "PhotoPeak Image"
    WriteRegStr SHCTX "Software\Classes\$R1\OpenWithProgids" "PhotoPeak Image" ""
    WriteRegStr SHCTX "Software\Classes\Applications\${MAINBINARYNAME}.exe\SupportedTypes" "$R1" ""
  ${Next}

  WriteRegStr SHCTX "Software\Classes\Applications\${MAINBINARYNAME}.exe\shell\open\command" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegValue SHCTX "Software\RegisteredApplications" "PhotoPeak"
  DeleteRegKey SHCTX "Software\PhotoPeak\Capabilities"
  DeleteRegKey SHCTX "Software\Classes\Applications\${MAINBINARYNAME}.exe"
!macroend
