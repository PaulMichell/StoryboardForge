// Full-screen image editor for keyframe sketches
class ImageEditor {
    constructor() {
        // Initialize properties
        this.initializeProperties();
        // Check browser compatibility
        this.checkCompatibility();
        // Create editor UI
        this.createEditor();
        // Set up event listeners
        this.addEventListeners();
    }
    initializeProperties() {
        // Editor state
        this.isOpen = false;
        this.canvas = null;
        this.ctx = null;
        this.originalImageData = null;
        this.currentKeyframe = null;
        this.currentShot = null;
        // Drawing state
        this.isDrawing = false;
        this.isTouchDrawing = false;
        this.tool = "pen";
        this.brushSize = 5;
        this.color = "#000000";
        // Touch state
        this.lastTouchX = 0;
        this.lastTouchY = 0;
        // Zoom and pan
        this.zoom = 1;
        this.panX = 0;
        this.panY = 0;
        this.isPanning = false;
        this.lastPanX = 0;
        this.lastPanY = 0;
        // Production dimensions
        this.productionWidth = 1920;
        this.productionHeight = 1080;
        // Event listeners
        this.eventListeners = {
            canvas: {},
            document: {},
            editorContainer: {}
        };
        // Undo/redo
        this.undoStack = [];
        this.redoStack = [];
        this.maxUndoSteps = 20;
        this.currentCanvasState = null;
        this.stateSaved = false;
        // Cached elements
        this.cachedElements = {};
        // Cursor cache
        this.cursorCache = {};
        // Stylus eraser detection
        this.previousTool = "pen";
        this.isEraserActive = false;
        // Cursor visibility tracking
        this.cursorVisible = true;
        this.cursorTimeout = null;
        this.lastMouseMoveTime = Date.now();
        // Tool indicator element
        this.toolIndicator = null;
        // Drawing buffer for better performance
        this.drawingBuffer = null;
        this.drawingCtx = null;
        // Pinch zoom state
        this.isPinching = false;
        this.lastPinchDistance = 0;
        this.pinchCenterX = 0;
        this.pinchCenterY = 0;
        this.lastPinchCenterX = undefined;
        this.lastPinchCenterY = undefined;
        
        // Touch delay state for distinguishing single touch vs pinch
        this.touchStartTimeout = null;
        this.pendingTouch = null;
    }
    checkCompatibility() {
        const canvas = document.createElement("canvas");
        if (!canvas.getContext) {
            throw new Error("Canvas is not supported in this browser");
        }
        // Check for required APIs
        const requiredAPIs = ["requestAnimationFrame", "devicePixelRatio"];
        requiredAPIs.forEach((api) => {
            if (!(api in window)) {
                // Remove console.warn
            }
        });
    }
    createEditor() {
        // Create the full-screen editor container
        this.editorContainer = document.createElement("div");
        this.editorContainer.id = "imageEditor";
        this.editorContainer.className = "image-editor-fullscreen";
        this.editorContainer.style.display = "none";
        this.editorContainer.innerHTML = `
      <div class="image-editor-header">
        <div class="editor-title">
          <h2>Edit Keyframe Sketch</h2>
        </div>
        <div class="editor-actions">
          <button id="toggleFullscreen" class="editor-btn editor-btn-primary">
            <img src="images/maximize.svg" style="width: 1rem; height: 1rem; margin-right: 0.25rem;"> Fullscreen
          </button>
          <button id="clearCanvas" class="editor-btn editor-btn-danger">
            <img src="images/trash.svg" style="width: 1rem; height: 1rem; margin-right: 0.25rem;"> Clear
          </button>
          <button id="editorSave" class="editor-btn editor-btn-primary">
            <img src="images/save.svg" style="width: 1rem; height: 1rem; margin-right: 0.25rem;"> Save
          </button>
          <button id="editorCancel" class="editor-btn editor-btn-secondary">
            <img src="images/x.svg" style="width: 1rem; height: 1rem; margin-right: 0.25rem;"> Cancel
          </button>
        </div>
      </div>
      <div class="image-editor-canvas-container">
        <canvas id="imageEditorCanvas"></canvas>
      </div>
      <div class="image-editor-toolbar">
        <div class="toolbar-group">
          <label>Tool:</label>
          <button id="toolPen" class="tool-btn active" data-tool="pen">
            <img src="images/edit.svg" style="width: 0.875rem; height: 0.875rem; margin-right: 0.25rem;"> Pen
          </button>
          <button id="toolEraser" class="tool-btn" data-tool="eraser">
            <img src="images/square.svg" style="width: 0.875rem; height: 0.875rem; margin-right: 0.25rem;"> Eraser
          </button>
        </div>
        <div class="toolbar-group">
          <label for="brushSize">Size:</label>
          <input type="range" id="brushSize" min="1" max="50" value="5" class="size-slider">
          <span id="brushSizeValue">5</span>
        </div>
        <div class="toolbar-group">
          <label for="brushColor">Color:</label>
          <input type="color" id="brushColor" value="#000000" class="color-input">
        </div>
        <div class="toolbar-group">
          <button id="undoBtn" class="editor-btn editor-btn-primary" title="Undo (Ctrl+Z)" disabled>
            <img src="images/undo.svg" style="width: 1rem; height: 1rem;">
          </button>
          <button id="redoBtn" class="editor-btn editor-btn-primary" title="Redo (Ctrl+Y)" disabled>
            <img src="images/redo.svg" style="width: 1rem; height: 1rem;">
          </button>
        </div>
        <div class="toolbar-group zoom-controls">
          <button id="zoomOut" class="editor-btn">
            <img src="images/zoom-out.svg" style="width: 1rem; height: 1rem;">
          </button>
          <span id="zoomLevel">100%</span>
          <button id="zoomIn" class="editor-btn">
            <img src="images/zoom-in.svg" style="width: 1rem; height: 1rem;">
          </button>
          <button id="zoomFit" class="editor-btn">
            <img src="images/square.svg" style="width: 1rem; height: 1rem; margin-right: 0.25rem;"> Fit
          </button>
          <button id="zoomNormal" class="editor-btn">
            <img src="images/target.svg" style="width: 1rem; height: 1rem; margin-right: 0.25rem;"> Normal
          </button>
        </div>
      </div>
    `;
        document.body.appendChild(this.editorContainer);
        // Cache frequently used elements
        this.cacheElements();
        // Initialize canvas
        this.canvas = this.cachedElements.canvas;
        if (!this.canvas) {
            console.error("Failed to find canvas element");
            return;
        }
        this.ctx = this.canvas.getContext("2d");

        // Create tool indicator element
        this.toolIndicator = document.createElement("div");
        this.toolIndicator.className = "tool-indicator";
        this.toolIndicator.style.position = "absolute";
        this.toolIndicator.style.pointerEvents = "none";
        this.toolIndicator.style.zIndex = "1000";
        this.toolIndicator.style.display = "none";
        this.canvas.parentElement.appendChild(this.toolIndicator);
    }
    cacheElements() {
        // Cache DOM elements to avoid repeated queries
        this.cachedElements = {
            canvas: document.getElementById("imageEditorCanvas"),
            brushSize: document.getElementById("brushSize"),
            brushSizeValue: document.getElementById("brushSizeValue"),
            brushColor: document.getElementById("brushColor"),
            undoBtn: document.getElementById("undoBtn"),
            redoBtn: document.getElementById("redoBtn"),
            zoomLevel: document.getElementById("zoomLevel"),
            toolButtons: document.querySelectorAll(".tool-btn")
        };
    }
    addEventListeners() {
        // Add editor container click handler
        this.editorContainer.addEventListener('click', (e) => this.handleEditorClick(e));
        // Brush size
        this.cachedElements.brushSize.addEventListener("input", (e) => {
            this.brushSize = parseInt(e.target.value);
            this.cachedElements.brushSizeValue.textContent = this.brushSize;
            this.updateToolIndicator();
        });
        // Color selection
        const colorInput = this.cachedElements.brushColor;
        if (colorInput) {
            const colorEvents = ["mousedown", "click", "input", "change"];
            colorEvents.forEach(event => {
                colorInput.addEventListener(event, (e) => {
                    e.stopPropagation();
                    if (event === "input" || event === "change") {
                        this.color = e.target.value;
                    }
                });
            });
        }
        // Undo/redo buttons
        if (this.cachedElements.undoBtn) {
            this.cachedElements.undoBtn.addEventListener("mousedown", (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!this.cachedElements.undoBtn.disabled && this.undoStack.length > 0) {
                    this.undo();
                }
            });
        }
        if (this.cachedElements.redoBtn) {
            this.cachedElements.redoBtn.addEventListener("mousedown", (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!this.cachedElements.redoBtn.disabled && this.redoStack.length > 0) {
                    this.redo();
                }
            });
        }
        // Keyboard shortcuts
        this.handleKeydown = (e) => {
            if (!this.isOpen) return;
            const keyHandlers = {
                'f': () => this.toggleFullscreen(),
                'z': () => this.undoStack.length > 0 && this.undo(),
                'y': () => this.redoStack.length > 0 && this.redo()
            };
            if (e.ctrlKey) {
                const key = e.key.toLowerCase();
                if (keyHandlers[key]) {
                    e.preventDefault();
                    keyHandlers[key]();
                }
            }
        };
        this.addDocumentEventListener("keydown", this.handleKeydown);
        // Add canvas event listeners
        this.addCanvasEventListeners();
    }
    handleEditorClick(e) {
        e.preventDefault();
        e.stopPropagation();
        // Get the target element or its closest button parent
        const target = e.target.closest('button') || e.target;
        // Handle different button clicks
        const buttonHandlers = {
            'toggleFullscreen': () => this.toggleFullscreen(),
            'editorSave': () => this.saveImage(),
            'editorCancel': () => this.cancelEdit(),
            'clearCanvas': () => this.clearCanvas(),
            'zoomIn': () => this.zoomIn(),
            'zoomOut': () => this.zoomOut(),
            'zoomFit': () => this.zoomToFit(),
            'zoomNormal': () => this.zoomToNormal()
        };
        if (buttonHandlers[target.id]) {
            buttonHandlers[target.id]();
        } else if (target.classList.contains('tool-btn') && target.dataset.tool) {
            this.selectTool(target.dataset.tool);
        }
    }
    addCanvasEventListeners() {
        if (!this.canvas) return;
        // Add pointer event listeners for stylus eraser detection
        this.addCanvasEventListener("pointerdown", (e) => this.handlePointerDown(e));
        this.addCanvasEventListener("pointerup", (e) => this.handlePointerUp(e));
        this.addCanvasEventListener("pointermove", (e) => this.handlePointerMove(e));
        // Add drawing event listeners
        this.addCanvasEventListener("mousedown", (e) => this.startDrawing(e));
        this.addCanvasEventListener("mousemove", (e) => {
            this.updateMousePosition(e);
            this.draw(e);
            this.handleMouseMove(e);
        });
        this.addCanvasEventListener("mouseup", () => this.stopDrawing());
        this.addCanvasEventListener("mouseout", () => this.stopDrawing());
        // Add touch event listeners for drawing
        const touchEvents = ["touchstart", "touchmove", "touchend", "touchcancel"];
        const touchHandlers = [
            (e) => this.handleTouchStart(e),
            (e) => this.handleTouchMove(e),
            (e) => this.handleTouchEnd(e),
            (e) => this.handleTouchEnd(e)
        ];
        touchEvents.forEach((event, index) => {
            this.addCanvasEventListener(event, touchHandlers[index], { passive: false });
        });
        // Add middle mouse button panning
        this.panHandler = (e) => {
            if (e.button === 1) { // Middle mouse button
                e.preventDefault();
                e.stopPropagation();
                this.startPanning(e);
            }
        };
        this.canvas.addEventListener("mousedown", this.panHandler);
        // Add mouse wheel zoom listener
        this.wheelHandler = (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.handleWheelZoom(e);
        };
        this.canvas.addEventListener("wheel", this.wheelHandler, { passive: false });
    }
    // Pointer event handlers for stylus eraser detection
    handlePointerDown(e) {
        // Check if this is a stylus eraser
        if (e.pointerType === 'pen' && (e.button === 5 || e.buttons === 32)) {
            // Button 5 or buttons value 32 typically indicates eraser on Surface stylus
            if (!this.isEraserActive) {
                this.isEraserActive = true;
                this.previousTool = this.tool;
                this.selectTool("eraser");
            }
        }
    }
    handlePointerUp(e) {
        // Check if eraser was active and now released
        if (this.isEraserActive && e.pointerType === 'pen') {
            this.isEraserActive = false;
            this.selectTool(this.previousTool);
        }
    }
    handlePointerMove(e) {
        // Some stylus might report eraser state during move
        if (e.pointerType === 'pen' && (e.button === 5 || e.buttons === 32)) {
            if (!this.isEraserActive) {
                this.isEraserActive = true;
                this.previousTool = this.tool;
                this.selectTool("eraser");
            }
        } else if (this.isEraserActive && e.pointerType === 'pen') {
            // Eraser is no longer pressed
            this.isEraserActive = false;
            this.selectTool(this.previousTool);
        }
    }
    handleWheelZoom(e) {
        // Get container and canvas positions
        const container = this.canvas.parentElement;
        const containerRect = container.getBoundingClientRect();
        // Calculate mouse position relative to container
        const mouseX = e.clientX - containerRect.left;
        const mouseY = e.clientY - containerRect.top;
        // Add current scroll position
        const scrollLeft = container.scrollLeft || 0;
        const scrollTop = container.scrollTop || 0;
        const absoluteMouseX = mouseX + scrollLeft;
        const absoluteMouseY = mouseY + scrollTop;
        // Calculate canvas coordinates before zoom
        const canvasX = (absoluteMouseX - this.panX) / this.zoom;
        const canvasY = (absoluteMouseY - this.panY) / this.zoom;
        const delta = e.deltaY || e.detail || e.wheelDelta;
        const zoomFactor = 1.1;
        const oldZoom = this.zoom;
        if (delta < 0) {
            // Scroll up - zoom in
            this.zoom = Math.min(this.zoom * zoomFactor, 5.0);
        } else {
            // Scroll down - zoom out
            this.zoom = Math.max(this.zoom / zoomFactor, 0.1);
        }
        // Calculate new pan to keep the same canvas point under the mouse
        if (this.zoom !== oldZoom) {
            this.panX = absoluteMouseX - canvasX * this.zoom;
            this.panY = absoluteMouseY - canvasY * this.zoom;
        }
        this.applyZoom();
    }
    addCanvasEventListener(event, handler, options) {
        if (!this.canvas) return;
        this.canvas.addEventListener(event, handler, options);
        this.eventListeners.canvas[event] = { handler, options };
    }
    addDocumentEventListener(event, handler, options) {
        document.addEventListener(event, handler, options);
        this.eventListeners.document[event] = { handler, options };
    }
    open(keyframe, shot) {
        console.log("ImageEditor.open called with:", { keyframe, shot });
        if (!keyframe) {
            console.error("No keyframe provided to image editor");
            throw new Error("No keyframe provided to image editor");
        }
        if (!this.canvas || !this.ctx) {
            console.error("Canvas not properly initialized");
            throw new Error("Canvas not properly initialized");
        }
        if (!this.editorContainer) {
            console.error("Editor container not found");
            throw new Error("Editor container not found");
        }
        this.currentKeyframe = keyframe;
        this.currentShot = shot;
        // Set production dimensions
        if (shot && shot.production) {
            this.productionWidth = shot.production.width || 1920;
            this.productionHeight = shot.production.height || 1080;
        } else if (window.app && window.app.currentProduction) {
            this.productionWidth = window.app.currentProduction.width || 1920;
            this.productionHeight = window.app.currentProduction.height || 1080;
        }
        // Setup canvas dimensions
        this.canvas.width = this.productionWidth;
        this.canvas.height = this.productionHeight;
        console.log("Canvas dimensions set to:", this.productionWidth, "x", this.productionHeight);
        // Show the editor
        this.editorContainer.style.display = "flex";
        this.isOpen = true;
        // Reset zoom and pan
        this.zoom = 1;
        this.panX = 0;
        this.panY = 0;
        // Clear undo/redo stacks
        this.undoStack = [];
        this.redoStack = [];
        this.currentCanvasState = null;
        this.stateSaved = false;
        this.updateUndoRedoButtons();
        // Load existing image if available
        if (keyframe.sketch) {
            console.log("Loading existing sketch data");
            const img = new Image();
            img.onload = () => {
                this.ctx.drawImage(img, 0, 0);
                // Store original image data for cancel operation
                this.originalImageData = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
                // Save initial state for undo
                this.saveState();
            };
            img.src = keyframe.sketch;
        } else {
            // Clear canvas if no existing image
            console.log("Clearing canvas for new sketch");
            this.ctx.fillStyle = "#ffffff";
            this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
            // Store blank canvas as original
            this.originalImageData = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
            // Save initial state for undo
            this.saveState();
        }
        // Re-add canvas event listeners in case they were removed
        this.addCanvasEventListeners();
        // Update cursor and buttons
        this.updateCursor();
        this.updateToolIndicator();
        this.updateUndoRedoButtons();
        // Start cursor visibility tracking
        this.startCursorVisibilityTracking();
        // Show the tool indicator
        if (this.toolIndicator) {
            this.toolIndicator.style.display = "block";
        }
        // Fit canvas to view after a short delay
        setTimeout(() => {
            this.zoomToFit();
        }, 100);
        console.log("ImageEditor opened successfully");
    }
    startCursorVisibilityTracking() {
        // Reset cursor visibility state
        this.cursorVisible = true;
        this.lastMouseMoveTime = Date.now();

        // Clear any existing timeout
        if (this.cursorTimeout) {
            clearTimeout(this.cursorTimeout);
        }

        // Start tracking cursor visibility
        this.trackCursorVisibility();
    }
    trackCursorVisibility() {
        if (!this.isOpen) return;

        const now = Date.now();
        const timeSinceMove = now - this.lastMouseMoveTime;

        // Hide cursor after 2 seconds of inactivity
        if (this.cursorVisible && timeSinceMove > 2000) {
            this.cursorVisible = false;
            // Only hide the cursor, not the tool indicator
            this.canvas.style.cursor = "none";
        }

        // Continue tracking
        requestAnimationFrame(() => this.trackCursorVisibility());
    }
    handleMouseMove(e) {
        // Update last mouse movement time
        this.lastMouseMoveTime = Date.now();

        // Show cursor if it was hidden
        if (!this.cursorVisible) {
            this.cursorVisible = true;
            this.canvas.style.cursor = "crosshair";
        }

        // Update tool indicator position
        if (this.toolIndicator) {
            const container = this.canvas.parentElement;
            const containerRect = container.getBoundingClientRect();
            const scrollLeft = container.scrollLeft || 0;
            const scrollTop = container.scrollTop || 0;

            // Calculate position relative to container including scroll
            const x = e.clientX - containerRect.left + scrollLeft;
            const y = e.clientY - containerRect.top + scrollTop;

            // Position the tool indicator at the mouse position
            this.toolIndicator.style.left = `${x - this.toolIndicator.offsetWidth / 2}px`;
            this.toolIndicator.style.top = `${y - this.toolIndicator.offsetHeight / 2}px`;
            this.toolIndicator.style.display = "block";
        }

        // Reset the hide timeout
        if (this.cursorTimeout) {
            clearTimeout(this.cursorTimeout);
        }

        // Set timeout to hide cursor after 2 seconds of inactivity
        this.cursorTimeout = setTimeout(() => {
            if (this.cursorVisible) {
                this.cursorVisible = false;
                // Only hide the cursor, not the tool indicator
                this.canvas.style.cursor = "none";
            }
        }, 2000);
    }
    updateUndoRedoButtons() {
        if (this.cachedElements.undoBtn)
            this.cachedElements.undoBtn.disabled = this.undoStack.length === 0;
        if (this.cachedElements.redoBtn)
            this.cachedElements.redoBtn.disabled = this.redoStack.length === 0;
    }
    loadImage(imageData) {
        const img = new Image();
        img.onload = () => {
            this.ctx.drawImage(img, 0, 0);
        };
        img.src = imageData;
    }
    saveState() {
        // If we have a current state, save it to undo stack
        if (this.currentCanvasState) {
            this.undoStack.push(this.currentCanvasState);
            // Limit undo stack size
            if (this.undoStack.length > this.maxUndoSteps) {
                this.undoStack.shift();
            }
        }
        // Save current canvas state
        this.currentCanvasState = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
        // Clear redo stack when new state is saved
        this.redoStack = [];
        // Update button states
        this.updateUndoRedoButtons();
    }
    undo() {
        if (this.undoStack.length === 0) return;
        // Save current state for redo
        this.redoStack.push(this.currentCanvasState);
        // Get the last state from undo stack
        const previousState = this.undoStack.pop();
        // Apply the previous state to canvas
        this.ctx.putImageData(previousState, 0, 0);
        this.currentCanvasState = previousState;
        // Update button states
        this.updateUndoRedoButtons();
    }
    redo() {
        if (this.redoStack.length === 0) return;
        // Save current state for undo
        this.undoStack.push(this.currentCanvasState);
        // Get the next state from redo stack
        const nextState = this.redoStack.pop();
        // Apply the next state to canvas
        this.ctx.putImageData(nextState, 0, 0);
        this.currentCanvasState = nextState;
        // Update button states
        this.updateUndoRedoButtons();
    }
    startDrawing(e) {
        if (e.button !== 0) return; // Only left mouse button
        if (this.isDrawing) return; // Prevent re-entry
        // Set drawing state first
        this.isDrawing = true;
        this.stateSaved = false; // Reset state saved flag
        // Setup brush properties before starting to draw
        this.setupBrush();
        // Get actual canvas coordinates
        const coords = this.getCanvasCoordinates(e);

        if (this.tool === "eraser") {
            this.drawSquareErase(coords.x, coords.y);
        } else {
            // Draw a circle for the initial dot, centered on cursor position
            this.ctx.beginPath();
            this.ctx.arc(coords.x, coords.y, this.brushSize / 2, 0, Math.PI * 2);
            this.ctx.fill();
            // Start new path at current position for continued drawing
            this.ctx.beginPath();
            this.ctx.moveTo(coords.x, coords.y);
        }
    }
    draw(e) {
        if (!this.isDrawing) return;
        // Save state only once per stroke, and do it asynchronously to avoid interruption
        if (!this.stateSaved) {
            this.stateSaved = true;
            // Use requestAnimationFrame to avoid blocking the drawing process
            requestAnimationFrame(() => {
                this.saveState();
            });
        }
        // Get actual canvas coordinates
        const coords = this.getCanvasCoordinates(e);

        if (this.tool === "eraser") {
            this.drawSquareErase(coords.x, coords.y);
        } else {
            // Continue the current path
            this.ctx.lineTo(coords.x, coords.y);
            this.ctx.stroke();
            // Important: Don't begin new path here
        }
    }
    stopDrawing() {
        if (!this.isDrawing) return;
        this.isDrawing = false;
        this.ctx.beginPath(); // End current path
        // Save state at the end of the stroke if it hasn't been saved yet
        if (!this.stateSaved) {
            this.saveState();
        }
    }
    // Touch event handlers
    handleTouchStart(e) {
        e.preventDefault();
        
        if (e.touches.length === 2) {
            // Two finger touch - start pinch zoom and cancel any pending drawing
            if (this.touchStartTimeout) {
                clearTimeout(this.touchStartTimeout);
                this.touchStartTimeout = null;
            }
            this.startPinchZoom(e);
            return;
        }
        
        // Only handle single touch for drawing
        if (e.touches.length !== 1) {
            return;
        }
        
        // Get touch coordinates immediately for accurate positioning
        const touch = e.touches[0];
        const coords = this.getTouchCoordinates(touch);
        
        // Store the touch info for potential drawing
        this.pendingTouch = {
            coords: coords,
            timestamp: Date.now()
        };
        
        // Add a small delay to distinguish between single touch and start of pinch
        this.touchStartTimeout = setTimeout(() => {
            // Only start drawing if we still have just one touch
            if (e.touches.length === 1 && !this.isPinching) {
                this.startSingleTouchDrawing(this.pendingTouch.coords);
            }
            this.touchStartTimeout = null;
        }, 50); // 50ms delay to detect pinch gestures
    }
    startSingleTouchDrawing(coords) {
        // Set touch drawing state
        this.isTouchDrawing = true;
        this.isDrawing = true;
        this.stateSaved = false; // Reset state saved flag
        
        // Setup brush properties before starting to draw
        this.setupBrush();
        
        // Store last touch position
        this.lastTouchX = coords.x;
        this.lastTouchY = coords.y;

        if (this.tool === "eraser") {
            this.drawSquareErase(coords.x, coords.y);
        } else {
            // Draw a circle for the initial dot, centered on touch position
            this.ctx.beginPath();
            this.ctx.arc(coords.x, coords.y, this.brushSize / 2, 0, Math.PI * 2);
            this.ctx.fill();
            // Start new path at current position for continued drawing
            this.ctx.beginPath();
            this.ctx.moveTo(coords.x, coords.y);
        }
    }

    handleTouchMove(e) {
        e.preventDefault();
        
        if (e.touches.length === 2) {
            // Two finger touch - handle pinch zoom and cancel any pending drawing
            if (this.touchStartTimeout) {
                clearTimeout(this.touchStartTimeout);
                this.touchStartTimeout = null;
            }
            if (this.isPinching) {
                this.handlePinchZoom(e);
            }
            return;
        }
        
        // Only handle single touch for drawing
        if (e.touches.length !== 1 || !this.isTouchDrawing) return;
        // Save state only once per stroke, and do it asynchronously to avoid interruption
        if (!this.stateSaved) {
            this.stateSaved = true;
            // Use requestAnimationFrame to avoid blocking the drawing process
            requestAnimationFrame(() => {
                this.saveState();
            });
        }
        // Get touch coordinates
        const touch = e.touches[0];
        const coords = this.getTouchCoordinates(touch);

        if (this.tool === "eraser") {
            this.drawSquareErase(coords.x, coords.y);
        } else {
            // Continue the current path
            this.ctx.lineTo(coords.x, coords.y);
            this.ctx.stroke();
            // Important: Don't begin new path here
        }

        // Store last touch position
        this.lastTouchX = coords.x;
        this.lastTouchY = coords.y;
    }
    handleTouchEnd(e) {
        e.preventDefault();
        
        // Clear any pending touch start timeout
        if (this.touchStartTimeout) {
            clearTimeout(this.touchStartTimeout);
            this.touchStartTimeout = null;
        }
        
        // If we were pinch zooming, stop it
        if (this.isPinching) {
            this.stopPinchZoom();
            return;
        }
        
        if (!this.isTouchDrawing) return;
        this.isTouchDrawing = false;
        this.isDrawing = false;
        this.ctx.beginPath(); // End current path
        // Save state at the end of the stroke if it hasn't been saved yet
        if (!this.stateSaved) {
            this.saveState();
        }
    }
    // Pinch zoom and two-finger panning handlers
    startPinchZoom(e) {
        if (e.touches.length !== 2) return;
        
        this.isPinching = true;
        this.isTouchDrawing = false; // Stop any drawing
        this.isDrawing = false;
        
        const touch1 = e.touches[0];
        const touch2 = e.touches[1];
        
        // Calculate initial distance between fingers for zoom
        const dx = touch1.clientX - touch2.clientX;
        const dy = touch1.clientY - touch2.clientY;
        this.lastPinchDistance = Math.sqrt(dx * dx + dy * dy);
        
        // Calculate center point between fingers for zoom
        const container = this.canvas.parentElement;
        const containerRect = container.getBoundingClientRect();
        
        this.pinchCenterX = (touch1.clientX + touch2.clientX) / 2 - containerRect.left;
        this.pinchCenterY = (touch1.clientY + touch2.clientY) / 2 - containerRect.top;
        
        // Add current scroll position
        const scrollLeft = container.scrollLeft || 0;
        const scrollTop = container.scrollTop || 0;
        this.pinchCenterX += scrollLeft;
        this.pinchCenterY += scrollTop;
        
        // Store initial center position for panning
        this.lastPinchCenterX = this.pinchCenterX;
        this.lastPinchCenterY = this.pinchCenterY;
    }
    
    handlePinchZoom(e) {
        if (!this.isPinching || e.touches.length !== 2) return;
        
        const touch1 = e.touches[0];
        const touch2 = e.touches[1];
        
        // Calculate current center point for panning
        const container = this.canvas.parentElement;
        const containerRect = container.getBoundingClientRect();
        
        const currentCenterX = (touch1.clientX + touch2.clientX) / 2 - containerRect.left;
        const currentCenterY = (touch1.clientY + touch2.clientY) / 2 - containerRect.top;
        
        // Add current scroll position
        const scrollLeft = container.scrollLeft || 0;
        const scrollTop = container.scrollTop || 0;
        const absoluteCenterX = currentCenterX + scrollLeft;
        const absoluteCenterY = currentCenterY + scrollTop;
        
        // Handle panning - apply movement of center point to pan
        if (this.lastPinchCenterX !== undefined && this.lastPinchCenterY !== undefined) {
            const panDeltaX = absoluteCenterX - this.lastPinchCenterX;
            const panDeltaY = absoluteCenterY - this.lastPinchCenterY;
            
            this.panX += panDeltaX;
            this.panY += panDeltaY;
            
            // Update pinch center to account for the pan change
            this.pinchCenterX += panDeltaX;
            this.pinchCenterY += panDeltaY;
        }
        
        // Handle zoom
        const dx = touch1.clientX - touch2.clientX;
        const dy = touch1.clientY - touch2.clientY;
        const currentDistance = Math.sqrt(dx * dx + dy * dy);
        
        if (this.lastPinchDistance > 0) {
            // Calculate scale factor
            const scaleFactor = currentDistance / this.lastPinchDistance;
            const oldZoom = this.zoom;
            
            // Apply zoom with limits
            this.zoom = Math.min(Math.max(this.zoom * scaleFactor, 0.1), 5.0);
            
            // Only adjust pan if zoom actually changed
            if (this.zoom !== oldZoom) {
                // Calculate canvas coordinates of pinch center before zoom
                const canvasX = (this.pinchCenterX - this.panX) / oldZoom;
                const canvasY = (this.pinchCenterY - this.panY) / oldZoom;
                
                // Adjust pan to keep the pinch center point stationary during zoom
                this.panX = this.pinchCenterX - canvasX * this.zoom;
                this.panY = this.pinchCenterY - canvasY * this.zoom;
            }
        }
        
        // Update stored values for next calculation
        this.lastPinchDistance = currentDistance;
        this.lastPinchCenterX = absoluteCenterX;
        this.lastPinchCenterY = absoluteCenterY;
        
        // Apply the combined zoom and pan changes
        this.applyZoom();
    }
    
    stopPinchZoom() {
        this.isPinching = false;
        this.lastPinchDistance = 0;
        this.lastPinchCenterX = undefined;
        this.lastPinchCenterY = undefined;
    }
    getTouchCoordinates(touch) {
        const container = this.canvas.parentElement;
        const containerRect = container.getBoundingClientRect();
        // Get touch position relative to the container
        const touchX = touch.clientX - containerRect.left;
        const touchY = touch.clientY - containerRect.top;
        // Add current scroll position to get absolute position within the scrollable area
        const scrollLeft = container.scrollLeft || 0;
        const scrollTop = container.scrollTop || 0;
        const absoluteTouchX = touchX + scrollLeft;
        const absoluteTouchY = touchY + scrollTop;
        // Convert to canvas coordinates by accounting for zoom and pan
        const canvasX = (absoluteTouchX - this.panX) / this.zoom;
        const canvasY = (absoluteTouchY - this.panY) / this.zoom;
        return { x: Math.round(canvasX), y: Math.round(canvasY) };
    }
    updateMousePosition(e) {
        const rect = this.canvas.getBoundingClientRect();
        this.lastMouseX = e.clientX - rect.left;
        this.lastMouseY = e.clientY - rect.top;
    }
    getCanvasCoordinates(e) {
        const container = this.canvas.parentElement;
        const containerRect = container.getBoundingClientRect();
        // Get mouse position relative to the container
        const mouseX = e.clientX - containerRect.left;
        const mouseY = e.clientY - containerRect.top;
        // Add current scroll position to get absolute position within the scrollable area
        const scrollLeft = container.scrollLeft || 0;
        const scrollTop = container.scrollTop || 0;
        const absoluteMouseX = mouseX + scrollLeft;
        const absoluteMouseY = mouseY + scrollTop;
        // Convert to canvas coordinates by accounting for zoom and pan
        const canvasX = (absoluteMouseX - this.panX) / this.zoom;
        const canvasY = (absoluteMouseY - this.panY) / this.zoom;
        return { x: Math.round(canvasX), y: Math.round(canvasY) };
    }
    setupBrush() {
        if (this.tool === "eraser") {
            this.ctx.globalCompositeOperation = "destination-out";
            this.ctx.strokeStyle = "#000000"; // Color doesn't matter for destination-out
            this.ctx.fillStyle = "#000000"; // Color doesn't matter for destination-out
        } else {
            this.ctx.globalCompositeOperation = "source-over";
            this.ctx.strokeStyle = this.color;
            this.ctx.fillStyle = this.color;
        }
        this.ctx.lineWidth = this.brushSize;
        this.ctx.lineCap = "round";
        this.ctx.lineJoin = "round";
    }
    drawSquareErase(x, y) {
        const size = this.brushSize;
        const oldCompositeOperation = this.ctx.globalCompositeOperation;
        this.ctx.globalCompositeOperation = "destination-out";
        this.ctx.fillStyle = "#000000"; // Color doesn't matter for destination-out
        // Draw centered square
        this.ctx.fillRect(x - size / 2, y - size / 2, size, size);
        this.ctx.globalCompositeOperation = oldCompositeOperation;
    }
    selectTool(tool) {
        // Don't update UI if we're switching due to eraser detection
        if (this.isEraserActive && tool === "eraser") return;
        this.tool = tool;
        // Update UI
        this.cachedElements.toolButtons.forEach((btn) => {
            btn.classList.toggle("active", btn.dataset.tool === tool);
        });
        this.updateCursor();
        this.updateToolIndicator();
    }
    startPanning(e) {
        this.isPanning = true;
        this.lastPanX = e.clientX;
        this.lastPanY = e.clientY;
        // Change cursor to grabbing
        this.canvas.style.cursor = "grabbing";
        const handlePanMove = (e) => {
            if (!this.isPanning) return;
            const deltaX = e.clientX - this.lastPanX;
            const deltaY = e.clientY - this.lastPanY;
            // Update pan position instead of scroll position
            this.panX += deltaX;
            this.panY += deltaY;
            // Apply the new pan position
            this.applyZoom();
            this.lastPanX = e.clientX;
            this.lastPanY = e.clientY;
        };
        const handlePanEnd = () => {
            this.isPanning = false;
            this.updateCursor(); // Restore normal cursor
            document.removeEventListener("mousemove", handlePanMove);
            document.removeEventListener("mouseup", handlePanEnd);
        };
        document.addEventListener("mousemove", handlePanMove);
        document.addEventListener("mouseup", handlePanEnd);
    }
    updateCursor() {
        if (!this.canvas || this.isPanning) return;

        // Set cursor to crosshair
        this.canvas.style.cursor = "crosshair";
    }
    updateToolIndicator() {
        if (!this.canvas || !this.toolIndicator) return;

        // Calculate the actual size of the brush on screen
        // This ensures the tool indicator represents the actual brush size on the canvas
        const actualBrushSize = this.brushSize * this.zoom;

        // Create tool indicator canvas with a reasonable size limit
        // We cap it at 64px to prevent it from becoming too large
        const indicatorSize = Math.max(1, Math.min(actualBrushSize, 64));

        // Check if we have a cached tool indicator for this tool and size
        const cacheKey = `${this.tool}-${indicatorSize}`;
        if (this.cursorCache[cacheKey]) {
            this.toolIndicator.style.backgroundImage = `url(${this.cursorCache[cacheKey]})`;
            this.toolIndicator.style.width = `${indicatorSize}px`;
            this.toolIndicator.style.height = `${indicatorSize}px`;
            return;
        }

        const indicatorCanvas = document.createElement("canvas");
        indicatorCanvas.width = indicatorSize;
        indicatorCanvas.height = indicatorSize;
        const ctx = indicatorCanvas.getContext("2d");

        if (this.tool === "eraser") {
            // Draw semi-transparent square to show affected area
            ctx.fillStyle = "rgba(0, 0, 0, 0.3)";
            ctx.fillRect(0, 0, indicatorSize, indicatorSize);
        } else {
            // Draw semi-transparent circle to show affected area
            ctx.fillStyle = "rgba(0, 0, 0, 0.3)";
            ctx.beginPath();
            ctx.arc(indicatorSize / 2, indicatorSize / 2, indicatorSize / 2, 0, Math.PI * 2);
            ctx.fill();
        }

        const dataURL = indicatorCanvas.toDataURL();

        // Cache the tool indicator
        this.cursorCache[cacheKey] = dataURL;

        // Apply the tool indicator
        this.toolIndicator.style.backgroundImage = `url(${dataURL})`;
        this.toolIndicator.style.width = `${indicatorSize}px`;
        this.toolIndicator.style.height = `${indicatorSize}px`;
    }
    zoomIn() {
        const oldZoom = this.zoom;
        this.zoom = Math.min(this.zoom * 1.2, 5.0);
        // Adjust pan to zoom towards center
        if (this.zoom !== oldZoom) {
            const container = this.canvas.parentElement;
            const containerRect = container.getBoundingClientRect();
            // Calculate center of container in canvas coordinates
            const centerX = containerRect.width / 2;
            const centerY = containerRect.height / 2;
            // Calculate the change in zoom
            const zoomChange = this.zoom / oldZoom;
            // Adjust pan to zoom towards the center
            this.panX = centerX - (centerX - this.panX) * zoomChange;
            this.panY = centerY - (centerY - this.panY) * zoomChange;
        }
        this.applyZoom();
    }
    zoomOut() {
        const oldZoom = this.zoom;
        this.zoom = Math.max(this.zoom / 1.2, 0.1);
        // Adjust pan to zoom towards center
        if (this.zoom !== oldZoom) {
            const container = this.canvas.parentElement;
            const containerRect = container.getBoundingClientRect();
            // Calculate center of container in canvas coordinates
            const centerX = containerRect.width / 2;
            const centerY = containerRect.height / 2;
            // Calculate the change in zoom
            const zoomChange = this.zoom / oldZoom;
            // Adjust pan to zoom towards the center
            this.panX = centerX - (centerX - this.panX) * zoomChange;
            this.panY = centerY - (centerY - this.panY) * zoomChange;
        }
        this.applyZoom();
    }
    zoomToFit() {
        const container = this.canvas.parentElement;
        if (!container) return;
        // Force a reflow to ensure we get accurate dimensions
        container.offsetHeight;
        // Reset overflow to get true container dimensions
        container.style.overflowX = "hidden";
        container.style.overflowY = "hidden";
        // Force another reflow
        container.offsetHeight;
        // Get container dimensions
        const containerRect = container.getBoundingClientRect();
        const padding = 20; // Small padding
        const availableWidth = containerRect.width - padding * 2;
        const availableHeight = containerRect.height - padding * 2;
        // Calculate scale to fit both dimensions
        const scaleX = availableWidth / this.canvas.width;
        const scaleY = availableHeight / this.canvas.height;
        this.zoom = Math.min(scaleX, scaleY, 1); // Don't zoom beyond 100% for fit
        // Center the canvas
        this.panX = (containerRect.width - this.canvas.width * this.zoom) / 2;
        this.panY = (containerRect.height - this.canvas.height * this.zoom) / 2;
        // Reset scroll position
        container.scrollLeft = 0;
        container.scrollTop = 0;
        this.applyZoom();
    }
    zoomToNormal() {
        const container = this.canvas.parentElement;
        if (!container) return;
        // Set zoom to 100% (1.0)
        this.zoom = 1.0;
        // Get container dimensions
        const containerRect = container.getBoundingClientRect();
        // Center the canvas in the container
        this.panX = (containerRect.width - this.canvas.width) / 2;
        this.panY = (containerRect.height - this.canvas.height) / 2;
        // Reset scroll position
        container.scrollLeft = 0;
        container.scrollTop = 0;
        this.applyZoom();
    }
    applyZoom() {
        if (!this.canvas) return;
        const container = this.canvas.parentElement;
        if (!container) return;
        // Force a reflow to ensure we get accurate dimensions
        container.offsetHeight;
        // Get container dimensions
        const containerRect = container.getBoundingClientRect();
        const scaledWidth = this.canvas.width * this.zoom;
        const scaledHeight = this.canvas.height * this.zoom;
        // Determine scrollbar needs
        const needsHorizontalScroll = scaledWidth > containerRect.width;
        const needsVerticalScroll = scaledHeight > containerRect.height;
        // Set overflow based on needs
        container.style.overflowX = needsHorizontalScroll ? "auto" : "hidden";
        container.style.overflowY = needsVerticalScroll ? "auto" : "hidden";
        // Force another reflow after changing overflow
        container.offsetHeight;
        // Apply transform
        this.canvas.style.transform = `translate(${this.panX}px, ${this.panY}px) scale(${this.zoom})`;
        this.canvas.style.transformOrigin = "0 0";
        // Update zoom level display
        this.updateZoomDisplay();
        // Update cursor to reflect new zoom level
        this.updateCursor();
        this.updateToolIndicator();
    }
    updateZoomDisplay() {
        if (this.cachedElements.zoomLevel) {
            this.cachedElements.zoomLevel.textContent = `${Math.round(this.zoom * 100)}%`;
        }
    }
    clearCanvas() {
        this.showCustomConfirmDialog(
            "Clear Canvas",
            "Are you sure you want to clear the canvas?",
            () => {
                // Save state before clearing so undo can restore the original
                this.saveState();
                this.ctx.fillStyle = "#ffffff";
                this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
            },
        );
    }
    showCustomConfirmDialog(title, message, onConfirm) {
        // Remove any existing confirm dialogs first
        const existingDialog = document.querySelector(".confirm-dialog-overlay");
        if (existingDialog) {
            existingDialog.remove();
        }
        const confirmOverlay = document.createElement("div");
        confirmOverlay.className = "confirm-dialog-overlay";
        confirmOverlay.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background-color: rgba(0,0,0,0.7);
            z-index: 2147483647;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 1rem;
        `;
        const dialogContent = `
            <div class="confirm-dialog" style="
                background-color: white;
                border-radius: 0.5rem;
                max-width: 400px;
                width: 100%;
                box-shadow: 0 4px 20px rgba(0,0,0,0.5);
                position: relative;
                z-index: 2147483647;
            ">
                <div class="modal-header confirm-header" style="
                    background-color: #3498db;
                    color: white;
                    padding: 1rem 1.5rem;
                    border-radius: 0.5rem 0.5rem 0 0;
                    display: flex;
                    align-items: center;
                    gap: 0.75rem;
                ">
                    <img src="favicon.svg" alt="StoryboardForge" class="confirm-icon" style="width: 1.25rem; height: 1.25rem; flex-shrink: 0;">
                    <h2 style="font-size: 1.25rem; margin: 0;">${title}</h2>
                </div>
                <div class="modal-body" style="padding: 1.5rem;">
                    <p style="margin-bottom: 1.5rem; color: black;">${message}</p>
                    <div class="form-actions" style="display: flex; gap: 1rem; justify-content: flex-end;">
                        <button type="button" class="btn-confirm" style="
                            padding: 0.5rem 1rem;
                            border: none;
                            border-radius: 0.25rem;
                            cursor: pointer;
                            font-size: 1rem;
                            background-color: #3498db;
                            color: white;
                        ">Yes</button>
                        <button type="button" class="btn-cancel" style="
                            padding: 0.5rem 1rem;
                            border: none;
                            border-radius: 0.25rem;
                            cursor: pointer;
                            font-size: 1rem;
                            background-color: #95a5a6;
                            color: white;
                        ">No</button>
                    </div>
                </div>
            </div>
        `;
        confirmOverlay.innerHTML = dialogContent;
        // Determine where to append the dialog
        const fullscreenElement = document.fullscreenElement;
        if (fullscreenElement) {
            // If in fullscreen mode, append to the fullscreen element
            fullscreenElement.appendChild(confirmOverlay);
        } else {
            // Otherwise, append to the body
            document.body.appendChild(confirmOverlay);
        }
        const dialog = confirmOverlay.querySelector(".confirm-dialog");
        const confirmBtn = dialog.querySelector(".btn-confirm");
        const cancelBtn = dialog.querySelector(".btn-cancel");
        const handleConfirm = (e) => {
            e.preventDefault();
            e.stopPropagation();
            confirmOverlay.remove();
            document.removeEventListener("keydown", handleKeyboard);
            onConfirm();
        };
        const handleCancel = (e) => {
            e.preventDefault();
            e.stopPropagation();
            confirmOverlay.remove();
            document.removeEventListener("keydown", handleKeyboard);
        };
        confirmBtn.addEventListener("click", handleConfirm);
        cancelBtn.addEventListener("click", handleCancel);
        const handleKeyboard = (e) => {
            if (e.key === "Enter") {
                handleConfirm(e);
            } else if (e.key === "Escape") {
                handleCancel(e);
            }
        };
        document.addEventListener("keydown", handleKeyboard);
        confirmOverlay.addEventListener("click", (e) => {
            e.stopPropagation();
        });
        dialog.addEventListener("click", (e) => {
            e.stopPropagation();
        });
    }
    saveImage() {
        if (!this.currentKeyframe) {
            console.error("No keyframe to save");
            return;
        }
        // Save current canvas state to a data URL
        const dataURL = this.canvas.toDataURL("image/png");
        // DON'T modify the original keyframe object directly
        // Instead, only store the new image data for the modal to use
        if (window.app) {
            window.app.currentKeyframeImage = dataURL;
        }
        // Close the editor
        this.close();
    }
    cancelEdit() {
        this.showCustomConfirmDialog(
            "Cancel Edit",
            "Cancel editing? Any unsaved changes will be lost.",
            () => {
                if (this.originalImageData) {
                    this.ctx.putImageData(this.originalImageData, 0, 0);
                }
                // Clear all temporary image data on cancel
                if (window.app) {
                    window.app.currentKeyframeImage = null;
                    window.app.pendingKeyframeChanges = null;
                    window.app.originalKeyframeImage = null;
                }
                // Close the editor
                this.close();
                this.returnToModal();
            },
        );
    }
    returnToModal() {
        // The original modal should still be open behind the editor
        // The modal will automatically show the updated image data if it was saved
    }
    close() {
        if (document.fullscreenElement) {
            document.exitFullscreen().catch((err) => {
                // Ignore errors on exit
            });
        }
        this.removeEventListeners();
        this.isOpen = false;
        this.editorContainer.style.display = "none";
        document.body.style.overflow = "";
        this.isDrawing = false;
        this.isTouchDrawing = false;
        this.isPanning = false;
        this.isPinching = false;
        // Reset eraser state
        this.isEraserActive = false;

        // Clear cursor timeout
        if (this.cursorTimeout) {
            clearTimeout(this.cursorTimeout);
            this.cursorTimeout = null;
        }

        // Hide the tool indicator
        if (this.toolIndicator) {
            this.toolIndicator.style.display = "none";
        }

        if (window.app && window.app.currentKeyframeImage) {
            const imageContainer = document.querySelector("#imageSection .keyframe-image-container");
            if (imageContainer) {
                const aspectRatio = window.app.currentProduction
                    ? window.app.currentProduction.width / window.app.currentProduction.height
                    : 16 / 9;
                imageContainer.innerHTML = `
                <img class="keyframe-image" src="${window.app.currentKeyframeImage}" alt="Keyframe" style="width: 100%; height: 100%; object-fit: contain;">
                <div class="image-actions">
                    <button type="button" class="image-btn edit" title="Edit Image">
                        <img src="images/edit.svg" alt="Edit">
                    </button>
                    <button type="button" class="image-btn load" title="Load Image">
                        <img src="images/upload.svg" alt="Upload">
                    </button>
                    <button type="button" class="image-btn save" title="Save Image">
                        <img src="images/download.svg" alt="Download">
                    </button>
                    <button type="button" class="image-btn delete" title="Delete Image">
                        <img src="images/trash.svg" alt="Delete">
                    </button>
                </div>
            `;
                if (window.app.addModalImageActionListeners) {
                    window.app.addModalImageActionListeners();
                }
                if (window.app.replaceIcons) {
                    window.app.replaceIcons();
                }
            }
        }
        this.currentKeyframe = null;
        this.currentShot = null;
        this.originalImageData = null;
    }
    toggleFullscreen() {
        if (!this.editorContainer) return;
        const button = this.editorContainer.querySelector("#toggleFullscreen img");
        // Add fullscreen change event listener if not already added
        if (!this.fullscreenChangeHandler) {
            this.fullscreenChangeHandler = () => {
                if (button) {
                    button.src = document.fullscreenElement
                        ? "images/minimize.svg"
                        : "images/maximize.svg";
                }
                // Recalculate zoom and fit after fullscreen change
                setTimeout(() => {
                    this.zoomToFit();
                }, 100);
            };
            document.addEventListener("fullscreenchange", this.fullscreenChangeHandler);
        }
        try {
            if (!document.fullscreenElement) {
                this.editorContainer.requestFullscreen();
            } else {
                document.exitFullscreen();
            }
        } catch (err) {
            console.error(`Error toggling fullscreen: ${err.message}`);
        }
    }
    removeEventListeners() {
        // Remove canvas event listeners
        if (this.canvas) {
            Object.entries(this.eventListeners.canvas).forEach(([event, { handler, options }]) => {
                this.canvas.removeEventListener(event, handler, options);
            });
            this.eventListeners.canvas = {};
        }
        // Remove document event listeners
        Object.entries(this.eventListeners.document).forEach(([event, { handler, options }]) => {
            document.removeEventListener(event, handler, options);
        });
        this.eventListeners.document = {};
        // Remove wheel handler
        if (this.canvas && this.wheelHandler) {
            this.canvas.removeEventListener("wheel", this.wheelHandler);
            this.wheelHandler = null;
        }
        // Remove pan handler
        if (this.canvas && this.panHandler) {
            this.canvas.removeEventListener("mousedown", this.panHandler);
            this.panHandler = null;
        }
        // Remove keyboard handler
        if (this.handleKeydown) {
            document.removeEventListener("keydown", this.handleKeydown);
            this.handleKeydown = null;
        }
        // Remove fullscreen handler if it exists
        if (this.fullscreenChangeHandler) {
            document.removeEventListener("fullscreenchange", this.fullscreenChangeHandler);
            this.fullscreenChangeHandler = null;
        }
    }
}
