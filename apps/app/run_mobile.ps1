param(
  [string]$Device = '',
  [string]$HostIp = '',
  [switch]$All,
  [switch]$Release,
  [switch]$Local,
  [switch]$BuildApk
)

$ErrorActionPreference = 'Stop'
$appDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoRoot = Resolve-Path (Join-Path $appDir '..\..')
$stagingEnvFile = Join-Path $appDir '.env.staging'
$rootEnvFile = Join-Path $repoRoot '.env'

function Read-EnvValue([string]$filePath, [string]$key) {
  if (-not (Test-Path $filePath)) { return '' }
  $line = Get-Content $filePath | Where-Object { $_ -match "^$key=" } | Select-Object -First 1
  if (-not $line) { return '' }
  return ($line -replace "^$key=", '').Trim().Trim('"').Trim("'")
}

function Get-LocalLanIp {
  $ips = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object {
      $_.IPAddress -notlike '127.*' -and
      $_.IPAddress -notlike '169.254.*' -and
      $_.InterfaceAlias -notmatch 'vEthernet|WSL|Loopback|Docker|VirtualBox|VMware'
    }
  $wifi = $ips | Where-Object { $_.InterfaceAlias -match 'Wi-Fi|WLAN|Wireless' } | Select-Object -First 1
  if ($wifi) { return $wifi.IPAddress }
  $hotspot = $ips | Where-Object { $_.IPAddress -like '192.168.137.*' } | Select-Object -First 1
  if ($hotspot) { return $hotspot.IPAddress }
  $first = $ips | Select-Object -First 1
  if ($first) { return $first.IPAddress }
  return '127.0.0.1'
}

if (-not (Test-Path $stagingEnvFile)) {
  $supabaseUrl = Read-EnvValue $rootEnvFile 'NEXT_PUBLIC_SUPABASE_URL'
  if (-not $supabaseUrl) { $supabaseUrl = 'https://jlmbsosbmhyafjlqvbgl.supabase.co' }
  $anonKey = Read-EnvValue $rootEnvFile 'SUPABASE_ANON_KEY'
  if (-not $anonKey) { $anonKey = Read-EnvValue $rootEnvFile 'NEXT_PUBLIC_SUPABASE_ANON_KEY' }
  if (-not $anonKey) {
    throw "Missing SUPABASE_ANON_KEY. Add NEXT_PUBLIC_SUPABASE_ANON_KEY to $rootEnvFile or create $stagingEnvFile."
  }
  $razorpayKeyId = Read-EnvValue $rootEnvFile 'RAZORPAY_KEY_ID'
  $lines = @(
    'APP_ENV=staging',
    'API_BASE_URL=http://cc-staging-alb-629838080.ap-south-1.elb.amazonaws.com',
    "SUPABASE_URL=$supabaseUrl",
    "SUPABASE_ANON_KEY=$anonKey"
  )
  if ($razorpayKeyId) {
    $lines += "RAZORPAY_KEY_ID=$razorpayKeyId"
  }
  [System.IO.File]::WriteAllLines($stagingEnvFile, $lines, [System.Text.UTF8Encoding]::new($false))
}

$phones = @()
if (-not $BuildApk) {
  $rawAdb = & adb devices -l 2>&1
  foreach ($line in $rawAdb) {
    if ($line -match '^(\S+)\s+device\b(.*)$') {
      $id = $Matches[1]
      $meta = $Matches[2]
      $model = if ($meta -match 'model:(\S+)') { $Matches[1] } else { $id }
      $phones += [PSCustomObject]@{ Id = $id; Model = $model }
    }
  }

  if ($phones.Count -eq 0) {
    throw 'No authorized Android mobile device detected via adb. Enable USB debugging or Wireless debugging and run adb devices.'
  }
}

if ($Local) {
  $supabaseUrl = Read-EnvValue $stagingEnvFile 'SUPABASE_URL'
  if (-not $supabaseUrl) { $supabaseUrl = 'https://jlmbsosbmhyafjlqvbgl.supabase.co' }
  $anonKey = Read-EnvValue $stagingEnvFile 'SUPABASE_ANON_KEY'
  $razorpayKeyId = Read-EnvValue $stagingEnvFile 'RAZORPAY_KEY_ID'
  if (-not $razorpayKeyId) { $razorpayKeyId = Read-EnvValue $rootEnvFile 'RAZORPAY_KEY_ID' }
  $resolvedHost = if ($HostIp) { $HostIp.Trim() } else { Get-LocalLanIp }
  Write-Host "Using local Docker backend at http://${resolvedHost}:3000 (Realtime: http://${resolvedHost}:3001)"
  $flutterArgs = @(
    '--dart-define=APP_ENV=local',
    "--dart-define=API_HOST=$resolvedHost",
    "--dart-define=API_BASE_URL=http://${resolvedHost}:3000/api/v1",
    "--dart-define=REALTIME_URL=http://${resolvedHost}:3001",
    "--dart-define=SUPABASE_URL=$supabaseUrl",
    "--dart-define=SUPABASE_ANON_KEY=$anonKey",
    "--dart-define=RAZORPAY_KEY_ID=$razorpayKeyId",
    '--dart-define=YOUTUBE_OAUTH_LOOPBACK_PORT=43821'
  )
} else {
  $flutterArgs = @('--dart-define-from-file=.env.staging', '--dart-define=YOUTUBE_OAUTH_LOOPBACK_PORT=43821')
}
if ($Release) {
  $flutterArgs += '--release'
}

Push-Location $appDir
try {
  if ($BuildApk) {
    $buildArgs = @($flutterArgs | Where-Object { $_ -ne '--release' })
    Write-Host 'Building ARM64 release APK with staging configuration (.env.staging)...'
    & flutter build apk --release --target-platform android-arm64 --split-per-abi @buildArgs
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Get-ChildItem (Join-Path $appDir 'build\app\outputs\flutter-apk\*arm64*release.apk') |
      Select-Object FullName, @{Name='SizeMB';Expression={[math]::Round($_.Length / 1MB, 2)}}, LastWriteTime |
      Format-Table -AutoSize
    exit 0
  }

  if ($All) {
    $buildMode = if ($Release) { 'release' } else { 'debug' }
    Write-Host "Building $buildMode APK and installing on all $($phones.Count) connected mobile(s)..."
    $buildArgs = @($flutterArgs | Where-Object { $_ -ne '--release' })
    & flutter build apk "--$buildMode" @buildArgs
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    $apkPath = Join-Path $appDir "build\app\outputs\flutter-apk\app-$buildMode.apk"
    foreach ($p in $phones) {
      Write-Host "Installing on $($p.Model) ($($p.Id))..."
      & adb -s $p.Id install -r $apkPath
      & adb -s $p.Id shell monkey -p com.creatorconnect.creatorconnect -c android.intent.category.LAUNCHER 1 | Out-Null
    }
    exit 0
  }

  $target = $null
  if ($Device) {
    $target = $phones | Where-Object { $_.Id -ieq $Device -or $_.Model -ilike "*$Device*" } | Select-Object -First 1
    if (-not $target) {
      Write-Host 'Connected mobile devices:'
      $phones | Format-Table -AutoSize
      throw "No connected device matched '$Device'."
    }
  } elseif ($phones.Count -eq 1) {
    $target = $phones[0]
  } else {
    Write-Host 'Multiple mobile devices detected:'
    for ($i = 0; $i -lt $phones.Count; $i++) {
      Write-Host "  [$($i + 1)] $($phones[$i].Model) ($($phones[$i].Id))"
    }
    $choice = Read-Host "Pick device number (1-$($phones.Count), default 1)"
    $idx = 0
    if ($choice -and [int]::TryParse($choice, [ref]$idx) -and $idx -ge 1 -and $idx -le $phones.Count) {
      $target = $phones[$idx - 1]
    } else {
      $target = $phones[0]
    }
  }

  Write-Host "Launching on $($target.Model) ($($target.Id))..."
  & flutter run -d $target.Id @flutterArgs
  exit $LASTEXITCODE
} finally {
  Pop-Location
}
