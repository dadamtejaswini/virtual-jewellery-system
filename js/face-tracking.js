/* ==========================================================================
   Virtual Jewellery Wearable System - MediaPipe Face Tracking Module
   Handles multi-face detection, single active face selection, and distance tracking
   ========================================================================== */

class FaceTracker {
  constructor() {
    this.faceMesh = null;
    this.isInitialized = false;
    this.isProcessing = false;

    // Face detection state
    this.faceDetected = false;
    this.faceCount = 0;
    this.currentLandmarks = null;
    this.allFaces = [];

    // Distance & positioning metrics
    this.currentDistanceStatus = "NO_FACE";
    this.lastDistanceStatus = "NO_FACE";
    this.lastDistanceNotificationTime = 0;
    this.lastMultiFaceNotificationTime = 0;
    this.notificationCooldownMs = 4500; // Throttle popups to prevent spam

    // Callbacks
    this.onResultsCallback = null;
    this.onStatusChangeCallback = null;
    this.onDistanceChangeCallback = null;
    this.onMultiFaceCallback = null;
    this.onNotificationCallback = null; // Direct hook for popup notifications
  }

  /**
   * Initialize MediaPipe Face Mesh model via CDN dependencies
   * Configured to detect multiple faces so we can warn if > 1 are detected.
   * @returns {Promise<boolean>}
   */
  async initialize() {
    if (this.isInitialized) return true;

    try {
      if (typeof window.FaceMesh === "undefined") {
        throw new Error("MediaPipe FaceMesh library not loaded. Ensure CDN scripts are included.");
      }

      this.faceMesh = new window.FaceMesh({
        locateFile: (file) => {
          return `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh@0.4.1633559619/${file}`;
        }
      });

      // Enable multi-face detection up to 4 faces to satisfy Requirement 4
      this.faceMesh.setOptions({
        maxNumFaces: 4,
        refineLandmarks: true,
        minDetectionConfidence: 0.55,
        minTrackingConfidence: 0.55
      });

      this.faceMesh.onResults((results) => {
        this.handleResults(results);
      });

      await this.faceMesh.initialize();
      this.isInitialized = true;
      console.log("MediaPipe FaceMesh initialized successfully with multi-face support.");
      return true;

    } catch (error) {
      console.error("FaceTracker initialization error:", error);
      throw error;
    }
  }

  /**
   * Send video frame to MediaPipe detector and background segmenter
   * @param {HTMLVideoElement} videoElement 
   */
  async processFrame(videoElement) {
    if (!this.isInitialized || !videoElement || this.isProcessing) return;
    if (videoElement.paused || videoElement.ended || videoElement.readyState < 2) return;

    try {
      this.isProcessing = true;

      // Trigger background segmenter concurrently if active
      if (typeof backgroundSegmenter !== "undefined" && backgroundSegmenter.getIsEnabled()) {
        backgroundSegmenter.processFrame(videoElement).catch(() => {});
      }

      await this.faceMesh.send({ image: videoElement });
    } catch (err) {
      console.warn("Error processing face tracking frame:", err);
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Internal MediaPipe result handler
   */
  handleResults(results) {
    const rawFaces = results.multiFaceLandmarks || [];
    this.allFaces = rawFaces;
    this.faceCount = rawFaces.length;
    const hasFace = this.faceCount > 0;
    const previousState = this.faceDetected;
    const now = Date.now();

    this.faceDetected = hasFace;

    if (!hasFace) {
      this.currentLandmarks = null;
      this.currentDistanceStatus = "NO_FACE";

      if (previousState && this.onStatusChangeCallback) {
        this.onStatusChangeCallback(false, 0);
      }

      if (this.onResultsCallback) {
        this.onResultsCallback({
          faceDetected: false,
          landmarks: null,
          allFaces: [],
          faceCount: 0,
          distanceStatus: "NO_FACE",
          metrics: null
        });
      }
      return;
    }

    // REQUIREMENT 4: Detect and highlight only ONE face at a time.
    // If multiple faces are detected, select the primary one (centered & largest)
    const primaryFace = this.selectPrimaryFace(rawFaces);
    this.currentLandmarks = primaryFace;

    // Check for multiple faces and trigger debounced popup notification
    const isMultiFace = this.faceCount > 1;
    if (isMultiFace) {
      if (now - this.lastMultiFaceNotificationTime > this.notificationCooldownMs) {
        this.lastMultiFaceNotificationTime = now;
        const msg = `Multiple faces detected (${this.faceCount})! Please ensure only one person is in the frame for jewellery try-on.`;
        if (this.onNotificationCallback) {
          this.onNotificationCallback(msg, "warning");
        }
        if (this.onMultiFaceCallback) {
          this.onMultiFaceCallback({
            count: this.faceCount,
            message: msg
          });
        }
      }
    }

    // REQUIREMENT 3: Track facial distance from camera and send popup notification if too far or too near
    const metrics = calculateFaceMetrics(primaryFace);
    this.currentDistanceStatus = metrics.distanceStatus;

    if (metrics.distanceStatus === "TOO_FAR" || metrics.distanceStatus === "TOO_NEAR") {
      const stateChanged = this.lastDistanceStatus !== metrics.distanceStatus;
      const cooldownElapsed = now - this.lastDistanceNotificationTime > this.notificationCooldownMs;

      if (stateChanged || cooldownElapsed) {
        this.lastDistanceNotificationTime = now;
        this.lastDistanceStatus = metrics.distanceStatus;

        if (this.onNotificationCallback) {
          this.onNotificationCallback(metrics.message, "warning");
        }
      }
    } else if (metrics.distanceStatus === "OPTIMAL" && (this.lastDistanceStatus === "TOO_FAR" || this.lastDistanceStatus === "TOO_NEAR")) {
      // User adjusted back to optimal
      this.lastDistanceStatus = "OPTIMAL";
      if (this.onNotificationCallback) {
        this.onNotificationCallback("Perfect! Face distance is optimal.", "success");
      }
    }

    // State change callback
    if (previousState !== this.faceDetected && this.onStatusChangeCallback) {
      this.onStatusChangeCallback(this.faceDetected, this.faceCount);
    }

    // Distance status callback for UI target indicator
    if (this.onDistanceChangeCallback) {
      this.onDistanceChangeCallback({
        status: metrics.distanceStatus,
        message: metrics.message,
        metrics: metrics,
        isMultiFace: isMultiFace,
        faceCount: this.faceCount
      });
    }

    // Frame results callback
    if (this.onResultsCallback) {
      this.onResultsCallback({
        faceDetected: true,
        landmarks: this.currentLandmarks,
        allFaces: this.allFaces,
        faceCount: this.faceCount,
        isMultiFace: isMultiFace,
        distanceStatus: metrics.distanceStatus,
        metrics: metrics,
        image: results.image
      });
    }
  }

  /**
   * Select single primary face among detected faces based on closeness to center and size
   * @param {Array<Array>} faces 
   * @returns {Array} Primary face landmarks
   */
  selectPrimaryFace(faces) {
    if (!faces || faces.length === 0) return null;
    if (faces.length === 1) return faces[0];

    let bestFace = faces[0];
    let highestScore = -Infinity;

    for (let i = 0; i < faces.length; i++) {
      const face = faces[i];
      const forehead = face[LANDMARKS.FOREHEAD] || face[10];
      const chin = face[LANDMARKS.CHIN] || face[152];
      const nose = face[LANDMARKS.NOSE_TIP] || face[1];

      if (!forehead || !chin) continue;

      const heightSpan = Math.hypot(chin.x - forehead.x, chin.y - forehead.y);
      const centerX = nose ? nose.x : (forehead.x + chin.x) / 2;
      const centerY = (forehead.y + chin.y) / 2;

      // Distance from center of frame (0.5, 0.46)
      const distFromCenter = Math.hypot(centerX - 0.5, centerY - 0.46);

      // Score: larger face + closer to center target area
      const score = (heightSpan * 2.0) - (distFromCenter * 1.5);

      if (score > highestScore) {
        highestScore = score;
        bestFace = face;
      }
    }

    return bestFace;
  }

  /**
   * Get latest active face landmarks
   */
  getLandmarks() {
    return this.currentLandmarks;
  }

  /**
   * Get all detected faces
   */
  getAllFaces() {
    return this.allFaces;
  }

  /**
   * Get current distance status
   */
  getDistanceStatus() {
    return this.currentDistanceStatus;
  }
}

// Global face tracker instance
const faceTracker = new FaceTracker();
