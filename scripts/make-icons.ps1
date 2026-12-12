Add-Type -AssemblyName System.Drawing

function New-LottIcon([int]$size, [string]$path) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAlias
  $g.Clear([System.Drawing.Color]::Transparent)

  $bg = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(224, 83, 61))
  $r = [int]($size * 0.22)
  $d = $r * 2
  $path1 = New-Object System.Drawing.Drawing2D.GraphicsPath
  $path1.AddArc(0, 0, $d, $d, 180, 90)
  $path1.AddArc($size - $d - 1, 0, $d, $d, 270, 90)
  $path1.AddArc($size - $d - 1, $size - $d - 1, $d, $d, 0, 90)
  $path1.AddArc(0, $size - $d - 1, $d, $d, 90, 90)
  $path1.CloseFigure()
  $g.FillPath($bg, $path1)
  $bg.Dispose(); $path1.Dispose()

  $fontPx = [int]($size * 0.58)
  $font = New-Object System.Drawing.Font("Microsoft YaHei", $fontPx, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $fg = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)
  $fmt = New-Object System.Drawing.StringFormat
  $fmt.Alignment = [System.Drawing.StringAlignment]::Center
  $fmt.LineAlignment = [System.Drawing.StringAlignment]::Center
  $rect = New-Object System.Drawing.RectangleF(0, [single]($size * -0.02), [single]$size, [single]$size)
  $g.DrawString([char]0x5F69, $font, $fg, $rect, $fmt)
  $font.Dispose(); $fg.Dispose()

  $g.Dispose()
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

$dir = "C:\Users\hygg1\Documents\Qoder\2026-12-12\bb186829\lottery-insight\assets"
New-LottIcon 512 "$dir\icon-512.png"
New-LottIcon 192 "$dir\icon-192.png"
Get-ChildItem "$dir\icon-*.png" | ForEach-Object { "{0} {1} bytes" -f $_.Name, $_.Length }
