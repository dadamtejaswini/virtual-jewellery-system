/* ==========================================================================
   Virtual Jewellery Wearable System - Person Segmentation Module
   Isolates the person on a clean white background using MediaPipe Selfie Segmentation.
   ========================================================================== */

class PersonSegmenter {
  constructor() {
    this.segmenter = null;
    this.isInitialized = false;
    this.isProcessing = false;
    this.latestResult = null;
  }

  /**
   * Initialize MediaPipe Selfie Segmentation via CDN dependencies.
   * Returns false rather than throwing if unavailable so face try-on can still run.
   * @returns {Promise<boolean>}
   */
  async initialize() {
    if (this.isInitialized) return true;

    try {
      if (typeof window.SelfieSegmentation === "undefined") {
        console.warn("MediaPipe SelfieSegmentation library not loaded.");
        return false;
      }

      this.segmenter = new window.SelfieSegmentation({
        locateFile: (file) => {
          return `https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/${file}`;
        }
      });

      this.segmenter.setOptions({
        modelSelection: 1,
        selfieMode: false
      });

      this.segmenter.onResults((results) => {
        if (results && results.segmentationMask && results.image) {
          this.latestResult = {
            segmentationMask: results.segmentationMask,
            image: results.image
          };
        }
      });

      await this.segmenter.initialize();
      this.isInitialized = true;
      return true;
    } catch (error) {
      console.warn("PersonSegmenter initialization failed:", error);
      this.isInitialized = false;
      return false;
    }
  }

  /**
   * Send video frame to MediaPipe Selfie Segmentation.
   * @param {HTMLVideoElement} videoElement
   */
  async processFrame(videoElement) {
    if (!this.isInitialized || !this.segmenter || !videoElement || this.isProcessing) return;
    if (videoElement.paused || videoElement.ended || videoElement.readyState < 2) return;

    try {
      this.isProcessing = true;
      await this.segmenter.send({ image: videoElement });
    } catch (err) {
      console.warn("Error processing person segmentation frame:", err);
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Return the most recent segmentation mask and frame image.
   */
  getSegmentationResult() {
    return this.latestResult;
  }

  /**
   * Clear cached segmentation frame when camera stops.
   */
  reset() {
    this.latestResult = null;
  }
}

// Global person segmenter instance
const personSegmenter = new PersonSegmenter();
