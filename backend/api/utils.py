import os
import json
import time
import uuid
import threading
from django.conf import settings
import yt_dlp

def get_ffmpeg_path():
    """Returns the absolute path to the local static FFmpeg binary."""
    return str(settings.BASE_DIR.parent / 'bin' / 'ffmpeg')

def format_duration(seconds):
    """Converts seconds into a human-readable HH:MM:SS format."""
    if not seconds:
        return "Unknown"
    seconds = int(seconds)
    hours = seconds // 3600
    minutes = (seconds % 3600) // 60
    seconds = seconds % 60
    if hours > 0:
        return f"{hours:02d}:{minutes:02d}:{seconds:02d}"
    return f"{minutes:02d}:{seconds:02d}"

def format_size(bytes_num):
    """Formats bytes into a readable string (e.g. 15.4 MB)."""
    if not bytes_num:
        return "Unknown"
    for unit in ['B', 'KB', 'MB', 'GB']:
        if bytes_num < 1024.0:
            return f"{bytes_num:.1f} {unit}"
        bytes_num /= 1024.0
    return f"{bytes_num:.1f} TB"

def fetch_video_metadata(url):
    """
    Fetches video metadata (title, thumbnail, duration, resolutions) using yt-dlp.
    Runs in query-only mode without downloading.
    """
    ydl_opts = {
        'skip_download': True,
        'ffmpeg_location': get_ffmpeg_path(),
        'quiet': True,
        'no_warnings': True,
    }
    
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=False)
            
            # Format outputs
            title = info.get('title', 'Unknown Title')
            thumbnail = info.get('thumbnail') or (info.get('thumbnails')[-1]['url'] if info.get('thumbnails') else None)
            duration_raw = info.get('duration')
            duration = format_duration(duration_raw)
            
            # Filter unique video resolutions (144p to 1080p)
            formats = info.get('formats', [])
            resolutions = set()
            video_formats = []
            
            # Standard desired resolutions
            target_heights = {1080, 720, 480, 360, 240, 144}
            
            for f in formats:
                height = f.get('height')
                # Check if it has video and we care about this resolution
                if height in target_heights and height not in resolutions:
                    resolutions.add(height)
                    video_formats.append({
                        'height': height,
                        'label': f"{height}p",
                        'ext': 'mp4'  # We default to mp4 merge container
                    })
            
            # Sort resolutions descending (highest first)
            video_formats.sort(key=lambda x: x['height'], reverse=True)
            
            # Standard audio bitrates
            audio_bitrates = [
                {'bitrate': '320k', 'label': '320 kbps (High Quality)'},
                {'bitrate': '256k', 'label': '256 kbps'},
                {'bitrate': '192k', 'label': '192 kbps (Medium)'},
                {'bitrate': '128k', 'label': '128 kbps (Standard)'}
            ]
            
            return {
                'status': 'success',
                'title': title,
                'thumbnail': thumbnail,
                'duration': duration,
                'duration_seconds': duration_raw,
                'uploader': info.get('uploader', 'Unknown'),
                'video_formats': video_formats,
                'audio_bitrates': audio_bitrates,
                'original_url': url
            }
    except Exception as e:
        return {
            'status': 'error',
            'message': str(e)
        }

class DownloadTask(threading.Thread):
    """
    Background worker thread to handle Downloading, Progress Logging,
    FFmpeg conversions, and file tracking.
    """
    def __init__(self, url, download_type, quality, task_id):
        super().__init__()
        self.url = url
        self.download_type = download_type
        self.quality = quality
        self.task_id = task_id
        self.progress_file = settings.TEMP_DOWNLOAD_DIR / f"progress_{task_id}.json"
        self.download_dir = settings.TEMP_DOWNLOAD_DIR / task_id
        
        # Ensure temporary directories exist
        os.makedirs(settings.TEMP_DOWNLOAD_DIR, exist_ok=True)
        os.makedirs(self.download_dir, exist_ok=True)
        
        # Initial status
        self.update_progress({
            "status": "downloading",
            "progress": 0,
            "speed": "0 KB/s",
            "eta": "Starting...",
            "title": "Initializing download..."
        })

    def update_progress(self, data):
        """Writes current task progress to progress file safely."""
        try:
            with open(self.progress_file, 'w') as f:
                json.dump(data, f)
        except Exception:
            pass

    def progress_hook(self, d):
        """Callback executed by yt-dlp during download chunks."""
        if d['status'] == 'downloading':
            total = d.get('total_bytes') or d.get('total_bytes_estimate') or 0
            downloaded = d.get('downloaded_bytes', 0)
            
            percent = 0
            if total > 0:
                percent = int((downloaded / total) * 100)
            
            speed = d.get('speed')
            speed_str = f"{format_size(speed)}/s" if speed else "Calculating..."
            
            eta = d.get('eta')
            eta_str = f"{eta}s" if eta else "Unknown"
            if eta and eta > 60:
                eta_str = f"{eta // 60}m {eta % 60}s"
                
            filename = os.path.basename(d.get('filename', 'Video'))
            # Truncate filename if too long
            if len(filename) > 30:
                filename = filename[:27] + "..."

            self.update_progress({
                "status": "downloading",
                "progress": percent,
                "speed": speed_str,
                "eta": eta_str,
                "title": f"Downloading {filename}"
            })
            
        elif d['status'] == 'finished':
            self.update_progress({
                "status": "processing",
                "progress": 95,
                "speed": "Finalizing...",
                "eta": "A few seconds...",
                "title": "Processing and formatting file..."
            })

    def run(self):
        try:
            ffmpeg_path = get_ffmpeg_path()
            outtmpl = str(self.download_dir / '%(title)s.%(ext)s')
            
            # Determine formats based on quality choice
            if self.download_type == 'audio':
                # Parse audio bitrate
                bitrate = self.quality.replace('k', '') # e.g. "320"
                ydl_opts = {
                    'format': 'bestaudio/best',
                    'outtmpl': outtmpl,
                    'progress_hooks': [self.progress_hook],
                    'ffmpeg_location': ffmpeg_path,
                    'postprocessors': [{
                        'key': 'FFmpegExtractAudio',
                        'preferredcodec': 'mp3',
                        'preferredquality': bitrate,
                    }],
                    'quiet': True,
                    'no_warnings': True,
                }
            else:
                # Video: Merge best video of selected height with best audio
                height = self.quality.replace('p', '') # e.g. "1080"
                fmt_str = f"bestvideo[height<={height}]+bestaudio/best"
                ydl_opts = {
                    'format': fmt_str,
                    'outtmpl': outtmpl,
                    'progress_hooks': [self.progress_hook],
                    'ffmpeg_location': ffmpeg_path,
                    'merge_output_format': 'mp4',
                    'quiet': True,
                    'no_warnings': True,
                }
                
            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                # Retrieve final info to get exact filename after postprocessing
                info = ydl.extract_info(self.url, download=True)
                title = info.get('title', 'video')
                
                # Check actual files in the download folder
                files = os.listdir(self.download_dir)
                if not files:
                    raise Exception("Downloaded file not found in temp directory.")
                
                # Retrieve the final file (usually only one file exists there)
                # Filter out any leftover .ytdl or partial files
                target_files = [f for f in files if not f.endswith('.ytdl') and not f.endswith('.part')]
                if not target_files:
                    raise Exception("No valid download formats completed.")
                
                # Sort files by creation time and take the newest, just in case
                target_files.sort(key=lambda x: os.path.getmtime(self.download_dir / x), reverse=True)
                final_file_name = target_files[0]
                final_path = self.download_dir / final_file_name
                
                # Final completed progress state
                self.update_progress({
                    "status": "completed",
                    "progress": 100,
                    "file_name": final_file_name,
                    "file_size": format_size(os.path.getsize(final_path)),
                    "title": title
                })
                
        except Exception as e:
            self.update_progress({
                "status": "error",
                "progress": 0,
                "error_msg": str(e),
                "title": "Download failed"
            })
