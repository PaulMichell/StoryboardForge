// Timeline management and rendering
class TimelineManager {
  constructor() {
    this.canvas = null;
    this.ctx = null;
    this.width = 0;
    this.height = 92; // Reduced from 120 - only time header (30) + scenes (30) + shots (30) + border (2)
    this.zoom = 20.0; // Pixels per second - will be calculated based on canvas width
    this.scrollX = 0;
    this.currentTime = 0;
    this.totalDuration = 30; // Default 30 seconds view
    this.isPlaying = false;
    this.playStartTime = 0;
    this.playStartPosition = 0;
    this.animationId = null;

    // Current production data
    this.production = null;
    this.scenes = [];
    this.selectedScene = null;
    this.selectedShot = null;
    this.selectedKeyframe = null;

    // Interaction states
    this.isTimeScrubbing = false;

    // Colors
    this.colors = {
      background: '#1e2832', // Much darker background
      timeHeader: '#2c3e50',
      sceneBar: 'rgba(23, 162, 184, 0.6)', // Light cyan, semi-transparent
      sceneBarBorder: '#2fb3d6', // Brighter cyan for border
      sceneBarSelected: '#ff9500', // Orange for selected
      shotBar: 'rgba(13, 110, 127, 0.6)', // Dark cyan, semi-transparent
      shotBarBorder: '#17a2b8', // Brighter dark cyan for border
      shotBarSelected: '#ff9500', // Orange for selected
      keyframeMarker: '#b19cd9', // Pastel light purple
      keyframeMarkerSelected: '#9d7fc7',
      selection: '#9b59b6',
      text: '#ffffff',
      graduations: '#7f8c8d',
      border: '#2c3e50'
    };

    this.init();
  }

  init() {
    this.canvas = document.getElementById('timelineCanvas');
    if (!this.canvas) return;

    this.ctx = this.canvas.getContext('2d');
    this.width = 0; // Will be set by updateCanvasSize
    this.height = 92; // Fixed timeline height - increased to prevent clipping

    this.addEventListeners();

    // Ensure proper initialization with a slight delay to allow DOM to settle
    setTimeout(() => {
      this.updateCanvasSize();
    }, 10);
  }

  addEventListeners() {
    // Canvas click and drag events
    this.canvas.addEventListener('click', (e) => this.handleClick(e));
    this.canvas.addEventListener('mousedown', (e) => this.handleMouseDown(e));
    this.canvas.addEventListener('mousemove', (e) => this.handleMouseMove(e));
    this.canvas.addEventListener('mouseup', (e) => this.handleMouseUp(e));
    this.canvas.addEventListener('wheel', (e) => this.handleWheel(e));

    // Global mouse up to handle dragging outside canvas
    document.addEventListener('mouseup', (e) => this.handleMouseUp(e));
    document.addEventListener('mouseleave', (e) => this.handleMouseUp(e));

    // Canvas mouse leave to reset cursor
    this.canvas.addEventListener('mouseleave', (e) => {
      this.canvas.className = '';
    });

    // Window resize and device pixel ratio changes
    window.addEventListener('resize', () => this.updateCanvasSize());

    // Handle device pixel ratio changes (moving between displays)
    if (window.matchMedia) {
      const mediaQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      mediaQuery.addListener(() => this.updateCanvasSize());
    }

    // Timeline controls
    const gotoProductionStartBtn = document.getElementById('gotoProductionStartBtn');
    const gotoSceneStartBtn = document.getElementById('gotoSceneStartBtn');
    const playPauseBtn = document.getElementById('playPauseBtn');
    const gotoSceneEndBtn = document.getElementById('gotoSceneEndBtn');
    const gotoProductionEndBtn = document.getElementById('gotoProductionEndBtn');
    const zoomInBtn = document.getElementById('zoomInBtn');
    const zoomOutBtn = document.getElementById('zoomOutBtn');

    if (gotoProductionStartBtn) {
      gotoProductionStartBtn.addEventListener('click', () => this.gotoProductionStart());
    }

    if (gotoSceneStartBtn) {
      gotoSceneStartBtn.addEventListener('click', () => this.gotoSceneStart());
    }

    if (gotoSceneEndBtn) {
      gotoSceneEndBtn.addEventListener('click', () => this.gotoSceneEnd());
    }

    if (gotoProductionEndBtn) {
      gotoProductionEndBtn.addEventListener('click', () => this.gotoProductionEnd());
    }

    if (playPauseBtn) {
      playPauseBtn.addEventListener('click', () => this.togglePlayback());
    }

    if (zoomInBtn) {
      zoomInBtn.addEventListener('click', () => this.zoomIn());
    }

    if (zoomOutBtn) {
      zoomOutBtn.addEventListener('click', () => this.zoomOut());
    }

    // Fullscreen button is now handled by the main app
    // const fullscreenBtn = document.getElementById('fullscreenBtn');
    // if (fullscreenBtn) {
    //   fullscreenBtn.addEventListener('click', (e) => {
    //     this.enterFullscreenDisplay();
    //   });
    // }

    // Mode toggle buttons
    const editModeBtn = document.getElementById('editModeBtn');
    const previewModeBtn = document.getElementById('previewModeBtn');

    if (editModeBtn && previewModeBtn) {
      editModeBtn.addEventListener('click', () => this.setEditMode());
      previewModeBtn.addEventListener('click', () => this.setPreviewMode());
    }
  }

  // Handle mouse wheel for zooming
  handleWheel(e) {
    e.preventDefault();

    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const timeAtMouse = this.xToTime(x);

    if (e.deltaY < 0) {
      // Zoom in
      this.zoom *= 1.2;
    } else {
      // Zoom out
      this.zoom = Math.max(this.zoom / 1.2, 1.0);
    }

    // Adjust scroll to keep the same time under the mouse
    const newX = this.timeToX(timeAtMouse);
    this.scrollX += newX - x;
    this.scrollX = Math.max(0, this.scrollX);

    this.render();
  }

  updateCanvasSize() {
    const container = this.canvas.parentElement;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const newWidth = Math.floor(rect.width);

    // Always update canvas size to match container width
    if (newWidth > 0 && newWidth !== this.width) {
      // Get device pixel ratio for high-DPI displays
      const dpr = window.devicePixelRatio || 1;

      // Set the logical size (CSS pixels)
      this.width = newWidth;
      this.canvas.style.width = this.width + 'px';
      this.canvas.style.height = this.height + 'px';

      // Set the actual canvas size in memory (scaled for high-DPI)
      this.canvas.width = this.width * dpr;
      this.canvas.height = this.height * dpr;

      // Scale the drawing context so everything draws at the correct size
      this.ctx.scale(dpr, dpr);

      // Recalculate zoom to maintain proper scaling
      if (this.production && this.totalDuration > 0) {
        this.zoom = Math.max(this.width / 30, 1); // Minimum 1 pixel per second
      }

      this.render();
    }
  }

  // Load production data for timeline - preserve position during mode changes
  loadProduction(production, preservePosition = false) {
    this.production = production;
    this.scenes = production.scenes || [];
    this.calculateDurations();

    // Only reset position and selections on initial load, not mode changes
    if (!preservePosition) {
      this.currentTime = 0;
      this.scrollX = 0;
      this.selectedScene = null;
      this.selectedShot = null;
      this.selectedKeyframe = null;

      // Set initial zoom to show 30 seconds across width
      if (this.width > 0) {
        this.zoom = this.width / 30; // Initial scale: 30 seconds across full width
      }
    }

    // Update fullscreen button state
    this.updateFullscreenButton();

    // Ensure canvas is properly sized before rendering
    if (this.width === 0) {
      this.updateCanvasSize();
    }

    this.render();
  }

  // Calculate appropriate time intervals based on zoom level
  calculateTimeIntervals(pixelsPerSecond) {
    let majorInterval, minorInterval;

    // Very zoomed out - hours scale
    if (pixelsPerSecond < 0.1) {
      majorInterval = 3600; // 1 hour
      minorInterval = 1800;  // 30 minutes
    } else if (pixelsPerSecond < 0.5) {
      majorInterval = 1800; // 30 minutes
      minorInterval = 600;  // 10 minutes
    } else if (pixelsPerSecond < 1) {
      majorInterval = 600;  // 10 minutes
      minorInterval = 300;  // 5 minutes
    } else if (pixelsPerSecond < 2) {
      majorInterval = 300;  // 5 minutes
      minorInterval = 60;   // 1 minute
    } else if (pixelsPerSecond < 5) {
      majorInterval = 120;  // 2 minutes
      minorInterval = 60;   // 1 minute
    } else if (pixelsPerSecond < 10) {
      majorInterval = 60;   // 1 minute
      minorInterval = 30;   // 30 seconds
    } else if (pixelsPerSecond < 20) {
      majorInterval = 30;   // 30 seconds
      minorInterval = 10;   // 10 seconds
    } else if (pixelsPerSecond < 50) {
      majorInterval = 10;   // 10 seconds
      minorInterval = 5;    // 5 seconds
    } else if (pixelsPerSecond < 100) {
      majorInterval = 5;    // 5 seconds
      minorInterval = 1;    // 1 second
    } else if (pixelsPerSecond < 200) {
      majorInterval = 1;    // 1 second
      minorInterval = 0.5;  // 0.5 seconds
    } else if (pixelsPerSecond < 400) {
      majorInterval = 1;    // 1 second
      minorInterval = 0.25; // 0.25 seconds
    } else {
      // At very high zoom, show frame boundaries
      const frameRate = this.production?.frameRate || 24;
      majorInterval = 1;    // 1 second
      minorInterval = 1 / frameRate; // Frame boundaries
    }

    return { majorInterval, minorInterval };
  }

  // Calculate total duration and scene positions
  calculateDurations() {
    let totalTime = 0;

    this.scenes.forEach(scene => {
      scene.startTime = totalTime;

      if (scene.shots && scene.shots.length > 0) {
        // Calculate scene duration from shots
        let sceneTime = 0;
        scene.shots.forEach(shot => {
          shot.startTime = totalTime + sceneTime;
          shot.duration = shot.duration || 0;
          sceneTime += shot.duration;

          // Calculate keyframe positions
          if (shot.keyframes) {
            shot.keyframes.forEach(keyframe => {
              keyframe.absoluteTime = shot.startTime + (keyframe.timestamp || 0);
            });
          }
        });
        scene.duration = sceneTime;
      } else {
        // Use scene's default duration if no shots
        scene.duration = scene.duration || 5; // Default 5 seconds
      }

      totalTime += scene.duration;
    });

    this.totalDuration = Math.max(totalTime, 30); // Minimum 30 seconds for timeline view
    this.updateDurationDisplay();
  }

  // Update duration display in controls
  updateDurationDisplay() {
    const currentTimeEl = document.getElementById('currentTime');
    const totalDurationEl = document.getElementById('totalDuration');

    if (currentTimeEl) {
      // Format current time with 2 decimal places
      const minutes = Math.floor(this.currentTime / 60);
      const seconds = this.currentTime % 60;
      currentTimeEl.textContent = `${minutes.toString().padStart(2, '0')}:${seconds.toFixed(2).padStart(5, '0')}`;
    }

    if (totalDurationEl) {
      // Use actual production duration, not viewport extent
      const actualDuration = this.getActualProductionDuration();
      totalDurationEl.textContent = storageManager.formatDuration(actualDuration, true);
    }
  }

  // Convert time to x position
  timeToX(time) {
    return (time * this.zoom) - this.scrollX;
  }

  // Convert x position to time
  xToTime(x) {
    return (x + this.scrollX) / this.zoom;
  }

  // Handle canvas click
  handleClick(e) {
    // Don't process clicks if we were actually dragging
    if (this.hasActuallyDragged) {
      return;
    }

    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Check if clicking on time header - set current time position (removed CTRL+click requirement)
    if (y < 30) {
      const time = this.xToTime(x);
      const actualProductionDuration = this.getActualProductionDuration();
      this.setCurrentTime(Math.max(0, Math.min(time, actualProductionDuration)));
      this.render();

      // Notify main app of time change
      if (window.app && window.app.onTimelineSeek) {
        window.app.onTimelineSeek(this.currentTime);
      }
      return;
    }

    // Clear previous selections first
    let selectionChanged = false;

    // Check for keyframes FIRST across the entire timeline area (30-90) - highest priority
    if (y >= 30 && y < 90) {
      const keyframe = this.findKeyframeAtPosition(x, y);
      if (keyframe) {
        this.selectKeyframe(keyframe);
        selectionChanged = true;
        if (window.app && window.app.onKeyframeSelected) {
          window.app.onKeyframeSelected(keyframe);
        }
      }
    }

    // Check shot row (60-90) if no keyframe was clicked
    if (!selectionChanged && y >= 60 && y < 90) {
      const shot = this.getShotAtX(x);
      if (shot) {
        this.selectShot(shot);
        selectionChanged = true;
        if (window.app && window.app.onShotSelected) {
          window.app.onShotSelected(shot);
        }
      }
    }

    // Check scene row (30-60) if no shot or keyframe was clicked
    if (!selectionChanged && y >= 30 && y < 60) {
      const scene = this.getSceneAtX(x);
      if (scene) {
        this.selectScene(scene);
        selectionChanged = true;
        if (window.app && window.app.onSceneSelected) {
          window.app.onSceneSelected(scene);
        }
      }
    }

    // Force re-render if selection changed
    if (selectionChanged) {
      this.render();
    }
  }

  // Handle mouse down for dragging
  handleMouseDown(e) {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Handle header area - time scrubbing
    if (y < 30) {
      this.isTimeScrubbing = true;
      this.isDragging = false;
      this.hasActuallyDragged = false;

      // Set time immediately on mouse down
      const time = this.xToTime(x);
      const actualProductionDuration = this.getActualProductionDuration();
      this.setCurrentTime(Math.max(0, Math.min(time, actualProductionDuration)));
      this.render();

      // Notify main app of time change
      if (window.app && window.app.onTimelineSeek) {
        window.app.onTimelineSeek(this.currentTime);
      }
      return;
    }

    // Handle blocks area - timeline scrolling
    this.isTimeScrubbing = false;
    this.isDragging = false;
    this.dragStartX = e.clientX;
    this.dragStartScrollX = this.scrollX;
    this.hasActuallyDragged = false;

    // Set grabbing cursor when starting to drag in blocks area
    if (y >= 30 && y < this.height) {
      this.canvas.className = 'grabbing-cursor';
    }
  }

  // Handle mouse move for dragging and cursor updates
  handleMouseMove(e) {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Handle time scrubbing in header
    if (this.isTimeScrubbing) {
      const time = this.xToTime(x);
      const actualProductionDuration = this.getActualProductionDuration();
      this.setCurrentTime(Math.max(0, Math.min(time, actualProductionDuration)));
      this.render();

      // Notify main app of time change
      if (window.app && window.app.onTimelineSeek) {
        window.app.onTimelineSeek(this.currentTime);
      }
      this.hasActuallyDragged = true;
      return;
    }

    // Update cursor based on position - grab cursor for blocks/keyframes area (below header)
    if (y >= 30 && y < this.height) {
      if (this.isDragging) {
        this.canvas.className = 'grabbing-cursor';
      } else {
        this.canvas.className = 'grab-cursor';
      }
    } else {
      // Header area - keep crosshair cursor
      this.canvas.className = '';
    }

    if (this.dragStartX === undefined) return;

    const deltaX = e.clientX - this.dragStartX;

    // Only start dragging if we've moved more than a threshold
    if (!this.isDragging && Math.abs(deltaX) > 3) {
      this.isDragging = true;
      this.canvas.className = 'grabbing-cursor';
    }

    if (this.isDragging) {
      this.scrollX = Math.max(0, this.dragStartScrollX - deltaX);
      this.hasActuallyDragged = true;
      this.render();
    }
  }

  // Handle mouse up
  handleMouseUp(e) {
    this.isDragging = false;
    this.isTimeScrubbing = false;
    this.dragStartX = undefined;

    // Reset cursor based on current mouse position
    if (e && this.canvas) {
      const rect = this.canvas.getBoundingClientRect();
      const y = e.clientY - rect.top;

      if (y >= 30 && y < this.height) {
        this.canvas.className = 'grab-cursor';
      } else {
        this.canvas.className = '';
      }
    } else {
      // If no event (like when mouse leaves window), reset to default
      this.canvas.className = '';
    }

    // Reset drag flag after a short delay to allow click handler to check it
    setTimeout(() => {
      this.hasActuallyDragged = false;
    }, 10);
  }

  // Get scene at x position
  getSceneAtX(x) {
    const time = this.xToTime(x);
    return this.scenes.find(scene => 
      time >= scene.startTime && time < scene.startTime + scene.duration
    );
  }

  // Get shot at x position
  getShotAtX(x) {
    const time = this.xToTime(x);
    for (const scene of this.scenes) {
      if (scene.shots) {
        for (const shot of scene.shots) {
          if (time >= shot.startTime && time < shot.startTime + shot.duration) {
            return shot;
          }
        }
      }
    }
    return null;
  }

  findKeyframeAtPosition(x, y) {
    if (!this.production || !this.production.scenes) return null;

    // Check if we're at frame-level zoom
    const frameWidth = this.zoom / (this.production?.frameRate || 24);
    const isFrameLevel = frameWidth >= 8;

    for (const scene of this.production.scenes) {
      if (scene.shots) {
        for (const shot of scene.shots) {
          if (shot.keyframes) {
            for (const keyframe of shot.keyframes) {
              if (isFrameLevel) {
                // At frame level, check if click is within the frame rectangle
                const frameRate = this.production?.frameRate || 24;
                const frameTime = keyframe.absoluteTime;
                const frameIndex = Math.floor(frameTime * frameRate);
                const frameStartTime = frameIndex / frameRate;
                const frameEndTime = (frameIndex + 1) / frameRate;

                const frameStartX = this.timeToX(frameStartTime);
                const frameEndX = this.timeToX(frameEndTime);

                if (x >= frameStartX && x <= frameEndX && y >= 30 && y < 90) {
                  return keyframe;
                }
              } else {
                // Normal zoom: check tolerance around vertical line
                const keyframeX = this.timeToX(keyframe.absoluteTime);
                const tolerance = 6; // Click tolerance in pixels for vertical lines

                if (Math.abs(x - keyframeX) <= tolerance && y >= 30 && y < 90) {
                  return keyframe;
                }
              }
            }
          }
        }
      }
    }
    return null;
  }

  // Get keyframe at x position
  getKeyframeAtX(x) {
    const time = this.xToTime(x);
    const tolerance = 2 / this.zoom; // 2 pixels in time units

    for (const scene of this.scenes) {
      if (scene.shots) {
        for (const shot of scene.shots) {
          if (shot.keyframes) {
            for (const keyframe of shot.keyframes) {
              if (Math.abs(keyframe.absoluteTime - time) <= tolerance) {
                return keyframe;
              }
            }
          }
        }
      }
    }
    return null;
  }

  // Select scene - clear other selections
  selectScene(scene) {
    this.selectedScene = scene;
    this.selectedShot = null;
    this.selectedKeyframe = null;
  }

  // Center timeline on specific time
  centerOnTime(time) {
    const centerX = this.width / 2;
    this.scrollX = Math.max(0, (time * this.zoom) - centerX);
    this.render();
  }

  // Select and center on scene from external call
  selectAndCenterScene(scene) {
    this.selectScene(scene);
    if (scene && scene.startTime !== undefined) {
      this.centerOnTime(scene.startTime + (scene.duration || 0) / 2);
    }
  }

  // Select and center on shot from external call
  selectAndCenterShot(shot) {
    this.selectShot(shot);
    if (shot && shot.startTime !== undefined) {
      this.centerOnTime(shot.startTime + (shot.duration || 0) / 2);
    }
  }

  // Select shot - clear scene selection so only shot is highlighted
  selectShot(shot) {
    this.selectedShot = shot;
    this.selectedScene = null; // Don't highlight parent scene when shot is selected
    this.selectedKeyframe = null;
  }

  // Select keyframe - clear other selections
  selectKeyframe(keyframe) {
    this.selectedKeyframe = keyframe;
    this.selectedShot = null;
    this.selectedScene = null;
  }

  // Center timeline on specific time
  centerOnTime(time) {
    const centerX = this.width / 2;
    this.scrollX = Math.max(0, (time * this.zoom) - centerX);
    this.render();
  }

  // Set current time
  setCurrentTime(time) {
    // Get actual production duration (not including padding for timeline view)
    const actualProductionDuration = this.getActualProductionDuration();
    this.currentTime = Math.max(0, Math.min(time, actualProductionDuration));
    this.updateDurationDisplay();

    // Auto-scroll to keep playhead visible
    const playheadX = this.timeToX(this.currentTime);
    if (playheadX < 0) {
      this.scrollX = this.currentTime * this.zoom;
    } else if (playheadX > this.width) {
      this.scrollX = (this.currentTime * this.zoom) - this.width + 50;
    }
  }

  // Get actual production duration without timeline padding
  getActualProductionDuration() {
    if (!this.production || !this.production.scenes) return 0;

    let totalTime = 0;
    this.production.scenes.forEach(scene => {
      if (scene.shots && scene.shots.length > 0) {
        scene.shots.forEach(shot => {
          totalTime = Math.max(totalTime, (shot.startTime || 0) + (shot.duration || 0));
        });
      } else {
        totalTime += scene.duration || 5;
      }
    });

    return totalTime;
  }

  // Toggle playback
  togglePlayback() {
    if (!this.production) {
      console.log('No production loaded - cannot start playback');
      return;
    }
    
    const actualDuration = this.getActualProductionDuration();
    if (actualDuration <= 0) {
      console.log('Production has no duration - cannot start playback');
      return;
    }
    
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  // Start playback
  play() {
    const actualProductionDuration = this.getActualProductionDuration();
    console.log('Starting playback - Production duration:', actualProductionDuration, 'Current time:', this.currentTime);
    
    if (this.currentTime >= actualProductionDuration) {
      this.currentTime = 0;
      console.log('Reset to start of production');
    }

    this.isPlaying = true;
    this.playStartTime = performance.now();
    this.playStartPosition = this.currentTime;

    // Update play button icon
    const playBtn = document.getElementById('playPauseBtn');
    if (playBtn) {
      playBtn.innerHTML = '<img src="images/pause.svg" alt="Pause">';
      // Ensure icons are properly loaded
      if (window.app && window.app.replaceIcons) {
        window.app.replaceIcons();
      }
    }

    this.animatePlayback();

    // Notify main app
    if (window.app && window.app.onPlaybackStart) {
      window.app.onPlaybackStart();
    }
  }

  // Pause playback
  pause() {
    this.isPlaying = false;

    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }

    // Update play button icon
    const playBtn = document.getElementById('playPauseBtn');
    if (playBtn) {
      playBtn.innerHTML = '<img src="images/play.svg" alt="Play">';
      // Ensure icons are properly loaded
      if (window.app && window.app.replaceIcons) {
        window.app.replaceIcons();
      }
    }

    // Notify main app
    if (window.app && window.app.onPlaybackPause) {
      window.app.onPlaybackPause();
    }
  }

  // Animate playback
  animatePlayback() {
    if (!this.isPlaying) return;

    const currentTime = performance.now();
    const elapsed = (currentTime - this.playStartTime) / 1000; // Convert to seconds
    const newTime = this.playStartPosition + elapsed;
    const actualProductionDuration = this.getActualProductionDuration();

    if (newTime >= actualProductionDuration) {
      this.currentTime = actualProductionDuration;
      this.pause();
      
      // Notify main app that playback finished - this will reset fullscreen button
      if (window.app && window.app.onPlaybackFinished) {
        window.app.onPlaybackFinished();
      }
    } else {
      this.setCurrentTime(newTime);
      this.animationId = requestAnimationFrame(() => this.animatePlayback());
    }

    this.render();

    // Notify main app of time update - this will update both preview modes
    if (window.app && window.app.onTimeUpdate) {
      window.app.onTimeUpdate(this.currentTime);
    }

    // Also trigger timeline seek to ensure fullscreen preview updates
    if (window.app && window.app.onTimelineSeek) {
      window.app.onTimelineSeek(this.currentTime);
    }
  }

  // Zoom in
  zoomIn() {
    this.zoom *= 1.5;
    this.render();
  }

  // Zoom out
  zoomOut() {
    this.zoom = Math.max(this.zoom / 1.5, 1.0); // Minimum 1 pixel per second
    this.render();
  }

  // Go to production start
  gotoProductionStart() {
    // If playing, update playback position reference
    if (this.isPlaying) {
      this.playStartTime = performance.now();
      this.playStartPosition = 0;
    }
    
    this.setCurrentTime(0);
    this.render();

    // Notify main app of time change
    if (window.app && window.app.onTimelineSeek) {
      window.app.onTimelineSeek(this.currentTime);
    }
  }

  // Go to current scene start
  gotoSceneStart() {
    let targetScene = null;

    // First try to use the selected scene
    if (this.selectedScene) {
      targetScene = this.selectedScene;
    } else {
      // If no scene is selected, try to get the scene at current time
      targetScene = this.getCurrentScene();
    }

    // If still no scene found, use the first scene
    if (!targetScene && this.scenes && this.scenes.length > 0) {
      targetScene = this.scenes[0];
    }

    let newTime = 0;
    if (targetScene) {
      // Check if we're already at the start of this scene (within a small tolerance)
      const tolerance = 0.01; // 10ms tolerance
      const isAtSceneStart = Math.abs(this.currentTime - targetScene.startTime) < tolerance;

      if (isAtSceneStart) {
        // We're already at the start of the current scene, try to go to previous scene
        const currentSceneIndex = this.scenes.indexOf(targetScene);
        if (currentSceneIndex > 0) {
          // Move to the previous scene
          const previousScene = this.scenes[currentSceneIndex - 1];
          newTime = previousScene.startTime;
        } else {
          // Already at the first scene, stay at production start
          newTime = 0;
        }
      } else {
        // Not at scene start, move to current scene start
        newTime = targetScene.startTime;
      }
    } else {
      // Fallback to production start only if no scenes exist
      newTime = 0;
    }

    // If playing, update playback position reference
    if (this.isPlaying) {
      this.playStartTime = performance.now();
      this.playStartPosition = newTime;
    }

    this.setCurrentTime(newTime);
    this.render();

    // Notify main app of time change
    if (window.app && window.app.onTimelineSeek) {
      window.app.onTimelineSeek(this.currentTime);
    }
  }

  // Go to current scene end
  gotoSceneEnd() {
    const currentScene = this.getCurrentScene();
    let newTime;
    if (currentScene) {
      newTime = currentScene.startTime + currentScene.duration;
    } else {
      newTime = this.getActualProductionDuration();
    }

    // If playing, update playback position reference
    if (this.isPlaying) {
      this.playStartTime = performance.now();
      this.playStartPosition = newTime;
    }

    this.setCurrentTime(newTime);
    this.render();

    // Notify main app of time change
    if (window.app && window.app.onTimelineSeek) {
      window.app.onTimelineSeek(this.currentTime);
    }
  }

  // Go to production end
  gotoProductionEnd() {
    const actualProductionDuration = this.getActualProductionDuration();
    
    // If playing, update playback position reference
    if (this.isPlaying) {
      this.playStartTime = performance.now();
      this.playStartPosition = actualProductionDuration;
    }

    this.setCurrentTime(actualProductionDuration);
    this.render();

    // Notify main app of time change
    if (window.app && window.app.onTimelineSeek) {
      window.app.onTimelineSeek(this.currentTime);
    }
  }

  // Get current scene at current time
  getCurrentScene() {
    let matchedScene = null;

    for (const scene of this.scenes) {
      const sceneStart = scene.startTime;
      const sceneEnd = scene.startTime + scene.duration;

      // Scene contains time if time is >= start and < end
      // Exception: include end time for the very last scene
      const isLastScene = this.scenes.indexOf(scene) === this.scenes.length - 1;
      const containsTime = this.currentTime >= sceneStart && 
                          (isLastScene ? this.currentTime <= sceneEnd : this.currentTime < sceneEnd);

      if (containsTime) {
        matchedScene = scene;
        // Continue to find the last matching scene (in case of exact boundary)
      }
    }

    return matchedScene;
  }

  // Go to start (legacy method for compatibility)
  gotoStart() {
    this.gotoProductionStart();
  }

  // Render timeline
  render() {
    if (!this.ctx) return;

    // Clear canvas with dark background
    this.ctx.fillStyle = this.colors.background;
    this.ctx.fillRect(0, 0, this.width, this.height);

    // Draw time markers first (extends through entire timeline area)
    this.drawTimeMarkers();

    // Draw time header on top
    this.drawTimeHeader();

    // Draw unselected keyframe markers behind blocks
    this.drawUnselectedKeyframeMarkers();

    // Draw scene row
    this.drawSceneRow();

    // Draw shot row
    this.drawShotRow();

    // Draw selected keyframe markers on top of blocks
    this.drawSelectedKeyframeMarkers();

    // Draw playhead
    this.drawPlayhead();

    // Draw selection highlights last so they're not covered
    this.drawSelectionHighlights();
  }

  // Draw selection highlights on top of everything else
  drawSelectionHighlights() {
    const ctx = this.ctx;

    // Highlight selected scene
    if (this.selectedScene) {
      const startX = this.timeToX(this.selectedScene.startTime);
      const endX = this.timeToX(this.selectedScene.startTime + this.selectedScene.duration);
      const width = endX - startX;

      if (endX >= 0 && startX <= this.width && width > 0) {
        // Calculate proper clipping for selection highlight
        const clippedStartX = Math.max(0, startX);
        const clippedEndX = Math.min(endX, this.width);
        const clippedWidth = clippedEndX - clippedStartX;

        if (clippedWidth > 0) {
          // Draw bright golden border for selection
          ctx.strokeStyle = '#f39c12'; // Golden orange
          ctx.lineWidth = 3;
          ctx.setLineDash([]);
          ctx.strokeRect(clippedStartX, 30, clippedWidth, 30);
        }
      }
    }

    // Highlight selected shot - but only if no keyframe is selected to avoid overlap
    if (this.selectedShot && !this.selectedKeyframe) {
      const startX = this.timeToX(this.selectedShot.startTime);
      const endX = this.timeToX(this.selectedShot.startTime + this.selectedShot.duration);
      const width = endX - startX;

      if (endX >= 0 && startX <= this.width && width > 0) {
        // Calculate proper clipping for selection highlight
        const clippedStartX = Math.max(0, startX);
        const clippedEndX = Math.min(endX, this.width);
        const clippedWidth = clippedEndX - clippedStartX;

        if (clippedWidth > 0) {
          // Draw bright golden border for selection
          ctx.strokeStyle = '#f39c12'; // Golden orange
          ctx.lineWidth = 3;
          ctx.setLineDash([]);
          ctx.strokeRect(clippedStartX, 60, clippedWidth, 30);
        }
      }
    }

    // Highlight selected keyframe with extra visibility - always drawn last
    if (this.selectedKeyframe) {
      const frameRate = this.production?.frameRate || 24;
      const frameWidth = this.zoom / frameRate; // Frame width in pixels
      const isFrameLevel = frameWidth >= 2; // Show frame rectangles when frames are 2+ pixels wide

      if (isFrameLevel) {
        // At frame level zoom: draw frame rectangle highlighting
        const frameTime = this.selectedKeyframe.absoluteTime;
        const frameIndex = Math.floor(frameTime * frameRate);
        const frameStartTime = frameIndex / frameRate;
        const frameEndTime = (frameIndex + 1) / frameRate;

        const frameStartX = this.timeToX(frameStartTime);
        const frameEndX = this.timeToX(frameEndTime);
        const actualFrameWidth = frameEndX - frameStartX;

        // Ensure minimum width for visibility
        if (actualFrameWidth > 1 && frameStartX >= 0 && frameStartX <= this.width) {
          // Selection highlight for frame rectangles - bright yellow border
          ctx.strokeStyle = '#f1c40f'; // Bright yellow border
          ctx.lineWidth = 3;
          ctx.setLineDash([]);
          ctx.strokeRect(frameStartX, 30, actualFrameWidth, 60);
        }
      } else {
        // Normal zoom: vertical line highlighting
        const x = this.timeToX(this.selectedKeyframe.absoluteTime);

        if (x >= 0 && x <= this.width) {
          // Draw highlighted vertical line
          ctx.strokeStyle = '#f1c40f'; // Bright yellow
          ctx.lineWidth = 4;
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(x, 30);
          ctx.lineTo(x, 90);
          ctx.stroke();
        }
      }
    }
  }

  // Draw time markers that extend through entire timeline
  drawTimeMarkers() {
    const ctx = this.ctx;

    // Calculate graduation intervals dynamically based on zoom level
    const pixelsPerSecond = this.zoom;
    const { majorInterval, minorInterval } = this.calculateTimeIntervals(pixelsPerSecond);

    const startTime = this.scrollX / this.zoom;
    const endTime = (this.scrollX + this.width) / this.zoom;

    // Major time markers - extend through full timeline height
    ctx.save();
    ctx.strokeStyle = '#95a5a6'; // Lighter color for better visibility
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.8;
    ctx.setLineDash([]);
    for (let time = Math.floor(startTime / majorInterval) * majorInterval; 
         time <= endTime; 
         time += majorInterval) {
      const x = this.timeToX(time);
      if (x >= 0 && x <= this.width) {
        ctx.beginPath();
        ctx.moveTo(x, 30); // Start below header
        ctx.lineTo(x, this.height);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Minor time markers - extend through full timeline height, more transparent
    ctx.save();
    ctx.strokeStyle = '#7f8c8d'; // Slightly darker than major
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.4;
    ctx.setLineDash([]);
    for (let time = Math.floor(startTime / minorInterval) * minorInterval; 
         time <= endTime; 
         time += minorInterval) {
      const x = this.timeToX(time);
      if (x >= 0 && x <= this.width) {
        const isMajor = Math.abs(time % majorInterval) < 0.001;
        if (!isMajor) {
          ctx.beginPath();
          ctx.moveTo(x, 30); // Start below header
          ctx.lineTo(x, this.height);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  // Draw time header with graduations
  drawTimeHeader() {
    const ctx = this.ctx;

    // Background
    ctx.fillStyle = this.colors.timeHeader;
    ctx.fillRect(0, 0, this.width, 30);

    // Calculate graduation intervals dynamically based on zoom level
    const pixelsPerSecond = this.zoom;
    const { majorInterval, minorInterval } = this.calculateTimeIntervals(pixelsPerSecond);

    const startTime = this.scrollX / this.zoom;
    const endTime = (this.scrollX + this.width) / this.zoom;

    // Major graduation marks in header
    ctx.save();
    ctx.strokeStyle = this.colors.graduations;
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    for (let time = Math.floor(startTime / majorInterval) * majorInterval; 
         time <= endTime; 
         time += majorInterval) {
      const x = this.timeToX(time);
      if (x >= 0 && x <= this.width) {
        ctx.beginPath();
        ctx.moveTo(x, 20);
        ctx.lineTo(x, 30);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Minor graduation marks in header
    ctx.save();
    ctx.strokeStyle = this.colors.graduations;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.5;
    ctx.setLineDash([]);
    for (let time = Math.floor(startTime / minorInterval) * minorInterval; 
         time <= endTime; 
         time += minorInterval) {
      const x = this.timeToX(time);
      if (x >= 0 && x <= this.width) {
        const isMajor = Math.abs(time % majorInterval) < 0.001;
        if (!isMajor) {
          ctx.beginPath();
          ctx.moveTo(x, 25);
          ctx.lineTo(x, 30);
          ctx.stroke();
        }
      }
    }
    ctx.restore();

    // Time labels
    ctx.fillStyle = this.colors.text;
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';

    for (let time = Math.floor(startTime / majorInterval) * majorInterval; 
         time <= endTime; 
         time += majorInterval) {
      const x = this.timeToX(time);
      if (x >= 0 && x <= this.width) {
        ctx.fillText(storageManager.formatDuration(time, false), x, 15);
      }
    }
  }

  // Draw scene row
  drawSceneRow() {
    const ctx = this.ctx;

    // Don't fill background - let time markers show through

    // Draw scenes
    this.scenes.forEach(scene => {
      const startX = this.timeToX(scene.startTime);
      const endX = this.timeToX(scene.startTime + scene.duration);
      const width = endX - startX;

      if (endX >= 0 && startX <= this.width && width > 0) {
        const isSelected = scene === this.selectedScene;

        // Calculate proper clipping for scene block
        const clippedStartX = Math.max(0, startX);
        const clippedEndX = Math.min(endX, this.width);
        const clippedWidth = clippedEndX - clippedStartX;

        if (clippedWidth > 0) {
          // Scene block - semi-transparent fill
          ctx.fillStyle = this.colors.sceneBar;
          ctx.fillRect(clippedStartX, 30, clippedWidth, 30);

          // Scene border - opaque, brighter color (selection highlight drawn separately)
          ctx.strokeStyle = this.colors.sceneBarBorder;
          ctx.lineWidth = 1;
          ctx.setLineDash([]);
          ctx.strokeRect(clippedStartX, 30, clippedWidth, 30);
        }

        // Scene title (only if there's enough visible width)
        if (clippedWidth > 30) {
          ctx.fillStyle = this.colors.text;
          ctx.font = '12px sans-serif';
          ctx.textAlign = 'left';

          const title = scene.title || 'Scene';
          const maxWidth = clippedWidth - 10; // Leave padding on both sides
          const textX = Math.max(5, clippedStartX + 5);

          // Measure text and truncate with ellipsis if needed
          let displayText = title;
          let textWidth = ctx.measureText(displayText).width;

          if (textWidth > maxWidth && maxWidth > 20) {
            // Try to fit with ellipsis
            while (textWidth > maxWidth - ctx.measureText('...').width && displayText.length > 1) {
              displayText = displayText.slice(0, -1);
              textWidth = ctx.measureText(displayText).width;
            }
            if (displayText.length > 0) {
              displayText += '...';
            }
          }

          if (displayText.length > 0) {
            ctx.fillText(displayText, textX, 48);
          }
        }
      }
    });
  }

  // Draw shot row
  drawShotRow() {
    const ctx = this.ctx;

    // Don't fill background - let time markers show through

    // Draw shots
    this.scenes.forEach(scene => {
      if (scene.shots) {
        scene.shots.forEach(shot => {
          const startX = this.timeToX(shot.startTime);
          const endX = this.timeToX(shot.startTime + shot.duration);
          const width = endX - startX;

          if (endX >= 0 && startX <= this.width && width > 0) {
            const isSelected = shot === this.selectedShot;

            // Calculate proper clipping for shot block
            const clippedStartX = Math.max(0, startX);
            const clippedEndX = Math.min(endX, this.width);
            const clippedWidth = clippedEndX - clippedStartX;

            if (clippedWidth > 0) {
              // Shot block - semi-transparent fill (height 30 to match scene blocks, positioned to end at y=90)
              ctx.fillStyle = this.colors.shotBar;
              ctx.fillRect(clippedStartX, 60, clippedWidth, 30);

              // Shot border - opaque, brighter color (selection highlight drawn separately)
              ctx.strokeStyle = this.colors.shotBarBorder;
              ctx.lineWidth = 1;
              ctx.setLineDash([]);
              ctx.strokeRect(clippedStartX, 60, clippedWidth, 30);

              // Shot description (only if there's enough visible width)
              if (clippedWidth > 20) {
                ctx.fillStyle = this.colors.text;
                ctx.font = '10px sans-serif';
                ctx.textAlign = 'left';

                const description = shot.description || 'Shot';
                const maxWidth = clippedWidth - 10; // Leave padding on both sides
                const textX = Math.max(5, clippedStartX + 5);

                // Measure text and truncate with ellipsis if needed
                let displayText = description;
                let textWidth = ctx.measureText(displayText).width;

                if (textWidth > maxWidth && maxWidth > 15) {
                  // Try to fit with ellipsis
                  while (textWidth > maxWidth - ctx.measureText('...').width && displayText.length > 1) {
                    displayText = displayText.slice(0, -1);
                    textWidth = ctx.measureText(displayText).width;
                  }
                  if (displayText.length > 0) {
                    displayText += '...';
                  }
                }

                if (displayText.length > 0) {
                  ctx.fillText(displayText, textX, 78);
                }
              }
            }
          }
        });
      }
    });
  }

  // Draw unselected keyframe markers (behind blocks)
  drawUnselectedKeyframeMarkers() {
    const ctx = this.ctx;

    // Check if we're at frame-level zoom (showing individual frames)
    const frameRate = this.production?.frameRate || 24;
    const frameWidth = this.zoom / frameRate; // Frame width in pixels
    const isFrameLevel = frameWidth >= 2; // Show frame rectangles when frames are 2+ pixels wide

    // Draw only unselected keyframes
    this.scenes.forEach(scene => {
      if (scene.shots) {
        scene.shots.forEach(shot => {
          if (shot.keyframes) {
            shot.keyframes.forEach(keyframe => {
              const x = this.timeToX(keyframe.absoluteTime);

              if (x >= 0 && x <= this.width) {
                const isSelected = keyframe === this.selectedKeyframe;

                // Only draw unselected keyframes here
                if (!isSelected) {
                  if (isFrameLevel) {
                    // At frame level zoom: draw solid rectangles filling frame space exactly
                    const frameRate = this.production?.frameRate || 24;
                    const frameTime = keyframe.absoluteTime;
                    const frameIndex = Math.floor(frameTime * frameRate);
                    const frameStartTime = frameIndex / frameRate;
                    const frameEndTime = (frameIndex + 1) / frameRate;

                    const frameStartX = this.timeToX(frameStartTime);
                    const frameEndX = this.timeToX(frameEndTime);
                    const actualFrameWidth = frameEndX - frameStartX;

                    // Ensure minimum width for visibility
                    if (actualFrameWidth > 1) {
                      ctx.fillStyle = '#b19cd9'; // Pastel light purple for unselected
                      ctx.fillRect(frameStartX, 30, actualFrameWidth, 60); // Fill both scene and shot rows
                    }
                  } else {
                    // Normal zoom: thick vertical lines through scene/shot blocks
                    ctx.strokeStyle = '#b19cd9'; // Pastel light purple for unselected
                    ctx.lineWidth = 3;
                    ctx.setLineDash([]);
                    ctx.beginPath();
                    ctx.moveTo(x, 30); // Start at scene row
                    ctx.lineTo(x, 90); // End at bottom of shot row
                    ctx.stroke();
                  }
                }
              }
            });
          }
        });
      }
    });
  }

  // Draw selected keyframe markers (on top of blocks)
  drawSelectedKeyframeMarkers() {
    const ctx = this.ctx;

    if (!this.selectedKeyframe) return;

    // Check if we're at frame-level zoom (showing individual frames)
    const frameRate = this.production?.frameRate;
    const frameWidth = this.zoom / frameRate; // Frame width in pixels
    const isFrameLevel = frameWidth >= 2; // Show frame rectangles when frames are 2+ pixels wide

    const x = this.timeToX(this.selectedKeyframe.absoluteTime);

    if (x >= 0 && x <= this.width) {
      if (isFrameLevel) {
        // At frame level zoom: draw solid rectangles filling frame space exactly
        const frameTime = this.selectedKeyframe.absoluteTime;
        const frameIndex = Math.floor(frameTime * frameRate);
        const frameStartTime = frameIndex / frameRate;
        const frameEndTime = (frameIndex + 1) / frameRate;

        const frameStartX = this.timeToX(frameStartTime);
        const frameEndX = this.timeToX(frameEndTime);
        const actualFrameWidth = frameEndX - frameStartX;

        // Ensure minimum width for visibility
        if (actualFrameWidth > 1) {
          ctx.fillStyle = '#9d7fc7'; // Darker pastel purple for selected
          ctx.fillRect(frameStartX, 30, actualFrameWidth, 60); // Fill both scene and shot rows
        }
      } else {
        // Normal zoom: thick vertical lines through scene/shot blocks
        ctx.strokeStyle = '#9d7fc7'; // Darker pastel purple for selected
        ctx.lineWidth = 4;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(x, 30); // Start at scene row
        ctx.lineTo(x, 90); // End at bottom of shot row
        ctx.stroke();
      }
    }
  }

  // Draw playhead
  drawPlayhead() {
    const ctx = this.ctx;
    const x = this.timeToX(this.currentTime);

    if (x >= 0 && x <= this.width) {
      // Green vertical line through entire timeline
      ctx.strokeStyle =  '#27ae60'; 
      ctx.lineWidth = 2;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(x, 15); // Start below triangle
      ctx.lineTo(x, this.height);
      ctx.stroke();

      // Downward pointing triangle above the line
      ctx.fillStyle =  '#27ae60';
      ctx.beginPath();
      ctx.moveTo(x, 15);     // Bottom point of triangle (touching line)
      ctx.lineTo(x - 6, 3);  // Left top point
      ctx.lineTo(x + 6, 3);  // Right top point
      ctx.closePath();
      ctx.fill();

      // Optional: add a subtle border to triangle for better visibility
      ctx.strokeStyle = '#1e8449'; // Darker green border
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  // Set Edit mode
  setEditMode() {
    const editBtn = document.getElementById('editModeBtn');
    const previewBtn = document.getElementById('previewModeBtn');

    if (editBtn && previewBtn) {
      editBtn.classList.add('active');
      previewBtn.classList.remove('active');
    }

    // Disable fullscreen button in edit mode
    this.updateFullscreenButton();

    // Switch to appropriate mode based on current context
    if (window.app) {
      if (window.app.currentKeyframe) {
        window.app.setMode('keyframes');
      } else if (window.app.currentShot) {
        window.app.setMode('shots');
      } else if (window.app.currentScene) {
        window.app.setMode('scenes');
      } else if (window.app.currentProduction) {
        window.app.setMode('scenes');
      }
    }
  }

  // Update fullscreen button state based on mode
  updateFullscreenButton() {
    const fullscreenBtn = document.getElementById('fullscreenBtn');
    if (fullscreenBtn) {
      const previewBtn = document.getElementById('previewModeBtn');
      const isPreviewMode = previewBtn && previewBtn.classList.contains('active');
      fullscreenBtn.disabled = !isPreviewMode;
    }
  }

  

  // Set Preview mode
  setPreviewMode() {
    const editBtn = document.getElementById('editModeBtn');
    const previewBtn = document.getElementById('previewModeBtn');

    if (editBtn && previewBtn) {
      editBtn.classList.remove('active');
      previewBtn.classList.add('active');
    }

    // Enable fullscreen button in preview mode
    this.updateFullscreenButton();

    // Switch to preview mode
    if (window.app) {
      window.app.enterPreviewMode();
    }
  }

  

  

  // Get current keyframe at current time
  getCurrentKeyframe() {
    const keyframeData = this.getCurrentKeyframeData();
    return keyframeData ? keyframeData.keyframe1 : null;
  }

  // Get comprehensive keyframe data for current time (used by both preview modes)
  getCurrentKeyframeData() {
    if (!this.production || !this.production.scenes) return null;

    // Find the current shot at this time
    const currentShot = this.getCurrentShotAtTime();
    if (!currentShot || !currentShot.keyframes || currentShot.keyframes.length === 0) {
      // If we're past all shots but there's a production with keyframes, find the last keyframe
      const lastKeyframe = this.getLastKeyframeInProduction();
      return lastKeyframe ? { keyframe1: lastKeyframe, keyframe2: null, crossfade: false, blendFactor: 0 } : null;
    }

    // Get sorted keyframes within the current shot
    const sortedKeyframes = [...currentShot.keyframes].sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
    const shotRelativeTime = this.currentTime - currentShot.startTime;

    // Find the appropriate keyframe(s) to display
    return this.getKeyframesForTime(sortedKeyframes, shotRelativeTime);
  }

  // Get current shot at current time
  getCurrentShotAtTime() {
    if (!this.production?.scenes) return null;

    for (const scene of this.production.scenes) {
      if (scene.shots) {
        for (const shot of scene.shots) {
          if (this.currentTime >= shot.startTime && this.currentTime < shot.startTime + shot.duration) {
            return shot;
          }
        }
      }
    }
    return null;
  }

  // Helper method to get keyframes and crossfade information for a specific time within a shot
  getKeyframesForTime(sortedKeyframes, shotRelativeTime) {
    if (!sortedKeyframes || sortedKeyframes.length === 0) {
      return { keyframe1: null, keyframe2: null, crossfade: false, blendFactor: 0 };
    }

    if (sortedKeyframes.length === 1) {
      // Only one keyframe - always show it
      return { keyframe1: sortedKeyframes[0], keyframe2: null, crossfade: false, blendFactor: 0 };
    }

    // Find the current keyframe index based on time
    let currentKeyframeIndex = 0;

    // Find which keyframe interval we're in
    for (let i = 0; i < sortedKeyframes.length - 1; i++) {
      const currentKeyframeTime = sortedKeyframes[i].timestamp || 0;
      const nextKeyframeTime = sortedKeyframes[i + 1].timestamp || 0;

      if (shotRelativeTime >= currentKeyframeTime && shotRelativeTime < nextKeyframeTime) {
        currentKeyframeIndex = i;
        break;
      } else if (i === sortedKeyframes.length - 2) {
        // Past the last interval, use the last keyframe
        currentKeyframeIndex = sortedKeyframes.length - 1;
      }
    }

    // Handle edge case: before first keyframe
    if (shotRelativeTime < (sortedKeyframes[0].timestamp || 0)) {
      return { keyframe1: sortedKeyframes[0], keyframe2: null, crossfade: false, blendFactor: 0 };
    }

    // Handle edge case: after last keyframe
    if (currentKeyframeIndex >= sortedKeyframes.length - 1) {
      return { keyframe1: sortedKeyframes[sortedKeyframes.length - 1], keyframe2: null, crossfade: false, blendFactor: 0 };
    }

    const currentKeyframe = sortedKeyframes[currentKeyframeIndex];
    const nextKeyframe = sortedKeyframes[currentKeyframeIndex + 1];

    const currentTime = currentKeyframe.timestamp || 0;
    const nextTime = nextKeyframe.timestamp || 0;
    const timeDiff = nextTime - currentTime;
    const midpoint = currentTime + (timeDiff / 2);

    // Calculate transition zone (20% of the time between keyframes, centered on midpoint)
    const transitionDuration = timeDiff * 0.2;
    const transitionStartTime = midpoint - (transitionDuration / 2);
    const transitionEndTime = midpoint + (transitionDuration / 2);

    // Check if we're in the transition zone
    if (shotRelativeTime >= transitionStartTime && shotRelativeTime <= transitionEndTime && transitionDuration > 0) {
      // In crossfade zone - blend from current to next keyframe
      const blendProgress = (shotRelativeTime - transitionStartTime) / transitionDuration;
      return {
        keyframe1: currentKeyframe,
        keyframe2: nextKeyframe,
        crossfade: true,
        blendFactor: Math.min(1, Math.max(0, blendProgress))
      };
    } else if (shotRelativeTime < midpoint) {
      // Before midpoint - show current keyframe only
      return { keyframe1: currentKeyframe, keyframe2: null, crossfade: false, blendFactor: 0 };
    } else {
      // After midpoint - show next keyframe only
      return { keyframe1: nextKeyframe, keyframe2: null, crossfade: false, blendFactor: 0 };
    }
  }

  // Helper method to get the last keyframe in the entire production
  getLastKeyframeInProduction() {
    if (!this.production?.scenes) return null;

    let lastKeyframe = null;
    let latestTime = -1;

    // Search through all keyframes in the production to find the one with latest absolute time
    for (const scene of this.production.scenes) {
      if (scene.shots) {
        for (const shot of scene.shots) {
          if (shot.keyframes) {
            for (const keyframe of shot.keyframes) {
              if (keyframe.sketch) { // Only consider keyframes with images
                const keyframeAbsoluteTime = (shot.startTime || 0) + (keyframe.timestamp || 0);
                if (keyframeAbsoluteTime > latestTime) {
                  latestTime = keyframeAbsoluteTime;
                  lastKeyframe = keyframe;
                }
              }
            }
          }
        }
      }
    }

    return lastKeyframe;
  }

  // Enter fullscreen display - disabled in favor of app's fullscreen preview
  enterFullscreenDisplay() {
    // This method is now handled by the main app's fullscreen preview
    // Don't create the old fullscreen overlay anymore
    console.log('Fullscreen display handled by app');
    return;
  }

  // Exit fullscreen display
  exitFullscreenDisplay() {
    if (this.fullscreenOverlay) {
      document.body.removeChild(this.fullscreenOverlay);
      this.fullscreenOverlay = null;
    }

    if (this.fullscreenEscapeHandler) {
      document.removeEventListener('keydown', this.fullscreenEscapeHandler);
      this.fullscreenEscapeHandler = null;
    }

    console.log('Exiting fullscreen display mode');
  }
}

// Create global timeline manager instance
window.timelineManager = new TimelineManager();