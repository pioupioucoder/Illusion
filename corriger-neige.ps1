# corriger-neige.ps1 - a lancer a la racine du projet (a cote de world_base.html), via corriger-neige.bat
#  1) deplace l'AUDIO de la neige dans world-neige\audio\ (seulement les sons qu'aucun autre monde n'utilise)
#  2) corrige les chemins partout (world_base.html, sw.js, scripts...) - aucune sauvegarde n'est creee
#  3) renomme les cles de sauvegarde de la neige en neige.* (dans world-neige\ seulement)
#  4) branche audio-manager.js (volume / muet) sur la neige dans world_base.html
#  Ecrit rapport-audio-neige.txt. Peut etre relance sans danger.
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
$files = @(Get-ChildItem -Path $root -Recurse -File -Include *.js, *.mjs, *.html, *.json | Where-Object { $_.FullName -notmatch $skipDir -and $_.Name -notmatch '^rapport' })
$noCount = @('assets-manifest.json', 'sw.js')            # listes de fichiers : ne comptent pas comme "utilise par un autre monde"
$neigeSrc = @($files | Where-Object { $_.FullName.StartsWith($wn + '\') -and $_.Name -ne 'loader-neige.js' -and $_.FullName -notmatch '\\voix\\(ort|phonemize)\\' -and $_.FullName -notmatch '\\json\\' })

# ---------- 1) l'audio de la neige ----------
Log '=== AUDIO DE LA NEIGE ==='
$re = [regex]::new('([''"`])([^''"`\r\n]+?\.(?:mp3|ogg|wav|m4a))\1', 'IgnoreCase')
$cand = @{}
foreach ($f in $neigeSrc) {
    $t = [IO.File]::ReadAllText($f.FullName, $utf8)
    foreach ($m in $re.Matches($t)) {
        $lit = [uri]::UnescapeDataString($m.Groups[2].Value).TrimStart('.', '/').Replace('\', '/')
        if ($lit -match '^(https?:|data:)') { continue }
        $cand[$lit] = Rel $f.FullName
    }
}
$pairs = New-Object System.Collections.Generic.List[object]    # @(ancien chemin, nouveau chemin)
$moved = 0
foreach ($lit in $cand.Keys) {
    $leaf = Split-Path $lit -Leaf
    if ($lit -ieq 'audio/loader.mp3') { Log ('  reste (ecran de chargement commun) : ' + $lit); continue }
    if ($lit -like 'world-neige/*') { continue }
    $src = $null
    $try = Join-Path $root ($lit.Replace('/', '\'))
    if (Test-Path -LiteralPath $try -PathType Leaf) { $src = Get-Item -LiteralPath $try }
    if (-not $src) {
        $found = @(Get-ChildItem -Path (Join-Path $root 'audio') -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.Name -ieq $leaf })
        if ($found.Count -ge 1) { $src = $found[0] }
    }
    if (-not $src) { Log ('  introuvable (deja deplace ?) : ' + $lit + '   [cite dans ' + $cand[$lit] + ']'); continue }
    if ($src.FullName.StartsWith($wn + '\')) { continue }
    $enc = $leaf.Replace(' ', '%20')
    $users = @($files | Where-Object {
        -not $_.FullName.StartsWith($wn + '\') -and ($noCount -notcontains $_.Name) -and $_.Name -ne 'save-data.js' -and
        (([IO.File]::ReadAllText($_.FullName, $utf8)).IndexOf($leaf, [StringComparison]::OrdinalIgnoreCase) -ge 0 -or
         ([IO.File]::ReadAllText($_.FullName, $utf8)).IndexOf($enc, [StringComparison]::OrdinalIgnoreCase) -ge 0) })
    if ($users.Count -gt 0) { Log ('  reste (utilise aussi par ' + ((@($users | ForEach-Object { $_.Name }) | Select-Object -Unique) -join ', ') + ') : ' + (Rel $src.FullName)); continue }
    $relOld = Rel $src.FullName
    $sub = if ($relOld -like 'audio/*') { $relOld.Substring(6) } else { $leaf }
    $dest = Join-Path $wn ('audio\' + $sub.Replace('/', '\'))
    New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
    Move-Item -LiteralPath $src.FullName -Destination $dest -Force
    $pairs.Add(@($relOld, ('world-neige/audio/' + $sub))); $moved++
    Log ('  deplace : ' + $relOld + '  ->  world-neige/audio/' + $sub)
}
# sons deja dans world-neige\audio dont les scripts disent encore "audio/..." (et qui n'existent plus a la racine)
$wa = Join-Path $wn 'audio'
if (Test-Path $wa) {
    foreach ($f in (Get-ChildItem -Path $wa -Recurse -File)) {
        $sub = $f.FullName.Substring($wa.Length + 1).Replace('\', '/')
        if (-not (Test-Path -LiteralPath (Join-Path $root ('audio\' + $sub.Replace('/', '\'))))) {
            if (-not ($pairs | Where-Object { $_[1] -eq ('world-neige/audio/' + $sub) })) { $pairs.Add(@(('audio/' + $sub), ('world-neige/audio/' + $sub))) }
        }
    }
}
Log ("  $moved son(s) deplace(s).")

# ---------- 2) corriger les chemins partout ----------
Log ''
Log '=== CHEMINS CORRIGES ==='
$changed = 0
foreach ($f in $files) {
    $t = [IO.File]::ReadAllText($f.FullName, $utf8); $n = $t
    foreach ($p in $pairs) {
        foreach ($variant in @(@($p[0], $p[1]), @($p[0].Replace(' ', '%20'), $p[1].Replace(' ', '%20')))) {
            $n = [regex]::Replace($n, '(?<![\w/\-.])' + [regex]::Escape($variant[0]), $variant[1].Replace('$', '$$'), 'IgnoreCase')
        }
    }
    if ($n -ne $t) { [IO.File]::WriteAllText($f.FullName, $n, $utf8); Log ('  ' + (Rel $f.FullName)); $changed++ }
}
if ($changed -eq 0) { Log '  rien a corriger.' }

# ---------- 3) cles de sauvegarde neige.* ----------
Log ''
Log '=== CLES DE SAUVEGARDE ==='
$rename = [ordered]@{ 'bt_evelyn_neige' = 'neige.accueil'; 'bt_evelyn_journal' = 'neige.journal' }
$others = @($files | Where-Object { -not $_.FullName.StartsWith($wn + '\') -and $_.Name -ne 'save-data.js' })
foreach ($old in $rename.Keys) {
    $shared = @($others | Where-Object { ([IO.File]::ReadAllText($_.FullName, $utf8)).Contains($old) })
    if ($shared.Count -gt 0) { Log ('  ' + $old + ' NON renomme : aussi utilise par ' + ((@($shared | ForEach-Object { $_.Name }) | Select-Object -Unique) -join ', ') + ' (autre monde).'); continue }
    foreach ($f in $neigeSrc) {
        $t = [IO.File]::ReadAllText($f.FullName, $utf8)
        if ($t.Contains($old)) { [IO.File]::WriteAllText($f.FullName, $t.Replace($old, $rename[$old]), $utf8); Log ('  ' + (Rel $f.FullName) + ' : ' + $old + ' -> ' + $rename[$old]) }
    }
}
$keyRe = [regex]::new('(?:localStorage|sessionStorage)\.(?:getItem|setItem|removeItem)\(\s*([''"`])([^''"`]+)\1')
$strRe = [regex]::new('[''"](bt_[A-Za-z0-9_]+|lmtd_[A-Za-z0-9_]+)[''"]')
$left = @{}
foreach ($f in $neigeSrc) {
    $t = [IO.File]::ReadAllText($f.FullName, $utf8)
    foreach ($m in $keyRe.Matches($t)) { $k = $m.Groups[2].Value; if ($k -notlike 'neige.*') { $left[$k] = $f.Name } }
    foreach ($m in $strRe.Matches($t)) { $k = $m.Groups[1].Value; if ($k -notlike 'neige.*') { $left[$k] = $f.Name } }
}
if ($left.Count -gt 0) {
    Log '  Cles encore SANS prefixe neige. dans les scripts de la neige (envoie-moi ce rapport) :'
    foreach ($k in ($left.Keys | Sort-Object)) { Log ('    ' + $k + '   [' + $left[$k] + ']') }
} else { Log '  Plus aucune cle sans prefixe neige. dans les scripts de la neige.' }

# ---------- 4) volume / muet dans la neige ----------
Log ''
Log '=== REGLAGES (volume, muet) ==='
$wb = Join-Path $root 'world_base.html'
if (Test-Path $wb) {
    $lines = [IO.File]::ReadAllText($wb, $utf8) -split "`n"
    $did = $false
    for ($i = 0; $i -lt $lines.Count; $i++) {
        if ($lines[$i] -match 'audio-manager\.js' -and $lines[$i] -match 'world=dreamcore\\\.js' -and $lines[$i] -notmatch 'neige') {
            $lines[$i] = $lines[$i].Replace('world=dreamcore\.js', 'world=(dreamcore|neige)\.js'); $did = $true
        }
    }
    if ($did) { [IO.File]::WriteAllText($wb, ($lines -join "`n"), $utf8); Log '  world_base.html : audio-manager.js est maintenant charge aussi dans la neige.' }
    else { Log '  world_base.html : rien a changer (deja fait, ou la ligne audio-manager est differente).' }
} else { Log '  world_base.html introuvable.' }
Log '  Le loader de la neige applique aussi lui-meme le volume / muet (lmtd_volume, lmtd_muted) a chaque son.'

# ---------- lignes suspectes : chemins audio construits par morceaux ----------
Log ''
Log '=== CHEMINS AUDIO CONSTRUITS PAR MORCEAUX (a verifier) ==='
$any = $false
foreach ($f in $neigeSrc) {
    $i = 0
    foreach ($ln in ([IO.File]::ReadAllLines($f.FullName, $utf8))) {
        $i++
        if ($ln -match 'audio/' -and $ln -notmatch '\.(mp3|ogg|wav|m4a)') { $any = $true; Log ('  ' + $f.Name + ':' + $i + '  ' + $ln.Trim().Substring(0, [Math]::Min(140, $ln.Trim().Length))) }
    }
}
if (-not $any) { Log '  aucune.' }

[IO.File]::WriteAllLines((Join-Path $root 'rapport-audio-neige.txt'), $log, $utf8)
Write-Host ''
Write-Host 'Termine. Rapport : rapport-audio-neige.txt   -   fais Ctrl+F5 dans le navigateur.'
