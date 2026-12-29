@echo off
rem Import national holidays from the Cabinet Office CSV into the DB (ADR-025).
rem Started monthly by Windows Task Scheduler. Output is appended to logs\import-holidays.log.
rem The local DB comes first, then the public DB if .env.turso exists (ADR-029).
rem One failing does not stop the other. Exit code: 0 = all succeeded, 1 = any failed.
rem Redirects are written at the start of a line: "code 0>> file" would redirect handle 0.
setlocal
cd /d "%~dp0.." || exit /b 1
if not exist logs mkdir logs
set "RC=0"
>> logs\import-holidays.log echo [%date% %time%] start
call npm run import-holidays >> logs\import-holidays.log 2>&1
if not "%ERRORLEVEL%"=="0" set "RC=1"
if not exist .env.turso goto end
call npm run import-holidays-cloud >> logs\import-holidays.log 2>&1
if not "%ERRORLEVEL%"=="0" set "RC=1"
:end
>> logs\import-holidays.log echo [%date% %time%] end, exit code %RC%
exit /b %RC%
