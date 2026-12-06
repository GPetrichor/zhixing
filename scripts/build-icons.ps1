Add-Type -AssemblyName System.Drawing
$iconsRoot = Join-Path $PSScriptRoot '../public/icons'
foreach ($variant in @(@{size=180;name='touch'},@{size=192;name='icon-192'},@{size=512;name='icon-512'})) {
    $bitmap = [System.Drawing.Bitmap]::new($variant.size,$variant.size)
    $g = [System.Drawing.Graphics]::FromImage($bitmap)
    $g.SmoothingMode = 'AntiAlias'
    $g.ScaleTransform($variant.size / 192.0, $variant.size / 192.0)
    $rect = [System.Drawing.RectangleF]::new(0,0,192,192)
    $brush = [System.Drawing.Drawing2D.LinearGradientBrush]::new($rect,[System.Drawing.ColorTranslator]::FromHtml('#EFF4FF'),[System.Drawing.ColorTranslator]::FromHtml('#C3EAE9'),48.0)
    $g.FillRectangle($brush,$rect)
    $cloth = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml('#DAD8F4'))
    $g.FillEllipse($cloth,-24,125,251,105)
    $paper = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml('#EFFAFA'))
    $g.FillEllipse($paper,41,41,110,110)
    $pen = [System.Drawing.Pen]::new([System.Drawing.ColorTranslator]::FromHtml('#328984'),5)
    $pen.LineJoin = 'Round'
    $pen.StartCap = 'Round'
    $pen.EndCap = 'Round'
    $path = [System.Drawing.Drawing2D.GraphicsPath]::new()
    $path.AddBezier(60,73,74,71,87,77,96,88)
    $path.AddBezier(96,88,105,77,119,71,132,73)
    $path.AddLine(132,73,132,113)
    $path.AddBezier(132,113,119,111,106,118,96,128)
    $path.AddBezier(96,128,86,118,73,111,60,113)
    $path.CloseFigure()
    $g.DrawPath($pen,$path)
    $g.DrawLine($pen,96,88,96,128)
    $g.DrawBezier($pen,72,88,78,88,81,91,86,94)
    $g.DrawBezier($pen,106,94,111,91,115,88,120,88)
    $bitmap.Save((Join-Path $iconsRoot ($variant.name+'.png')),[System.Drawing.Imaging.ImageFormat]::Png)
    foreach ($resource in @($path,$pen,$paper,$cloth,$brush,$g,$bitmap)) {$resource.Dispose()}
}
