; O instalador mantém o mesmo identificador da versão anterior do programa, para atualizar
; por cima dela (atalhos renomeados e versão antiga removida). Se a instalação anterior estava
; numa pasta com o nome antigo, instala na pasta com o nome novo, ao lado dela.
!macro customInit
  ${GetFileName} $INSTDIR $R0
  ${If} $R0 == "Notamilho"
    ${GetParent} $INSTDIR $R1
    StrCpy $INSTDIR "$R1\${APP_FILENAME}"
  ${EndIf}
!macroend
