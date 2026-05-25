#!/bin/bash
set -e

echo "=================================================="
echo "Initializing NEBULA Downloader Workspace Setup..."
echo "=================================================="

# 1. Directory Structure
echo "[1/5] Creating folders..."
mkdir -p bin tmp backend frontend

# 2. FFmpeg & FFprobe Setup
echo "[2/5] Setting up local FFmpeg binaries..."
if [ -f "./bin/ffmpeg" ] && [ -f "./bin/ffprobe" ]; then
    echo "FFmpeg binaries already exist in bin/, skipping download."
else
    bash setup_ffmpeg.sh
fi

# 3. Python Virtual Environment
echo "[3/5] Setting up Python virtual environment..."
if [ ! -d "venv" ]; then
    python3 -m venv venv
    echo "Virtual environment created."
else
    echo "Virtual environment already exists."
fi

# 4. Dependency Installation
echo "[4/5] Installing package dependencies..."
./venv/bin/pip install --upgrade pip
./venv/bin/pip install -r requirements.txt

# 5. Database Migrations
echo "[5/5] Running Django database migrations..."
./venv/bin/python backend/manage.py migrate

echo "=================================================="
echo "NEBULA Downloader configuration complete!"
echo "You can start the server by executing: ./run.sh"
echo "=================================================="
