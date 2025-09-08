// Main application controller for StoryboardApp
class StoryboardApp {
  constructor() {
    this.currentMode = "productions";
    this.currentProduction = null;
    this.currentScene = null;
    this.currentShot = null;
    this.currentKeyframe = null;
    this.breadcrumbStack = [];
    this.previewMode = false;
    this.draggedElement = null; // Added for drag and drop
    this.dragInfo = null; // Added for drag and drop
    this.currentKeyframeImage = null; // Temporary storage for image being edited
    this.imageEditor = null; // Add this line
    this.isFullscreen = false;
    this.isFullscreenPlaying = false;
    this.fullscreenHideTimer = null;
    this.fullscreenUpdateInterval = null;
    this.fullscreenElements = {}; // Store fullscreen elements
    this.fullscreenChangeHandler = null;
    this.fullscreenKeydownHandler = null;
    this.init();
  }

  // Constants for configuration
  static get FULLSCREEN_CONFIG() {
    return {
      UPDATE_INTERVAL: 100,  // ms between keyframe updates during playback
      CONTROLS_HIDE_DELAY: 3000,  // ms before hiding controls during playback
      MIN_PROGRESS_WIDTH: 0,  // minimum progress bar width
      MAX_PROGRESS_WIDTH: 100  // maximum progress bar width
    };
  }

  init() {
    this.initEventListeners();
    this.initializeFullscreenPreview();
    this.loadProductionsMode();
    this.updateHeader();
    // Monitor storage on startup
    if (storageManager) {
      storageManager.monitorStorage(this);
    }
    // Always start in productions mode - don't auto-open last production
    // Users can manually select a production if they want to continue working on it
  }

  initEventListeners() {
    // Title click to return to productions
    document.getElementById("appTitle").addEventListener("click", () => {
      this.setMode("productions");
    });
    // Production title click to return to productions with current production selected
    document.getElementById("productionTitle").addEventListener("click", () => {
      if (this.currentProduction) {
        const currentProductionId = this.currentProduction.id;
        this.currentProduction = null;
        this.currentScene = null;
        this.currentShot = null;
        this.currentKeyframe = null;
        this.previewMode = false;
        this.currentMode = "productions";
        this.updateHeader();
        this.updateTimelineVisibility();
        this.loadProductionsMode(currentProductionId);
      }
    });
    // Modal close
    document
      .querySelector(".close")
      .addEventListener("click", () => this.closeModal());
    // File inputs
    document
      .getElementById("fileInput")
      .addEventListener("change", (e) => this.handleFileImport(e));
    document
      .getElementById("imageInput")
      .addEventListener("change", (e) => this.handleImageUpload(e));
    // Keyboard shortcuts
    document.addEventListener("keydown", (e) => this.handleKeyboard(e));
    // Export button
    document.getElementById("exportBtn").addEventListener("click", () => {
      this.exportProduction();
    });
    // Export keyframes button
    document.getElementById("exportKeyframesBtn").addEventListener("click", () => {
      this.exportKeyframes();
    });
    // Storage report button
    document.getElementById("storageReportBtn").addEventListener("click", () => {
      this.showStorageReport();
    });
    // Add storage report keyboard shortcut (available in all modes)
    document.addEventListener("keydown", (e) => {
      if (e.ctrlKey && e.shiftKey && e.key === 'S') {
        e.preventDefault();
        this.showStorageReport();
      }
    });
  }

  // Mode management
  setMode(mode, preserveTimeline = true) {
    this.currentMode = mode;
    // Reset to productions state when going to productions mode
    if (mode === "productions") {
      this.currentProduction = null;
      this.currentScene = null;
      this.currentShot = null;
      this.currentKeyframe = null;
      this.previewMode = false;
    }
    // Update timeline mode buttons based on current mode
    this.updateTimelineModeButtons();
    this.updateHeader();
    this.updateTimelineVisibility();
    switch (mode) {
      case "productions":
        this.loadProductionsMode();
        break;
      case "scenes":
        this.loadScenesMode(true); // Always preserve timeline
        break;
      case "shots":
        this.loadShotsMode(true); // Always preserve timeline
        break;
      case "keyframes":
        this.loadKeyframesMode(true); // Always preserve timeline
        break;
      case "preview":
        this.loadPreviewMode(true); // Always preserve timeline
        break;
    }
  }

  // Update timeline mode buttons to reflect current mode
  updateTimelineModeButtons() {
    const editBtn = document.getElementById('editModeBtn');
    const previewBtn = document.getElementById('previewModeBtn');
    if (editBtn && previewBtn) {
      if (this.currentMode === 'preview') {
        editBtn.classList.remove('active');
        previewBtn.classList.add('active');
      } else {
        editBtn.classList.add('active');
        previewBtn.classList.remove('active');
      }
    }
  }

  updateHeader() {
    // Update production title in center
    const productionTitle = document.getElementById("productionTitle");
    if (this.currentProduction) {
      productionTitle.textContent = this.currentProduction.name;
    } else {
      productionTitle.textContent = "";
    }
    // Show/hide mode toggle buttons based on whether we have a production
    const headerModeToggle = document.getElementById("headerModeToggle");
    if (this.currentProduction) {
      headerModeToggle.style.display = "flex";
    } else {
      headerModeToggle.style.display = "none";
    }
    // Show Storage Report button only in production mode
    const storageReportBtn = document.getElementById("storageReportBtn");
    if (this.currentMode === "productions") {
      storageReportBtn.style.display = "flex";
    } else {
      storageReportBtn.style.display = "none";
    }
    // Hide export buttons in header (they're available via card actions)
    const exportBtn = document.getElementById("exportBtn");
    const exportKeyframesBtn = document.getElementById("exportKeyframesBtn");
    exportBtn.style.display = "none";
    exportKeyframesBtn.style.display = "none";
  }

  getModeDisplayName() {
    const modes = {
      productions: "Productions",
      scenes: "Scenes",
      shots: "Shots",
      keyframes: "Keyframes",
      preview: "Preview",
    };
    return modes[this.currentMode] || "Unknown";
  }

  showTimeline(preservePosition = false) {
    const footer = document.getElementById("timelineFooter");
    footer.style.display = "block";
    // Only load production if timeline doesn't have it loaded
    if (this.currentProduction && timelineManager) {
      if (!timelineManager.production || timelineManager.production.id !== this.currentProduction.id) {
        // Always preserve position when loading same production during mode switches
        timelineManager.loadProduction(this.currentProduction, true);
      }
    }
  }

  hideTimeline() {
    const footer = document.getElementById("timelineFooter");
    footer.style.display = "none";
  }

  updateTimelineVisibility() {
    if (this.currentProduction) {
      this.showTimeline();
    } else {
      this.hideTimeline();
    }
  }

  // Productions mode
  loadProductionsMode(selectedProductionId = null) {
    const mainContent = document.getElementById("mainContent");
    const productions = storageManager.getProductions();
    mainContent.innerHTML = "";
    // Show existing productions first
    productions.forEach((production) => {
      this.createProductionCard(production);
    });
    // Add new production button at the end
    this.addCreateButton("production", "Create New Production");
    // Select the production if an ID is provided
    if (selectedProductionId) {
      this.selectProductionById(selectedProductionId);
    }
  }

  createProductionCard(production) {
    const mainContent = document.getElementById("mainContent");
    const duration = storageManager.calculateProductionDuration(production);
    const sceneCount = production.scenes ? production.scenes.length : 0;
    // Find first available keyframe image
    const firstKeyframeImage = this.getFirstKeyframeImage(production);
    const aspectRatio =
      production.width && production.height
        ? production.width / production.height
        : 16 / 9;
    const aspectRatioText =
      production.aspectRatio ||
      `${production.width || 1920}:${production.height || 1080}`;
    const card = document.createElement("card-item");
    card.draggable = true;
    card.dataset.id = production.id;
    card.dataset.type = "production";
    card.innerHTML = `
      <div class="card-actions">
        <button class="card-btn open" data-id="${production.id}" title="Open Production">
          <img src="images/maximize.svg" alt="Open">
        </button>
        <button class="card-btn edit" data-id="${production.id}" title="Edit Production">
          <img src="images/edit.svg" alt="Edit">
        </button>
        <button class="card-btn export" data-id="${production.id}" title="Export Production">
          <img src="images/download.svg" alt="Export">
        </button>
        <button class="card-btn export-keyframes" data-id="${production.id}" title="Export Keyframes">
          <img src="images/images.svg" alt="Export Keyframes">
        </button>
        <button class="card-btn delete" data-id="${production.id}" title="Delete Production">
          <img src="images/trash.svg" alt="Delete">
        </button>
      </div>
      <card-title>${production.name}</card-title>
      <div class="keyframe-image-container" style="aspect-ratio: ${aspectRatio}; border: 2px solid #000; margin-bottom: 0.75rem;">
        ${
          firstKeyframeImage
            ? `<img class="keyframe-image" src="${firstKeyframeImage}" alt="Production">`
            : `<div class="keyframe-placeholder">${aspectRatioText}</div>`
        }
      </div>
      <card-subtitle>${production.aspectRatio || "16:9"} • ${production.width || 1920}x${production.height || 1080} • ${production.frameRate || 24}fps</card-subtitle>
      <card-description>${production.summary || "No description"}</card-description>
      <card-meta>
        ${sceneCount} scene${sceneCount !== 1 ? "s" : ""} • ${storageManager.formatDuration(duration, true)} •
        Updated ${new Date(production.updatedAt).toLocaleDateString()}
      </card-meta>
    `;
    // Add click handlers - single click selects, double click opens
    card.addEventListener("click", (e) => {
      if (!e.target.closest(".card-actions")) {
        this.selectProduction(production);
      }
    });
    card.addEventListener("dblclick", (e) => {
      if (!e.target.closest(".card-actions")) {
        this.openProduction(production);
      }
    });
    card.querySelector(".edit").addEventListener("click", (e) => {
      e.stopPropagation();
      this.editProduction(production);
    });
    card.querySelector(".export").addEventListener("click", (e) => {
      e.stopPropagation();
      this.exportProduction(production);
    });
    card.querySelector(".export-keyframes").addEventListener("click", (e) => {
      e.stopPropagation();
      this.exportKeyframes(production);
    });
    card.querySelector(".open").addEventListener("click", (e) => {
      e.stopPropagation();
      this.openProduction(production);
    });
    card.querySelector(".delete").addEventListener("click", (e) => {
      e.stopPropagation();
      this.deleteProduction(production);
    });
    // Add drag and drop handlers
    this.addDragHandlers(card);
    mainContent.appendChild(card);
    // Replace icon placeholders with local SVGs
    this.replaceIcons();
  }

  // Scenes mode
  loadScenesMode(preserveTimeline = false) {
    if (!this.currentProduction) {
      this.setMode("productions");
      return;
    }
    const mainContent = document.getElementById("mainContent");
    const scenes = this.currentProduction.scenes || [];
    mainContent.innerHTML = "";
    this.showTimeline(true); // Always preserve timeline state
    // Show existing scenes first
    scenes.forEach((scene) => {
      this.createSceneCard(scene);
    });
    // Add new scene button at the end
    this.addCreateButton("scene", "Create New Scene");
    // Always update card highlights to sync with timeline
    this.updateCardHighlights();
  }

  createSceneCard(scene) {
    const mainContent = document.getElementById("mainContent");
    const duration = storageManager.calculateSceneDuration(scene);
    const shotCount = scene.shots ? scene.shots.length : 0;
    // Calculate scene index
    const sceneIndex = (this.currentProduction.scenes || []).indexOf(scene) + 1;
    // Find first available keyframe image in this scene
    const firstKeyframeImage = this.getFirstKeyframeImageInScene(scene);
    const aspectRatio =
      this.currentProduction.width / this.currentProduction.height;
    const aspectRatioText =
      this.currentProduction.aspectRatio ||
      `${this.currentProduction.width}:${this.currentProduction.height}`;
    const card = document.createElement("card-item");
    card.className = scene === this.currentScene ? "selected" : "";
    card.draggable = true;
    card.dataset.id = scene.id;
    card.dataset.type = "scene";
    card.innerHTML = `
      <div class="card-actions">
        <button class="card-btn open" data-id="${scene.id}" title="Open Scene">
          <img src="images/maximize.svg" alt="Open">
        </button>
        <button class="card-btn edit" data-id="${scene.id}" title="Edit Scene">
          <img src="images/edit.svg" alt="Edit">
        </button>
        <button class="card-btn delete" data-id="${scene.id}" title="Delete Scene">
          <img src="images/trash.svg" alt="Delete">
        </button>
      </div>
      <card-title>${sceneIndex}. ${scene.title}</card-title>
      <div class="keyframe-image-container" style="aspect-ratio: ${aspectRatio}; border: 2px solid #000; margin-bottom: 0.75rem;">
        ${
          firstKeyframeImage
            ? `<img class="keyframe-image" src="${firstKeyframeImage}" alt="Scene">`
            : `<div class="keyframe-placeholder">${aspectRatioText}</div>`
        }
      </div>
      <card-subtitle>Location: ${scene.location || "Not specified"}</card-subtitle>
      <card-description>${scene.action || "No action description"}</card-description>
      <card-meta>
        ${shotCount} shot${shotCount !== 1 ? "s" : ""} • ${storageManager.formatDuration(duration, false)} •
        Lighting: ${scene.lighting || "Not specified"}
      </card-meta>
    `;
    // Add click handlers - single click selects, double click opens
    card.addEventListener("click", (e) => {
      if (!e.target.closest(".card-actions")) {
        this.selectScene(scene, true); // Center timeline when card is clicked
      }
    });
    card.addEventListener("dblclick", (e) => {
      if (!e.target.closest(".card-actions")) {
        this.openScene(scene);
      }
    });
    card.querySelector(".open").addEventListener("click", (e) => {
      e.stopPropagation();
      this.openScene(scene);
    });
    card.querySelector(".edit").addEventListener("click", (e) => {
      e.stopPropagation();
      this.editScene(scene);
    });
    card.querySelector(".delete").addEventListener("click", (e) => {
      e.stopPropagation();
      this.deleteScene(scene);
    });
    // Add drag and drop handlers
    this.addDragHandlers(card);
    mainContent.appendChild(card);
    // Replace icon placeholders with local SVGs
    this.replaceIcons();
  }

  // Shots mode
  loadShotsMode(preserveTimeline = false) {
    if (!this.currentScene) {
      this.setMode("scenes");
      return;
    }
    const mainContent = document.getElementById("mainContent");
    const shots = this.currentScene.shots || [];
    mainContent.innerHTML = "";
    this.showTimeline(true); // Always preserve timeline state
    // Show existing shots first
    shots.forEach((shot) => {
      this.createShotCard(shot);
    });
    // Add new shot button at the end
    this.addCreateButton("shot", "Create New Shot");
    // Always update card highlights to sync with timeline
    this.updateCardHighlights();
  }

  createShotCard(shot) {
    const mainContent = document.getElementById("mainContent");
    const keyframeCount = shot.keyframes ? shot.keyframes.length : 0;
    // Calculate scene and shot indices - ensure we have current data
    // Find scene by ID to ensure we get the latest data
    const scene = this.currentScene
      ? (this.currentProduction.scenes || []).find(
          (s) => s.id === this.currentScene.id,
        )
      : null;
    const sceneIndex = scene
      ? (this.currentProduction.scenes || []).indexOf(scene) + 1
      : 0;
    const shotIndex =
      scene && scene.shots
        ? scene.shots.findIndex((s) => s.id === shot.id) + 1
        : 0;
    // Find first available keyframe image in this shot
    const firstKeyframeImage = this.getFirstKeyframeImageInShot(shot);
    const aspectRatio =
      this.currentProduction.width / this.currentProduction.height;
    const aspectRatioText =
      this.currentProduction.aspectRatio ||
      `${this.currentProduction.width}:${this.currentProduction.height}`;
    const card = document.createElement("card-item");
    card.className = shot === this.currentShot ? "selected" : "";
    card.draggable = true;
    card.dataset.id = shot.id;
    card.dataset.type = "shot";
    card.innerHTML = `
      <div class="card-actions">
        <button class="card-btn open" data-id="${shot.id}" title="Open Shot">
          <img src="images/maximize.svg" alt="Open">
        </button>
        <button class="card-btn edit" data-id="${shot.id}" title="Edit Shot">
          <img src="images/edit.svg" alt="Edit">
        </button>
        <button class="card-btn delete" data-id="${shot.id}" title="Delete Shot">
          <img src="images/trash.svg" alt="Delete">
        </button>
      </div>
      <card-title>${sceneIndex}-${shotIndex}. ${shot.description || "Shot"}</card-title>
      <div class="keyframe-image-container" style="aspect-ratio: ${aspectRatio}; border: 2px solid #000; margin-bottom: 0.75rem;">
        ${
          firstKeyframeImage
            ? `<img class="keyframe-image" src="${firstKeyframeImage}" alt="Shot">`
            : `<div class="keyframe-placeholder">${aspectRatioText}</div>`
        }
      </div>
      <card-subtitle>Duration: ${storageManager.formatDuration(shot.duration || 0, false)}</card-subtitle>
      <card-description>
        <strong>Action:</strong> ${shot.action || "No action specified"}<br>
        <strong>Camera:</strong> ${shot.cameraMotion || "Static"}
      </card-description>
      <card-meta>
        ${keyframeCount} keyframe${keyframeCount !== 1 ? "s" : ""}
      </card-meta>
    `;
    // Add click handlers - single click selects, double click opens
    card.addEventListener("click", (e) => {
      if (!e.target.closest(".card-actions")) {
        this.selectShot(shot, true); // Center timeline when card is clicked
      }
    });
    card.addEventListener("dblclick", (e) => {
      if (!e.target.closest(".card-actions")) {
        this.openShot(shot);
      }
    });
    card.querySelector(".open").addEventListener("click", (e) => {
      e.stopPropagation();
      this.openShot(shot);
    });
    card.querySelector(".edit").addEventListener("click", (e) => {
      e.stopPropagation();
      this.editShot(shot);
    });
    card.querySelector(".delete").addEventListener("click", (e) => {
      e.stopPropagation();
      this.deleteShot(shot);
    });
    // Add drag and drop handlers
    this.addDragHandlers(card);
    mainContent.appendChild(card);
    // Replace icon placeholders with local SVGs
    this.replaceIcons();
  }

  // Keyframes mode
  loadKeyframesMode(preserveTimeline = false) {
    if (!this.currentShot) {
      this.setMode("shots");
      return;
    }
    const mainContent = document.getElementById("mainContent");
    const keyframes = this.currentShot.keyframes || [];
    mainContent.innerHTML = "";
    this.showTimeline(true); // Always preserve timeline state
    // Show existing keyframes first
    keyframes.forEach((keyframe) => {
      this.createKeyframeCard(keyframe);
    });
    // Add new keyframe button at the end
    this.addCreateButton("keyframe", "Create New Keyframe");
    // Always update card highlights to sync with timeline
    this.updateCardHighlights();
  }

  createKeyframeCard(keyframe) {
    const mainContent = document.getElementById("mainContent");
    // Calculate scene, shot, and keyframe indices - ensure we have current data
    // Find scene and shot by ID to ensure we get the latest data
    const scene = this.currentScene
      ? (this.currentProduction.scenes || []).find(
          (s) => s.id === this.currentScene.id,
        )
      : null;
    const shot =
      this.currentShot && scene
        ? (scene.shots || []).find((s) => s.id === this.currentShot.id)
        : null;
    const sceneIndex = scene
      ? (this.currentProduction.scenes || []).indexOf(scene) + 1
      : 0;
    const shotIndex =
      shot && scene ? scene.shots.findIndex((s) => s.id === shot.id) + 1 : 0;
    const keyframeIndex =
      shot && shot.keyframes
        ? shot.keyframes.findIndex((k) => k.id === keyframe.id)
        : -1;
    // Generate keyframe identifier (letters a-z, then numbers)
    let keyframeId;
    if (keyframeIndex >= 0 && keyframeIndex < 26) {
      keyframeId = String.fromCharCode(97 + keyframeIndex); // 'a', 'b', 'c', etc.
    } else if (keyframeIndex >= 26) {
      keyframeId = (keyframeIndex + 1).toString(); // 27, 28, 29, etc.
    } else {
      keyframeId = "a"; // fallback
    }
    const card = document.createElement("card-item");
    card.className = keyframe === this.currentKeyframe ? "selected" : "";
    // Keyframes should have the drag and drop disabled for them as the order is strictly determined by timestamp.
    // To indicate this, change the cursor to a standard selection arrow when in keyframe mode.
    card.style.cursor = "default"; // Use default cursor to indicate selection/interaction, not drag
    card.draggable = false; // Explicitly disable dragging
    card.dataset.id = keyframe.id;
    card.dataset.type = "keyframe";
    // Calculate aspect ratio for the image container
    const aspectRatio =
      this.currentProduction.width / this.currentProduction.height;
    const aspectRatioText =
      this.currentProduction.aspectRatio ||
      `${this.currentProduction.width}-${this.currentProduction.height}`;
    card.innerHTML = `
      <div class="card-actions">
        <button class="card-btn edit" data-id="${keyframe.id}" title="Edit Keyframe">
          <img src="images/edit.svg" alt="Edit">
        </button>
        <button class="card-btn delete" data-id="${keyframe.id}" title="Delete Keyframe">
          <img src="images/trash.svg" alt="Delete">
        </button>
      </div>
      <card-title>${sceneIndex}-${shotIndex}${keyframeIndex < 26 ? keyframeId : "-" + keyframeId}. Keyframe at ${this.formatKeyframeTimestamp(keyframe.timestamp || 0)}</card-title>
      <div class="keyframe-image-container" style="aspect-ratio: ${aspectRatio}; border: 2px solid #000;">
        ${
          keyframe?.sketch
            ? `<img class="keyframe-image" src="${keyframe.sketch}" alt="Keyframe" style="width: 100%; height: 100%; object-fit: contain;">`
            : `<div class="keyframe-placeholder">${aspectRatioText}</div>`
        }
      </div>
      <card-description>${keyframe.description || "No description"}</card-description>
    `;
    // Add click handlers
    card.addEventListener("click", (e) => {
      if (!e.target.closest(".card-actions")) {
        this.selectKeyframe(keyframe, true); // Center timeline when card is clicked
      }
    });
    card.addEventListener("dblclick", (e) => {
      if (!e.target.closest(".card-actions")) {
        this.editKeyframe(keyframe);
      }
    });
    card.querySelector(".edit").addEventListener("click", (e) => {
      e.stopPropagation();
      this.editKeyframe(keyframe);
    });
    card.querySelector(".delete").addEventListener("click", (e) => {
      e.stopPropagation();
      this.deleteKeyframe(keyframe);
    });
    // Skip drag handlers for keyframes - order is determined by timestamp
    // this.addDragHandlers(card);
    mainContent.appendChild(card);
    // Replace icon placeholders with local SVGs
    this.replaceIcons();
  }

  // Preview mode
  loadPreviewMode(preserveTimeline = true) {
    if (!this.currentProduction) {
      this.setMode("productions");
      return;
    }
    this.previewMode = true;
    const mainContent = document.getElementById("mainContent");
    mainContent.innerHTML = `
      <div class="preview-container" style="width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; background-color: #000; padding: 0; margin: 0; overflow: hidden; border: none; box-sizing: border-box;">
        <div id="previewKeyframe" style="width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; position: relative; border: none; margin: 0; padding: 0;">
        </div>
      </div>
    `;
    this.showTimeline(true); // Always preserve timeline state
    this.updateHeader();
    // Show the correct keyframe for the current timeline position
    this.updatePreviewKeyframe();
    // Re-initialize fullscreen functionality to ensure button works
    setTimeout(() => {
      this.initializeFullscreenPreview();
    }, 100);
    // Replace icon placeholders with local SVGs
    this.replaceIcons();
  }

  // Selection methods for productions
  selectProduction(production) {
    // Clear previous selections
    document
      .querySelectorAll("card-item")
      .forEach((card) => card.classList.remove("selected"));
    // Highlight selected card
    document.querySelectorAll("card-item").forEach((card) => {
      if (card.dataset.id === production.id) {
        card.classList.add("selected");
      }
    });
  }

  // Navigation methods
  openProduction(production) {
    this.currentProduction = production;
    this.currentScene = null;
    this.currentShot = null;
    this.currentKeyframe = null;
    // Save as last opened
    storageManager.saveSettings({ lastOpenedProduction: production.id });
    this.setMode("scenes");
  }

  openScene(scene) {
    this.currentScene = scene;
    this.currentShot = null;
    this.currentKeyframe = null;
    timelineManager.selectScene(scene);
    this.setMode("shots");
  }

  openShot(shot) {
    this.currentShot = shot;
    this.currentKeyframe = null;
    timelineManager.selectShot(shot);
    this.setMode("keyframes");
  }

  // Selection methods for cards
  selectScene(scene, centerTimeline = true) {
    // Clear previous selections
    document
      .querySelectorAll("card-item")
      .forEach((card) => card.classList.remove("selected"));
    this.currentScene = scene;
    // Center timeline on the selected scene (unless called from timeline)
    if (timelineManager && scene.startTime !== undefined) {
      if (centerTimeline) {
        const centerTime = scene.startTime + (scene.duration || 0) / 2;
        timelineManager.centerOnTime(centerTime);
      }
      timelineManager.selectScene(scene);
      timelineManager.render();
    }
    // Highlight selected card
    document.querySelectorAll("card-item").forEach((card) => {
      if (card.dataset.id === scene.id) {
        card.classList.add("selected");
      }
    });
  }

  selectShot(shot, centerTimeline = true) {
    // Clear previous selections
    document
      .querySelectorAll("card-item")
      .forEach((card) => card.classList.remove("selected"));
    this.currentShot = shot;
    // Center timeline on the selected shot (unless called from timeline)
    if (timelineManager && shot.startTime !== undefined) {
      if (centerTimeline) {
        const centerTime = shot.startTime + (shot.duration || 0) / 2;
        timelineManager.centerOnTime(centerTime);
      }
      timelineManager.selectShot(shot);
      timelineManager.render();
    }
    // Highlight selected card
    document.querySelectorAll("card-item").forEach((card) => {
      if (card.dataset.id === shot.id) {
        card.classList.add("selected");
      }
    });
  }

  selectKeyframe(keyframe, centerTimeline = true) {
    // Clear previous selections
    document
      .querySelectorAll("card-item")
      .forEach((card) => card.classList.remove("selected"));
    this.currentKeyframe = keyframe;
    // Center timeline on the selected keyframe (unless called from timeline)
    if (timelineManager && keyframe.absoluteTime !== undefined) {
      if (centerTimeline) {
        timelineManager.centerOnTime(keyframe.absoluteTime);
      }
      timelineManager.selectedKeyframe = keyframe;
      timelineManager.render();
    }
    // Highlight selected card
    document.querySelectorAll("card-item").forEach((card) => {
      if (card.dataset.id === keyframe.id) {
        card.classList.add("selected");
      }
    });
  }

  openKeyframe(keyframe) {
    this.currentKeyframe = keyframe;
    this.setMode("keyframes");
  }

  // Create/Edit methods
  createProduction() {
    this.showProductionModal();
  }

  editProduction(production) {
    this.showProductionModal(production);
  }

  showProductionModal(production = null) {
    const isEdit = !!production;
    const title = isEdit ? "Production Details" : "Create Production";
    const modalBody = document.getElementById("modalBody");
    modalBody.innerHTML = `
      <div class="modal-header">
        <h2>${title}</h2>
      </div>
      <div class="modal-body">
        <form id="productionForm">
          <div class="form-group">
            <label for="productionName">Name *</label>
            <input type="text" id="productionName" name="name" required value="${production?.name || ""}" placeholder="My Storyboard">
          </div>
          <div class="form-group">
            <label for="productionSummary">Summary</label>
            <textarea id="productionSummary" name="summary" placeholder="Brief description of your production">${production?.summary || ""}</textarea>
          </div>
          <div class="form-group">
            <label for="aspectRatio">Aspect Ratio</label>
            <select id="aspectRatio" name="aspectRatio">
              ${aspectRatios
                .map(
                  (ar) =>
                    `<option value="${ar.value}" ${(production?.aspectRatio || "16:9") === ar.value ? "selected" : ""}>${ar.label}</option>`,
                )
                .join("")}
            </select>
          </div>
          <div class="form-group">
            <label for="resolution">Resolution</label>
            <select id="resolution" name="resolution">
              <!-- Will be populated by aspect ratio change -->
            </select>
          </div>
          <div class="form-group">
            <label for="resolutionWidth">Width</label>
            <input type="number" id="resolutionWidth" name="width" min="1" value="${production?.width || 1920}" readonly>
          </div>
          <div class="form-group">
            <label for="resolutionHeight">Height</label>
            <input type="number" id="resolutionHeight" name="height" min="1" value="${production?.height || 1080}" readonly>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label for="frameRate">Frame Rate</label>
              <select id="frameRate" name="frameRate">
                ${frameRates
                  .map(
                    (fr) =>
                      `<option value="${fr.value}" ${(production?.frameRate || 24) === fr.value ? "selected" : ""}>${fr.label}</option>`,
                  )
                  .join("")}
              </select>
            </div>
            <div class="form-group">
              <label for="customFrameRate">Frame Rate Value</label>
              <input type="number" id="customFrameRate" name="customFrameRate" step="1" value="${production?.frameRate || 24}" readonly>
            </div>
          </div>
          <div class="form-actions">
            <button type="button" class="btn btn-secondary" onclick="app.closeModal()">Cancel</button>
            <button type="submit" class="btn btn-primary">${isEdit ? "Update" : "Create"}</button>
          </div>
        </form>
      </div>
    `;
    // Initialize resolution dropdown
    this.updateResolutionDropdown();
    // Handle custom frame rate for existing productions
    if (production && production.frameRate) {
      const frameRateSelect = document.getElementById("frameRate");
      const standardFrameRates = [24, 25, 30, 60, 120];
      if (!standardFrameRates.includes(production.frameRate)) {
        // This is a custom frame rate
        frameRateSelect.value = "Custom";
      }
    }
    // Add event listeners
    document
      .getElementById("aspectRatio")
      .addEventListener("change", () => this.updateResolutionDropdown());
    document
      .getElementById("resolution")
      .addEventListener("change", () => this.updateResolutionInputs());
    document
      .getElementById("frameRate")
      .addEventListener("change", () => this.updateFrameRateInput());
    // Initialize frame rate input state
    this.updateFrameRateInput();
    document
      .getElementById("productionForm")
      .addEventListener("submit", (e) => {
        e.preventDefault();
        this.saveProduction(production);
      });
    this.showModal();
  }

  updateResolutionDropdown() {
    const aspectRatioSelect = document.getElementById("aspectRatio");
    const resolutionSelect = document.getElementById("resolution");
    const widthInput = document.getElementById("resolutionWidth");
    const heightInput = document.getElementById("resolutionHeight");
    const selectedAspectRatio = aspectRatioSelect.value;
    const resolutions = getResolutionsForAspectRatio(selectedAspectRatio);
    resolutionSelect.innerHTML = resolutions
      .map((res) => `<option value="${res.value}">${res.label}</option>`)
      .join("");
    // Handle Resolution Defined mode
    if (selectedAspectRatio === "Resolution Defined") {
      resolutionSelect.disabled = true;
      resolutionSelect.value = "Custom";
      widthInput.readOnly = false;
      heightInput.readOnly = false;
    } else {
      resolutionSelect.disabled = false;
      this.updateResolutionInputs();
    }
  }

  updateResolutionInputs() {
    const aspectRatioSelect = document.getElementById("aspectRatio");
    const resolutionSelect = document.getElementById("resolution");
    const widthInput = document.getElementById("resolutionWidth");
    const heightInput = document.getElementById("resolutionHeight");
    const selectedAspectRatio = aspectRatioSelect.value;
    const selectedResolution = resolutionSelect.value;
    if (selectedResolution === "Custom") {
      widthInput.readOnly = false;
      heightInput.readOnly = false;
      // If aspect ratio is not "Resolution Defined", maintain aspect ratio on input
      if (selectedAspectRatio !== "Resolution Defined") {
        const aspectRatio = parseAspectRatio(selectedAspectRatio);
        const updateHeight = () => {
          const width = parseInt(widthInput.value);
          if (width) {
            heightInput.value = Math.round(width / aspectRatio);
          }
        };
        const updateWidth = () => {
          const height = parseInt(heightInput.value);
          if (height) {
            widthInput.value = Math.round(height * aspectRatio);
          }
        };
        // Remove previous listeners to avoid duplicates
        widthInput.removeEventListener("input", updateHeight);
        heightInput.removeEventListener("input", updateWidth);
        // Add new listeners
        widthInput.addEventListener("input", updateHeight);
        heightInput.addEventListener("input", updateWidth);
      }
    } else {
      // Use predefined resolution
      const resolution = aspectRatioData.find(
        (item) => `${item.width}x${item.height}` === selectedResolution,
      );
      if (resolution) {
        widthInput.value = resolution.width;
        heightInput.value = resolution.height;
      }
      widthInput.readOnly = true;
      heightInput.readOnly = true;
    }
  }

  updateFrameRateInput() {
    const frameRateSelect = document.getElementById("frameRate");
    const customFrameRateInput = document.getElementById("customFrameRate");
    const selectedFrameRate = frameRateSelect.value;
    if (selectedFrameRate === "Custom") {
      customFrameRateInput.readOnly = false;
      // Ensure the value is a whole number for consistent stepping
      const currentValue = parseFloat(customFrameRateInput.value);
      if (!isNaN(currentValue)) {
        customFrameRateInput.value = Math.round(currentValue).toString();
      }
    } else {
      customFrameRateInput.value = selectedFrameRate;
      customFrameRateInput.readOnly = true;
    }
  }

  saveProduction(existingProduction = null) {
    const formData = new FormData(document.getElementById("productionForm"));
    const frameRateSelect = document.getElementById("frameRate");
    const customFrameRateInput = document.getElementById("customFrameRate");
    let frameRate;
    if (frameRateSelect.value === "Custom") {
      frameRate = parseFloat(customFrameRateInput.value);
    } else {
      frameRate = parseInt(frameRateSelect.value);
    }
    const production = {
      name: formData.get("name"),
      summary: formData.get("summary"),
      aspectRatio:
        formData.get("aspectRatio") === "Resolution Defined"
          ? ""
          : formData.get("aspectRatio"),
      width: parseInt(formData.get("width")),
      height: parseInt(formData.get("height")),
      frameRate: frameRate,
      scenes: existingProduction?.scenes || [],
    };
    if (existingProduction) {
      production.id = existingProduction.id;
      production.createdAt = existingProduction.createdAt;
    }
    const savedProduction = storageManager.saveProduction(production);
    if (
      existingProduction &&
      this.currentProduction?.id === existingProduction.id
    ) {
      this.currentProduction = savedProduction;
    }
    // Monitor storage after saving
    if (storageManager) {
      storageManager.monitorStorage(this);
    }
    this.closeModal();
    this.loadProductionsMode();
  }

  deleteProduction(production) {
    this.showConfirmDialog(
      `Are you sure you want to delete "${production.name}"? This action cannot be undone.`,
      () => {
        storageManager.deleteProduction(production.id);
        if (this.currentProduction?.id === production.id) {
          this.currentProduction = null;
          this.currentScene = null;
          this.currentShot = null;
          this.currentKeyframe = null;
          this.setMode("productions");
        } else {
          this.loadProductionsMode();
        }
      },
    );
  }

  // Scene methods
  createScene() {
    this.showSceneModal();
  }

  editScene(scene) {
    this.showSceneModal(scene);
  }

  showSceneModal(scene = null) {
    const isEdit = !!scene;
    let title;
    if (isEdit) {
      // Calculate scene index for reference
      const sceneIndex =
        (this.currentProduction.scenes || []).indexOf(scene) + 1;
      title = `Scene ${sceneIndex}`;
    } else {
      title = "Create Scene";
    }
    const modalBody = document.getElementById("modalBody");
    modalBody.innerHTML = `
      <div class="modal-header">
        <h2>${title}</h2>
      </div>
      <div class="modal-body">
        <form id="sceneForm">
          <div class="form-group">
            <label for="sceneTitle">Title *</label>
            <input type="text" id="sceneTitle" name="title" required value="${scene?.title || ""}" placeholder="Scene 1">
          </div>
          <div class="form-group">
            <label for="sceneLocation">Location</label>
            <input type="text" id="sceneLocation" name="location" value="${scene?.location || ""}" placeholder="Interior/Exterior location">
          </div>
          <div class="form-group">
            <label for="sceneLighting">Lighting</label>
            <input type="text" id="sceneLighting" name="lighting" value="${scene?.lighting || ""}" placeholder="Day/Night/Artificial">
          </div>
          <div class="form-group">
            <label for="sceneAction">Action</label>
            <textarea id="sceneAction" name="action" placeholder="Description of what happens in this scene">${scene?.action || ""}</textarea>
          </div>
          <div class="form-actions">
            <button type="button" class="btn btn-secondary" onclick="app.closeModal()">Cancel</button>
            <button type="submit" class="btn btn-primary">${isEdit ? "Update" : "Create"}</button>
          </div>
        </form>
      </div>
    `;
    document.getElementById("sceneForm").addEventListener("submit", (e) => {
      e.preventDefault();
      this.saveScene(scene);
    });
    this.showModal();
  }

  saveScene(existingScene = null) {
    const formData = new FormData(document.getElementById("sceneForm"));
    const scene = {
      title: formData.get("title"),
      location: formData.get("location"),
      lighting: formData.get("lighting"),
      action: formData.get("action"),
      shots: existingScene?.shots || [],
      duration: existingScene?.duration || 5, // Default 5 seconds for new scenes
    };
    if (existingScene) {
      scene.id = existingScene.id;
      scene.createdAt = existingScene.createdAt;
    }
    const savedScene = storageManager.saveScene(
      this.currentProduction.id,
      scene,
    );
    // Update current production
    this.currentProduction = storageManager.getProduction(
      this.currentProduction.id,
    );
    if (existingScene && this.currentScene?.id === existingScene.id) {
      this.currentScene = savedScene;
    }
    this.closeModal();
    this.loadScenesMode();
    // Refresh timeline to reflect changes
    if (timelineManager) {
      timelineManager.loadProduction(this.currentProduction, true);
    }
  }

  deleteScene(scene) {
    this.showConfirmDialog(
      `Are you sure you want to delete "${scene.title}"? This action cannot be undone.`,
      () => {
        storageManager.deleteScene(this.currentProduction.id, scene.id);
        this.currentProduction = storageManager.getProduction(
          this.currentProduction.id,
        );
        if (this.currentScene?.id === scene.id) {
          this.currentScene = null;
          this.currentShot = null;
          this.currentKeyframe = null;
        }
        this.loadScenesMode();
      },
    );
  }

  // Shot methods
  createShot() {
    this.showShotModal();
  }

  editShot(shot) {
    this.showShotModal(shot);
  }

  showShotModal(shot = null) {
    const isEdit = !!shot;
    let title;
    if (isEdit) {
      // Calculate scene and shot indices for reference
      const scene = this.currentScene
        ? (this.currentProduction.scenes || []).find(
            (s) => s.id === this.currentScene.id,
          )
        : null;
      const sceneIndex = scene
        ? (this.currentProduction.scenes || []).indexOf(scene) + 1
        : 0;
      const shotIndex =
        scene && scene.shots
          ? scene.shots.findIndex((s) => s.id === shot.id) + 1
          : 0;
      title = `Shot ${sceneIndex}-${shotIndex}`;
    } else {
      title = "Create Shot";
    }
    const modalBody = document.getElementById("modalBody");
    modalBody.innerHTML = `
      <div class="modal-header">
        <h2>${title}</h2>
      </div>
      <div class="modal-body">
        <form id="shotForm">
          <div class="form-group">
            <label for="shotDescription">Description *</label>
            <input type="text" id="shotDescription" name="description" required value="${shot?.description || ""}" placeholder="Medium shot of character">
          </div>
          <div class="form-group">
            <label for="shotDuration">Duration (seconds) *</label>
            <input type="number" id="shotDuration" name="duration" step="1" min="1" required value="${shot?.duration || 5}" placeholder="5">
          </div>
          <div class="form-group">
            <label for="shotAction">Action</label>
            <textarea id="shotAction" name="action" placeholder="What happens during this shot">${shot?.action || ""}</textarea>
          </div>
          <div class="form-group">
            <label for="shotCameraMotion">Camera Motion</label>
            <input type="text" id="shotCameraMotion" name="cameraMotion" list="cameraMotionOptions" value="${shot?.cameraMotion || "Static"}" placeholder="Static">
            <datalist id="cameraMotionOptions">
              <option value="Static">
              <option value="Pan">
              <option value="Tilt">
              <option value="Zoom In">
              <option value="Zoom Out">
              <option value="Track">
              <option value="Dolly">
              <option value="Handheld">
              <option value="Push In">
              <option value="Pull Out">
              <option value="Crane Up">
              <option value="Crane Down">
              <option value="Steadicam">
            </datalist>
          </div>
          <div class="form-actions">
            <button type="button" class="btn btn-secondary" onclick="app.closeModal()">Cancel</button>
            <button type="submit" class="btn btn-primary">${isEdit ? "Update" : "Create"}</button>
          </div>
        </form>
      </div>
    `;
    document.getElementById("shotForm").addEventListener("submit", (e) => {
      e.preventDefault();
      this.saveShot(shot);
    });
    this.showModal();
  }

  saveShot(existingShot = null) {
    const formData = new FormData(document.getElementById("shotForm"));
    const shot = {
      description: formData.get("description"),
      duration: parseFloat(formData.get("duration")),
      action: formData.get("action"),
      cameraMotion: formData.get("cameraMotion"),
      keyframes: existingShot?.keyframes || [],
    };
    if (existingShot) {
      shot.id = existingShot.id;
      shot.createdAt = existingShot.createdAt;
    }
    const savedShot = storageManager.saveShot(
      this.currentProduction.id,
      this.currentScene.id,
      shot,
    );
    // Update current production and scene
    this.currentProduction = storageManager.getProduction(
      this.currentProduction.id,
    );
    this.currentScene = storageManager.getScene(
      this.currentProduction.id,
      this.currentScene.id,
    );
    if (existingShot && this.currentShot?.id === existingShot.id) {
      this.currentShot = savedShot;
    }
    this.closeModal();
    this.loadShotsMode();
    // Refresh timeline to reflect changes
    if (timelineManager) {
      timelineManager.loadProduction(this.currentProduction, true);
    }
  }

  deleteShot(shot) {
    this.showConfirmDialog(
      "Are you sure you want to delete this shot? This action cannot be undone.",
      () => {
        storageManager.deleteShot(
          this.currentProduction.id,
          this.currentScene.id,
          shot.id,
        );
        // Update current data
        this.currentProduction = storageManager.getProduction(
          this.currentProduction.id,
        );
        this.currentScene = storageManager.getScene(
          this.currentProduction.id,
          this.currentScene.id,
        );
        if (this.currentShot?.id === shot.id) {
          this.currentShot = null;
          this.currentKeyframe = null;
        }
        this.loadShotsMode();
      },
    );
  }

  // Keyframe methods
  createKeyframe() {
    this.showKeyframeModal();
  }

  editKeyframe(keyframe) {
    this.showKeyframeModal(keyframe);
  }

  showKeyframeModal(keyframe = null) {
    // Determine if this is an edit based on whether keyframe exists AND has an ID
    const isEdit = !!(keyframe && keyframe.id && !keyframe.isTemporary);
    let title;
    if (isEdit) {
      // Calculate scene, shot, and keyframe indices for reference
      const scene = this.currentScene
        ? (this.currentProduction.scenes || []).find(
            (s) => s.id === this.currentScene.id,
          )
        : null;
      const shot =
        this.currentShot && scene
          ? (scene.shots || []).find((s) => s.id === this.currentShot.id)
          : null;
      const sceneIndex = scene
        ? (this.currentProduction.scenes || []).indexOf(scene) + 1
        : 0;
      const shotIndex =
        shot && scene ? scene.shots.findIndex((s) => s.id === shot.id) + 1 : 0;
      const keyframeIndex =
        shot && shot.keyframes
          ? shot.keyframes.findIndex((k) => k.id === keyframe.id)
          : -1;
      // Generate keyframe identifier (letters a-z, then numbers)
      let keyframeId;
      if (keyframeIndex >= 0 && keyframeIndex < 26) {
        keyframeId = String.fromCharCode(97 + keyframeIndex); // 'a', 'b', 'c', etc.
      } else if (keyframeIndex >= 26) {
        keyframeId = (keyframeIndex + 1).toString(); // 27, 28, 29, etc.
      } else {
        keyframeId = "a"; // fallback
      }
      title = `Keyframe ${sceneIndex}-${shotIndex}${keyframeIndex < 26 ? keyframeId : "-" + keyframeId}`;
    } else {
      title = "Create Keyframe";
    }
    // Store the keyframe reference on the modal for the edit button
    const modal = document.getElementById("modal");
    modal.currentKeyframe = keyframe;
    // Always use the keyframe's actual sketch data for display
    // Clear any temporary image data first to ensure clean state
    this.currentKeyframeImage = null;
    this.pendingKeyframeChanges = null;
    this.originalKeyframeImage = null;
    let displaySketch = keyframe?.sketch;
    const modalBody = document.getElementById("modalBody");
    modalBody.innerHTML = `
      <div class="modal-header">
        <h2>${title}</h2>
      </div>
      <div class="modal-body">
        <form id="keyframeForm">
          <div class="form-group">
            <div id="imageSection">
              <div class="keyframe-image-container" style="aspect-ratio: ${this.currentProduction.width / this.currentProduction.height}; border: 2px solid #000; margin-bottom: 1rem; position: relative;">
                ${
                  displaySketch
                    ? `<img class="keyframe-image" src="${displaySketch}" alt="Keyframe" style="width: 100%; height: 100%; object-fit: contain;">`
                    : `<div class="keyframe-placeholder">${this.currentProduction.aspectRatio || `${this.currentProduction.width}:${this.currentProduction.height}`}</div>`
                }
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
              </div>
            </div>
          </div>
          <div class="form-group">
            <label for="keyframeTimestamp">Timestamp (seconds) *</label>
            <input type="number" id="keyframeTimestamp" name="timestamp" min="0" step="0.001" value="${keyframe?.timestamp !== undefined ? keyframe.timestamp.toFixed(3) : "0.000"}" placeholder="0.000">
            <small id="timestampMaxHelp" style="color: #7f8c8d; font-size: 0.75rem;"></small>
          </div>
          <div class="form-group">
            <label for="keyframeDescription">Description</label>
            <textarea id="keyframeDescription" name="description" placeholder="Describe what's shown in this keyframe">${keyframe?.description || ""}</textarea>
          </div>

          <div class="form-actions">
            <button type="button" class="btn btn-secondary" id="keyframeCancelBtn">Cancel</button>
            <button type="submit" class="btn btn-primary">${isEdit ? "Update" : "Create"}</button>
          </div>
        </form>
      </div>
    `;
    // Set max value for timestamp input based on shot duration
    const timestampInput = document.getElementById("keyframeTimestamp");
    const shotDuration = this.currentShot?.duration || 0;
    if (shotDuration > 0) {
      // Calculate the maximum allowed timestamp (shot duration minus 1 frame)
      const frameRate = this.currentProduction?.frameRate || 24;
      const frameDuration = 1 / frameRate;
      const maxAllowedTime = Math.max(0, shotDuration - frameDuration);
      // Round UP to 3 decimal places to ensure we stay in the correct frame
      const roundedMaxTime = Math.ceil(maxAllowedTime * 1000) / 1000;
      timestampInput.max = roundedMaxTime.toFixed(3);
      document.getElementById("timestampMaxHelp").textContent =
        `Maximum: ${roundedMaxTime.toFixed(3)}s (last frame of shot)`;
    } else {
      timestampInput.max = "0.000";
      document.getElementById("timestampMaxHelp").textContent =
        `Maximum: 0.000s`;
    }
    // Add event listeners for image action buttons
    this.addModalImageActionListeners();
    // Add on blur listener for timestamp validation
    timestampInput.addEventListener("blur", () =>
      this.validateTimestamp(timestampInput),
    );
    document.getElementById("keyframeForm").addEventListener("submit", (e) => {
      e.preventDefault();
      this.saveKeyframe(keyframe);
      // Clear temporary image data after form submission
      this.currentKeyframeImage = null;
    });
    // Add explicit cancel button handler to ensure proper cleanup
    document.getElementById('keyframeCancelBtn').addEventListener('click', () => {
      // Clear temporary image data before closing
      this.currentKeyframeImage = null;
      this.pendingKeyframeChanges = null;
      this.originalKeyframeImage = null;
      this.closeModal();
    });
    this.showModal();
    // Replace icon placeholders with local SVGs
    this.replaceIcons();
    // Don't clear temporary image data here - it may be needed for the modal display
  }

  addModalImageActionListeners() {
    const modal = document.getElementById("modal");
    const imageSection = document.getElementById("imageSection");
    const imageContainer = imageSection?.querySelector(".keyframe-image-container");
    if (!imageContainer) return;
    // Remove existing event listeners by cloning and replacing the container
    const newImageContainer = imageContainer.cloneNode(true);
    imageContainer.parentNode.replaceChild(newImageContainer, imageContainer);
    // Add double-click handler to the image itself in the modal
    const imageElement = newImageContainer.querySelector('.keyframe-image');
    const placeholderElement = newImageContainer.querySelector('.keyframe-placeholder');
    const handleDoubleClick = (e) => {
        e.stopPropagation();
        console.log('Modal image/placeholder double-clicked');
        let currentKeyframe = modal.currentKeyframe;
        if (!currentKeyframe) {
            currentKeyframe = {
                id: "temp_" + Date.now(),
                timestamp: parseFloat(document.getElementById("keyframeTimestamp")?.value || "0"),
                description: document.getElementById("keyframeDescription")?.value || "",
                sketch: null,
                isTemporary: true
            };
        }
        // Use the centralized method to open image editor
        this.openImageEditor(currentKeyframe);
    };
    if (imageElement) {
        imageElement.addEventListener('dblclick', handleDoubleClick);
    }
    if (placeholderElement) {
        placeholderElement.addEventListener('dblclick', handleDoubleClick);
    }
    // Update the edit button click handler
    const editBtn = newImageContainer.querySelector(".image-btn.edit");
    if (editBtn) {
        editBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            console.log("Modal edit button clicked");
            let currentKeyframe = modal.currentKeyframe;
            if (!currentKeyframe) {
                currentKeyframe = {
                    id: "temp_" + Date.now(),
                    timestamp: parseFloat(document.getElementById("keyframeTimestamp")?.value || "0"),
                    description: document.getElementById("keyframeDescription")?.value || "",
                    sketch: null,
                    isTemporary: true
                };
            }
            // Use the centralized method to open image editor
            this.openImageEditor(currentKeyframe);
        });
    }
    const loadBtn = newImageContainer.querySelector(".image-btn.load");
    const saveBtn = newImageContainer.querySelector(".image-btn.save");
    const deleteBtn = newImageContainer.querySelector(".image-btn.delete");
    if (loadBtn) {
      loadBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.loadImageToModal();
      });
    }
    if (saveBtn) {
      saveBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.saveImageFromModal();
      });
    }
    if (deleteBtn) {
      deleteBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.removeKeyframeImageFromModal();
      });
    }
  }

  // Add this method to StoryboardApp class
  initializeImageEditor() {
    if (!this.imageEditor) {
        try {
            this.imageEditor = new ImageEditor();
            // Test that the required methods exist
            if (typeof this.imageEditor.open !== 'function') {
                throw new Error('ImageEditor missing required methods');
            }
            console.log('ImageEditor initialized successfully');
            return true;
        } catch (error) {
            console.error('Failed to initialize ImageEditor:', error);
            return false;
        }
    }
    return true;
  }

  openImageEditor(keyframe) {
    console.log('Opening image editor for keyframe:', keyframe);
    if (!keyframe) {
        console.error('No keyframe provided to image editor');
        return;
    }
    // Ensure we have a shot context
    if (!this.currentShot) {
        console.error('No current shot available for image editor');
        return;
    }
    // Initialize editor if needed
    if (!this.initializeImageEditor()) {
        this.showWarningModal('Error', 'Failed to initialize image editor. Please try again.');
        return;
    }
    // Store the original image for cancel functionality
    this.originalKeyframeImage = keyframe.sketch;
    // Open the editor
    try {
        this.imageEditor.open(keyframe, this.currentShot);
        console.log('Image editor opened successfully');
    } catch (error) {
        console.error('Error opening image editor:', error);
        this.showWarningModal('Error', 'Failed to open image editor: ' + error.message);
    }
  }

  loadImageToModal() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.onchange = (e) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (e) => {
          this.currentKeyframeImage = e.target.result;
          // Update the image container
          const imageContainer = document.querySelector(
            "#imageSection .keyframe-image-container",
          );
          if (imageContainer) {
            imageContainer.innerHTML = `
              <img class="keyframe-image" src="${this.currentKeyframeImage}" alt="Keyframe" style="width: 100%; height: 100%; object-fit: contain;">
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
            // Re-add event listeners
            this.addModalImageActionListeners();
            // Ensure Feather icons are updated
            this.replaceIcons();
          }
        };
        reader.readAsDataURL(file);
      }
    };
    input.click();
  }

  saveImageFromModal() {
    const img = document.querySelector("#imageSection .keyframe-image");
    if (img && img.src) {
      const link = document.createElement("a");
      link.download = "keyframe_image.png";
      link.href = img.src;
      link.click();
    }
  }

  removeKeyframeImageFromModal() {
    // Create inline confirmation dialog that doesn't interfere with the main modal
    const confirmOverlay = document.createElement("div");
    confirmOverlay.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background-color: rgba(0,0,0,0.7);
      z-index: 1001;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1rem;
    `;
    confirmOverlay.innerHTML = `
      <div class="confirm-dialog" style="
        background-color: white;
        border-radius: 0.5rem;
        max-width: 400px;
        width: 100%;
        box-shadow: 0 4px 20px rgba(0,0,0,0.3);
      ">
        <div class="modal-header confirm-header" style="background-color: var(--primary-color); color: white; padding: 1rem 1.5rem; border-radius: 0.5rem 0.5rem 0 0; display: flex; align-items: center; gap: 0.75rem;">
          <img src="favicon.svg" alt="StoryboardForge" class="confirm-icon" style="width: 1.25rem; height: 1.25rem; flex-shrink: 0;">
          <h2 style="font-size: 1.25rem; margin: 0;">Confirmation</h2>
        </div>
        <div class="modal-body" style="padding: 1.5rem;">
          <p style="margin-bottom: 1.5rem;">Delete this keyframe image?</p>
          <div class="form-actions" style="display: flex; gap: 1rem; justify-content: flex-end;">
            <button type="button" class="btn btn-secondary" id="imageDeleteCancel" style="
              padding: 0.5rem 1rem;
              border: none;
              border-radius: 0.25rem;
              cursor: pointer;
              font-size: 1rem;
              background-color: #95a5a6;
              color: white;
            ">Cancel</button>
            <button type="button" class="btn btn-danger" id="imageDeleteOk" style="
              padding: 0.5rem 1rem;
              border: none;
              border-radius: 0.25rem;
              cursor: pointer;
              font-size: 1rem;
              background-color: var(--accent-color);
              color: white;
            ">Delete</button>
          </div>
        </div>
      </div>
    `;
    // Add to body
    document.body.appendChild(confirmOverlay);
    // Add event listeners
    document
      .getElementById("imageDeleteCancel")
      .addEventListener("click", () => {
        document.body.removeChild(confirmOverlay);
      });
    document.getElementById("imageDeleteOk").addEventListener("click", () => {
      document.body.removeChild(confirmOverlay);
      // Perform the deletion
      const imageSection = document.getElementById("imageSection");
      // Find the img element within the imageSection
      const imgElement = imageSection.querySelector("img.keyframe-image");
      if (imgElement) {
        imgElement.remove();
      }
      // Replace with placeholder and re-add actions
      const imageContainer = document.querySelector(
        "#imageSection .keyframe-image-container",
      );
      if (imageContainer) {
        const aspectRatioText =
          this.currentProduction.aspectRatio ||
          `${this.currentProduction.width}:${this.currentProduction.height}`;
        imageContainer.innerHTML = `
          <div class="keyframe-placeholder">${aspectRatioText}</div>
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
        // Re-add event listeners
        this.addModalImageActionListeners();
        // Update Feather icons
        this.replaceIcons();
      }
      this.currentKeyframeImage = null;
    });
    // Close on overlay click
    confirmOverlay.addEventListener("click", (e) => {
      if (e.target === confirmOverlay) {
        document.body.removeChild(confirmOverlay);
      }
    });
    this.replaceIcons(); // Ensure icons are updated
  }

  saveKeyframe(existingKeyframe = null) {
    const formData = new FormData(document.getElementById("keyframeForm"));
    let timestamp = parseFloat(formData.get("timestamp"));
    // Validate timestamp against shot duration
    const shotDuration = this.currentShot?.duration || 0;
    // Round timestamp to 3 decimal places for consistent comparison
    timestamp = parseFloat(timestamp.toFixed(3));
    // Calculate the maximum allowed timestamp (shot duration minus 1 frame)
    const frameRate = this.currentProduction?.frameRate || 24;
    const frameDuration = 1 / frameRate;
    const maxAllowedTime = Math.max(0, shotDuration - frameDuration);
    // Round UP to 3 decimal places to ensure we stay in the correct frame
    const roundedMaxTime = Math.ceil(maxAllowedTime * 1000) / 1000;
    // Handle invalid timestamps
    if (isNaN(timestamp) || timestamp < 0) {
      // If invalid, reset to 0
      const warningMessage = `Keyframe timestamp is invalid. It has been reset to 0.000s.`;
      timestamp = 0;
      const timestampInput = document.getElementById("keyframeTimestamp");
      if (timestampInput) {
        timestampInput.value = timestamp.toFixed(3);
      }
      this.showWarningModal("Timestamp Invalid", warningMessage);
    } else if (timestamp >= shotDuration) {
      // Timestamp would be in the next shot - adjust to last valid frame
      const adjustedTimestamp = parseFloat(roundedMaxTime.toFixed(3));
      const warningMessage = `Keyframe timestamp (${timestamp.toFixed(3)}s) would be in the next shot. The timestamp has been adjusted to ${adjustedTimestamp.toFixed(3)}s (last frame of this shot).`;
      timestamp = adjustedTimestamp;
      const timestampInput = document.getElementById("keyframeTimestamp");
      if (timestampInput) {
        timestampInput.value = timestamp.toFixed(3);
      }
      this.showWarningModal("Timestamp Adjusted", warningMessage);
    }
    const keyframe = {
      timestamp: timestamp,
      description: formData.get("description"),
    };
    // Handle image data - check if image was explicitly deleted
    const imageWasDeleted =
      existingKeyframe?.sketch &&
      !document.querySelector("#imageSection .keyframe-image");
    if (this.currentKeyframeImage) {
      // New image loaded
      keyframe.sketch = this.currentKeyframeImage;
    } else if (imageWasDeleted) {
      // Image was explicitly deleted - don't preserve old image
      keyframe.sketch = null;
    } else if (existingKeyframe?.sketch) {
      // No changes to image - keep existing
      keyframe.sketch = existingKeyframe.sketch;
    }
    if (existingKeyframe) {
      keyframe.id = existingKeyframe.id;
      keyframe.createdAt = existingKeyframe.createdAt;
    }
    const savedKeyframe = storageManager.saveKeyframe(
      this.currentProduction.id,
      this.currentScene.id,
      this.currentShot.id,
      keyframe,
    );
    // Update current data
    this.currentProduction = storageManager.getProduction(
      this.currentProduction.id,
    );
    this.currentScene = storageManager.getScene(
      this.currentProduction.id,
      this.currentScene.id,
    );
    this.currentShot = storageManager.getShot(
      this.currentProduction.id,
      this.currentScene.id,
      this.currentShot.id,
    );
    if (existingKeyframe && this.currentKeyframe?.id === existingKeyframe.id) {
      this.currentKeyframe = savedKeyframe;
    }
    this.closeModal();
    // Store the keyframe ID for selection restoration
    const savedKeyframeId = savedKeyframe ? savedKeyframe.id : null;
    // Reload the keyframes mode with timeline preservation first
    this.loadKeyframesMode(true);
    // Refresh timeline to reflect changes
    if (timelineManager) {
      timelineManager.loadProduction(this.currentProduction, true);
    }
    // Monitor storage after saving keyframe (especially if it has an image)
    if (storageManager && keyframe.sketch) {
      storageManager.monitorStorage(this);
    }
    // Now restore the selection with the updated keyframe reference
    if (timelineManager && savedKeyframeId) {
      // Find the keyframe in the updated data structure
      const updatedKeyframe = this.currentShot.keyframes?.find(
        (kf) => kf.id === savedKeyframeId,
      );
      if (updatedKeyframe) {
        // Update both app and timeline selections
        this.currentKeyframe = updatedKeyframe;
        timelineManager.selectedKeyframe = updatedKeyframe;
        // Force timeline re-render to show selection
        timelineManager.render();
      }
    }
  }

  deleteKeyframe(keyframe) {
    this.showConfirmDialog(
      "Are you sure you want to delete this keyframe? This action cannot be undone.",
      () => {
        storageManager.deleteKeyframe(
          this.currentProduction.id,
          this.currentScene.id,
          this.currentShot.id,
          keyframe.id,
        );
        // Update current data
        this.currentProduction = storageManager.getProduction(
          this.currentProduction.id,
        );
        this.currentScene = storageManager.getScene(
          this.currentProduction.id,
          this.currentScene.id,
        );
        this.currentShot = storageManager.getShot(
          this.currentProduction.id,
          this.currentScene.id,
          this.currentShot.id,
        );
        if (this.currentKeyframe?.id === keyframe.id) {
          this.currentKeyframe = null;
        }
        this.loadKeyframesMode();
      },
    );
  }

  // Preview mode methods
  enterPreviewMode() {
    this.setMode("preview");
  }

  exitPreviewMode() {
    if (this.currentShot) {
      this.setMode("shots");
    } else if (this.currentScene) {
      this.setMode("scenes");
    } else {
      this.setMode("productions");
    }
    this.previewMode = false;
  }

  onSceneSelected(scene) {
    if (!scene || !scene.id) return; // Check for null
    // No further action needed here, the logic is handled in onSceneSelected callback below
  }

  onShotSelected(shot) {
    if (!shot || !shot.id) return; // Check for null
    // No further action needed here, the logic is handled in onShotSelected callback below
  }

  onKeyframeSelected(keyframe) {
    if (!keyframe || !keyframe.id) return; // Check for null
    // No further action needed here, the logic is handled in onKeyframeSelected callback below
  }

  onPlaybackStart() {
    // Preview animation is handled by timeline manager
  }

  onPlaybackPause() {
    // Preview animation is handled by timeline manager
  }

  onPlaybackFinished() {
    // Reset fullscreen play button when playback finishes
    if (this.isFullscreen) {
      this.isFullscreenPlaying = false;
      const playPauseBtn = document.getElementById('fullscreenPlayPause');
      const playPauseImg = playPauseBtn?.querySelector('img');
      if (playPauseImg) {
        playPauseImg.src = 'images/play.svg';
      }
      // Clear the update interval
      if (this.fullscreenUpdateInterval) {
        clearInterval(this.fullscreenUpdateInterval);
        this.fullscreenUpdateInterval = null;
      }
      // Show controls when playback finishes
      this.showFullscreenControls();
    }
  }

  onTimeUpdate(time) {
    if (this.previewMode) {
      this.updatePreviewKeyframe();
    }
  }

  // Timeline event handlers
  onTimelineSeek(time) {
    if (this.previewMode) {
      this.updatePreviewKeyframe();
    }
  }

  // Timeline callback handlers - update selection and switch modes without timeline reset
  onSceneSelected(scene) {
    if (!scene || !scene.id) return; // Check for null
    this.currentScene = scene;
    // If not in scenes mode, switch to it but preserve timeline
    if (this.currentMode !== "scenes") {
      this.setMode("scenes");
    } else {
      this.updateCardHighlights();
    }
    // Select in timeline without centering to preserve position
    if (timelineManager) {
      timelineManager.selectScene(scene);
      timelineManager.render();
    }
  }

  onShotSelected(shot) {
    if (!shot || !shot.id) return; // Check for null
    // Find the parent scene for context
    const scene = this.currentProduction.scenes?.find((s) =>
      s.shots?.some((shotItem) => shotItem.id === shot.id),
    );
    if (scene) {
      this.currentScene = scene;
    }
    this.currentShot = shot;
    this.setMode("shots");
    // Select in timeline without centering to preserve position
    if (timelineManager) {
      timelineManager.selectShot(shot);
      timelineManager.render();
    }
  }

  onKeyframeSelected(keyframe) {
    if (!keyframe || !keyframe.id) return; // Check for null
    // Find parent shot and scene for context
    let foundShot = null;
    let foundScene = null;
    for (const scene of this.currentProduction.scenes || []) {
      if (scene.shots) {
        for (const shot of scene.shots) {
          if (shot.keyframes?.some((kf) => kf.id === keyframe.id)) {
            foundShot = shot;
            foundScene = scene;
            break;
          }
        }
      }
      if (foundShot) break;
    }
    if (foundScene && foundShot) {
      this.currentScene = foundScene;
      this.currentShot = foundShot;
      this.currentKeyframe = keyframe;
      this.setMode("keyframes");
      // Select keyframe in timeline without centering to preserve position
      if (timelineManager) {
        timelineManager.selectedKeyframe = keyframe;
        timelineManager.render();
      }
    }
  }

  // Update card highlights to sync with timeline
  updateCardHighlights() {
    // Remove all existing selections from card-item elements
    document.querySelectorAll("card-item").forEach((card) => {
      card.classList.remove("selected");
    });
    // Add selection to appropriate cards based on current mode and selection
    if (this.currentMode === "scenes" && this.currentScene) {
      const sceneCard = document.querySelector(
        `card-item[data-type="scene"][data-id="${this.currentScene.id}"]`,
      );
      if (sceneCard) sceneCard.classList.add("selected");
    } else if (this.currentMode === "shots" && this.currentShot) {
      const shotCard = document.querySelector(
        `card-item[data-type="shot"][data-id="${this.currentShot.id}"]`,
      );
      if (shotCard) shotCard.classList.add("selected");
    } else if (this.currentMode === "keyframes" && this.currentKeyframe) {
      const keyframeCard = document.querySelector(
        `card-item[data-type="keyframe"][data-id="${this.currentKeyframe.id}"]`,
      );
      if (keyframeCard) keyframeCard.classList.add("selected");
    }
  }

  // Shared method for rendering keyframe images
  renderKeyframeImages(container, keyframeResult) {
    if (!container || !keyframeResult) return;

    if (keyframeResult.crossfade && keyframeResult.keyframe1?.sketch && keyframeResult.keyframe2?.sketch) {
      // Crossfade between two keyframes
      const opacity1 = 1 - keyframeResult.blendFactor;
      const opacity2 = keyframeResult.blendFactor;
      container.innerHTML = `
        <img src="${keyframeResult.keyframe1.sketch}" style="
          position: absolute;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          opacity: ${opacity1};
          z-index: 1;
          width: 100%;
          height: 100%;
          object-fit: contain;
        ">
        <img src="${keyframeResult.keyframe2.sketch}" style="
          position: absolute;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          opacity: ${opacity2};
          z-index: 2;
          width: 100%;
          height: 100%;
          object-fit: contain;
        ">
      `;
    } else if (keyframeResult.keyframe1?.sketch) {
      // Single keyframe display
      container.innerHTML = `
        <img src="${keyframeResult.keyframe1.sketch}" style="
          width: 100%;
          height: 100%;
          object-fit: contain;
        ">
      `;
    } else {
      // No keyframes with images available
      container.innerHTML = `
        <div style="color: white; text-align: center; font-size: 1.5rem; position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);">
          <h3>No Keyframes Available</h3>
        </div>
      `;
    }
  }

  updatePreviewKeyframe() {
    const container = document.getElementById("previewKeyframe");
    if (!container) return;

    if (!timelineManager) {
      container.innerHTML = `
        <div style="color: white; text-align: center; font-size: 1.5rem; position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);">
          <h3>No Timeline Available</h3>
        </div>
      `;
      return;
    }

    // Use the unified method from TimelineManager
    const keyframeResult = timelineManager.getCurrentKeyframeData();

    if (!keyframeResult || !keyframeResult.keyframe1) {
      // No keyframes available
      container.innerHTML = `
        <div style="color: white; text-align: center; font-size: 1.5rem; position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);">
          <h3>No Keyframes Available</h3>
        </div>
      `;
      return;
    }

    // Use the shared rendering method
    this.renderKeyframeImages(container, keyframeResult);
  }

  // Utility methods
  showEmptyState(icon, title, description) {
    const mainContent = document.getElementById("mainContent");
    mainContent.innerHTML = `
      <div class="empty-state">
        <img src="images/${icon}.svg">
        <h3>${title}</h3>
        <p>${description}</p>
        <button class="btn btn-primary" onclick="app.create${this.getCreateAction()}()">
          <img src="images/plus.svg"> Create ${this.getCreateItemName()}
        </button>
      </div>
    `;
    // Replace icon placeholders with local SVGs
    this.replaceIcons();
  }

  addCreateButton(type, label) {
    const mainContent = document.getElementById("mainContent");
    const button = document.createElement("div");
    button.className = "add-item-btn create-card";
    // Add import button for productions
    if (type === "production") {
      button.innerHTML = `
        <div class="create-card-actions">
          <button class="card-btn import" title="Import Production">
            <img src="images/upload.svg" alt="Import">
          </button>
        </div>
        <img src="images/plus.svg">
        <span>${label}</span>
      `;
    } else {
      button.innerHTML = `
        <img src="images/plus.svg">
        <span>${label}</span>
      `;
    }
    button.addEventListener("click", (e) => {
      // Don't trigger create if clicking import button
      if (e.target.closest(".import")) {
        e.stopPropagation();
        this.importProduction();
        return;
      }
      switch (type) {
        case "production":
          this.createProduction();
          break;
        case "scene":
          this.createScene();
          break;
        case "shot":
          this.createShot();
          break;
        case "keyframe":
          this.createKeyframe();
          break;
      }
    });
    // Add import button handler for productions
    if (type === "production") {
      const importBtn = button.querySelector(".import");
      if (importBtn) {
        importBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          this.importProduction();
        });
      }
    }
    mainContent.appendChild(button);
    // Replace icon placeholders with local SVGs
    this.replaceIcons();
  }

  // Drag and Drop functionality
  addDragHandlers(card) {
    // Store reference to the app instance for proper scoping
    const app = this;
    card.addEventListener("dragstart", (e) => {
      app.draggedElement = card;
      card.classList.add("dragging");
      document.getElementById("mainContent").classList.add("drag-active");
      // Set drag data
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", card.dataset.id);
      // Store drag info for later use
      app.dragInfo = {
        type: card.dataset.type,
        id: card.dataset.id,
        element: card,
      };
    });
    card.addEventListener("dragend", (e) => {
      card.classList.remove("dragging");
      document.getElementById("mainContent").classList.remove("drag-active");
      // Remove all drag-over classes
      document.querySelectorAll("card-item").forEach((c) => {
        c.classList.remove("drag-over");
      });
      // Remove placeholder if it exists
      const placeholder = document.querySelector(".drag-placeholder");
      if (placeholder && placeholder.parentNode) {
        placeholder.parentNode.removeChild(placeholder);
      }
      // Clean up
      app.draggedElement = null;
      app.dragInfo = null;
    });
    card.addEventListener("dragover", (e) => {
      e.preventDefault();
      if (
        app.draggedElement &&
        app.draggedElement !== card &&
        !card.classList.contains("create-card")
      ) {
        e.dataTransfer.dropEffect = "move";
        // Remove existing drag-over classes
        document.querySelectorAll("card-item").forEach((c) => {
          c.classList.remove("drag-over");
        });
        // Add drag-over class to target
        card.classList.add("drag-over");
      }
    });
    card.addEventListener("dragleave", (e) => {
      // Only remove drag-over if we're actually leaving the card
      if (!card.contains(e.relatedTarget)) {
        card.classList.remove("drag-over");
      }
    });
    card.addEventListener("drop", (e) => {
      e.preventDefault();
      if (
        app.draggedElement &&
        app.draggedElement !== card &&
        !card.classList.contains("create-card") &&
        app.dragInfo
      ) {
        console.log("Drop detected, reordering items...");
        // Get the order of items
        const mainContent = document.getElementById("mainContent");
        const allCards = Array.from(
          mainContent.querySelectorAll("card-item:not(.create-card)"),
        );
        const draggedIndex = allCards.indexOf(app.draggedElement);
        const targetIndex = allCards.indexOf(card);
        console.log(`Moving from index ${draggedIndex} to ${targetIndex}`);
        // Reorder the items in data
        app.reorderItems(
          app.dragInfo.type,
          app.dragInfo.id,
          draggedIndex,
          targetIndex,
        );
      }
      // Clean up
      card.classList.remove("drag-over");
    });
  }

  reorderItems(type, draggedId, fromIndex, toIndex) {
    console.log(
      `Reordering ${type} with ID ${draggedId} from ${fromIndex} to ${toIndex}`,
    );
    // Don't reorder if dropping on same position
    if (fromIndex === toIndex) {
      console.log("Same position, no reordering needed");
      return;
    }
    let items;
    switch (type) {
      case "production":
        items = storageManager.getProductions();
        break;
      case "scene":
        items = this.currentProduction.scenes || [];
        break;
      case "shot":
        items = this.currentScene.shots || [];
        break;
      case "keyframe":
        // Keyframes are not reorderable via drag and drop, so this case should ideally not be reached.
        // If it is, we log an error and return.
        console.error(
          "Attempted to reorder keyframes via drag and drop, which is not supported.",
        );
        return;
      default:
        console.log("Unknown type:", type);
        return;
    }
    // Validate indices
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= items.length ||
      toIndex >= items.length
    ) {
      console.log(
        "Invalid indices:",
        fromIndex,
        toIndex,
        "items length:",
        items.length,
      );
      return;
    }
    // Find the dragged item
    const draggedItem = items.find((item) => item.id === draggedId);
    if (!draggedItem) {
      console.log("Dragged item not found");
      return;
    }
    console.log("Found dragged item:", draggedItem);
    // Remove the dragged item from its current position
    items.splice(fromIndex, 1);
    // Insert it at the new position
    items.splice(toIndex, 0, draggedItem);
    console.log(
      "Reordered items:",
      items.map((i) => i.id),
    );
    // Save the changes
    try {
      switch (type) {
        case "production":
          storageManager.saveProductions(items);
          console.log("Saved productions");
          break;
        case "scene":
          this.currentProduction.scenes = items;
          storageManager.updateProduction(this.currentProduction);
          console.log("Updated production with reordered scenes");
          break;
        case "shot":
          this.currentScene.shots = items;
          storageManager.updateProduction(this.currentProduction);
          console.log("Updated production with reordered shots");
          break;
        // Keyframes handled separately
      }
      // Refresh the current mode to show the new order
      this.setMode(this.currentMode);
      console.log("Refreshed UI");
    } catch (error) {
      console.error("Error saving reordered items:", error);
    }
  }

  getCreateAction() {
    const actions = {
      productions: "Production",
      scenes: "Scene",
      shots: "Shot",
      keyframes: "Keyframe",
    };
    return actions[this.currentMode] || "";
  }

  getCreateItemName() {
    const names = {
      productions: "Production",
      scenes: "Scene",
      shots: "Shot",
      keyframes: "Keyframe",
    };
    return names[this.currentMode] || "";
  }

  showModal() {
    document.getElementById("modal").style.display = "flex";
    // Update Feather icons
    setTimeout(() => {
      this.replaceIcons();
    }, 100);
  }

  showConfirmDialog(message, onConfirm) {
    const modalBody = document.getElementById("modalBody");
    modalBody.innerHTML = `
      <div class="modal-header confirm-header">
        <img src="favicon.svg" alt="StoryboardForge" class="confirm-icon">
        <h2>Confirmation</h2>
      </div>
      <div class="modal-body">
        <p class="confirm-message">${message}</p>
        <div class="form-actions">
          <button type="button" class="btn btn-secondary" id="confirmCancel">Cancel</button>
          <button type="button" class="btn btn-danger" id="confirmOk">OK</button>
        </div>
      </div>
    `;
    // Add event listeners
    document.getElementById("confirmCancel").addEventListener("click", () => {
      this.closeModal();
    });
    document.getElementById("confirmOk").addEventListener("click", () => {
      this.closeModal();
      onConfirm();
    });
    this.showModal();
  }

  closeModal() {
    document.getElementById("modal").style.display = "none";
    // Clear all temporary image data
    this.currentKeyframeImage = null;
    this.pendingKeyframeChanges = null;
    this.originalKeyframeImage = null;
  }

  // Export individual production
  exportProduction(production) {
    const exportData = storageManager.exportProduction(production.id);
    if (!exportData) {
      alert("Failed to export production");
      return;
    }
    const blob = new Blob([JSON.stringify(exportData, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${production.name.replace(/[^a-z0-9]/gi, "_")}_storyboard.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // Import production
  importProduction() {
    // Create a temporary file input
    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = ".json";
    fileInput.style.display = "none";
    fileInput.addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const importedProduction = storageManager.importProduction(
            e.target.result,
          );
          if (importedProduction) {
            this.showImportSuccessModal(importedProduction.name);
            // Refresh productions view to show the imported production
            this.loadProductionsMode();
          } else {
            this.showImportErrorModal(
              "Failed to import production. The file may be corrupted or in an invalid format.",
            );
          }
        } catch (error) {
          console.error('Import error:', error);
          // Check if it's a storage quota error
          if (error.message.includes('quota') || error.message.includes('storage')) {
            this.showImportErrorModal(error.message);
          } else if (error.message.includes('Invalid export format')) {
            this.showImportErrorModal("Invalid file format. Please ensure you are importing a valid StoryboardForge JSON file.");
          } else {
            this.showImportErrorModal("Error importing file: " + error.message);
          }
        }
      };
      reader.readAsText(file);
      // Clean up
      document.body.removeChild(fileInput);
    });
    document.body.appendChild(fileInput);
    fileInput.click();
  }

  // Import/Export (legacy methods)
  handleImport() {
    document.getElementById("fileInput").click();
  }

  handleFileImport(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const importedProduction = storageManager.importProduction(
          e.target.result,
        );
        if (importedProduction) {
          this.showImportSuccessModal(importedProduction.name);
          // Refresh productions view to show the imported production
          this.loadProductionsMode();
        } else {
          this.showImportErrorModal(
            "Failed to import production. The file may be corrupted or in an invalid format.",
          );
        }
      } catch (error) {
        console.error('Import error:', error);
        // Check if it's a storage quota error
        if (error.message.includes('quota') || error.message.includes('storage')) {
          this.showImportErrorModal(error.message);
        } else if (error.message.includes('Invalid export format')) {
          this.showImportErrorModal("Invalid file format. Please ensure you are importing a valid StoryboardForge JSON file.");
        } else {
          this.showImportErrorModal("Error importing file: " + error.message);
        }
      }
    };
    reader.readAsText(file);
    // Clear the input
    e.target.value = "";
  }

  handleExport() {
    if (!this.currentProduction) return;
    const exportData = storageManager.exportProduction(
      this.currentProduction.id,
    );
    if (!exportData) {
      alert("Failed to export production");
      return;
    }
    const blob = new Blob([JSON.stringify(exportData, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${this.currentProduction.name.replace(/[^a-z0-9]/gi, "_")}_storyboard.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  handleImageUpload(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      this.currentKeyframeImage = e.target.result;
      // Update the image container properly
      const imageContainer = document.querySelector(
        "#imageSection .keyframe-image-container",
      );
      if (imageContainer) {
        imageContainer.innerHTML = `
          <img class="keyframe-image" src="${this.currentKeyframeImage}" alt="Keyframe" style="width: 100%; height: 100%; object-fit: contain;">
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
        // Re-add event listeners
        this.addModalImageActionListeners();
      }
    };
    reader.readAsDataURL(file);
    // Clear the input
    e.target.value = "";
  }

  // Keyframe action methods
  loadKeyframeImage(keyframe) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.onchange = (e) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (e) => {
          // Store the image data in a temporary variable
          this.currentKeyframeImage = e.target.result;
          // Update the UI to show the loaded image
          const imageContainer = document.querySelector(
            "#imageSection .keyframe-image-container",
          );
          if (imageContainer) {
            imageContainer.innerHTML = `
              <img class="keyframe-image" src="${this.currentKeyframeImage}" alt="Keyframe" style="width: 100%; height: 100%; object-fit: contain;">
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
            // Re-add event listeners for the new image actions
            this.addModalImageActionListeners();
            this.replaceIcons(); // Ensure Feather icons are updated
          }
        };
        reader.readAsDataURL(file);
      }
    };
    input.click();
  }

  saveKeyframeImage(keyframe) {
    if (keyframe.sketch) {
      // Changed from image to sketch
      const link = document.createElement("a");
      link.download = `keyframe_${keyframe.id}.png`;
      link.href = keyframe.sketch; // Changed from image to sketch
      link.click();
    }
  }

  editKeyframeImage(keyframe) {
    this.openImageEditor(keyframe);
  }

  deleteKeyframeImage(keyframe) {
    this.showConfirmDialog("Delete this keyframe image?", () => {
      keyframe.sketch = null; // Changed from image to sketch
      this.saveData();
      this.loadKeyframesMode();
    });
  }

  // Keyboard shortcuts
  handleKeyboard(e) {
    if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
    switch (e.key) {
      case " ":
        e.preventDefault();
        if (this.currentProduction) {
          timelineManager.togglePlayback();
        }
        break;
      case "Escape":
        if (document.getElementById("modal").style.display === "flex") {
          this.closeModal();
        } else if (this.previewMode) {
          this.exitPreviewMode();
        }
        break;
      case "n":
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          switch (this.currentMode) {
            case "productions":
              this.createProduction();
              break;
            case "scenes":
              this.createScene();
              break;
            case "shots":
              this.createShot();
              break;
            case "keyframes":
              this.createKeyframe();
              break;
          }
        }
        break;
    }
  }

  // Format timestamp for keyframes with 2 decimal places (MM:SS.FF)
  formatKeyframeTimestamp(seconds) {
    const totalSeconds = Math.floor(seconds);
    const minutes = Math.floor(totalSeconds / 60);
    const remainingSeconds = totalSeconds % 60;
    const fractionalPart = seconds - totalSeconds;
    const centiseconds = Math.round(fractionalPart * 100);
    return `${minutes.toString().padStart(2, "0")}:${remainingSeconds.toString().padStart(2, "0")}.${centiseconds.toString().padStart(2, "0")}`;
  }

  // Validate timestamp input immediately when user leaves the field
  validateTimestamp(timestampInput) {
    let timestamp = parseFloat(timestampInput.value);
    // Skip validation if input is empty or invalid
    if (isNaN(timestamp) || timestamp < 0) {
      // If invalid, reset to 0
      const warningMessage = `Keyframe timestamp is invalid. It has been reset to 0.000s.`;
      timestampInput.value = "0.000";
      this.showWarningModal("Timestamp Invalid", warningMessage);
      return;
    }
    const shotDuration = this.currentShot.duration || 0;
    // Round timestamp to 3 decimal places for consistent comparison
    timestamp = parseFloat(timestamp.toFixed(3));
    // Calculate the maximum allowed timestamp (shot duration minus 1 frame)
    const frameRate = this.currentProduction?.frameRate || 24;
    const frameDuration = 1 / frameRate;
    const maxAllowedTime = Math.max(0, shotDuration - frameDuration);
    // Round UP to 3 decimal places to ensure we stay in the correct frame
    const roundedMaxTime = Math.ceil(maxAllowedTime * 1000) / 1000;
    if (timestamp >= shotDuration) {
      // Timestamp would be in the next shot - adjust to last valid frame
      const adjustedTimestamp = parseFloat(roundedMaxTime.toFixed(3));
      const warningMessage = `Keyframe timestamp (${timestamp.toFixed(3)}s) would be in the next shot. The timestamp has been adjusted to ${adjustedTimestamp.toFixed(3)}s (last frame of this shot).`;
      timestampInput.value = adjustedTimestamp.toFixed(3);
      this.showWarningModal("Timestamp Adjusted", warningMessage);
    }
  }

  // Helper method to select production by ID in productions mode
  selectProductionById(productionId) {
    const productionCard = document.querySelector(
      `card-item[data-type="production"][data-id="${productionId}"]`,
    );
    if (productionCard) {
      // Clear any existing selections first
      document
        .querySelectorAll("card-item")
        .forEach((card) => card.classList.remove("selected"));
      productionCard.classList.add("selected");
      productionCard.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  // Helper method to find first keyframe image in a production
  getFirstKeyframeImage(production) {
    if (!production.scenes) return null;
    for (const scene of production.scenes) {
      if (!scene.shots) continue;
      for (const shot of scene.shots) {
        if (!shot.keyframes) continue;
        // Sort keyframes by timestamp and find first with image
        const sortedKeyframes = shot.keyframes.sort(
          (a, b) => (a.timestamp || 0) - (b.timestamp || 0),
        );
        for (const keyframe of sortedKeyframes) {
          if (keyframe.sketch) {
            // Changed from image to sketch
            return keyframe.sketch; // Changed from image to sketch
          }
        }
      }
    }
    return null;
  }

  // Helper method to find first keyframe image in a scene
  getFirstKeyframeImageInScene(scene) {
    if (!scene.shots) return null;
    for (const shot of scene.shots) {
      if (!shot.keyframes) continue;
      // Sort keyframes by timestamp and find first with image
      const sortedKeyframes = shot.keyframes.sort(
        (a, b) => (a.timestamp || 0) - (b.timestamp || 0),
      );
      for (const keyframe of sortedKeyframes) {
        if (keyframe.sketch) {
          // Changed from image to sketch
          return keyframe.sketch; // Changed from image to sketch
        }
      }
    }
    return null;
  }

  // Helper method to find first keyframe image in a shot
  getFirstKeyframeImageInShot(shot) {
    if (!shot.keyframes) return null;
    // Sort keyframes by timestamp and find first with image
    const sortedKeyframes = shot.keyframes.sort(
      (a, b) => (a.timestamp || 0) - (b.timestamp || 0),
    );
    for (const keyframe of sortedKeyframes) {
      if (keyframe.sketch) {
        // Changed from image to sketch
        return keyframe.sketch; // Changed from image to sketch
      }
    }
    return null;
  }

  // Method to replace icon placeholders with actual SVG images
  replaceIcons() {
    // Specific replacements for icons used in the code
    document.querySelectorAll("[data-feather]").forEach((element) => {
      const iconName = element.getAttribute("data-feather");
      if (iconName) {
        // Check if the element is an img tag or something else
        if (element.tagName === "IMG") {
          element.src = `images/${iconName}.svg`;
          element.alt = iconName; // Set alt text
          element.removeAttribute("data-feather"); // Remove the data-feather attribute
        } else {
          // If it's not an img tag, create an img tag to replace it
          const img = document.createElement("img");
          img.src = `images/${iconName}.svg`;
          img.alt = iconName;
          // Copy any style attributes if necessary
          if (element.style.cssText) {
            img.style.cssText = element.style.cssText;
          }
          // Copy classes if they exist
          if (element.className) {
            img.className = element.className;
          }
          element.parentNode.replaceChild(img, element);
        }
      }
    });
  }

  // Custom modal dialogs for import feedback
  showImportSuccessModal(productionName) {
    const modalBody = document.getElementById("modalBody");
    modalBody.innerHTML = `
      <div class="modal-header success-header">
        <img src="favicon.svg" alt="StoryboardForge" class="modal-icon">
        <h2>Import Successful</h2>
      </div>
      <div class="modal-body">
        <p>Production "${productionName}" has been imported successfully.</p>
        <div class="form-actions">
          <button type="button" class="btn btn-primary" onclick="app.closeModal(); app.loadProductionsMode();">OK</button>
        </div>
      </div>
    `;
    this.showModal();
    this.replaceIcons(); // Ensure icons are updated
  }

  showImportErrorModal(message) {
    const modalBody = document.getElementById("modalBody");
    modalBody.innerHTML = `
      <div class=" modal-header error-header">
        <img src="favicon.svg" alt="StoryboardForge" class="modal-icon">
        <h2>Import Failed</h2>
      </div>
      <div class="modal-body">
        <p>${message}</p>
        <div class="form-actions">
          <button type="button" class="btn btn-primary" onclick="app.closeModal()">OK</button>
        </div>
      </div>
    `;
    this.showModal();
    this.replaceIcons(); // Ensure icons are updated
  }

  showWarningModal(title, message) {
    // Create overlay warning dialog that doesn't interfere with existing modal
    const warningOverlay = document.createElement("div");
    warningOverlay.className = "warning-overlay";
    warningOverlay.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background-color: rgba(0,0,0,0.7);
      z-index: 1001;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1rem;
    `;
    warningOverlay.innerHTML = `
      <div class="warning-dialog" style="
        background-color: white;
        border-radius: 0.5rem;
        max-width: 500px;
        width: 100%;
        box-shadow: 0 4px 20px rgba(0,0,0,0.3);
      ">
        <div class="modal-header warning-header" style="background-color: #f39c12; color: white; padding: 1rem 1.5rem; border-radius: 0.5rem 0.5rem 0 0; display: flex; align-items: center; gap: 0.75rem;">
          <img src="favicon.svg" alt="StoryboardForge" class="modal-icon" style="width: 1.25rem; height: 1.25rem; flex-shrink: 0;">
          <h2 style="font-size: 1.25rem; margin: 0;">${title}</h2>
        </div>
        <div class="modal-body" style="padding: 1.5rem;">
          <p style="margin-bottom: 1.5rem;">${message}</p>
          <div class="form-actions" style="display: flex; gap: 1rem; justify-content: flex-end;">
            <button type="button" class="btn btn-primary" id="warningOk" style="
              padding: 0.5rem 1rem;
              border: none;
              border-radius: 0.25rem;
              cursor: pointer;
              font-size: 1rem;
              background-color: var(--secondary-color);
              color: white;
            ">OK</button>
          </div>
        </div>
      </div>
    `;
    // Add to body
    document.body.appendChild(warningOverlay);
    // Add event listener to close warning
    document.getElementById("warningOk").addEventListener("click", () => {
      document.body.removeChild(warningOverlay);
    });
    // Close on overlay click
    warningOverlay.addEventListener("click", (e) => {
      if (e.target === warningOverlay) {
        document.body.removeChild(warningOverlay);
      }
    });
    this.replaceIcons(); // Ensure icons are updated
  }

  showSuccessModal(title, message) {
    // Create overlay success dialog that doesn't interfere with existing modal
    const successOverlay = document.createElement("div");
    successOverlay.className = "success-overlay";
    successOverlay.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background-color: rgba(0,0,0,0.7);
      z-index: 1001;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1rem;
    `;
    successOverlay.innerHTML = `
      <div class="success-dialog" style="
        background-color: white;
        border-radius: 0.5rem;
        max-width: 500px;
        width: 100%;
        box-shadow: 0 4px 20px rgba(0,0,0,0.3);
      ">
        <div class="modal-header success-header" style="background-color: #27ae60; color: white; padding: 1rem 1.5rem; border-radius: 0.5rem 0.5rem 0 0; display: flex; align-items: center; gap: 0.75rem;">
          <img src="favicon.svg" alt="StoryboardForge" class="modal-icon" style="width: 1.25rem; height: 1.25rem; flex-shrink: 0;">
          <h2 style="font-size: 1.25rem; margin: 0;">${title}</h2>
        </div>
        <div class="modal-body" style="padding: 1.5rem;">
          <p style="margin-bottom: 1.5rem;">${message}</p>
          <div class="form-actions" style="display: flex; gap: 1rem; justify-content: flex-end;">
            <button type="button" class="btn btn-primary" id="successOk" style="
              padding: 0.5rem 1rem;
              border: none;
              border-radius: 0.25rem;
              cursor: pointer;
              font-size: 1rem;
              background-color: #27ae60;
              color: white;
            ">OK</button>
          </div>
        </div>
      </div>
    `;
    // Add to body
    document.body.appendChild(successOverlay);
    // Add event listener
    document.getElementById("successOk").addEventListener("click", () => {
      document.body.removeChild(successOverlay);
    });
    // Replace icons
    this.replaceIcons();
  }

  showStorageReport() {
    const report = storageManager.getStorageReport();
    const health = storageManager.checkStorageHealth();

    const modalBody = document.getElementById("modalBody");
    modalBody.innerHTML = `
      <div class="modal-header">
        <h2>
          <img src="favicon.svg" alt="StoryboardForge" class="modal-icon">
          Storage Report
        </h2>
      </div>
      <div class="modal-body">
        <div style="margin-bottom: 1.5rem;">
          <h3 style="margin-bottom: 0.5rem; color: var(--text-color);">Storage Usage</h3>
          <div style="background: #f8f9fa; padding: 1rem; border-radius: 0.5rem; border-left: 4px solid ${health.status === 'critical' ? '#e74c3c' : health.status === 'warning' ? '#f39c12' : '#27ae60'};">
            <p style="margin: 0; font-weight: 500;">${health.message}</p>
            ${health.recommendation ? `<p style="margin: 0.5rem 0 0 0; font-size: 0.9rem; color: #666;">${health.recommendation}</p>` : ''}
          </div>
          <div style="margin-top: 1rem;">
            <p><strong>Used:</strong> ${storageManager.formatBytes(report.storage.used)} (${report.storage.percentage.toFixed(1)}%)</p>
            <p><strong>Available:</strong> ${storageManager.formatBytes(report.storage.remaining)}</p>
            <p><strong>Estimated Quota:</strong> ${storageManager.formatBytes(report.storage.quota)}</p>
            <p style="font-size: 0.85rem; color: #666; margin-top: 0.5rem; font-style: italic;">
              * Quota is estimated based on typical browser localStorage limits and may vary between browsers.
            </p>
          </div>
        </div>

        <div style="margin-bottom: 1.5rem;">
          <h3 style="margin-bottom: 0.5rem; color: var(--text-color);">Content Summary</h3>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
            <div>
              <p><strong>Productions:</strong> ${report.counts.productions}</p>
              <p><strong>Scenes:</strong> ${report.counts.scenes}</p>
            </div>
            <div>
              <p><strong>Shots:</strong> ${report.counts.shots}</p>
              <p><strong>Keyframes:</strong> ${report.counts.keyframes}</p>
            </div>
          </div>
          <p><strong>Keyframes with images:</strong> ${report.counts.keyframesWithImages}</p>
        </div>

        <div class="form-actions">
          <button type="button" class="btn btn-secondary" onclick="app.closeModal()">Close</button>
        </div>
      </div>
    `;
    this.showModal();
    this.replaceIcons();
  }

  exportKeyframes(production = null) {
    const targetProduction = production || this.currentProduction;
    if (!targetProduction) {
      alert("No production selected");
      return;
    }
    const scenes = targetProduction.scenes || [];
    let exportedCount = 0;
    scenes.forEach((scene, sceneIndex) => {
      if (scene.shots) {
        scene.shots.forEach((shot, shotIndex) => {
          if (shot.keyframes) {
            shot.keyframes.forEach((keyframe, keyframeIndex) => {
              if (keyframe.sketch && keyframe.sketch !== undefined) {
                // Generate keyframe identifier (letters a-z, then numbers)
                let keyframeId;
                if (keyframeIndex < 26) {
                  keyframeId = String.fromCharCode(97 + keyframeIndex); // 'a', 'b', 'c', etc.
                } else {
                  keyframeId = (keyframeIndex + 1).toString(); // 27, 28, 29, etc.
                }
                const filename = `Keyframe ${sceneIndex + 1}-${shotIndex + 1}${keyframeIndex < 26 ? keyframeId : "-" + keyframeId}.png`;
                // Create download link
                const link = document.createElement("a");
                link.href = keyframe.sketch;
                link.download = filename;
                link.click();
                exportedCount++;
                // Add a small delay between downloads to prevent browser blocking
                setTimeout(() => {}, 100);
              }
            });
          }
        });
      }
    });
    if (exportedCount === 0) {
      this.showWarningModal("Export Keyframes", "No keyframes with images found to export");
    } else {
      this.showSuccessModal("Export Keyframes", `Exported ${exportedCount} keyframe${exportedCount !== 1 ? 's' : ''}`);
    }
  }

  // Fullscreen preview methods
  initializeFullscreenPreview() {
    // Get all elements first with null checks
    const elements = {
      fullscreenBtn: document.getElementById('fullscreenBtn'),
      fullscreenPlayPause: document.getElementById('fullscreenPlayPause'),
      fullscreenGotoStart: document.getElementById('fullscreenGotoStart'),
      fullscreenGotoSceneStart: document.getElementById('fullscreenGotoSceneStart'),
      fullscreenGotoSceneEnd: document.getElementById('fullscreenGotoSceneEnd'),
      fullscreenGotoEnd: document.getElementById('fullscreenGotoEnd'),
      fullscreenPreview: document.getElementById('fullscreenPreview'),
      fullscreenImageContainer: document.querySelector('#fullscreenPreview .fullscreen-image-container'),
      fullscreenControls: document.getElementById('fullscreenControls'),
      fullscreenProgressFill: document.getElementById('fullscreenProgressFill')
    };

    // Store elements for later use
    this.fullscreenElements = elements;

    // Only add listeners if elements exist
    if (elements.fullscreenBtn) {
      elements.fullscreenBtn.addEventListener('click', () => {
        if (this.currentMode === 'preview') {
          this.enterFullscreenPreview();
        }
      });
    }

    // Set up fullscreen controls event listeners
    if (elements.fullscreenPlayPause) {
      elements.fullscreenPlayPause.addEventListener('click', () => this.toggleFullscreenPlayback());
    }
    if (elements.fullscreenGotoStart) {
      elements.fullscreenGotoStart.addEventListener('click', () => this.fullscreenGotoStart());
    }
    if (elements.fullscreenGotoSceneStart) {
      elements.fullscreenGotoSceneStart.addEventListener('click', () => this.fullscreenGotoSceneStart());
    }
    if (elements.fullscreenGotoSceneEnd) {
      elements.fullscreenGotoSceneEnd.addEventListener('click', () => this.fullscreenGotoSceneEnd());
    }
    if (elements.fullscreenGotoEnd) {
      elements.fullscreenGotoEnd.addEventListener('click', () => this.fullscreenGotoEnd());
    }
    
    // Exit fullscreen button
    const fullscreenExitBtn = document.getElementById('fullscreenExitBtn');
    if (fullscreenExitBtn) {
      fullscreenExitBtn.addEventListener('click', () => this.exitFullscreenPreview());
    }

    // Mouse movement to show controls
    if (elements.fullscreenPreview) {
      elements.fullscreenPreview.addEventListener('mousemove', () => this.showFullscreenControls());
    }

    // Set up event handlers for cleanup
    this.fullscreenChangeHandler = () => {
      if (!document.fullscreenElement && this.isFullscreen) {
        this.exitFullscreenPreview();
      }
    };

    this.fullscreenKeydownHandler = (e) => this.handleFullscreenKeydown(e);

    // Add event listeners
    document.addEventListener('fullscreenchange', this.fullscreenChangeHandler);
    document.addEventListener('keydown', this.fullscreenKeydownHandler);
  }

  enterFullscreenPreview() {
    if (!this.currentProduction || this.currentMode !== 'preview') return;

    const { fullscreenPreview } = this.fullscreenElements || {};
    if (!fullscreenPreview) {
      console.error('Fullscreen preview element not found');
      return;
    }

    // Check if fullscreen is supported
    if (!document.documentElement.requestFullscreen) {
      this.showWarningModal('Fullscreen Not Supported', 'Your browser does not support fullscreen mode');
      return;
    }

    // Get current keyframe and its image
    const currentKeyframe = timelineManager ? timelineManager.getCurrentKeyframe() : null;
    if (!currentKeyframe || !currentKeyframe.sketch) {
      this.showWarningModal('No Keyframe', 'No keyframe with image available to display');
      return;
    }

    // Enter browser fullscreen
    document.documentElement.requestFullscreen().then(() => {
      // Show the fullscreen preview after successfully entering fullscreen
      this.isFullscreen = true;
      fullscreenPreview.style.display = 'flex';
      this.updateFullscreenKeyframe();
      this.showFullscreenControls();
    });
  }

  exitFullscreenPreview() {
    this.isFullscreen = false;
    this.isFullscreenPlaying = false;

    // Clear all timers
    if (this.fullscreenHideTimer) {
      clearTimeout(this.fullscreenHideTimer);
      this.fullscreenHideTimer = null;
    }

    if (this.fullscreenUpdateInterval) {
      clearInterval(this.fullscreenUpdateInterval);
      this.fullscreenUpdateInterval = null;
    }

    // Hide fullscreen preview
    const { fullscreenPreview } = this.fullscreenElements || {};
    if (fullscreenPreview) {
      fullscreenPreview.style.display = 'none';
    }

    // Exit browser fullscreen only if we're actually in fullscreen mode
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(err => {
        console.error('Error exiting fullscreen:', err);
        // Silently handle the error since the preview is already hidden
      });
    }
  }

  toggleFullscreenPlayback() {
    if (!this.isFullscreen) return;

    // If at the end of production, reset to start before playing
    if (timelineManager) {
      const actualDuration = timelineManager.getActualProductionDuration();
      if (timelineManager.currentTime >= actualDuration && !this.isFullscreenPlaying) {
        timelineManager.setCurrentTime(0);
        this.updateFullscreenKeyframe();
      }
    }

    this.isFullscreenPlaying = !this.isFullscreenPlaying;
    const playPauseBtn = document.getElementById('fullscreenPlayPause');
    const playPauseImg = playPauseBtn?.querySelector('img');

    if (this.isFullscreenPlaying) {
      if (playPauseImg) playPauseImg.src = 'images/pause.svg';
      if (timelineManager) {
        timelineManager.play();
        // Set up interval to update fullscreen image during playback
        this.fullscreenUpdateInterval = setInterval(() => {
          this.updateFullscreenKeyframe();
        }, StoryboardApp.FULLSCREEN_CONFIG.UPDATE_INTERVAL);
      }
      this.hideFullscreenControlsDelayed();
    } else {
      if (playPauseImg) playPauseImg.src = 'images/play.svg';
      if (timelineManager) timelineManager.pause();
      // Clear the update interval
      if (this.fullscreenUpdateInterval) {
        clearInterval(this.fullscreenUpdateInterval);
        this.fullscreenUpdateInterval = null;
      }
      this.showFullscreenControls();
    }
  }

  showFullscreenControls() {
    if (!this.isFullscreen) return;

    const { fullscreenControls } = this.fullscreenElements || {};
    if (fullscreenControls) {
      fullscreenControls.classList.remove('hidden');
    }

    if (!this.isFullscreenPlaying) {
      // Keep controls visible when paused
      if (this.fullscreenHideTimer) {
        clearTimeout(this.fullscreenHideTimer);
        this.fullscreenHideTimer = null;
      }
    }
  }

  hideFullscreenControlsDelayed() {
    if (!this.isFullscreen || !this.isFullscreenPlaying) return;

    if (this.fullscreenHideTimer) {
      clearTimeout(this.fullscreenHideTimer);
    }

    this.fullscreenHideTimer = setTimeout(() => {
      const { fullscreenControls } = this.fullscreenElements || {};
      if (fullscreenControls && this.isFullscreenPlaying) {
        fullscreenControls.classList.add('hidden');
      }
    }, StoryboardApp.FULLSCREEN_CONFIG.CONTROLS_HIDE_DELAY);
  }

  fullscreenGotoStart() {
    if (timelineManager) {
      timelineManager.gotoProductionStart();
      this.updateFullscreenKeyframe();
    }
  }

  fullscreenGotoSceneStart() {
    if (timelineManager) {
      timelineManager.gotoSceneStart();
      this.updateFullscreenKeyframe();
    }
  }

  fullscreenGotoSceneEnd() {
    if (timelineManager) {
      timelineManager.gotoSceneEnd();
      this.updateFullscreenKeyframe();
    }
  }

  fullscreenGotoEnd() {
    if (timelineManager) {
      timelineManager.gotoProductionEnd();
      this.updateFullscreenKeyframe();
    }
  }

  updateFullscreenKeyframe() {
    if (!this.isFullscreen || !timelineManager) return;

    const { fullscreenImageContainer, fullscreenProgressFill } = this.fullscreenElements || {};
    if (!fullscreenImageContainer) return;

    try {
      // Use the unified method from TimelineManager
      const keyframeResult = timelineManager.getCurrentKeyframeData();

      if (keyframeResult && keyframeResult.keyframe1?.sketch) {
        // Use the shared rendering method
        this.renderKeyframeImages(fullscreenImageContainer, keyframeResult);
      }

      // Update progress bar
      if (fullscreenProgressFill && timelineManager.production) {
        const actualDuration = timelineManager.getActualProductionDuration();
        if (actualDuration > 0) {
          const progress = (timelineManager.currentTime / actualDuration) * 100;
          fullscreenProgressFill.style.width = `${Math.min(StoryboardApp.FULLSCREEN_CONFIG.MAX_PROGRESS_WIDTH, Math.max(StoryboardApp.FULLSCREEN_CONFIG.MIN_PROGRESS_WIDTH, progress))}%`;
        }
      }
    } catch (error) {
      console.error('Error updating fullscreen keyframe:', error);
    }
  }

  handleFullscreenKeydown(e) {
    if (!this.isFullscreen) return;
    switch (e.key) {
      case 'Escape':
        e.preventDefault();
        this.exitFullscreenPreview();
        break;
      case ' ':
        e.preventDefault();
        this.toggleFullscreenPlayback();
        break;
    }
  }

  // Cleanup method
  destroy() {
    // Exit fullscreen if active
    if (this.isFullscreen) {
      this.exitFullscreenPreview();
    }

    // Clean up timers
    if (this.fullscreenHideTimer) {
      clearTimeout(this.fullscreenHideTimer);
      this.fullscreenHideTimer = null;
    }

    if (this.fullscreenUpdateInterval) {
      clearInterval(this.fullscreenUpdateInterval);
      this.fullscreenUpdateInterval = null;
    }

    // Remove event listeners
    if (this.fullscreenChangeHandler) {
      document.removeEventListener('fullscreenchange', this.fullscreenChangeHandler);
      this.fullscreenChangeHandler = null;
    }

    if (this.fullscreenKeydownHandler) {
      document.removeEventListener('keydown', this.fullscreenKeydownHandler);
      this.fullscreenKeydownHandler = null;
    }
  }
}

// Initialize the application and timeline manager
document.addEventListener("DOMContentLoaded", (event) => {
  window.app = new StoryboardApp();
  // Initialize timeline manager with a small delay to ensure DOM is settled
  setTimeout(() => {
    window.timelineManager = new TimelineManager();
    // Force timeline refresh if there's already a production loaded
    if (window.app && window.app.currentProduction) {
      setTimeout(() => {
        if (window.timelineManager) {
          window.timelineManager.loadProduction(window.app.currentProduction);
        }
      }, 100);
    }
  }, 50);
});