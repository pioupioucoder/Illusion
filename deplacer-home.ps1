# Deplace les fichiers de Home dans world-looser-girl\home\ . Lance par deplacer-home.bat, a la racine du jeu.
# Rien n'est ecrase : si un fichier existe deja a l'arrivee, il est saute. Le rapport est ecrit dans rapport-home.txt.
$ErrorActionPreference = 'Continue'
$root = $PSScriptRoot
$dst  = Join-Path $root 'world-looser-girl\home'
$log  = New-Object System.Collections.Generic.List[string]
function Log($m) { $script:log.Add($m); Write-Host $m }

Log ('Racine : ' + $root)
Log ('Arrivee : ' + $dst)
Log ''

function Move-It($rel) {
    $src = Join-Path $root $rel
    $to  = Join-Path $dst $rel
    if (-not (Test-Path -LiteralPath $src)) { Log ('ABSENT    ' + $rel); return }
    if (Test-Path -LiteralPath $to)         { Log ('DEJA LA   ' + $rel + '  (saute)'); return }
    $parent = Split-Path -Parent $to
    if (-not (Test-Path -LiteralPath $parent)) { New-Item -ItemType Directory -Path $parent -Force | Out-Null }
    try { Move-Item -LiteralPath $src -Destination $to -ErrorAction Stop; Log ('DEPLACE   ' + $rel) }
    catch { Log ('ERREUR    ' + $rel + '  : ' + $_.Exception.Message) }
}
function Copy-It($rel) {
    $src = Join-Path $root $rel
    $to  = Join-Path $dst $rel
    if (-not (Test-Path -LiteralPath $src)) { Log ('ABSENT    ' + $rel); return }
    if (Test-Path -LiteralPath $to)         { Log ('DEJA LA   ' + $rel + '  (saute)'); return }
    try { Copy-Item -LiteralPath $src -Destination $to -ErrorAction Stop; Log ('COPIE     ' + $rel) }
    catch { Log ('ERREUR    ' + $rel + '  : ' + $_.Exception.Message) }
}

# --- images ---
1..6 | ForEach-Object { Move-It ('images\corridor' + $_ + '.jpg') }
Move-It 'images\darkwall.png'
Move-It 'images\tableau.png'
Move-It 'images\cartonnote.png'
Move-It 'images\giftzephyr'
Move-It 'images\die'
Move-It 'images\nikolajfrigo1.jpg'
Move-It 'images\nikolajfrigo2.png'
Move-It 'images\album'
# --- le livre et les enveloppes ---
Move-It 'realitem\0001.bin'
Move-It 'realitem\0006.bin'
Move-It 'realitem\0001.html'
Move-It 'realitem\0006.html'
Move-It 'realitem\In Search of Lost Time (Complete Volumes).pdf'
# --- json, livres de la tele, personnages, videos ---
Move-It 'json\zephyr-words.json'
Move-It 'json\books\player'
Move-It 'avatars\Robin'
Move-It 'avatars\BurnedToast'
Move-It 'videos'
# --- listes PHP (XAMPP) : copiees, elles listent le dossier a cote d'elles ---
Copy-It 'videos.php'
Copy-It 'album.php'

# --- l'ancien home.js : remplace par un petit fichier qui renvoie vers le nouveau (world_base.html n'a pas besoin de changer) ---
Log ''
$newHome = Join-Path $dst 'places\home.js'
if (-not (Test-Path -LiteralPath $newHome)) {
    Log 'ATTENTION : world-looser-girl\home\places\home.js est absent. Copie d''abord le dossier world-looser-girl envoye par Claude.'
} else {
    $olds = Get-ChildItem -Path $root -Recurse -Filter 'home.js' -File -ErrorAction SilentlyContinue |
        Where-Object { $_.FullName -notlike '*\world-looser-girl\*' -and $_.FullName -notlike '*\node_modules\*' -and $_.FullName -notlike '*\.git\*' } |
        Where-Object { Select-String -LiteralPath $_.FullName -Pattern 'export function buildWorld' -Quiet }
    if (-not $olds) { Log 'home.js : aucun ancien home.js trouve (rien a remplacer).' }
    foreach ($o in $olds) {
        $content = Get-Content -LiteralPath $o.FullName -Raw
        if ($content -match 'world-looser-girl/home/places/home.js') { Log ('home.js : deja remplace  ' + $o.FullName); continue }
        Copy-Item -LiteralPath $o.FullName -Destination ($o.FullName + '.bak') -Force
        $relDir = $o.DirectoryName.Substring($root.Length).Trim('\')
        $depth  = @($relDir -split '\\' | Where-Object { $_ }).Count
        $prefix = if ($depth -eq 0) { './' } else { ('../' * $depth) }
        $stub = "// Home est maintenant dans world-looser-girl/home/places/home.js : ce petit fichier renvoie vers lui (ancienne copie : home.js.bak).`r`nexport * from '" + $prefix + "world-looser-girl/home/places/home.js';`r`n"
        [System.IO.File]::WriteAllText($o.FullName, $stub, (New-Object System.Text.UTF8Encoding($false)))
        Log ('home.js : remplace par un renvoi  ' + $o.FullName + '  (copie : home.js.bak)')
    }
}

# --- verification : est-ce qu'un autre fichier du jeu utilise encore les anciens tv.js / computer.js / videos ? ---
Log ''
Log 'Verification : les anciens objects\tv.js et objects\computer.js sont gardes. Qui les utilise encore ?'
$files = Get-ChildItem -Path $root -Recurse -Include *.js,*.html -File -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -notlike '*\world-looser-girl\*' -and $_.FullName -notlike '*\node_modules\*' -and $_.FullName -notlike '*\.git\*' }
$hits = 0
foreach ($p in @('objects/tv.js', 'objects/computer.js', 'tv.js', 'computer.js')) {
    $m = $files | Select-String -SimpleMatch $p -ErrorAction SilentlyContinue
    foreach ($x in $m) { $hits++; Log ('  ' + $x.Path.Substring($root.Length) + ':' + $x.LineNumber + '  ' + $x.Line.Trim()) }
}
if ($hits -eq 0) { Log '  Personne : tu peux supprimer objects\tv.js et objects\computer.js.' }
else { Log '  Ces fichiers sont encore utilises ailleurs : garde objects\tv.js / computer.js tant que ces lignes existent.' }

[System.IO.File]::WriteAllLines((Join-Path $root 'rapport-home.txt'), $log, (New-Object System.Text.UTF8Encoding($false)))
