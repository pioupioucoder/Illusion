# musique-neige.ps1 - a lancer a la racine du projet (a cote de world_base.html), via musique-neige.bat
# Cherche la musique Eisblume, la deplace dans world-neige\audio\, corrige tous les chemins qui la citent,
# et ecrit son vrai nom dans world-neige\places\neige.js. Aucune sauvegarde n'est creee. Peut etre relance.
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
if (-not $root) { $root = (Get-Location).Path }
Set-Location $root
$wn = Join-Path $root 'world-neige'
if (-not (Test-Path $wn)) { Write-Host 'Dossier world-neige introuvable : lance ce script a la racine du projet.'; exit 1 }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$log = New-Object System.Collections.Generic.List[string]
function Log($t) { $log.Add([string]$t); Write-Host $t }
function Rel($p) { $p.Substring($root.Length).TrimStart('\', '/').Replace('\', '/') }
$skipDir = '\\(\.git|node_modules|\.vscode|\.idea)\\'
$audioRe = '\.(mp3|ogg|wav|m4a)$'

# 1) trouver Eisblume
$all = @(Get-ChildItem -Path $root -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notmatch $skipDir -and $_.Name -match $audioRe -and $_.Name -match 'eisblume' })
$src = $all | Where-Object { -not $_.FullName.StartsWith($wn + '\') } | Select-Object -First 1
$already = $all | Where-Object { $_.FullName.StartsWith($wn + '\audio\') } | Select-Object -First 1
if (-not $src -and -not $already) {
    Log 'Aucun fichier son contenant "eisblume" dans son nom. Voici les sons trouves, dis-moi lequel est la musique de la neige :'
    Get-ChildItem -Path $root -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notmatch $skipDir -and $_.Name -match $audioRe } | ForEach-Object { Log ('   ' + (Rel $_.FullName)) }
    [IO.File]::WriteAllLines((Join-Path $root 'rapport-musique-neige.txt'), $log, $utf8)
    exit 0
}
$final = $null
if ($src) {
    $oldRel = Rel $src.FullName
    $dest = Join-Path $wn ('audio\' + $src.Name)
    New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
    Move-Item -LiteralPath $src.FullName -Destination $dest -Force
    $final = Get-Item -LiteralPath $dest
    Log ('Deplace : ' + $oldRel + '  ->  world-neige/audio/' + $src.Name)
    # 2) corriger les chemins qui citaient l'ancien emplacement (sw.js, manifest, scripts...)
    $newRel = 'world-neige/audio/' + $src.Name
    $files = @(Get-ChildItem -Path $root -Recurse -File -Include *.js, *.mjs, *.html, *.json | Where-Object { $_.FullName -notmatch $skipDir -and $_.Name -notmatch '^rapport' })
    foreach ($f in $files) {
        $t = [IO.File]::ReadAllText($f.FullName, $utf8); $n = $t
        foreach ($v in @(@($oldRel, $newRel), @($oldRel.Replace(' ', '%20'), $newRel.Replace(' ', '%20')))) {
            $n = [regex]::Replace($n, '(?<![\w/\-.])' + [regex]::Escape($v[0]), $v[1].Replace('$', '$$'), 'IgnoreCase')
        }
        if ($n -ne $t) { [IO.File]::WriteAllText($f.FullName, $n, $utf8); Log ('  chemin corrige dans ' + (Rel $f.FullName)) }
    }
} else { $final = $already; Log ('Deja dans world-neige : ' + (Rel $already.FullName)) }

# 3) ecrire le vrai nom dans neige.js
$finalRel = Rel $final.FullName
$js = Join-Path $wn 'places\neige.js'
if (Test-Path $js) {
    $t = [IO.File]::ReadAllText($js, $utf8)
    $n = [regex]::Replace($t, "const NEIGE_MUSIC_SRC = '[^']*';(\s*)/\*EISBLUME\*/", { param($m) "const NEIGE_MUSIC_SRC = '" + $finalRel.Replace("'", "\'") + "';" + $m.Groups[1].Value + '/*EISBLUME*/' })
    if ($n -ne $t) { [IO.File]::WriteAllText($js, $n, $utf8); Log ('neige.js : la musique est ' + $finalRel) }
    elseif ($t -match [regex]::Escape($finalRel)) { Log ('neige.js : la musique est deja ' + $finalRel) }
    else { Log 'neige.js : la ligne NEIGE_MUSIC_SRC est introuvable. Remplace d''abord world-neige\places\neige.js par le nouveau neige.js, puis relance ce script.' }
} else { Log 'world-neige\places\neige.js introuvable.' }

Log ''
Log 'Sons de la neige :'
Get-ChildItem -Path (Join-Path $wn 'audio') -Recurse -File -ErrorAction SilentlyContinue | ForEach-Object { Log ('   ' + (Rel $_.FullName)) }
[IO.File]::WriteAllLines((Join-Path $root 'rapport-musique-neige.txt'), $log, $utf8)
Write-Host ''
Write-Host 'Termine. Rapport : rapport-musique-neige.txt   -   fais Ctrl+F5 dans le navigateur.'
