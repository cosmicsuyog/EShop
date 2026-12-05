param(
  [Parameter(Mandatory = $true, Position = 0)]
  [ValidateSet('validate', 'generate', 'db')]
  [string]$PrismaCommand,

  [Parameter(Position = 1, ValueFromRemainingArguments = $true)]
  [string[]]$PrismaArguments
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'Set-LocalDatabaseEnvironment.ps1')
Push-Location $repoRoot
try {
  $arguments = @($PrismaCommand) + @($PrismaArguments) + @('--schema', 'prisma/schema.prisma')
  & npx prisma @arguments
  if ($LASTEXITCODE -eq 0 -and $PrismaCommand -eq 'db' -and $PrismaArguments -contains 'push') {
    & mongosh 'mongodb://127.0.0.1:27018/eshop_development?replicaSet=eshop-dev' --quiet --file (Join-Path $PSScriptRoot 'Repair-SellerStripeIndex.js')
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    & mongosh 'mongodb://127.0.0.1:27018/eshop_development?replicaSet=eshop-dev' --quiet --file (Join-Path $PSScriptRoot 'Ensure-OrderStripeIndexes.js')
  }
  exit $LASTEXITCODE
} finally {
  Pop-Location
}
