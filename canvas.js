// Canvas drawing functionality for keyframes
class CanvasManager {
  constructor() {
    this.currentCanvas = null;
    this.currentContext = null;
    this.isDrawing = false;
    this.brushSize = 2;
    this.brushColor = '#000000';
    this.tool = 'pen'; // pen, eraser
  }

  // Initialize canvas for drawing
  initCanvas(canvas, width = 400, height = 300) {
    this.currentCanvas = canvas;
    this.currentContext = canvas.getContext('2d');
    
    // Set canvas size
    canvas.width = width;
    canvas.height = height;
    
    // Fill with white background
    this.clearCanvas();
    
    // Add event listeners
    this.addEventListeners();
  }

  // Clear canvas with white background
  clearCanvas() {
    if (!this.currentContext) return;
    
    this.currentContext.fillStyle = '#ffffff';
    this.currentContext.fillRect(0, 0, this.currentCanvas.width, this.currentCanvas.height);
  }

  // Add drawing event listeners
  addEventListeners() {
    if (!this.currentCanvas) return;
    
    const canvas = this.currentCanvas;
    const ctx = this.currentContext;
    
    // Mouse events
    canvas.addEventListener('mousedown', (e) => this.startDrawing(e));
    canvas.addEventListener('mousemove', (e) => this.draw(e));
    canvas.addEventListener('mouseup', () => this.stopDrawing());
    canvas.addEventListener('mouseout', () => this.stopDrawing());
    
    // Touch events for mobile
    canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const touch = e.touches[0];
      const mouseEvent = new MouseEvent('mousedown', {
        clientX: touch.clientX,
        clientY: touch.clientY
      });
      canvas.dispatchEvent(mouseEvent);
    });
    
    canvas.addEventListener('touchmove', (e) => {
      e.preventDefault();
      const touch = e.touches[0];
      const mouseEvent = new MouseEvent('mousemove', {
        clientX: touch.clientX,
        clientY: touch.clientY
      });
      canvas.dispatchEvent(mouseEvent);
    });
    
    canvas.addEventListener('touchend', (e) => {
      e.preventDefault();
      const mouseEvent = new MouseEvent('mouseup', {});
      canvas.dispatchEvent(mouseEvent);
    });
  }

  // Get mouse position relative to canvas
  getMousePos(e) {
    const rect = this.currentCanvas.getBoundingClientRect();
    const scaleX = this.currentCanvas.width / rect.width;
    const scaleY = this.currentCanvas.height / rect.height;
    
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  }

  // Start drawing
  startDrawing(e) {
    this.isDrawing = true;
    const pos = this.getMousePos(e);
    
    this.currentContext.beginPath();
    this.currentContext.moveTo(pos.x, pos.y);
    
    // Set drawing properties
    this.currentContext.lineWidth = this.brushSize;
    this.currentContext.lineCap = 'round';
    this.currentContext.lineJoin = 'round';
    
    if (this.tool === 'eraser') {
      this.currentContext.globalCompositeOperation = 'destination-out';
    } else {
      this.currentContext.globalCompositeOperation = 'source-over';
      this.currentContext.strokeStyle = this.brushColor;
    }
  }

  // Draw
  draw(e) {
    if (!this.isDrawing) return;
    
    const pos = this.getMousePos(e);
    
    this.currentContext.lineTo(pos.x, pos.y);
    this.currentContext.stroke();
  }

  // Stop drawing
  stopDrawing() {
    if (!this.isDrawing) return;
    
    this.isDrawing = false;
    this.currentContext.beginPath();
  }

  // Set brush size
  setBrushSize(size) {
    this.brushSize = size;
  }

  // Set brush color
  setBrushColor(color) {
    this.brushColor = color;
  }

  // Set tool
  setTool(tool) {
    this.tool = tool;
  }

  // Get canvas as base64 image
  getCanvasImage() {
    if (!this.currentCanvas) return null;
    return this.currentCanvas.toDataURL('image/png');
  }

  // Load image into canvas
  loadImageToCanvas(imageSrc, callback) {
    if (!this.currentCanvas) return;
    
    const img = new Image();
    img.onload = () => {
      // Clear canvas first
      this.clearCanvas();
      
      // Calculate scaling to fit image in canvas
      const canvasAspect = this.currentCanvas.width / this.currentCanvas.height;
      const imageAspect = img.width / img.height;
      
      let drawWidth, drawHeight, drawX, drawY;
      
      if (imageAspect > canvasAspect) {
        // Image is wider than canvas ratio
        drawWidth = this.currentCanvas.width;
        drawHeight = this.currentCanvas.width / imageAspect;
        drawX = 0;
        drawY = (this.currentCanvas.height - drawHeight) / 2;
      } else {
        // Image is taller than canvas ratio
        drawHeight = this.currentCanvas.height;
        drawWidth = this.currentCanvas.height * imageAspect;
        drawX = (this.currentCanvas.width - drawWidth) / 2;
        drawY = 0;
      }
      
      this.currentContext.drawImage(img, drawX, drawY, drawWidth, drawHeight);
      
      if (callback) callback();
    };
    
    img.onerror = () => {
      console.error('Failed to load image');
      if (callback) callback();
    };
    
    img.src = imageSrc;
  }

  // Resize canvas
  resizeCanvas(width, height) {
    if (!this.currentCanvas) return;
    
    // Save current image data
    const imageData = this.currentContext.getImageData(0, 0, this.currentCanvas.width, this.currentCanvas.height);
    
    // Resize canvas
    this.currentCanvas.width = width;
    this.currentCanvas.height = height;
    
    // Clear with white background
    this.clearCanvas();
    
    // Restore image data (this will stretch/compress to fit new size)
    this.currentContext.putImageData(imageData, 0, 0);
  }

  // Create thumbnail from canvas
  createThumbnail(maxWidth = 150, maxHeight = 100) {
    if (!this.currentCanvas) return null;
    
    const thumbnailCanvas = document.createElement('canvas');
    const thumbnailCtx = thumbnailCanvas.getContext('2d');
    
    // Calculate thumbnail dimensions
    const originalAspect = this.currentCanvas.width / this.currentCanvas.height;
    const maxAspect = maxWidth / maxHeight;
    
    let thumbWidth, thumbHeight;
    
    if (originalAspect > maxAspect) {
      thumbWidth = maxWidth;
      thumbHeight = maxWidth / originalAspect;
    } else {
      thumbHeight = maxHeight;
      thumbWidth = maxHeight * originalAspect;
    }
    
    thumbnailCanvas.width = thumbWidth;
    thumbnailCanvas.height = thumbHeight;
    
    // Draw scaled image
    thumbnailCtx.drawImage(this.currentCanvas, 0, 0, thumbWidth, thumbHeight);
    
    return thumbnailCanvas.toDataURL('image/png');
  }

  // Initialize drawing controls for modal
  initDrawingControls(container) {
    const controlsHTML = `
      <div class="canvas-controls">
        <button type="button" class="btn btn-secondary" data-tool="pen" title="Pen">
          <i data-feather="edit-3"></i>
        </button>
        <button type="button" class="btn btn-secondary" data-tool="eraser" title="Eraser">
          <i data-feather="square"></i>
        </button>
        <input type="color" class="color-picker" value="#000000" title="Brush Color">
        <input type="range" class="brush-size" min="1" max="20" value="2" title="Brush Size">
        <button type="button" class="btn btn-secondary" id="clearCanvas" title="Clear Canvas">
          <i data-feather="trash"></i>
        </button>
      </div>
    `;
    
    container.insertAdjacentHTML('afterbegin', controlsHTML);
    
    // Add event listeners
    const toolButtons = container.querySelectorAll('[data-tool]');
    const colorPicker = container.querySelector('.color-picker');
    const brushSize = container.querySelector('.brush-size');
    const clearButton = container.querySelector('#clearCanvas');
    
    toolButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        toolButtons.forEach(b => b.classList.remove('btn-primary'));
        toolButtons.forEach(b => b.classList.add('btn-secondary'));
        btn.classList.remove('btn-secondary');
        btn.classList.add('btn-primary');
        this.setTool(btn.dataset.tool);
      });
    });
    
    colorPicker.addEventListener('change', (e) => {
      this.setBrushColor(e.target.value);
    });
    
    brushSize.addEventListener('input', (e) => {
      this.setBrushSize(parseInt(e.target.value));
    });
    
    clearButton.addEventListener('click', () => {
      // Use the app's custom dialog system if available
      if (window.app && window.app.showConfirmDialog) {
        window.app.showConfirmDialog(
          'Clear the canvas? This action cannot be undone.',
          () => this.clearCanvas()
        );
      } else {
        // Fallback to confirm if app dialog not available
        if (confirm('Are you sure you want to clear the canvas?')) {
          this.clearCanvas();
        }
      }
    });
    
    // Update feather icons
    if (window.feather) {
      feather.replace();
    }
  }
}

// Create global canvas manager instance
window.canvasManager = new CanvasManager();
