// Storage management for StoryboardForge
class StorageManager {
  constructor() {
    this.storageKey = 'storyboardforge_data';
    this.init();
  }

  init() {
    // Initialize storage if it doesn't exist
    if (!localStorage.getItem(this.storageKey)) {
      this.saveData({
        productions: {},
        settings: {
          lastOpenedProduction: null
        }
      });
    }
  }

  // Load all data from localStorage
  loadData() {
    try {
      const data = localStorage.getItem(this.storageKey);
      return data ? JSON.parse(data) : { productions: {}, settings: {} };
    } catch (error) {
      console.error('Error loading data from localStorage:', error);
      return { productions: {}, settings: {} };
    }
  }

  // Save all data to localStorage
  saveData(data) {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(data));
      return true;
    } catch (error) {
      console.error('Error saving data to localStorage:', error);

      // Check if it's a quota exceeded error
      if (error.name === 'QuotaExceededError' || error.message.includes('quota')) {
        throw new Error('Storage quota exceeded. Please free up space by deleting unused productions or keyframes and try again.');
      }

      return false;
    }
  }

  // Get all productions
  getProductions() {
    const data = this.loadData();
    return Object.values(data.productions || {});
  }

  // Get specific production by ID
  getProduction(id) {
    const data = this.loadData();
    return data.productions[id] || null;
  }

  // Save production
  saveProduction(production) {
    const data = this.loadData();
    if (!data.productions) {
      data.productions = {};
    }

    // Ensure production has an ID
    if (!production.id) {
      production.id = this.generateId();
    }

    // Update timestamps
    const now = new Date().toISOString();
    if (!production.createdAt) {
      production.createdAt = now;
    }
    production.updatedAt = now;

    data.productions[production.id] = production;
    this.saveData(data);
    return production;
  }

  // Save entire productions list (for reordering)
  saveProductions(productions) {
    const data = this.loadData();
    data.productions = {};

    // Convert array back to object keyed by ID
    productions.forEach(production => {
      production.updatedAt = new Date().toISOString();
      data.productions[production.id] = production;
    });

    this.saveData(data);
    return true;
  }

  // Update existing production (alias for saveProduction)
  updateProduction(production) {
    return this.saveProduction(production);
  }

  // Delete production
  deleteProduction(id) {
    const data = this.loadData();
    if (data.productions && data.productions[id]) {
      delete data.productions[id];

      // Clear last opened if it was this production
      if (data.settings.lastOpenedProduction === id) {
        data.settings.lastOpenedProduction = null;
      }

      this.saveData(data);
      return true;
    }
    return false;
  }

  // Get scene from production
  getScene(productionId, sceneId) {
    const production = this.getProduction(productionId);
    if (!production || !production.scenes) return null;
    return production.scenes.find(scene => scene.id === sceneId) || null;
  }

  // Save scene to production
  saveScene(productionId, scene) {
    const production = this.getProduction(productionId);
    if (!production) return null;

    if (!production.scenes) {
      production.scenes = [];
    }

    // Ensure scene has an ID
    if (!scene.id) {
      scene.id = this.generateId();
    }

    // Update timestamps
    const now = new Date().toISOString();
    if (!scene.createdAt) {
      scene.createdAt = now;
    }
    scene.updatedAt = now;

    // Update or add scene
    const existingIndex = production.scenes.findIndex(s => s.id === scene.id);
    if (existingIndex >= 0) {
      production.scenes[existingIndex] = scene;
    } else {
      production.scenes.push(scene);
    }

    this.saveProduction(production);
    return scene;
  }

  // Delete scene from production
  deleteScene(productionId, sceneId) {
    const production = this.getProduction(productionId);
    if (!production || !production.scenes) return false;

    const sceneIndex = production.scenes.findIndex(scene => scene.id === sceneId);
    if (sceneIndex >= 0) {
      production.scenes.splice(sceneIndex, 1);
      this.saveProduction(production);
      return true;
    }
    return false;
  }

  // Get shot from scene
  getShot(productionId, sceneId, shotId) {
    const scene = this.getScene(productionId, sceneId);
    if (!scene || !scene.shots) return null;
    return scene.shots.find(shot => shot.id === shotId) || null;
  }

  // Save shot to scene
  saveShot(productionId, sceneId, shot) {
    const production = this.getProduction(productionId);
    if (!production) return null;

    const scene = production.scenes.find(s => s.id === sceneId);
    if (!scene) return null;

    if (!scene.shots) {
      scene.shots = [];
    }

    // Ensure shot has an ID
    if (!shot.id) {
      shot.id = this.generateId();
    }

    // Update timestamps
    const now = new Date().toISOString();
    if (!shot.createdAt) {
      shot.createdAt = now;
    }
    shot.updatedAt = now;

    // Update or add shot
    const existingIndex = scene.shots.findIndex(s => s.id === shot.id);
    if (existingIndex >= 0) {
      scene.shots[existingIndex] = shot;
    } else {
      scene.shots.push(shot);
    }

    this.saveProduction(production);
    return shot;
  }

  // Delete shot from scene
  deleteShot(productionId, sceneId, shotId) {
    const production = this.getProduction(productionId);
    if (!production) return false;

    const scene = production.scenes.find(s => s.id === sceneId);
    if (!scene || !scene.shots) return false;

    const shotIndex = scene.shots.findIndex(shot => shot.id === shotId);
    if (shotIndex >= 0) {
      scene.shots.splice(shotIndex, 1);
      this.saveProduction(production);
      return true;
    }
    return false;
  }

  // Get keyframe from shot
  getKeyframe(productionId, sceneId, shotId, keyframeId) {
    const shot = this.getShot(productionId, sceneId, shotId);
    if (!shot || !shot.keyframes) return null;
    return shot.keyframes.find(keyframe => keyframe.id === keyframeId) || null;
  }

  // Save keyframe to shot
  saveKeyframe(productionId, sceneId, shotId, keyframe) {
    const production = this.getProduction(productionId);
    if (!production) return null;

    const scene = production.scenes.find(s => s.id === sceneId);
    if (!scene) return null;

    const shot = scene.shots.find(s => s.id === shotId);
    if (!shot) return null;

    if (!shot.keyframes) {
      shot.keyframes = [];
    }

    // Ensure keyframe has an ID
    if (!keyframe.id) {
      keyframe.id = this.generateId();
    }

    // Update timestamps
    const now = new Date().toISOString();
    if (!keyframe.createdAt) {
      keyframe.createdAt = now;
    }
    keyframe.updatedAt = now;

    // Update or add keyframe
    const existingIndex = shot.keyframes.findIndex(k => k.id === keyframe.id);
    if (existingIndex >= 0) {
      shot.keyframes[existingIndex] = keyframe;
    } else {
      shot.keyframes.push(keyframe);
    }

    // Sort keyframes by timestamp
    shot.keyframes.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));

    this.saveProduction(production);
    return keyframe;
  }

  // Delete keyframe from shot
  deleteKeyframe(productionId, sceneId, shotId, keyframeId) {
    const production = this.getProduction(productionId);
    if (!production) return false;

    const scene = production.scenes.find(s => s.id === sceneId);
    if (!scene) return false;

    const shot = scene.shots.find(s => s.id === shotId);
    if (!shot || !shot.keyframes) return false;

    const keyframeIndex = shot.keyframes.findIndex(keyframe => keyframe.id === keyframeId);
    if (keyframeIndex >= 0) {
      shot.keyframes.splice(keyframeIndex, 1);
      this.saveProduction(production);
      return true;
    }
    return false;
  }

  // Export production to JSON
  exportProduction(productionId) {
    const production = this.getProduction(productionId);
    if (!production) return null;

    return {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      production: production
    };
  }

  // Import production from JSON
  importProduction(jsonData) {
    try {
      const importData = typeof jsonData === 'string' ? JSON.parse(jsonData) : jsonData;

      // Validate file structure
      if (!importData || typeof importData !== 'object') {
        throw new Error('Invalid export format: file is not a valid JSON object');
      }

      if (!importData.production) {
        throw new Error('Invalid export format: missing production data');
      }

      const production = importData.production;

      // Validate production structure
      if (!production || typeof production !== 'object') {
        throw new Error('Invalid export format: production data is not a valid object');
      }

      if (!production.name || typeof production.name !== 'string') {
        throw new Error('Invalid export format: production must have a valid name');
      }

      // Generate new ID to avoid conflicts
      const oldId = production.id;
      production.id = this.generateId();

      // Update name to indicate it's imported
      if (!production.name.includes('(Imported)')) {
        production.name = `${production.name} (Imported)`;
      }

      // Validate and fix production structure if needed
      if (!production.scenes) {
        production.scenes = [];
      }

      // Ensure basic properties exist
      if (!production.width) production.width = 1920;
      if (!production.height) production.height = 1080;
      if (!production.frameRate) production.frameRate = 24;
      if (!production.aspectRatio) production.aspectRatio = "16:9";

      // Check storage after all modifications are complete
      const importDataString = JSON.stringify(production);
      const importSize = new Blob([importDataString]).size;
      const currentStorage = this.getStorageInfo();

      if (importSize > currentStorage.remaining) {
        throw new Error(`Import failed: File size (${this.formatBytes(importSize)}) exceeds available storage space (${this.formatBytes(currentStorage.remaining)}). Please free up space and try again.`);
      }

      // Save the imported production
      const savedProduction = this.saveProduction(production);

      if (!savedProduction) {
        throw new Error('Failed to save imported production to storage');
      }

      return savedProduction;
    } catch (error) {
      console.error('Error importing production:', error);
      // Re-throw the error so the calling code can handle it properly
      throw error;
    }
  }

  // Generate unique ID
  generateId() {
    return 'id_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }

  // Calculate duration for scene (sum of shot durations)
  calculateSceneDuration(scene) {
    if (!scene.shots || scene.shots.length === 0) return 0;
    return scene.shots.reduce((total, shot) => total + (shot.duration || 0), 0);
  }

  // Calculate duration for production (sum of scene durations)
  calculateProductionDuration(production) {
    if (!production.scenes || production.scenes.length === 0) return 0;
    return production.scenes.reduce((total, scene) => {
      return total + this.calculateSceneDuration(scene);
    }, 0);
  }

  // Format duration as hh:mm:ss or mm:ss
  formatDuration(seconds, includeHours = true) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);

    if (includeHours || hours > 0) {
      return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    } else {
      return `${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
  }

  // Get settings
  getSettings() {
    const data = this.loadData();
    return data.settings || {};
  }

  // Save settings
  saveSettings(settings) {
    const data = this.loadData();
    data.settings = { ...data.settings, ...settings };
    this.saveData(data);
  }

  // Clear all data (for testing or reset)
  clearAllData() {
    localStorage.removeItem(this.storageKey);
    this.init();
  }

  // Storage monitoring methods
  getStorageInfo() {
    try {
      // Get current storage usage
      const data = this.loadData();
      const dataString = JSON.stringify(data);
      const usedBytes = new Blob([dataString]).size;

      // Estimate localStorage quota (varies by browser, typically 5-10MB)
      const estimatedQuota = 10 * 1024 * 1024; // 10MB conservative estimate

      return {
        used: usedBytes,
        quota: estimatedQuota,
        percentage: (usedBytes / estimatedQuota) * 100,
        remaining: estimatedQuota - usedBytes
      };
    } catch (error) {
      console.error('Error getting storage info:', error);
      return {
        used: 0,
        quota: 0,
        percentage: 0,
        remaining: 0
      };
    }
  }

  formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  checkStorageHealth() {
    const info = this.getStorageInfo();

    if (info.percentage >= 90) {
      return {
        status: 'critical',
        message: `Storage space is critically low (${info.percentage.toFixed(1)}% used). Please free up space immediately to avoid data loss.`,
        recommendation: 'Delete unused productions or keyframes.'
      };
    } else if (info.percentage >= 75) {
      return {
        status: 'warning',
        message: `You are running low on storage space (${info.percentage.toFixed(1)}% used).`,
        recommendation: 'Consider deleting some unused productions or keyframes.'
      };
    } else if (info.percentage >= 50) {
      return {
        status: 'info',
        message: `Storage usage: ${info.percentage.toFixed(1)}% used (${this.formatBytes(info.used)} of ${this.formatBytes(info.quota)})`,
        recommendation: null
      };
    }

    return {
      status: 'good',
      message: `Storage usage: ${info.percentage.toFixed(1)}% used`,
      recommendation: null
    };
  }

  monitorStorage(app) {
    const health = this.checkStorageHealth();

    if (health.status === 'critical') {
      app.showWarningModal('Storage Critical', health.message + (health.recommendation ? ' ' + health.recommendation : ''));
    } else if (health.status === 'warning') {
      app.showWarningModal('Storage Warning', health.message + (health.recommendation ? ' ' + health.recommendation : ''));
    }

    return health;
  }

  getStorageReport() {
    const info = this.getStorageInfo();
    const data = this.loadData();

    // Count productions, scenes, shots, keyframes
    const productions = Object.values(data.productions || {});
    let sceneCount = 0;
    let shotCount = 0;
    let keyframeCount = 0;
    let keyframesWithImages = 0;

    productions.forEach(production => {
      if (production.scenes) {
        sceneCount += production.scenes.length;
        production.scenes.forEach(scene => {
          if (scene.shots) {
            shotCount += scene.shots.length;
            scene.shots.forEach(shot => {
              if (shot.keyframes) {
                keyframeCount += shot.keyframes.length;
                keyframesWithImages += shot.keyframes.filter(kf => kf.sketch).length;
              }
            });
          }
        });
      }
    });

    return {
      storage: info,
      counts: {
        productions: productions.length,
        scenes: sceneCount,
        shots: shotCount,
        keyframes: keyframeCount,
        keyframesWithImages: keyframesWithImages
      }
    };
  }
}

// Create global storage manager instance
window.storageManager = new StorageManager();