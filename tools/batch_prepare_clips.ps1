# BIGBANG VIP Challenge — batch prepare approved 5s + 3s clips
# Reads ONLY from the candidate folder. Never overwrites source audio.
# Outputs into website audio/5s and audio/3s.

param(
  [string]$CandidateDir = "G:\download\BIGBANG_32_candidate_clips",
  [string]$WebsiteRoot = "G:\download\bigbnag-vip-main\bigbnag-vip-main",
  [string]$Ffmpeg = ""
)

$ErrorActionPreference = "Stop"

function Find-Ffmpeg {
  param([string]$Hint)
  if ($Hint -and (Test-Path $Hint)) { return (Resolve-Path $Hint).Path }
  $cmd = Get-Command ffmpeg -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $candidates = @(
    "$env:LOCALAPPDATA\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-*\bin\ffmpeg.exe",
    "C:\ffmpeg\bin\ffmpeg.exe",
    "$env:ProgramFiles\ffmpeg\bin\ffmpeg.exe"
  )
  foreach ($pattern in $candidates) {
    $hit = Get-Item $pattern -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($hit) { return $hit.FullName }
  }
  throw "ffmpeg not found. Install Gyan.FFmpeg or pass -Ffmpeg path."
}

$ffmpegPath = Find-Ffmpeg -Hint $Ffmpeg
Write-Host "Using ffmpeg: $ffmpegPath"

# Approved song bank: Easy / Medium / Hard. Love Song Remix excluded.
# Each entry maps to existing C1/C2 candidate filenames (sources are never modified).
$songs = @(
  @{ id="fool_of_tears"; title="A Fool of Tears"; difficulty="HARD"; aliases=@("a fool of tears","fool of tears","눈물뿐인 바보","nunmulppunin babo"); prefix="01_BIGBANG_Ub208_Ubb3c_Ubfd0_Uc778_Ubc14_Ubcf4_A_FO" },
  @{ id="dirty_cash"; title="Dirty Cash"; difficulty="MEDIUM"; aliases=@("dirty cash"); prefix="02_BIGBANG_DIRTY_CASH_M_V" },
  @{ id="lies"; title="Lies"; difficulty="EASY"; aliases=@("lies","거짓말","geojitmal"); prefix="03_BIGBANG_LIES_Uac70_Uc9d3_Ub9d0_M_V" },
  @{ id="bang_bang_bang"; title="Bang Bang Bang"; difficulty="EASY"; aliases=@("bang bang bang","bangbangbang","뱅뱅뱅"); prefix="04_BIGBANG_BANGBANGBANG_mp3_pm" },
  @{ id="blue_acapella"; title="Blue (Acapella)"; difficulty="MEDIUM"; aliases=@("blue","blue acapella","blue acappella","블루"); prefix="05_BIGBANG_BLUE_Official_Acapella_mp3_pm" },
  @{ id="crazy_dog"; title="Crazy Dog"; difficulty="HARD"; aliases=@("crazy dog"); prefix="06_BIGBANG_Crazy_Dog_mp3_pm" },
  @{ id="haru_haru_acoustic"; title="Haru Haru (Acoustic)"; difficulty="MEDIUM"; aliases=@("haru haru","haruharu","하루하루","haru haru acoustic"); prefix="07_BIGBANG_Haru_Haru_Acoustic_Version_mp3_pm" },
  @{ id="lets_not_fall_in_love"; title="Let's Not Fall in Love"; difficulty="EASY"; aliases=@("lets not fall in love","let's not fall in love","우리 사랑하지 말아요"); prefix="08_BIGBANG_LETS_NOT_FALL_IN_LOVE_mp3_pm" },
  @{ id="lalala"; title="La-La-La"; difficulty="MEDIUM"; aliases=@("la la la","lalala","라라라","la-la-la"); prefix="09_BIGBANG_LaLaLa_mp3_pm" },
  @{ id="monster_acapella"; title="Monster (Acapella)"; difficulty="HARD"; aliases=@("monster","monster acapella","monster acappella"); prefix="10_BIGBANG_Monster_Acappella_mp3_pm" },
  @{ id="stupid_liar_acapella"; title="Stupid Liar (Acapella)"; difficulty="HARD"; aliases=@("stupid liar","stupid liar acapella"); prefix="11_BIGBANG_Stupid_Liar_Official_Acapella_mp3_pm" },
  @{ id="we_belong_together_acapella"; title="We Belong Together (Acapella)"; difficulty="HARD"; aliases=@("we belong together","we belong together acapella"); prefix="12_BIGBANG_We_belong_together_Official_Acapella_mp3" },
  @{ id="oh_my_friend"; title="Oh My Friend"; difficulty="MEDIUM"; aliases=@("oh my friend"); prefix="13_Big_Bang_Oh_My_Friend_MV" },
  @{ id="loser_japanese"; title="Loser (Japanese Ver.)"; difficulty="EASY"; aliases=@("loser","loser japanese","루저"); prefix="14_Big_Bang_Loser_Japanese_Ver_mp3_pm" },
  @{ id="tell_me_goodbye"; title="Tell Me Goodbye"; difficulty="MEDIUM"; aliases=@("tell me goodbye","tell me goobye"); prefix="15_Big_Bang_Tell_Me_Goobye_mp3_pm" },
  @{ id="fantastic_baby"; title="Fantastic Baby"; difficulty="EASY"; aliases=@("fantastic baby","fantasticbaby"); prefix="17_FANTASTIC_BABY_U8f7b_U97f3_U4e50_U7f51" }
)

$out5 = Join-Path $WebsiteRoot "audio\5s"
$out3 = Join-Path $WebsiteRoot "audio\3s"
New-Item -ItemType Directory -Path $out5 -Force | Out-Null
New-Item -ItemType Directory -Path $out3 -Force | Out-Null

$manifest = @()
$missing = @()

foreach ($song in $songs) {
  foreach ($section in @("C1","C2")) {
    $srcName = "$($song.prefix)_$section.mp3"
    $srcPath = Join-Path $CandidateDir $srcName
    if (-not (Test-Path $srcPath)) {
      $missing += $srcName
      Write-Warning "Missing candidate: $srcName"
      continue
    }

    $base = "$($song.difficulty.ToLower())_$($song.id)_$($section.ToLower())"
    $dst5 = Join-Path $out5 "$base.mp3"
    $dst3 = Join-Path $out3 "$base.mp3"

    # Copy 5s approved segment (source untouched)
    Copy-Item -LiteralPath $srcPath -Destination $dst5 -Force

    # Create approved 3s clip from the approved 5s C1/C2 segment only (never from full song)
    & $ffmpegPath -y -hide_banner -loglevel error -i $dst5 -t 3 -c:a libmp3lame -q:a 2 $dst3
    if ($LASTEXITCODE -ne 0) { throw "ffmpeg failed for $base" }

    $manifest += [ordered]@{
      id = "$($song.id)_$($section.ToLower())"
      songId = $song.id
      title = $song.title
      aliases = $song.aliases
      difficulty = $song.difficulty
      section = $section
      sourceCandidate = $srcName
      file5 = "audio/5s/$base.mp3"
      file3 = "audio/3s/$base.mp3"
      playSeconds = if ($song.difficulty -eq "HARD") { 3 } else { 5 }
    }
  }
}

$manifestPath = Join-Path $WebsiteRoot "audio\manifest.json"
$manifest | ConvertTo-Json -Depth 6 | Set-Content -Path $manifestPath -Encoding UTF8

$catalogSrc = Join-Path $CandidateDir "试听目录.txt"
$catalogDst = Join-Path $WebsiteRoot "audio\APPROVED_CLIP_CATALOG.txt"
if (Test-Path $catalogSrc) {
  Copy-Item -LiteralPath $catalogSrc -Destination $catalogDst -Force
}

Write-Host ""
Write-Host "Done. Manifest entries: $($manifest.Count)"
Write-Host "5s dir: $out5"
Write-Host "3s dir: $out3"
Write-Host "Manifest: $manifestPath"
if ($missing.Count -gt 0) {
  Write-Host "MISSING ($($missing.Count)): $($missing -join ', ')"
  exit 1
}
Write-Host "All approved C1/C2 segments processed. Source candidate folder was not modified."
