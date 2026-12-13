@echo off
rem Import national holidays from the Cabinet Office CSV into the DB (ADR-025).
rem Started monthly by Windows Task Scheduler. Output is appended to logs\import-holidays.log.
rem Returns the exit code of npm as is (0 = success, 1 = failure).
rem Redirects are written at the start of a line: "code 0>> file" would redirect handle 0.
setlocal
cd /d "%~dp0.." || exit /b 1
if not exist logs mkdir logs
>> logs\import-holidays.log echo [%date% %time%] start
call npm run import-holidays >> logs\import-holidays.log 2>&1
set "RC=%ERRORLEVEL%"
>> logs\import-holidays.log echo [%date% %time%] end, exit code %RC%
exit /b %RC%
