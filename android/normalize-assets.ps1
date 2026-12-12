param([Parameter(Mandatory=$true)][string]$Apk)

# aapt2 on Windows writes -A assets with backslashes (assets/www\index.html);
# WebView's file:///android_asset/ only accepts forward slashes. Rename in place.
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::Open($Apk, 'Update')
try {
    $targets = @($zip.Entries | Where-Object { $_.FullName.Contains('\') })
    foreach ($e in $targets) {
        $newName = $e.FullName.Replace('\', '/')
        if ($zip.GetEntry($newName)) { throw "duplicate entry: $newName" }
        $ms = New-Object System.IO.MemoryStream
        $s = $e.Open()
        $s.CopyTo($ms)
        $s.Dispose()
        $ms.Position = 0
        $ne = $zip.CreateEntry($newName, [System.IO.Compression.CompressionLevel]::Optimal)
        $ns = $ne.Open()
        $ms.CopyTo($ns)
        $ns.Dispose()
        $ms.Dispose()
        $e.Delete()
    }
    "normalized assets entries: {0}" -f $targets.Count
} finally {
    $zip.Dispose()
}
