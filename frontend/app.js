/**
 * Nebula YouTube Downloader Client Application
 * Premium Vanilla JS Engine with Native Popover Toasts, Polling, History, and Hotkeys.
 */
document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const urlInput = document.getElementById('url-input');
    const fetchBtn = document.getElementById('fetch-btn');
    const skeleton = document.getElementById('skeleton');
    const previewDeck = document.getElementById('preview-deck');
    const dropZone = document.getElementById('drop-zone');
    
    // Video preview elements
    const videoThumbnail = document.getElementById('video-thumbnail');
    const videoDuration = document.getElementById('video-duration');
    const videoTitle = document.getElementById('video-title');
    const videoUploader = document.getElementById('video-uploader');
    const qualityVideoSelect = document.getElementById('quality-video');
    const qualityAudioSelect = document.getElementById('quality-audio');
    const downloadBtn = document.getElementById('download-btn');
    
    // Tabs
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');
    
    // Progress
    const progressBay = document.getElementById('progress-bay');
    const progressBar = document.getElementById('progress-bar');
    const progressPercentage = document.getElementById('progress-percentage');
    const progressStatus = document.getElementById('progress-status');
    const statSpeed = document.getElementById('stat-speed');
    const statEta = document.getElementById('stat-eta');
    
    // History
    const historySection = document.getElementById('history-section');
    const historyList = document.getElementById('history-list');
    const clearHistoryBtn = document.getElementById('clear-history-btn');
    
    // Dialog & Hotkeys
    const shortcutDialog = document.getElementById('shortcut-dialog');
    const shortcutTrigger = document.getElementById('keyboard-shortcut-trigger');
    const closeDialogBtn = document.getElementById('close-dialog-btn');

    // App State
    let currentVideoData = null;
    let activeTab = 'video'; // 'video' or 'audio'
    let pollingInterval = null;
    let currentTaskId = null;

    // Toast stack configuration
    const toastContainer = document.getElementById('toast-container');

    /* ==========================================================================
       TOAST POP-OVER SYSTEM (Modern Native Popover Stack)
       ========================================================================== */
    function showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.setAttribute('popover', 'manual');
        toast.className = `toast toast-${type}`;
        
        const messageSpan = document.createElement('span');
        messageSpan.textContent = message;
        
        const closeBtn = document.createElement('button');
        closeBtn.className = 'toast-close';
        closeBtn.innerHTML = '×';
        closeBtn.onclick = () => {
            toast.hidePopover();
            toast.remove();
        };
        
        toast.appendChild(messageSpan);
        toast.appendChild(closeBtn);
        toastContainer.appendChild(toast);
        
        // Open the popover natively in the Top Layer
        toast.showPopover();
        
        // Auto dismiss after 4 seconds
        setTimeout(() => {
            if (toast.isConnected) {
                toast.hidePopover();
                // Wait for the slideOut CSS animation to finish before removing
                setTimeout(() => toast.remove(), 450);
            }
        }, 4000);
    }

    /* ==========================================================================
       HISTORY MANAGEMENT (localStorage)
       ========================================================================== */
    function loadHistory() {
        const history = JSON.parse(localStorage.getItem('nebula_history') || '[]');
        if (history.length === 0) {
            historySection.classList.add('hidden');
            return;
        }
        
        historySection.classList.remove('hidden');
        historyList.innerHTML = '';
        
        history.forEach((item, index) => {
            const historyItem = document.createElement('div');
            historyItem.className = 'history-item';
            
            historyItem.innerHTML = `
                <div class="history-item-details">
                    <span class="history-item-title">${item.title}</span>
                    <span class="history-item-meta">${item.format.toUpperCase()} • ${item.quality} • ${item.date}</span>
                </div>
                <div class="history-item-actions">
                    <button class="icon-btn copy-btn" data-url="${item.url}" title="Copy Video Link">🔗</button>
                    <button class="icon-btn delete-btn" data-index="${index}" title="Remove from cache">❌</button>
                </div>
            `;
            
            // Bind Copy Button
            historyItem.querySelector('.copy-btn').addEventListener('click', (e) => {
                const url = e.target.getAttribute('data-url');
                navigator.clipboard.writeText(url).then(() => {
                    showToast('Link copied to clipboard!', 'success');
                }).catch(() => {
                    showToast('Failed to copy link.', 'error');
                });
            });
            
            // Bind Delete Button
            historyItem.querySelector('.delete-btn').addEventListener('click', (e) => {
                const idx = parseInt(e.target.getAttribute('data-index'));
                deleteHistoryItem(idx);
            });
            
            historyList.appendChild(historyItem);
        });
    }

    function addHistoryItem(title, format, quality, url) {
        const history = JSON.parse(localStorage.getItem('nebula_history') || '[]');
        const today = new Date().toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric'
        });
        
        // Avoid duplicate titles
        if (!history.some(item => item.title === title && item.quality === quality)) {
            history.unshift({ title, format, quality, url, date: today });
            // Cap history at 15 items
            if (history.length > 15) history.pop();
            localStorage.setItem('nebula_history', JSON.stringify(history));
            loadHistory();
        }
    }

    function deleteHistoryItem(index) {
        const history = JSON.parse(localStorage.getItem('nebula_history') || '[]');
        history.splice(index, 1);
        localStorage.setItem('nebula_history', JSON.stringify(history));
        loadHistory();
        showToast('History item removed.', 'info');
    }

    clearHistoryBtn.addEventListener('click', () => {
        localStorage.removeItem('nebula_history');
        loadHistory();
        showToast('Download history cleared.', 'info');
    });

    /* ==========================================================================
       TABS SWITCHING
       ========================================================================== */
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            tabBtns.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.classList.remove('active'));
            
            btn.classList.add('active');
            activeTab = btn.getAttribute('data-tab');
            document.getElementById(`tab-${activeTab}`).classList.add('active');
        });
    });

    /* ==========================================================================
       METADATA EXTRACTION FLOW
       ========================================================================== */
    async function extractMetadata(url) {
        if (!url) return;
        
        // Hide previous visual states
        previewDeck.classList.add('hidden');
        progressBay.classList.add('hidden');
        
        // Show Skeleton Loader
        skeleton.classList.remove('hidden');
        fetchBtn.disabled = true;
        
        try {
            const response = await fetch('/api/fetch/', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url: url })
            });
            
            const data = await response.json();
            
            if (data.status === 'error') {
                showToast(data.message || 'Failed to extract metadata.', 'error');
                skeleton.classList.add('hidden');
                fetchBtn.disabled = false;
                return;
            }
            
            // Populate video parameters
            currentVideoData = data;
            videoThumbnail.src = data.thumbnail;
            videoDuration.textContent = data.duration;
            videoTitle.textContent = data.title;
            videoUploader.textContent = data.uploader;
            
            // Populate Video Quality Selector
            qualityVideoSelect.innerHTML = '';
            data.video_formats.forEach(fmt => {
                const opt = document.createElement('option');
                opt.value = fmt.label; // e.g. "1080p"
                opt.textContent = `${fmt.label} - Hyper Merged MP4`;
                qualityVideoSelect.appendChild(opt);
            });
            
            // Populate Audio Bitrate Selector
            qualityAudioSelect.innerHTML = '';
            data.audio_bitrates.forEach(bit => {
                const opt = document.createElement('option');
                opt.value = bit.bitrate; // e.g. "320k"
                opt.textContent = bit.label;
                qualityAudioSelect.appendChild(opt);
            });
            
            // Smooth reveal of Preview Panel
            skeleton.classList.add('hidden');
            previewDeck.classList.remove('hidden');
            fetchBtn.disabled = false;
            
            showToast('Video core analyzed successfully!', 'success');
            
        } catch (err) {
            skeleton.classList.add('hidden');
            fetchBtn.disabled = false;
            showToast('API connection error. Verify backend is running.', 'error');
        }
    }

    fetchBtn.addEventListener('click', () => {
        const url = urlInput.value.trim();
        if (!url) {
            showToast('Please enter a YouTube video URL.', 'info');
            return;
        }
        extractMetadata(url);
    });

    /* ==========================================================================
       DOWNLOAD & REAL-TIME POLLING FLOW
       ========================================================================== */
    async function startDownload() {
        if (!currentVideoData) return;
        
        const quality = activeTab === 'video' ? qualityVideoSelect.value : qualityAudioSelect.value;
        
        downloadBtn.disabled = true;
        progressBay.classList.remove('hidden');
        
        // Reset meters
        progressBar.style.width = '0%';
        progressPercentage.textContent = '0%';
        progressStatus.textContent = 'Contacting core...';
        statSpeed.textContent = '⚡ 0.0 MB/s';
        statEta.textContent = '⏱ ETA: --:--';
        
        try {
            const response = await fetch('/api/download/', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    url: currentVideoData.original_url,
                    type: activeTab,
                    quality: quality
                })
            });
            
            const data = await response.json();
            
            if (data.status === 'error') {
                showToast(data.message || 'Failed to initiate download.', 'error');
                downloadBtn.disabled = false;
                return;
            }
            
            currentTaskId = data.task_id;
            showToast('Download queue triggered. Polling status...', 'info');
            
            // Start real-time status polling
            pollingInterval = setInterval(pollStatus, 1000);
            
        } catch (err) {
            downloadBtn.disabled = false;
            showToast('Failed to contact download server.', 'error');
        }
    }

    async function pollStatus() {
        if (!currentTaskId) return;
        
        try {
            const response = await fetch(`/api/status/${currentTaskId}/`);
            const data = await response.json();
            
            if (data.status === 'downloading') {
                progressBar.style.width = `${data.progress}%`;
                progressPercentage.textContent = `${data.progress}%`;
                progressStatus.textContent = data.title;
                statSpeed.textContent = `⚡ ${data.speed}`;
                statEta.textContent = `⏱ ETA: ${data.eta}`;
            } 
            else if (data.status === 'processing') {
                progressBar.style.width = '95%';
                progressPercentage.textContent = '95%';
                progressStatus.textContent = 'Merging channels / Extracting audio track...';
                statSpeed.textContent = '⚡ local processing';
                statEta.textContent = '⏱ Nearly done...';
            } 
            else if (data.status === 'completed') {
                clearInterval(pollingInterval);
                progressBar.style.width = '100%';
                progressPercentage.textContent = '100%';
                progressStatus.textContent = 'File ready! Transferring...';
                
                showToast('Extraction complete! Delivering file...', 'success');
                
                // Add download history entry
                const finalQuality = activeTab === 'video' ? qualityVideoSelect.value : `${qualityAudioSelect.value}bps`;
                addHistoryItem(currentVideoData.title, activeTab, finalQuality, currentVideoData.original_url);
                
                // Trigger client browser file download
                window.location.href = `/api/retrieve/${currentTaskId}/`;
                
                setTimeout(() => {
                    progressBay.classList.add('hidden');
                    downloadBtn.disabled = false;
                }, 4000);
            } 
            else if (data.status === 'error') {
                clearInterval(pollingInterval);
                showToast(data.error_msg || 'An error occurred during downloading.', 'error');
                progressStatus.textContent = 'Extraction aborted.';
                downloadBtn.disabled = false;
            }
        } catch (err) {
            // Silently ignore isolated network glitches during polling
        }
    }

    downloadBtn.addEventListener('click', startDownload);

    /* ==========================================================================
       DRAG & DROP SUPPORT
       ========================================================================== */
    ['dragenter', 'dragover'].forEach(eventName => {
        dropZone.addEventListener(eventName, (e) => {
            e.preventDefault();
            dropZone.classList.add('drag-over');
        }, false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, (e) => {
            e.preventDefault();
            dropZone.classList.remove('drag-over');
        }, false);
    });

    dropZone.addEventListener('drop', (e) => {
        const dt = e.dataTransfer;
        const text = dt.getData('text');
        
        if (text && (text.includes('youtube.com') || text.includes('youtu.be'))) {
            urlInput.value = text.trim();
            extractMetadata(text.trim());
        } else {
            showToast('Please drop a valid YouTube video URL.', 'error');
        }
    });

    /* ==========================================================================
       KEYBOARD SHORTCUTS & MODAL DIALOGS
       ========================================================================== */
    // Open Dialog
    shortcutTrigger.addEventListener('click', (e) => {
        e.stopPropagation();
        shortcutDialog.showModal();
    });

    // Close Dialog
    closeDialogBtn.addEventListener('click', () => {
        shortcutDialog.close();
    });

    // Close dialog on clicking outside of it
    shortcutDialog.addEventListener('click', (e) => {
        const rect = shortcutDialog.getBoundingClientRect();
        const isInDialog = (
            rect.top <= e.clientY && e.clientY <= rect.top + rect.height &&
            rect.left <= e.clientX && e.clientX <= rect.left + rect.width
        );
        if (!isInDialog) {
            shortcutDialog.close();
        }
    });

    // Global Key Events
    document.addEventListener('keydown', (e) => {
        // Esc: Clear states
        if (e.key === 'Escape') {
            if (shortcutDialog.open) {
                shortcutDialog.close();
            } else {
                urlInput.value = '';
                previewDeck.classList.add('hidden');
                progressBay.classList.add('hidden');
                currentVideoData = null;
                if (pollingInterval) {
                    clearInterval(pollingInterval);
                }
            }
        }
        
        // Ctrl+V or Command+V check inside document to paste and pull
        // If not focused on text input, help paste and trigger
        if ((e.ctrlKey || e.metaKey) && (e.key === 'v' || e.key === 'V')) {
            if (document.activeElement !== urlInput) {
                navigator.clipboard.readText().then(clipText => {
                    if (clipText && (clipText.includes('youtube.com') || clipText.includes('youtu.be'))) {
                        urlInput.value = clipText.trim();
                        urlInput.focus();
                        extractMetadata(clipText.trim());
                    }
                }).catch(() => {
                    // browser might block automatic clipboard read without permission, normal paste fallback
                });
            }
        }

        // ⌘K or Ctrl+K opens shortcut menu
        if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
            e.preventDefault();
            if (shortcutDialog.open) {
                shortcutDialog.close();
            } else {
                shortcutDialog.showModal();
            }
        }

        // Enter: trigger submit
        if (e.key === 'Enter') {
            if (document.activeElement === urlInput) {
                const url = urlInput.value.trim();
                if (url) extractMetadata(url);
            } else if (!previewDeck.classList.contains('hidden') && !downloadBtn.disabled) {
                startDownload();
            }
        }
    });

    // Load history cached item elements initially
    loadHistory();
});
