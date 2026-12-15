Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

projectDir = fso.GetParentFolderName(WScript.ScriptFullName)
targetUrl = "http://127.0.0.1:5174/"

Function GetTimeBuild(url)
  On Error Resume Next
  GetTimeBuild = ""
  Set http = CreateObject("WinHttp.WinHttpRequest.5.1")
  http.SetTimeouts 300, 300, 300, 500
  http.Open "GET", url, False
  http.SetProxy 1
  http.Send
  If Err.Number = 0 And http.Status = 200 Then
    If InStr(http.ResponseText, "<title>TIME</title>") > 0 Then
      Set bundle = New RegExp
      bundle.Pattern = "/assets/index-([A-Za-z0-9_-]+)\.js"
      Set matches = bundle.Execute(http.ResponseText)
      If matches.Count > 0 Then GetTimeBuild = matches(0).SubMatches(0)
    End If
  End If
  On Error GoTo 0
End Function

buildId = GetTimeBuild(targetUrl)
If buildId = "" Then
  viteJs = projectDir & "\node_modules\vite\bin\vite.js"
  nodeExe = WshShell.ExpandEnvironmentStrings("%LOCALAPPDATA%\Programs\nodejs\node.exe")
  If Not fso.FileExists(nodeExe) Then nodeExe = "node.exe"
  WshShell.CurrentDirectory = projectDir
  If fso.FileExists(viteJs) Then
    WshShell.Run """" & nodeExe & """ """ & viteJs & """ preview --host 127.0.0.1 --port 5174 --strictPort", 0, False
  Else
    WshShell.Run "cmd /c npx vite preview --host 127.0.0.1 --port 5174 --strictPort", 0, False
  End If
  For i = 1 To 40
    WScript.Sleep 250
    buildId = GetTimeBuild(targetUrl)
    If buildId <> "" Then Exit For
  Next
End If

If buildId <> "" Then targetUrl = targetUrl & "?desktop=" & buildId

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
