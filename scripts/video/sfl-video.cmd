@echo off
rem Videos for the site (S15.20): drop one or many files on this one.
rem Each gets a compressed name.mp4 and its picture name.jpg in the folder "sfl" beside it.
rem The file of the phone is not changed. How to use it: docs/runbooks/video.md
setlocal EnableExtensions DisableDelayedExpansion
title Videos for SFL

where ffmpeg >nul 2>nul
if errorlevel 1 goto noffmpeg
if "%~1"=="" goto nofiles

set "made=0"
set "failed=0"
set "probe=%TEMP%\sfl-video-%RANDOM%.txt"
rem The long side up to 1280, never larger than it was, both sides even
set "size=scale='if(gte(iw,ih),trunc(min(1280,iw)/2)*2,-2)':'if(gte(iw,ih),-2,trunc(min(1280,ih)/2)*2)'"
rem HDR of a phone looks grey on an ordinary screen: bring it to ordinary colours
set "sdr=zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=mobius:desat=0,zscale=t=bt709:m=bt709:r=tv"

:next
if "%~1"=="" goto done
set "in=%~1"
set "dir=%~dp1sfl"
set "name=%~n1"
set "ext=%~x1"
shift
echo.
echo === %name%%ext%
if /i "%ext%"==".heic" goto photo
if /i "%ext%"==".heif" goto photo
set "out=%dir%\%name%"
if exist "%out%.mp4" goto there
if not exist "%dir%\" mkdir "%dir%"

set "transfer="
ffprobe -v error -select_streams v:0 -show_entries stream=color_transfer -of default=nw=1:nk=1 "%in%" >"%probe%" 2>nul
set /p transfer=<"%probe%"
set "look=%size%,format=yuv420p"
if "%transfer%"=="arib-std-b67" set "look=%size%,%sdr%,format=yuv420p"
if "%transfer%"=="smpte2084" set "look=%size%,%sdr%,format=yuv420p"

rem -map_metadata -1: no place, no date, no model of the phone
ffmpeg -hide_banner -loglevel error -stats -y -i "%in%" -map 0:v:0 -map 0:a:0? -map_metadata -1 -map_chapters -1 -vf "%look%" -fpsmax 30 -c:v libx264 -profile:v high -preset medium -crf 23 -maxrate 2500k -bufsize 5000k -c:a aac -b:a 128k -ac 2 -movflags +faststart "%out%.part.mp4"
if errorlevel 1 goto broken
move /y "%out%.part.mp4" "%out%.mp4" >nul
ffmpeg -hide_banner -loglevel error -y -ss 1 -i "%out%.mp4" -frames:v 1 -q:v 3 -update 1 "%out%.jpg"
rem Shorter than a second: the first picture
if not exist "%out%.jpg" ffmpeg -hide_banner -loglevel error -y -i "%out%.mp4" -frames:v 1 -q:v 3 -update 1 "%out%.jpg"
set /a made+=1
for %%F in ("%out%.mp4") do set "bytes=%%~zF"
set /a mb=bytes/1048576
echo Done: %mb% MB
if %mb% GEQ 250 echo TOO BIG: the site takes up to 250 MB. Cut the video and try again.
goto next

:there
echo Skipped: "%out%.mp4" is there already. Delete it to make it again.
goto next

:photo
echo Skipped: this is a photo in HEIC. Save it as JPEG, see docs/runbooks/video.md
goto next

:broken
if exist "%out%.part.mp4" del "%out%.part.mp4"
set /a failed+=1
echo NOT DONE: ffmpeg could not read this file, the reason is above.
goto next

:noffmpeg
echo ffmpeg is not installed. Open "Command Prompt" and run:
echo     winget install Gyan.FFmpeg
echo Then drop the files here again.
goto end

:nofiles
echo Drop one or many videos on this file.
goto end

:done
if exist "%probe%" del "%probe%"
echo.
echo Ready: %made%, not done: %failed%. The new files are in the folder "sfl" beside the videos.
echo Drop the .mp4 and the .jpg together on "Photo and video" of the site.

:end
echo.
pause
