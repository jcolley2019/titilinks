# BATTERY.FIX.1 - the full Playwright battery in short sequential parts.
#
# Run it OUTSIDE Claude Code, with Chrome closed, detached so the harness OOM
# watchdog cannot reach it (one line, from PowerShell):
#
#   Start-Process -FilePath 'powershell.exe' -ArgumentList '-NoProfile -ExecutionPolicy Bypass -File scripts\battery.ps1' -WorkingDirectory 'C:\dev\titilinks' -WindowStyle Hidden
#
# Why parts: tests/auth.setup.ts signs in once per `playwright test` run and
# that sign-in lives 60 minutes. On 2026-12-31 the old B half (specs 40 and up)
# ran past the hour and 170 tests failed: specs 112 and up freeze the browser
# clock (112 and 113 directly, 114 to 120 through tests/helpers/look-harness.ts),
# so the app never renews the sign-in and every request answers "JWT expired".
# Each part is its own `playwright test` run, so each signs in fresh, and each
# is cut to finish in about 35 minutes.
#
# Hard stop: in parts D to G nothing renews the sign-in, so minute 60 is a wall.
# Every part's run is given -LimitMinutes (default 54) through Playwright's
# --global-timeout. A part that hits it stops there, and the summary log says
# "DID NOT FINISH" - cut that part in two in $partRanges below.
#
# A spec falls into a part by its leading number, so a new spec needs no edit
# here. The last part is open-ended: when it outgrows 45 minutes the summary
# log says so - cut it in two in $partRanges below.
#
# Each part writes battery-<date>-<project>-<part>.log in the repo root and its
# failure artifacts to tests/results/<project>-<part> (a single outputDir would
# be wiped by the next part). The count lines and each part's minutes are
# printed and also written to battery-<date>-summary.log after every part,
# because a hidden window prints to no one.
#
# Reuses the dev server on 8085 - start it first; this script never starts one.
# Chosen parts only (e.g. to prove one): -Parts desktop-F,desktop-G

param(
  # -Quarters is the old name of this parameter; it still works.
  [Alias('Quarters')]
  [string[]]$Parts,
  # Each part's playwright run is stopped at this many minutes (--global-timeout).
  [ValidateRange(1, 59)]
  [int]$LimitMinutes = 54
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

# Spec numbers From..To, both included. Minutes are desktop / mobile at the
# speed of the 2026-12-31 logs.
$partRanges = @(
  @{ Name = 'A'; From = 0;   To = 39 }              # 14 / 18
  @{ Name = 'B'; From = 40;  To = 99 }              # 24 / 25
  @{ Name = 'C'; From = 100; To = 109 }             # 16 / 25
  @{ Name = 'D'; From = 110; To = 113 }             # 13 / 19
  @{ Name = 'E'; From = 114; To = 116 }             # 15 / 24 (mobile estimated)
  @{ Name = 'F'; From = 117; To = 118 }             # 16 / 25 (mobile estimated)
  @{ Name = 'G'; From = 119; To = [int]::MaxValue } # 12 / 19 (mobile estimated)
)
$projects = @('desktop', 'mobile')
$allParts = @(foreach ($p in $projects) { foreach ($r in $partRanges) { "$p-$($r.Name)" } })
# `powershell -File ... -Parts a,b` hands the list over as ONE string; split it.
$Parts = @($Parts | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim() } | Where-Object { $_ })
if (-not $Parts) { $Parts = $allParts }
$unknown = @($Parts | Where-Object { $allParts -notcontains $_ })
if ($unknown) { throw "Unknown part(s): $($unknown -join ', '). Parts are: $($allParts -join ', ')" }

$date = Get-Date -Format 'yyyy-MM-dd'
# Sorted by the leading spec NUMBER, then name - a name sort would put 100-
# between 10- and 11-. A spec with no leading number lands in the last part.
$specNumber = { if ($_.Name -match '^(\d+)-') { [int]$Matches[1] } else { [int]::MaxValue } }
$specs = Get-ChildItem -Path 'tests' -Filter '*.spec.ts' | Sort-Object -Property @{ Expression = $specNumber }, Name
$filesOf = @{}
foreach ($r in $partRanges) {
  $filesOf[$r.Name] = @($specs | Where-Object { $n = & $specNumber; $n -ge $r.From -and $n -le $r.To } | ForEach-Object { "tests/$($_.Name)" })
}

$warnMinutes = 45
$summaryLog = "battery-$date-summary.log"
$summary = @()
foreach ($q in $Parts) {
  $project, $part = $q.Split('-')
  $files = $filesOf[$part]
  if (-not $files) { $summary += "[$q] no spec files"; continue }
  $log = "battery-$date-$project-$part.log"
  Write-Host "[$q] $($files.Count) spec files -> $log"
  # cmd.exe does the redirect: PowerShell 5.1's > would re-encode the log as UTF-16.
  $cmd = "npx playwright test --project=$project --workers=1 --reporter=list --output=tests/results/$q --global-timeout=$($LimitMinutes * 60000) $($files -join ' ') > $log 2>&1"
  $clock = [System.Diagnostics.Stopwatch]::StartNew()
  & cmd.exe /c $cmd
  $minutes = [math]::Round($clock.Elapsed.TotalMinutes, 1)
  $lines = @(Get-Content -Path $log -Encoding UTF8 | ForEach-Object { $_ -replace "$([char]27)\[[0-9;]*m", '' })
  $counts = $lines |
    Where-Object { $_ -match '^\s+\d+ (passed|failed|flaky|skipped|interrupted|did not run)' } |
    ForEach-Object { "[$q] $($_.Trim())" }
  # Playwright says "Timed out waiting <n>s for the test suite to run" when --global-timeout ends the run.
  $hitLimit = [bool]($lines | Where-Object { $_ -match 'Timed out waiting \d+(\.\d+)?s for the (entire )?test (suite|run)' }) -or $clock.Elapsed.TotalMinutes -ge $LimitMinutes
  if (-not $counts) { $counts = @("[$q] no summary line - see $log") }
  $summary += $counts
  $summary += "[$q] ran $minutes min"
  if ($hitLimit) {
    $summary += "[$q] DID NOT FINISH: stopped at the $LimitMinutes-minute limit. Cut this part in two in scripts\battery.ps1."
  } elseif ($minutes -gt $warnMinutes) {
    $summary += "[$q] WARNING: longer than $warnMinutes min - the sign-in lasts 60. Cut this part in two in scripts\battery.ps1."
  }
  $summary | Set-Content -Path $summaryLog -Encoding UTF8
}

Write-Host ''
$summary | ForEach-Object { Write-Host $_ }
$summary | Set-Content -Path $summaryLog -Encoding UTF8
