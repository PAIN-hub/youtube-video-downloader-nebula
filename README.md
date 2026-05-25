# 🌌 NEBULA — High-Performance YouTube Downloader

NEBULA is a premium, high-performance, single-page YouTube Downloader web application featuring a sleek, futuristic visual environment and a robust Python Django + `yt-dlp` + FFmpeg backend.

---

## Key Features

1. **Space-Grade UI/UX**: An interactive, responsive, dark-mode terminal layout featuring glassmorphic consoles, glowing accents, and dynamic entry/exit motion states.
2. **Interactive Node Network Canvas**: A custom interactive background written in vanilla HTML5 `<canvas>` that tracks and swarms towards user cursor interactions.
3. **Hyper-Extraction API**: High-speed metadata parsing returning titles, durations, thumbnails, custom video formats (144p to 1080p), and high-fidelity MP3 bitrates.
4. **Real-time Transfer Meters**: Live polling interfaces reporting progress percentages, network download speed (MB/s), and time indicators (ETA).
5. **Local Static FFmpeg Engine**: Integrated John Vansickle AMD64 static binaries, providing high-quality MP3 encoding and video-audio stream merging without requiring global system package installs.
6. **Automatic Garbage Collection**: A customized Django response stream (`CleanupFileResponse`) that purges temporary folders and status JSONs the instant the user's download connection closes.
7. **Stackable Toast popovers**: Transient, non-blocking stackable notification system utilising modern HTML5 `popover="manual"` standards.
8. **Recent Downloads Cache**: Persistent download history cached inside `localStorage`, allowing instant re-downloading and copy-share options.
9. **Hyper Hotkeys**: Advanced keyboard shortcuts (`Ctrl+V` clipboard injection, `Esc` clear, `⌘K` command dialogs) for rapid mouse-free operations.

---

## Project Structure

```
yt-download/
├── bin/                       # Local static FFmpeg binaries
│   ├── ffmpeg
│   └── ffprobe
├── backend/                   # Python Django Backend Server
│   ├── manage.py              # Django CLI utility
│   ├── ytdl_server/           # Settings & Global routers
│   └── api/                   # Downloader API App (views, utils, thread pool)
├── frontend/                  # HTML/CSS/JS Assets (Natively served by Django)
│   ├── index.html             # Client SPA Layout
│   ├── index.css              # Custom responsive glassmorphism styles
│   ├── app.js                 # Polling, history, toasts & hotkeys client engine
│   └── particles.js           # Interactive background node network
├── requirements.txt           # Python dependencies
├── setup_ffmpeg.sh            # Setup helper to download and configure static FFmpeg
├── setup.sh                   # One-click workspace initialization
├── run.sh                     # Server startup controller
└── README.md                  # Main Documentation
```

---

## Installation & Setup

### Prerequisites
* A Linux (x86_64) environment (matches John Vansickle AMD64 binaries).
* Python 3.8+ and `pip` installed.

### One-Click Setup
We provide a unified script that fully configures your folder structures, downloads and extracts FFmpeg static binaries with auto-resume options, configures your Python virtual environment, installs dependencies, and runs database migrations:

```bash
chmod +x setup.sh setup_ffmpeg.sh run.sh
bash setup.sh
```

---

## Running the Application

To clean temporary buffers and launch the Django dev server on port `8000`:

```bash
bash run.sh
```

Once running, navigate your browser to:
**[http://127.0.0.1:8000/](http://127.0.0.1:8000/)**

---

## Core API Documentation

All routes are hosted under the `/api/` context:

### 1. Fetch Metadata
* **Endpoint**: `POST /api/fetch/`
* **Content-Type**: `application/json`
* **Body**:
  ```json
  {
    "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
  }
  ```
* **Response (Success)**:
  ```json
  {
    "status": "success",
    "title": "Rick Astley - Never Gonna Give You Up (Official Music Video)",
    "thumbnail": "https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg",
    "duration": "03:32",
    "uploader": "Rick Astley",
    "video_formats": [
      { "height": 1080, "label": "1080p", "ext": "mp4" },
      { "height": 720, "label": "720p", "ext": "mp4" }
    ],
    "audio_bitrates": [
      { "bitrate": "320k", "label": "320 kbps (High Quality)" }
    ],
    "original_url": "..."
  }
  ```

### 2. Initiate Background Download
* **Endpoint**: `POST /api/download/`
* **Content-Type**: `application/json`
* **Body**:
  ```json
  {
    "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "type": "video",
    "quality": "1080p"
  }
  ```
* **Response (Success)**:
  ```json
  {
    "status": "success",
    "task_id": "9a38f8bc94...",
    "message": "Download started successfully."
  }
  ```

### 3. Check Download Progress
* **Endpoint**: `GET /api/status/<task_id>/`
* **Response (Downloading)**:
  ```json
  {
    "status": "downloading",
    "progress": 45,
    "speed": "8.4 MB/s",
    "eta": "12s",
    "title": "Downloading Rick Astley - Never Gonna..."
  }
  ```
* **Response (Processing)**:
  ```json
  {
    "status": "processing",
    "progress": 95,
    "speed": "Finalizing...",
    "eta": "A few seconds...",
    "title": "Processing and formatting file..."
  }
  ```

### 4. Stream Processed File
* **Endpoint**: `GET /api/retrieve/<task_id>/`
* **Action**: Returns the file payload (`Content-Disposition: attachment`). Instantly clears the temporary directories and progress JSON files from the server upon transfer completion.

---

## Hyper Hotkeys

Pressing **`⌘K`** or **`Ctrl+K`** displays the integrated keyboard dialog:

* **`Ctrl + V`** (outside input): Automatically reads the clipboard, sets focus to the input dock, and triggers extraction if a valid YouTube link is detected.
* **`Esc`**: Clears the input, hides active previews/progress bars, or exits dialog modals.
* **`Enter`**: Submits active queries or triggers download commands.

## Author
*Name:* Pain
*contact email:* beelyboss100@gmail.com

## Credit. 

# please if you use my tool please give me a star ⭐