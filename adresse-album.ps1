# Change l'adresse de album.php dans les fichiers de Home : album.php -> world-looser-girl/home/album.php
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$files = @('world-looser-girl\home\places\home.js','world-looser-girl\home\objects\tv.js','world-looser-girl\home\objects\computer.js')
$utf8 = New-Object System.Text.UTF8Encoding($false)
$rep = @()
foreach ($f in $files) {
  $p = Join-Path $root $f
  if (-not (Test-Path $p)) { $rep += "ABSENT : $f"; continue }
  $txt = [IO.File]::ReadAllText($p, [Text.Encoding]::UTF8)
  $re = '([''"`])((?:\.\./|\./|/)*)album\.php'
  $n = [regex]::Matches($txt, $re).Count
  if ($n -gt 0) {
    Copy-Item $p ($p + '.bak') -Force
    $new = [regex]::Replace($txt, $re, '$1world-looser-girl/home/album.php')
    [IO.File]::WriteAllText($p, $new, $utf8)
    $rep += "MODIFIE ($n) : $f"
  } else { $rep += "rien a changer : $f" }
  $rep += "  lignes avec 'album' :"
  $i = 0
  foreach ($l in [IO.File]::ReadAllLines($p, [Text.Encoding]::UTF8)) { $i++; if ($l -match 'album') { $rep += ('    ' + $i + ': ' + $l.Trim()) } }
}
$a = Join-Path $root 'world-looser-girl\home\album.php'
$rep += ''
$rep += '--- contenu de world-looser-girl\home\album.php ---'
if (Test-Path $a) { $rep += [IO.File]::ReadAllLines($a, [Text.Encoding]::UTF8) } else { $rep += 'ABSENT' }
[IO.File]::WriteAllLines((Join-Path $root 'rapport-album.txt'), $rep, $utf8)
$rep | Select-Object -First 25
Write-Host ''
Write-Host 'Fini. Voir rapport-album.txt'
