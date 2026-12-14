#!/bin/sh
# Git Bash wrapper: runs the PowerShell test runner.
exec powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$(dirname "$0")/run-tests.ps1"
