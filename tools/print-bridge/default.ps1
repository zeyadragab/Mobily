param([Parameter(Mandatory)][string]$Printer)
(New-Object -ComObject WScript.Network).SetDefaultPrinter($Printer)
