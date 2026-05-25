import os
import json
import uuid
import shutil
from django.conf import settings
from django.http import JsonResponse, FileResponse, Http404
from django.views.decorators.csrf import csrf_exempt
from django.utils.text import get_valid_filename
from urllib.parse import urlparse
from .utils import fetch_video_metadata, DownloadTask

class CleanupFileResponse(FileResponse):
    """
    Subclass of FileResponse that deletes the temporary download directory
    and task progress file once the transfer is completed.
    """
    def __init__(self, *args, **kwargs):
        self.cleanup_dir = kwargs.pop('cleanup_dir', None)
        self.progress_file = kwargs.pop('progress_file', None)
        super().__init__(*args, **kwargs)

    def close(self):
        super().close()
        # Clean up progress file
        if self.progress_file and os.path.exists(self.progress_file):
            try:
                os.remove(self.progress_file)
            except Exception:
                pass
        # Clean up downloaded folder
        if self.cleanup_dir and os.path.exists(self.cleanup_dir):
            try:
                shutil.rmtree(self.cleanup_dir, ignore_errors=True)
            except Exception:
                pass

def validate_youtube_url(url):
    """Simple check to verify the URL is a valid YouTube link."""
    if not url:
        return False
    parsed = urlparse(url)
    domain = parsed.netloc.lower()
    if 'youtube.com' in domain or 'youtu.be' in domain:
        return True
    return False

@csrf_exempt
def fetch_metadata(request):
    """
    POST /api/fetch/
    Extracts metadata from the provided YouTube URL.
    """
    if request.method != 'POST':
        return JsonResponse({'status': 'error', 'message': 'Only POST requests are allowed.'}, status=405)
    
    try:
        data = json.loads(request.body)
        url = data.get('url', '').strip()
    except json.JSONDecodeError:
        return JsonResponse({'status': 'error', 'message': 'Invalid JSON body.'}, status=400)
    
    if not url:
        return JsonResponse({'status': 'error', 'message': 'URL field is required.'}, status=400)
        
    if not validate_youtube_url(url):
        return JsonResponse({'status': 'error', 'message': 'Invalid YouTube URL. Please provide a valid youtube.com or youtu.be link.'}, status=400)
    
    result = fetch_video_metadata(url)
    if result.get('status') == 'error':
        return JsonResponse(result, status=400)
        
    return JsonResponse(result)

@csrf_exempt
def initiate_download(request):
    """
    POST /api/download/
    Spawns a background thread to download video/audio and returns a task_id.
    """
    if request.method != 'POST':
        return JsonResponse({'status': 'error', 'message': 'Only POST requests are allowed.'}, status=405)
        
    try:
        data = json.loads(request.body)
        url = data.get('url', '').strip()
        download_type = data.get('type', 'video').strip() # 'video' or 'audio'
        quality = data.get('quality', '').strip()         # e.g., '1080p', '720p', '320k', '192k'
    except json.JSONDecodeError:
        return JsonResponse({'status': 'error', 'message': 'Invalid JSON body.'}, status=400)
        
    if not url or not quality:
        return JsonResponse({'status': 'error', 'message': 'URL and quality are required fields.'}, status=400)
        
    if not validate_youtube_url(url):
        return JsonResponse({'status': 'error', 'message': 'Invalid YouTube URL.'}, status=400)
        
    if download_type not in ['video', 'audio']:
        return JsonResponse({'status': 'error', 'message': 'Invalid download type. Must be video or audio.'}, status=400)
        
    # Generate unique Task ID
    task_id = uuid.uuid4().hex
    
    # Spawn background thread to handle downloader engine
    task = DownloadTask(url, download_type, quality, task_id)
    task.start()
    
    return JsonResponse({
        'status': 'success',
        'task_id': task_id,
        'message': 'Download started successfully.'
    })

def get_status(request, task_id):
    """
    GET /api/status/<task_id>/
    Polls the progress status of a running task from its JSON log file.
    """
    progress_file = settings.TEMP_DOWNLOAD_DIR / f"progress_{task_id}.json"
    
    if not os.path.exists(progress_file):
        return JsonResponse({'status': 'waiting', 'progress': 0, 'title': 'Starting...'}, status=200)
        
    try:
        with open(progress_file, 'r') as f:
            data = json.load(f)
        return JsonResponse(data)
    except Exception as e:
        return JsonResponse({'status': 'error', 'message': f'Failed to read status: {str(e)}'}, status=500)

def retrieve_file(request, task_id):
    """
    GET /api/retrieve/<task_id>/
    Downloads the completed file and triggers automated garbage cleanup.
    """
    download_dir = settings.TEMP_DOWNLOAD_DIR / task_id
    progress_file = settings.TEMP_DOWNLOAD_DIR / f"progress_{task_id}.json"
    
    if not os.path.exists(download_dir):
        raise Http404("Task folder not found or download has already been retrieved and cleaned up.")
        
    files = os.listdir(download_dir)
    # Exclude partial download indicators
    target_files = [f for f in files if not f.endswith('.ytdl') and not f.endswith('.part')]
    
    if not target_files:
        raise Http404("No completed files found in task folder.")
        
    # Pick the main file
    target_files.sort(key=lambda x: os.path.getmtime(download_dir / x), reverse=True)
    filename = target_files[0]
    filepath = download_dir / filename
    
    # Serve using our Custom CleanUp response
    response = CleanupFileResponse(
        open(filepath, 'rb'), 
        as_attachment=True, 
        filename=filename, 
        cleanup_dir=download_dir,
        progress_file=progress_file
    )
    return response
