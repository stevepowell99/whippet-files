' Launch a command line with no console window at all, for the autostart task.
' pwsh.exe is a console app: started straight from Task Scheduler, its window exists before
' -WindowStyle Hidden can act, so every logon, unlock and resume flashed a terminal window.
' WScript.Shell.Run with style 0 never creates one, and wscript itself is windowless.
'
' Usage: wscript.exe //nologo run-hidden.vbs <exe> [args...]
' Waits for the child and returns its exit code, so the task result stays meaningful.
Dim sh, i, a, cmd
Set sh = CreateObject("WScript.Shell")
cmd = ""
For i = 0 To WScript.Arguments.Count - 1
  a = WScript.Arguments(i)
  If InStr(a, " ") > 0 Then a = """" & a & """"
  If i > 0 Then cmd = cmd & " "
  cmd = cmd & a
Next
If cmd = "" Then WScript.Quit 2
WScript.Quit sh.Run(cmd, 0, True)
