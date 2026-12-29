@echo off
rem Copy the public DB (Turso) and attachments (Vercel Blob) to BACKUP_DIR (ADR-029).
rem Started weekly by Windows Task Scheduler. Output is appended to logs\backup-cloud.log.
rem Returns the exit code of npm as is (0 = success, 1 = failure).
rem Redirects are written at the start of a line: "code 0>> file" would redirect handle 0.
setlocal
cd /d "%~dp0.." || exit /b 1
if not exist logs mkdir logs
>> logs\backup-cloud.log echo [%date% %time%] start
call npm run backup-cloud >> logs\backup-cloud.log 2>&1
set "RC=%ERRORLEVEL%"
>> logs\backup-cloud.log echo [%date% %time%] end, exit code %RC%
exit /b %RC%
