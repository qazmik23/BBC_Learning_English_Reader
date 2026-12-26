@echo off
cd /d "%~dp0"
start "BBC Reader Backend" cmd /k "uv run uvicorn backend.main:app --reload"
start "BBC Reader Frontend" cmd /k "cd frontend && npm run dev"
