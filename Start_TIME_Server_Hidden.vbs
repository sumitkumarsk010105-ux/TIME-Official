Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

projectDir = fso.GetParentFolderName(WScript.ScriptFullName)
targetUrl = "http://127.0.0.1:5174/"

Function IsServerUp(url)
  On Error Resume Next
  Set http = CreateObject("WinHttp.WinHttpRequest.5.1")
  http.SetTimeouts 300, 300, 300, 500
  http.Open "GET", url, False
  http.Send
  If Err.Number = 0 And http.Status >= 200 And http.Status < 500 Then
    IsServerUp = True
  Else
    IsServerUp = False
  End If
  On Error GoTo 0
End Function

If Not IsServerUp(targetUrl) Then
  viteJs = projectDir & "\node_modules\vite\bin\vite.js"
  WshShell.CurrentDirectory = projectDir
  If fso.FileExists(viteJs) Then
    WshShell.Run "node """ & viteJs & """ preview --host 127.0.0.1 --port 5174", 0, False
  Else
    WshShell.Run "cmd /c cd /d """ & projectDir & """ && npx vite preview --host 127.0.0.1 --port 5174", 0, False
  End If
End If
