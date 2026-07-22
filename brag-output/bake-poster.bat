@echo off
set PATH=c:\Users\kkfah\Documents\codes\stellarbuildstation\stellar-intent-solver\brag-output\tools\node_modules\ffmpeg-static;c:\Users\kkfah\Documents\codes\stellarbuildstation\stellar-intent-solver\brag-output\tools\node_modules\ffprobe-static\bin\win32\x64;%PATH%
cd /d c:\Users\kkfah\Documents\codes\stellarbuildstation\stellar-intent-solver\brag-output
ffmpeg -y -ss 2.1 -i brag.mp4 -frames:v 1 -q:v 2 brag.jpg
if errorlevel 1 exit /b 1
ffmpeg -y -i brag.mp4 -i brag.jpg -filter_complex "[0:v][1:v]overlay=0:0:enable='eq(n,0)'[v]" -map "[v]" -map 0:a? -c:v libx264 -crf 18 -preset slow -pix_fmt yuv420p -c:a copy -movflags +faststart brag.poster.mp4
if errorlevel 1 exit /b 1
move /Y brag.poster.mp4 brag.mp4
dir brag.mp4 brag.jpg
