/* ==========================================================================
   Virtual Jewellery Wearable System - Background Segmentation Module
   Replaces webcam background with clean white background layer using MediaPipe
   ========================================================================== */

class BackgroundSegmenter {
  constructor() {
    this.selfieSegmentation = null;
    this.isInitialized = false;
    this.isProcessing = false;
    this.latestMask = null;
    this.isEnabled = true; // Enabled by default per requirements
    this.tempCanvas = document.createElement("canvas");
    this.tempCtx = this.tempCanvas.getContext("2d");
    this.hasReportedError = false;
  }

  /**
   * Initialize MediaPipe Selfie Segmentation model
   * @returns {Promise<boolean>}
   */
  async initialize() {
    if (this.isInitialized) return true;

    if (typeof window.SelfieSegmentation === "undefined") {
      console.warn("MediaPipe SelfieSegmentation library not found on window. Ensure CDN script is loaded.");
      return false;
    }

    try {
      this.selfieSegmentation = new window.SelfieSegmentation({
        locateFile: (file) => {
          return `https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/${file}`;
        }
      });

      this.selfieSegmentation.setOptions({
        modelSelection: 1 // 1 for landscape (faster real-time processing), 0 for general
      });

      this.selfieSegmentation.onResults((results) => {
        if (results && results.segmentationMask) {
          this.latestMask = results.segmentationMask;
        }
      });

      await this.selfieSegmentation.initialize();
      this.isInitialized = true;
      console.log("MediaPipe SelfieSegmentation initialized successfully.");
      return true;

    } catch (err) {
      console.error("Failed to initialize MediaPipe SelfieSegmentation:", err);
      this.isInitialized = false;
      return false;
    }
  }

  /**
   * Send video frame for segmentation
   * @param {HTMLVideoElement} videoElement
   */
  async processFrame(videoElement) {
    if (!this.isEnabled || !this.isInitialized || !videoElement || this.isProcessing) return;
    if (videoElement.paused || videoElement.ended || videoElement.readyState < 2) return;

    try {
      this.isProcessing = true;
      await this.selfieSegmentation.send({ image: videoElement });
    } catch (err) {
      if (!this.hasReportedError) {
        console.warn("Background segmentation frame processing issue:", err);
        this.hasReportedError = true;
      }
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Render the segmented person over a solid white background onto the given canvas context.
   * Assumes the context is already transformed / mirrored as needed.
   * 
   * @param {CanvasRenderingContext2D} ctx Destination canvas context
   * @param {HTMLVideoElement} videoElement Live video feed
   * @param {number} width Canvas width
   * @param {number} height Canvas height
   */
  renderWhiteBackground(ctx, videoElement, width, height) {
    if (!this.isEnabled || !ctx) return false;

    // 1. Draw solid pure white background layer across the entire stage
    ctx.save();
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, width, height);

    if (this.latestMask && videoElement && videoElement.readyState >= 2) {
      // Sync temp canvas size
      if (this.tempCanvas.width !== width || this.tempCanvas.height !== height) {
        this.tempCanvas.width = width;
        this.tempCanvas.height = height;
      }

      // Step A: Draw current raw video frame to offscreen canvas
      this.tempCtx.clearRect(0, 0, width, height);
      this.tempCtx.drawImage(videoElement, 0, 0, width, height);

      // Step B: Clip video frame to person silhouette using segmentation mask
      this.tempCtx.globalCompositeOperation = "destination-in";
      this.tempCtx.drawImage(this.latestMask, 0, 0, width, height);
      this.tempCtx.globalCompositeOperation = "source-over";

      // Step C: Draw the segmented person on top of the solid white background
      ctx.drawImage(this.tempCanvas, 0, 0, width, height);

    } else if (videoElement && videoElement.readyState >= 2) {
      // Fallback while mask is warming up: draw video directly
      ctx.drawImage(videoElement, 0, 0, width, height);
    }

    ctx.restore();
    return true;
  }

  /**
   * Enable or disable white background mode
   * @param {boolean} enabled
   */
  setEnabled(enabled) {
    this.isEnabled = !!enabled;
    if (!this.isEnabled) {
      this.latestMask = null;
    }
  }

  /**
   * Check whether white background mode is currently active
   * @returns {boolean}
   */
  getIsEnabled() {
    return this.isEnabled;
  }
}

// Global background segmenter instance
const backgroundSegmenter = new BackgroundSegmenter();

