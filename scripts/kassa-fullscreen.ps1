<#
Kassa kompyuterida bir marta, administrator sifatida ishga tushiriladi.
Chrome va Edge'ga Optika saytini bosishsiz to'liq ekranda ochishga ruxsat beradi
(AutomaticFullscreenAllowedForUrls: Chrome 124+, Edge 132+). Faqat POS rejim tanlangan bo'lsa ishlaydi,
ERP rejimda sayt odatdagidek ochiladi. Bekor qilish: -Remove
#>
param(
  [string[]]$Sites = @('https://optika-erp.vercel.app', 'https://optika-front-iota.vercel.app'),
  [switch]$Remove,
  [string]$Root = 'HKLM:\SOFTWARE\Policies'
)
$ErrorActionPreference = 'Stop'

$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if ($Root -like 'HKLM:*' -and -not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Write-Host "PowerShell'ni administrator sifatida oching va qayta urinib ko'ring." -ForegroundColor Red
  exit 1
}

foreach ($browser in 'Google\Chrome', 'Microsoft\Edge') {
  $key = "$Root\$browser\AutomaticFullscreenAllowedForUrls"
  if (-not (Test-Path $key)) {
    if ($Remove) { continue }
    New-Item -Path $key -Force | Out-Null
  }
  # boshqa saytlar uchun yozilgan ruxsatlarga tegilmaydi
  foreach ($site in $Sites) {
    $item = Get-Item $key
    $names = @($item.GetValueNames() | Where-Object { $item.GetValue($_) -eq $site })
    if ($Remove) {
      foreach ($n in $names) { Remove-ItemProperty -Path $key -Name $n }
    } elseif ($names.Count -eq 0) {
      $n = 1
      while ($item.GetValueNames() -contains "$n") { $n++ }
      New-ItemProperty -Path $key -Name "$n" -Value $site -PropertyType String | Out-Null
    }
  }
}

if ($Remove) { Write-Host "Ruxsat olib tashlandi: $($Sites -join ', ')" }
else { Write-Host "Tayyor: $($Sites -join ', '). Brauzerni yopib qayta oching." -ForegroundColor Green }
