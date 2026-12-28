; Passo extra ao desinstalar: tira o "Iniciar com o Windows".
; Os dados do restaurante NÃO são apagados.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "br.com.mesaechapa.app"
  ${endIf}
!macroend
