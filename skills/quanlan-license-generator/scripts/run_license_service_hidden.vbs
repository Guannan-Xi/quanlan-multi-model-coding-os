Set shell = CreateObject("Shell.Application")
scriptPath = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
cmd = Chr(34) & scriptPath & "\run_license_service_admin.cmd" & Chr(34)
shell.ShellExecute "cmd.exe", "/c " & cmd, scriptPath, "runas", 0
