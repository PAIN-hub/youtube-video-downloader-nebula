#!/bin/bash
set -e

# Setup directory structure
mkdir -p bin tmp backend

echo "=================================================="
echo "Setting up local static FFmpeg & FFprobe..."
echo "=================================================="

URL="https://johnvansickle.com/ffmpeg/releases/ffmpeg-release-amd64-static.tar.xz"
TARGET="tmp/ffmpeg.tar.xz"

# Download with retries and support resuming
echo "Downloading FFmpeg static build..."
curl -L -C - --retry 10 --retry-delay 3 -o "$TARGET" "$URL"

echo "Extracting archive..."
tar -xJf "$TARGET" -C tmp/

echo "Copying binaries to bin/..."
cp tmp/ffmpeg-*-static/ffmpeg bin/
cp tmp/ffmpeg-*-static/ffprobe bin/

echo "Cleaning up temporary files..."
rm -rf tmp/ffmpeg*

echo "Applying executable permissions..."
chmod +x bin/ffmpeg bin/ffprobe

echo "Validating installation..."
./bin/ffmpeg -version | head -n 1
./bin/ffprobe -version | head -n 1

echo "=================================================="
echo "FFmpeg and FFprobe successfully configured!"
echo "=================================================="
