# Annule adresse-album : remet 'album.php' (tv.js ajoute deja le dossier home tout seul)
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
foreach ($f in @('world-looser-girl\home\objects\tv.js','world-looser-girl\home\objects\computer.js','world-looser-girl\home\places\home.js')) {
  $p = Join-Path $root $f
  if (-not (Test-Path $p)) { Write-Host "absent : $f"; continue }
  $t = [IO.File]::ReadAllText($p, [Text.Encoding]::UTF8)
  $n = ([regex]::Matches($t, 'world-looser-girl/home/album\.php')).Count
  if ($n -gt 0) { [IO.File]::WriteAllText($p, $t.Replace('world-looser-girl/home/album.php','album.php'), $utf8); Write-Host "remis ($n) : $f" } else { Write-Host "rien : $f" }
}
