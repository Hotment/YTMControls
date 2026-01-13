Set WshShell = CreateObject("WScript.Shell")
' Get the directory of the script
strDir = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
' Run the batch file in that directory, hidden (0)
WshShell.Run chr(34) & strDir & "\run_proxy.bat" & Chr(34), 0
Set WshShell = Nothing
