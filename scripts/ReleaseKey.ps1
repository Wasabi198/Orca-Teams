param([Parameter(Mandatory)][string]$Message,[string]$Signature,[switch]$Sign)
$ErrorActionPreference='Stop'
if ($Message -cnotmatch '^teams-v1 [0-9.]+ [0-9.]+ [0-9a-f]{40} [0-9a-f]{64}$') {exit 2}
$public='<RSAKeyValue><Modulus>2IBCYo7GD16UcTLjx4HZt0bXM6Sl1DcVZMC5ggbSMM7/8l4VjGQ81IV6fw1UFN1UHkQ95sAn7/KzPLGYNjha9UstOviG9hYznhCqIS87NU0Da5QZ9FCSQCwGI2iaGWkH1ukBoTF8EcbJzvSNoqm1L+n02jlYGA+h9Vy7ocGr0mR9aAaonCKw5WDVh7ekjduj27hureWW1JFGLdeDE0n0ho+zECfPUy4ykrBGWOXKT7kHr113JwIqBdTsqSA4Bi4yeRp5UqagJP+nKPZuADEFQ2Th6Ryo6fE9/4vBTi3GAx8Mfi6L7iilx5wfd1nHBfrGtSN2tF9o1L89z1NiDU0YXMsscBjy+jujlE0Q147Ep0U6gbJbyycYlhC5SpDXvLUidym8aiQP1H/KJQjKy21KLXX6QL8WbVnugqXe/kYBu8aCkj0o645uCV2XTP2+WjDFob3sxWF2dFo0fx3dEPz82kbnkurLVdOMV8QTVKhN665gNGSx3aK7qZnA77uxggQ9</Modulus><Exponent>AQAB</Exponent></RSAKeyValue>'
$key=[Security.Cryptography.RSACryptoServiceProvider]::new()
$key.PersistKeyInCsp=$false
try {
    $bytes=[Text.Encoding]::ASCII.GetBytes($Message)
    if ($Sign) {
        Add-Type -AssemblyName System.Security
        $file=Join-Path (Split-Path $PSScriptRoot) '.local\release-signing.dpapi'
        $key.ImportCspBlob([Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($file),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser))
        if ($key.ToXmlString($false) -cne $public) {exit 3}
        [Convert]::ToBase64String($key.SignData($bytes,'SHA256'))
    } else {
        $key.FromXmlString($public)
        if (-not $key.VerifyData($bytes,'SHA256',[Convert]::FromBase64String($Signature))) {exit 4}
    }
} finally { $key.Dispose() }
