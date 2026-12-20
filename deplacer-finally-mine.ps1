# Deplace dans world-looser-girl\finally-mine\ tout ce dont Finally mine (ex final stage) a besoin :
#   avatars\Es\                  ->  world-looser-girl\finally-mine\avatars\Es\
#   audio\YandereText\           ->  world-looser-girl\finally-mine\audio\YandereText\
#   audio\Jazmin Bean - Yandere (Almost Official Instrumental) REQUEST.mp3  ->  world-looser-girl\finally-mine\audio\
# Rapport : rapport-finally-mine.txt
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$dest = Join-Path $root 'world-looser-girl\finally-mine'
$rep = @()
if (-not (Test-Path $dest)) { Write-Host "Dossier introuvable : $dest (mets world-looser-girl\ a la racine, a cote de world_base.html)"; exit 1 }
New-Item -ItemType Directory -Force -Path (Join-Path $dest 'avatars'), (Join-Path $dest 'audio') | Out-Null

$items = @(
  @{ src = 'avatars\Es';        dst = 'avatars\Es' },
  @{ src = 'audio\YandereText'; dst = 'audio\YandereText' },
  @{ src = 'audio\Jazmin Bean - Yandere (Almost Official Instrumental) REQUEST.mp3'; dst = 'audio\Jazmin Bean - Yandere (Almost Official Instrumental) REQUEST.mp3' }
)
foreach ($it in $items) {
  $s = Join-Path $root $it.src; $d = Join-Path $dest $it.dst
  if (Test-Path -LiteralPath $d) { $rep += "DEJA LA : $($it.dst)"; continue }
  if (-not (Test-Path -LiteralPath $s)) { $rep += "INTROUVABLE : $($it.src)"; continue }
  try { Move-Item -LiteralPath $s -Destination $d -ErrorAction Stop; $rep += "DEPLACE : $($it.src) -> finally-mine\$($it.dst)" }
  catch { $rep += "ERREUR : $($it.src) : $($_.Exception.Message)" }
}
$rep | Set-Content (Join-Path $root 'rapport-finally-mine.txt') -Encoding UTF8
$rep | ForEach-Object { Write-Host $_ }
