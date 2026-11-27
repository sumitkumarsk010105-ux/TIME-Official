Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

projectDir = "C:\Circular tracker"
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
  For i = 1 To 40
    WScript.Sleep 250
    If IsServerUp(targetUrl) Then Exit For
  Next
End If

edge86 = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
edge64 = "C:\Program Files\Microsoft\Edge\Application\msedge.exe"
chrome64 = "C:\Program Files\Google\Chrome\Application\chrome.exe"
chrome86 = "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"

If fso.FileExists(edge86) Then
  WshShell.Run """" & edge86 & """ --app=" & targetUrl, 1, False
ElseIf fso.FileExists(edge64) Then
  WshShell.Run """" & edge64 & """ --app=" & targetUrl, 1, False
ElseIf fso.FileExists(chrome64) Then
  WshShell.Run """" & chrome64 & """ --app=" & targetUrl, 1, False
ElseIf fso.FileExists(chrome86) Then
  WshShell.Run """" & chrome86 & """ --app=" & targetUrl, 1, False
Else
  WshShell.Run targetUrl, 1, False
End If
