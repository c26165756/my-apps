Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")

scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
rootDir = fso.GetParentFolderName(scriptDir)
runnerPath = rootDir & "\scripts\background-runner.mjs"

shell.CurrentDirectory = rootDir
shell.Run "node """ & runnerPath & """", 0, False
