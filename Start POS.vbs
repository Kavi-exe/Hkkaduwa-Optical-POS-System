Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

' Get the folder where this script lives
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)

' Start the server in a hidden window
WshShell.Run "cmd /c cd /d """ & scriptDir & "\server"" && npm run dev", 0, False

' Wait for server to start
WScript.Sleep 3000

' Open the app in browser
WshShell.Run "http://localhost:5173"
