/* ==========================================================================
   Virtual Jewellery Wearable System - Canvas Renderer Module
   Handles White Background replacement, Single Active Face highlighting,
   and calibrated jewellery rendering
   ========================================================================== */

class JewelleryRenderer {
  constructor(canvasElement) {
    this.canvas = canvasElement;
    this.ctx = canvasElement ? canvasElement.getContext("2d") : null;
    this.showLandmarkDebug = false;
    this.highlightActiveFace = true; // Highlight the single tracked face (Requirement 4)
  }

  /**
   * Bind canvas element
   */
  setCanvas(canvasElement) {
    this.canvas = canvasElement;
    this.ctx = canvasElement.getContext("2d");
  }

  /**
   * Sync canvas dimensions to match video source
   */
  resizeCanvas(width, height) {
    if (!this.canvas) return;
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
  }

  /**
   * Clear canvas frame
   */
  clear() {
    if (!this.ctx || !this.canvas) return;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  /**
   * Render continuous frame overlay
   * @param {Array|null} landmarks Primary active face landmarks
   * @param {object} selectedItems Currently selected jewellery items
   * @param {HTMLVideoElement|null} videoElement Raw camera video element
   */
  renderFrame(landmarks, selectedItems, videoElement = null) {
    this.clear();
    if (!this.ctx || !this.canvas) return;

    const width = this.canvas.width;
    const height = this.canvas.height;

    // Set canvas transformation to mirror video feed (since video uses scaleX(-1))
    this.ctx.save();
    this.ctx.translate(width, 0);
    this.ctx.scale(-1, 1);

    // REQUIREMENT 2: White Background layer replacement
    if (typeof backgroundSegmenter !== "undefined" && backgroundSegmenter.getIsEnabled()) {
      backgroundSegmenter.renderWhiteBackground(this.ctx, videoElement, width, height);
    }

    if (landmarks) {
      // REQUIREMENT 4: Highlight only the single active face being tracked
      if (this.highlightActiveFace) {
        this.renderActiveFaceHighlight(landmarks, width, height);
      }

      // REQUIREMENT 1 & 5: Render active virtual jewellery on appropriate facial features
      this.renderJewelleryLayer(landmarks, selectedItems, width, height);

      // Render debug landmarks if enabled by user
      if (this.showLandmarkDebug) {
        this.renderLandmarksDebug(landmarks, width, height);
      }
    }

    this.ctx.restore();
  }

  /**
   * Highlight the single active tracked face with an elegant glowing contour (Requirement 4)
   * Traces the continuous 36-point face oval contour of the active face.
   */
  renderActiveFaceHighlight(landmarks, width, height) {
    if (!landmarks || !FACE_OVAL_INDICES || FACE_OVAL_INDICES.length === 0) return;

    this.ctx.save();

    this.ctx.beginPath();
    let started = false;

    for (let i = 0; i < FACE_OVAL_INDICES.length; i++) {
      const idx = FACE_OVAL_INDICES[i];
      const pt = landmarks[idx];
      if (pt && typeof pt.x === "number" && typeof pt.y === "number") {
        const x = pt.x * width;
        const y = pt.y * height;
        if (!started) {
          this.ctx.moveTo(x, y);
          started = true;
        } else {
          this.ctx.lineTo(x, y);
        }
      }
    }

    this.ctx.closePath();

    // Elegant gold aura around the tracked active face
    this.ctx.strokeStyle = "rgba(212, 175, 55, 0.45)";
    this.ctx.lineWidth = 2.5;
    this.ctx.shadowColor = "rgba(212, 175, 55, 0.6)";
    this.ctx.shadowBlur = 10;
    this.ctx.stroke();

    // Subtle soft fill to highlight tracked face region
    this.ctx.fillStyle = "rgba(212, 175, 55, 0.03)";
    this.ctx.fill();

    this.ctx.restore();
  }

  /**
   * Draw selected jewellery items onto canvas using calculated positioning
   */
  renderJewelleryLayer(landmarks, selectedItems, width, height) {
    if (!selectedItems) return;

    // 1. Render Necklace
    if (selectedItems.necklace) {
      const pos = calculateNecklacePosition(landmarks, width, height, selectedItems.necklace);
      const img = getJewelleryImage(selectedItems.necklace.id);
      if (img && pos) {
        this.drawTransformedImage(img, pos);
      }
    }

    // 2. Render Earrings (Calibrated ear positions - Requirement 5)
    if (selectedItems.earrings) {
      const posPair = calculateEarringPosition(landmarks, width, height, selectedItems.earrings);
      const img = getJewelleryImage(selectedItems.earrings.id);

      if (img && posPair) {
        if (posPair.left && posPair.left.visible !== false) {
          this.drawTransformedImage(img, posPair.left);
        }
        if (posPair.right && posPair.right.visible !== false) {
          this.drawTransformedImage(img, posPair.right);
        }
      }
    }

    // 3. Render Nose Ring
    if (selectedItems.noseRing) {
      const pos = calculateNoseRingPosition(landmarks, width, height, selectedItems.noseRing);
      const img = getJewelleryImage(selectedItems.noseRing.id);
      if (img && pos) {
        this.drawTransformedImage(img, pos);
      }
    }

    // 4. Render Bindi
    if (selectedItems.bindi) {
      const pos = calculateBindiPosition(landmarks, width, height, selectedItems.bindi);
      const img = getJewelleryImage(selectedItems.bindi.id);
      if (img && pos) {
        this.drawTransformedImage(img, pos);
      }
    }

    // 5. Render Tikka
    if (selectedItems.tikka) {
      const pos = calculateTikkaPosition(landmarks, width, height, selectedItems.tikka);
      const img = getJewelleryImage(selectedItems.tikka.id);
      if (img && pos) {
        this.drawTransformedImage(img, pos);
      }
    }
  }

  /**
   * Helper function to draw an image on canvas with center translation, rotation, and scaling
   */
  drawTransformedImage(img, transform) {
    if (!img || !img.complete || !transform) return;

    this.ctx.save();
    this.ctx.translate(transform.x, transform.y);
    this.ctx.rotate(transform.angle);

    if (transform.flipHorizontal) {
      this.ctx.scale(-1, 1);
    }

    // Draw centered on (0,0)
    this.ctx.drawImage(
      img,
      -transform.width / 2,
      -transform.height / 2,
      transform.width,
      transform.height
    );

    this.ctx.restore();
  }

  /**
   * Render landmark mesh points for verification (including ear points 234, 454, 132, 361)
   */
  renderLandmarksDebug(landmarks, width, height) {
    this.ctx.save();
    this.ctx.fillStyle = "#10b981";

    // Key facial anchor points:
    // 1 (Nose), 9 (Glabella), 10 (Forehead), 33 (Left Eye), 263 (Right Eye),
    // 152 (Chin), 234 (Left Tragus), 454 (Right Tragus),
    // 132 (Left Earlobe), 361 (Right Earlobe)
    const keyIndices = [1, 9, 10, 33, 152, 234, 454, 132, 361, 263];

    keyIndices.forEach(idx => {
      const lm = landmarks[idx];
      if (lm) {
        const x = lm.x * width;
        const y = lm.y * height;

        this.ctx.beginPath();
        this.ctx.arc(x, y, 4, 0, 2 * Math.PI);

        // Distinct colors for different landmark types
        if (idx === 1) {
          // Nose in bright gold
          this.ctx.fillStyle = "#ffd700";
          this.ctx.arc(x, y, 6, 0, 2 * Math.PI);
        } else if (idx === 234 || idx === 454 || idx === 132 || idx === 361) {
          // Ear landmarks in magenta/pink
          this.ctx.fillStyle = "#ec4899";
        } else {
          this.ctx.fillStyle = "#10b981";
        }

        this.ctx.fill();
      }
    });

    this.ctx.restore();
  }
}

// Global renderer instance
const jewelleryRenderer = new JewelleryRenderer();
