#!/bin/bash

echo "=================================================="
echo "Starting NEBULA Downloader Server Engine..."
echo "=================================================="

# Flush old temporary download directories on boot
echo "Flushing old temporary buffers..."
rm -rf tmp/*

# Check if environment is configured
if [ ! -d "venv" ] || [ ! -f "bin/ffmpeg" ]; then
    echo "Workspace is not fully configured. Running setup first..."
    bash setup.sh
fi

echo "=================================================="
echo "Nebula Web Interface hosted at: http://127.0.0.1:8000/"
echo "Press Ctrl+C to terminate the process."
echo "=================================================="

# Launch Django server
./venv/bin/python backend/manage.py runserver 0.0.0.0:8000
