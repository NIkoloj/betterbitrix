param([switch]$Check)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$guides = @(
    @{ Source = 'INSTALL.md'; Path = 'INSTALL.html'; Prefix = './'; Title = 'Установка и настройки BetterBitrix'; OtherPath = 'web/guide.html'; OtherTitle = 'Инструкция редактора' }
    @{ Source = 'web/README.md'; Path = 'web/guide.html'; Prefix = '../'; Title = 'Визуальный редактор BetterBitrix'; OtherPath = '../INSTALL.html'; OtherTitle = 'Установка и настройки' }
)

foreach ($guide in $guides) {
    $html = (ConvertFrom-Markdown -LiteralPath (Join-Path $root $guide.Source)).Html
    $html = $html.Replace('href="web/README.md"', 'href="web/guide.html"')
    $html = $html.Replace('href="https://nikoloj.github.io/betterbitrix/"', 'href="../"')
    $html = $html.Replace('<table>', '<div class="table-wrap" tabindex="0"><table>').Replace('</table>', '</table></div>')
    $sections = [regex]::Matches($html, '<h2 id="([^"]+)">(.*?)</h2>') | ForEach-Object {
        '      <li><a href="#{0}">{1}</a></li>' -f $_.Groups[1].Value, $_.Groups[2].Value
    }
    $toc = @"
<nav class="contents" aria-label="Разделы инструкции">
    <ul>
$($sections -join "`n")
    </ul>
</nav>
"@
    $html = [regex]::new('</h1>\s*').Replace($html, "</h1>`n$toc`n", 1)
    $page = @"
<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <title>$($guide.Title)</title>
  <link rel="stylesheet" href="$($guide.Prefix)docs/guides.css">
</head>
<body>
  <header class="site-nav">
    <a href="$($guide.Prefix)">BetterBitrix</a>
    <a href="$($guide.OtherPath)">$($guide.OtherTitle)</a>
  </header>
  <main>
$($html.TrimEnd())
  </main>
</body>
</html>
"@
    $page = ($page -replace '\r\n', "`n") + "`n"
    $target = Join-Path $root $guide.Path
    if ($Check) {
        if (!(Test-Path -LiteralPath $target) -or ((Get-Content -Raw -LiteralPath $target) -replace '\r\n', "`n") -cne $page) {
            throw "Run pwsh -File docs/build-pages.ps1 to refresh $($guide.Path)"
        }
    } else {
        [IO.File]::WriteAllText($target, $page)
    }
}
