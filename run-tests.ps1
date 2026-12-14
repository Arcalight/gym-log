# Runs tests/index.html in headless Chrome and prints pass/fail. Exit code 0 = all passed.
$chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
$page = (Resolve-Path (Join-Path $PSScriptRoot 'tests\index.html')).Path
$url = 'file:///' + ($page -replace '\\', '/')
$profile = Join-Path ([IO.Path]::GetTempPath()) ('gymlog-chrome-' + [guid]::NewGuid())
$dom = & $chrome --headless --disable-gpu --no-first-run "--user-data-dir=$profile" --virtual-time-budget=10000 --dump-dom $url 2>$null | Out-String
Remove-Item -Recurse -Force $profile -ErrorAction SilentlyContinue
$title = [regex]::Match($dom, '<title>(.*?)</title>').Groups[1].Value
[regex]::Matches($dom, '<li>(.*?)</li>') | ForEach-Object { $_.Groups[1].Value -replace '&gt;', '>' -replace '&lt;', '<' -replace '&amp;', '&' }
Write-Host "Result: $title"
if ($title -like 'PASS*') { exit 0 } else { exit 1 }
