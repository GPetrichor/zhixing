param([string]$SourcePath = (Join-Path $PSScriptRoot '../design-references/app-icon.png'))

Add-Type -AssemblyName System.Drawing

$outputPath = Join-Path $PSScriptRoot '../public/icons'
$artwork = [System.Drawing.Image]::FromFile((Resolve-Path -LiteralPath $SourcePath).Path)

try {
    # Remove the plain margin outside the supplied illustration.
    $crop = [System.Drawing.Rectangle]::new(111, 116, 1032, 1032)
    if ($crop.Right -gt $artwork.Width -or $crop.Bottom -gt $artwork.Height) {
        throw 'The source image does not contain the expected icon crop.'
    }

    $variants = @(
        @{size=180; name='zhixing-touch'},
        @{size=192; name='zhixing-192'},
        @{size=512; name='zhixing-512'}
    )
    foreach ($variant in $variants) {
        $size = $variant.size
        $bitmap = [System.Drawing.Bitmap]::new($size, $size, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
        $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
        try {
            $graphics.Clear([System.Drawing.Color]::White)
            $graphics.InterpolationMode = 'HighQualityBicubic'
            $graphics.PixelOffsetMode = 'HighQuality'
            $destination = [System.Drawing.Rectangle]::new(0, 0, $size, $size)
            $graphics.DrawImage($artwork, $destination, $crop, [System.Drawing.GraphicsUnit]::Pixel)
            $bitmap.Save((Join-Path $outputPath ($variant.name + '.png')), [System.Drawing.Imaging.ImageFormat]::Png)
        }
        finally {
            $graphics.Dispose()
            $bitmap.Dispose()
        }
    }
}
finally {
    $artwork.Dispose()
}
