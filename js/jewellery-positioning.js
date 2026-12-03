/* ==========================================================================
   Virtual Jewellery Wearable System
   Jewellery Positioning & Transformation Engine
   ========================================================================== */

/*
 * MediaPipe FaceMesh landmark indices
 *
 * 152  = Chin
 * 10   = Forehead
 * 9    = Between eyebrows / Glabella (Bindi area)
 * 1    = Nose tip
 * 168  = Nose bridge
 * 240  = Left nostril area
 * 460  = Right nostril area
 * 234  = Left ear tragus (lateral face boundary at ear connection)
 * 132  = Left earlobe base / lower jaw junction
 * 127  = Left temple / upper ear area
 * 454  = Right ear tragus (lateral face boundary at ear connection)
 * 361  = Right earlobe base / lower jaw junction
 * 356  = Right temple / upper ear area
 * 172  = Left jaw
 * 397  = Right jaw
 * 33   = Left eye (outer corner)
 * 263  = Right eye (outer corner)
 */

const LANDMARKS = {
  CHIN: 152,
  FOREHEAD: 10,
  GLABELLA: 9,

  NOSE_TIP: 1,
  NOSE_BRIDGE: 168,

  LEFT_NOSTRIL: 240,
  RIGHT_NOSTRIL: 460,

  // Calibrated Ear Landmarks (Tragus & Earlobe Junctions)
  LEFT_EAR_TRAGUS: 234,
  LEFT_EAR_LOBE: 132,
  LEFT_EAR_TOP: 127,

  RIGHT_EAR_TRAGUS: 454,
  RIGHT_EAR_LOBE: 361,
  RIGHT_EAR_TOP: 356,

  // Legacy mappings for backwards compatibility
  LEFT_EAR: 234,
  RIGHT_EAR: 454,

  JAW_LEFT: 172,
  JAW_RIGHT: 397,

  LEFT_EYE: 33,
  RIGHT_EYE: 263
};

// Continuous perimeter contour indices for drawing the face oval highlight
const FACE_OVAL_INDICES = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397,
  365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58,
  132, 93, 234, 127, 162, 21, 54, 103, 67, 109, 10
];


/* ==========================================================================
   SAFETY HELPERS
   ========================================================================== */

/**
 * Check whether a landmark exists and has valid coordinates.
 */
function isValidLandmark(point) {
  return (
    point &&
    typeof point.x === "number" &&
    typeof point.y === "number" &&
    Number.isFinite(point.x) &&
    Number.isFinite(point.y)
  );
}

/**
 * Get a landmark safely.
 */
function getLandmark(landmarks, index) {
  if (!landmarks || !landmarks[index]) {
    return null;
  }
  return landmarks[index];
}

/**
 * Convert MediaPipe normalized coordinates to canvas coordinates.
 */
function toCanvasCoords(landmark, canvasWidth, canvasHeight) {
  if (!isValidLandmark(landmark)) {
    return {
      x: canvasWidth / 2,
      y: canvasHeight / 2
    };
  }

  return {
    x: landmark.x * canvasWidth,
    y: landmark.y * canvasHeight
  };
}

/**
 * Calculate Euclidean distance between two landmarks.
 */
function getDistance(p1, p2, width = 1, height = 1) {
  if (!isValidLandmark(p1) || !isValidLandmark(p2)) {
    return 0;
  }

  const dx = (p1.x - p2.x) * width;
  const dy = (p1.y - p2.y) * height;

  return Math.sqrt((dx * dx) + (dy * dy));
}

/**
 * Calculate head roll angle in radians.
 */
function getHeadRollAngle(landmarks) {
  const leftEye = getLandmark(landmarks, LANDMARKS.LEFT_EYE);
  const rightEye = getLandmark(landmarks, LANDMARKS.RIGHT_EYE);

  if (!isValidLandmark(leftEye) || !isValidLandmark(rightEye)) {
    return 0;
  }

  return Math.atan2(
    rightEye.y - leftEye.y,
    rightEye.x - leftEye.x
  );
}


/* ==========================================================================
   FACIAL METRICS & DISTANCE CALCULATION (REQUIREMENT 3 & 4)
   ========================================================================== */

/**
 * Calculate facial dimensions and evaluate distance / positioning relative to camera
 * @param {Array} landmarks 468/478 landmark points
 * @param {number} width Canvas width
 * @param {number} height Canvas height
 * @returns {object} Face positioning analysis
 */
function calculateFaceMetrics(landmarks, width = 640, height = 480) {
  if (!landmarks || landmarks.length === 0) {
    return {
      hasFace: false,
      distanceStatus: "NO_FACE",
      message: "No face detected in camera view"
    };
  }

  const forehead = getLandmark(landmarks, LANDMARKS.FOREHEAD);
  const chin = getLandmark(landmarks, LANDMARKS.CHIN);
  const leftEye = getLandmark(landmarks, LANDMARKS.LEFT_EYE);
  const rightEye = getLandmark(landmarks, LANDMARKS.RIGHT_EYE);
  const leftEar = getLandmark(landmarks, LANDMARKS.LEFT_EAR_TRAGUS);
  const rightEar = getLandmark(landmarks, LANDMARKS.RIGHT_EAR_TRAGUS);
  const nose = getLandmark(landmarks, LANDMARKS.NOSE_TIP);

  if (!isValidLandmark(forehead) || !isValidLandmark(chin)) {
    return {
      hasFace: false,
      distanceStatus: "NO_FACE",
      message: "Face landmarks incomplete"
    };
  }

  // Vertical face span (forehead to chin) in normalized coordinates (0.0 to 1.0)
  const faceHeightNorm = Math.hypot(chin.x - forehead.x, chin.y - forehead.y);

  // Eye distance in normalized units
  const eyeDistanceNorm = (isValidLandmark(leftEye) && isValidLandmark(rightEye))
    ? Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y)
    : faceHeightNorm * 0.45;

  // Face width across ears in normalized units
  const faceWidthNorm = (isValidLandmark(leftEar) && isValidLandmark(rightEar))
    ? Math.hypot(rightEar.x - leftEar.x, rightEar.y - leftEar.y)
    : eyeDistanceNorm * 1.8;

  // Center of face in normalized coordinates
  const centerX = isValidLandmark(nose)
    ? (nose.x * 0.6 + ((leftEye ? leftEye.x : 0.5) + (rightEye ? rightEye.x : 0.5)) * 0.2)
    : (forehead.x + chin.x) / 2;

  const centerY = (forehead.y + chin.y) / 2;

  // Distance thresholds calibrated for jewellery try-on (showing head, ears & neck)
  // Optimal face height is approximately 24% to 56% of camera frame height
  let distanceStatus = "OPTIMAL";
  let message = "Face position is optimal";

  if (faceHeightNorm < 0.23 || eyeDistanceNorm < 0.10) {
    distanceStatus = "TOO_FAR";
    message = "You are too far from the camera. Please move closer for proper jewellery fitting.";
  } else if (faceHeightNorm > 0.58 || eyeDistanceNorm > 0.28) {
    distanceStatus = "TOO_NEAR";
    message = "You are too close to the camera. Please step back slightly to view full necklace and earrings.";
  } else {
    // Check centering
    const offsetFromCenterX = Math.abs(centerX - 0.5);
    const offsetFromCenterY = Math.abs(centerY - 0.46);

    if (offsetFromCenterX > 0.24 || offsetFromCenterY > 0.24) {
      distanceStatus = "OFF_CENTER";
      message = "Please center your face inside the highlighted target area.";
    }
  }

  return {
    hasFace: true,
    distanceStatus: distanceStatus,
    message: message,
    faceHeightNorm: faceHeightNorm,
    eyeDistanceNorm: eyeDistanceNorm,
    faceWidthNorm: faceWidthNorm,
    center: { x: centerX, y: centerY },
    // Approximate face area in frame
    faceAreaScore: faceHeightNorm * faceWidthNorm
  };
}


/* ==========================================================================
   BINDI
   ========================================================================== */

function calculateBindiPosition(landmarks, width, height, itemConfig = {}) {
  const glabella = getLandmark(landmarks, LANDMARKS.GLABELLA);
  const leftEye = getLandmark(landmarks, LANDMARKS.LEFT_EYE);
  const rightEye = getLandmark(landmarks, LANDMARKS.RIGHT_EYE);

  const glabellaPoint = toCanvasCoords(glabella, width, height);
  const eyeDistance = getDistance(leftEye, rightEye, width, height);

  const scale = eyeDistance * (itemConfig.scaleFactor || 0.16);
  const angle = getHeadRollAngle(landmarks);

  return {
    x: glabellaPoint.x + (itemConfig.offsetX || 0) * eyeDistance,
    y: glabellaPoint.y + (itemConfig.offsetY || 0) * eyeDistance,
    width: scale,
    height: scale,
    angle: angle
  };
}


/* ==========================================================================
   TIKKA
   ========================================================================== */

function calculateTikkaPosition(landmarks, width, height, itemConfig = {}) {
  const forehead = getLandmark(landmarks, LANDMARKS.FOREHEAD);
  const glabella = getLandmark(landmarks, LANDMARKS.GLABELLA);
  const chin = getLandmark(landmarks, LANDMARKS.CHIN);

  const foreheadPoint = toCanvasCoords(forehead, width, height);
  const glabellaPoint = toCanvasCoords(glabella, width, height);
  const faceHeight = getDistance(forehead, chin, width, height);

  const scale = faceHeight * (itemConfig.scaleFactor || 0.5);
  const angle = getHeadRollAngle(landmarks);

  const centerX = (foreheadPoint.x + glabellaPoint.x) / 2;
  const centerY = (foreheadPoint.y + glabellaPoint.y) / 2;

  return {
    x: centerX,
    y: centerY + (itemConfig.offsetY || 0) * faceHeight,
    width: scale * 0.55,
    height: scale,
    angle: angle
  };
}


/* ==========================================================================
   NOSE RING
   ========================================================================== */

function calculateNoseRingPosition(landmarks, width, height, itemConfig = {}) {
  const noseTip = getLandmark(landmarks, LANDMARKS.NOSE_TIP);
  const noseBridge = getLandmark(landmarks, LANDMARKS.NOSE_BRIDGE);
  const leftNostril = getLandmark(landmarks, LANDMARKS.LEFT_NOSTRIL);
  const rightNostril = getLandmark(landmarks, LANDMARKS.RIGHT_NOSTRIL);
  const leftEar = getLandmark(landmarks, LANDMARKS.LEFT_EAR_TRAGUS);
  const rightEar = getLandmark(landmarks, LANDMARKS.RIGHT_EAR_TRAGUS);

  let anchor;
  if (isValidLandmark(leftNostril)) {
    // Left nostril is standard placement for Indian Nath / Nose Ring
    anchor = leftNostril;
  } else if (isValidLandmark(noseTip)) {
    anchor = noseTip;
  } else if (isValidLandmark(noseBridge)) {
    anchor = noseBridge;
  } else {
    anchor = { x: 0.5, y: 0.5 };
  }

  const nosePoint = toCanvasCoords(anchor, width, height);
  const faceWidth = getDistance(leftEar, rightEar, width, height);
  const safeFaceWidth = faceWidth > 0 ? faceWidth : width * 0.3;

  const scale = safeFaceWidth * (itemConfig.scaleFactor || 0.18);
  const angle = getHeadRollAngle(landmarks);

  return {
    x: nosePoint.x + (itemConfig.offsetX || 0) * safeFaceWidth,
    y: nosePoint.y + (itemConfig.offsetY || 0.02) * safeFaceWidth,
    width: scale,
    height: scale,
    angle: angle
  };
}


/* ==========================================================================
   EARRINGS - PROPERLY CALIBRATED EAR TRACKING (FIX FOR REQUIREMENT 5)

   Previous bug: Earrings were anchored to outer eye corners with a tiny offset,
   placing them on the cheeks directly below the eyes.
   
   Fix: Anchor directly to the ear tragus (landmark 234 & 454) and the earlobe
   attachment (landmark 132 & 361) along the lateral edge of the head.
   The top stud of the earring sits on the earlobe, with the body hanging
   gracefully downwards.
   ========================================================================== */

function calculateEarringPosition(landmarks, width, height, itemConfig = {}) {
  // Key ear landmarks
  const leftTragus = getLandmark(landmarks, LANDMARKS.LEFT_EAR_TRAGUS); // 234
  const leftLobe   = getLandmark(landmarks, LANDMARKS.LEFT_EAR_LOBE);   // 132
  const rightTragus= getLandmark(landmarks, LANDMARKS.RIGHT_EAR_TRAGUS);// 454
  const rightLobe  = getLandmark(landmarks, LANDMARKS.RIGHT_EAR_LOBE);  // 361

  const nose       = getLandmark(landmarks, LANDMARKS.NOSE_TIP);        // 1
  const chin       = getLandmark(landmarks, LANDMARKS.CHIN);            // 152
  const leftEye    = getLandmark(landmarks, LANDMARKS.LEFT_EYE);        // 33
  const rightEye   = getLandmark(landmarks, LANDMARKS.RIGHT_EYE);       // 263

  if (!isValidLandmark(nose) || !isValidLandmark(chin)) {
    return null;
  }

  // Fallbacks if tragus is temporarily occluded
  const safeLeftTragus = isValidLandmark(leftTragus) ? leftTragus : leftEye;
  const safeRightTragus = isValidLandmark(rightTragus) ? rightTragus : rightEye;

  // Compute face width and eye distance for proportional sizing
  const faceWidth = getDistance(safeLeftTragus, safeRightTragus, width, height) || (width * 0.28);
  const eyeDist = (isValidLandmark(leftEye) && isValidLandmark(rightEye))
    ? getDistance(leftEye, rightEye, width, height)
    : faceWidth * 0.55;

  const angle = getHeadRollAngle(landmarks);

  // Unit vectors aligned with head tilt
  const rightDir = { x: Math.cos(angle), y: Math.sin(angle) };
  const downDir  = { x: -Math.sin(angle), y: Math.cos(angle) };

  // Proportional sizing: earring width is approx 38-42% of eye distance
  const earringWidth = eyeDist * (itemConfig.scaleFactor ? (itemConfig.scaleFactor * 0.95) : 0.38);
  const earringHeight = earringWidth * 1.62;

  // Calibrate Left Earlobe Position (Viewer's Left, Subject's Right)
  // The earlobe sits slightly below the tragus (234) towards the lobe point (132)
  let leftBaseX, leftBaseY;
  if (isValidLandmark(leftTragus) && isValidLandmark(leftLobe)) {
    leftBaseX = leftTragus.x * 0.45 + leftLobe.x * 0.55;
    leftBaseY = leftTragus.y * 0.45 + leftLobe.y * 0.55;
  } else if (isValidLandmark(leftTragus)) {
    leftBaseX = leftTragus.x;
    leftBaseY = leftTragus.y + 0.025;
  } else {
    // Robust fallback anchored outward from left eye
    leftBaseX = leftEye.x - 0.14;
    leftBaseY = leftEye.y + 0.12;
  }

  // Calibrate Right Earlobe Position (Viewer's Right, Subject's Left)
  let rightBaseX, rightBaseY;
  if (isValidLandmark(rightTragus) && isValidLandmark(rightLobe)) {
    rightBaseX = rightTragus.x * 0.45 + rightLobe.x * 0.55;
    rightBaseY = rightTragus.y * 0.45 + rightLobe.y * 0.55;
  } else if (isValidLandmark(rightTragus)) {
    rightBaseX = rightTragus.x;
    rightBaseY = rightTragus.y + 0.025;
  } else {
    rightBaseX = rightEye.x + 0.14;
    rightBaseY = rightEye.y + 0.12;
  }

  // Convert to pixel canvas coordinates
  const leftLobePx = toCanvasCoords({ x: leftBaseX, y: leftBaseY }, width, height);
  const rightLobePx = toCanvasCoords({ x: rightBaseX, y: rightBaseY }, width, height);

  // Outward clearance to place the stud right on the fleshy lobe outside jaw edge
  const outwardPx = eyeDist * 0.12;

  // The stud is near the top of the SVG (~15% from top).
  // When drawing centered at (x, y), shifting down by 35% of earring height places the stud on the lobe.
  const studVerticalOffset = earringHeight * 0.35 + (itemConfig.offsetY || 0) * eyeDist;

  // Left earring center
  const leftX = leftLobePx.x - rightDir.x * outwardPx + downDir.x * studVerticalOffset;
  const leftY = leftLobePx.y - rightDir.y * outwardPx + downDir.y * studVerticalOffset;

  // Right earring center
  const rightX = rightLobePx.x + rightDir.x * outwardPx + downDir.x * studVerticalOffset;
  const rightY = rightLobePx.y + rightDir.y * outwardPx + downDir.y * studVerticalOffset;

  // Head yaw / turn detection: hide the far ear when the head is turned sideways
  const nosePx = toCanvasCoords(nose, width, height);
  const distNoseToLeftEar = Math.hypot(nosePx.x - leftLobePx.x, nosePx.y - leftLobePx.y);
  const distNoseToRightEar = Math.hypot(nosePx.x - rightLobePx.x, nosePx.y - rightLobePx.y);
  const earDistanceRatio = distNoseToLeftEar / (distNoseToRightEar || 0.001);

  // When turned far to the side, hide the obscured ear
  const leftVisible = earDistanceRatio > 0.45;
  const rightVisible = earDistanceRatio < 2.20;

  return {
    left: {
      x: leftX,
      y: leftY,
      width: earringWidth,
      height: earringHeight,
      angle: angle,
      flipHorizontal: false,
      visible: leftVisible
    },
    right: {
      x: rightX,
      y: rightY,
      width: earringWidth,
      height: earringHeight,
      angle: angle,
      flipHorizontal: true,
      visible: rightVisible
    }
  };
}


/* ==========================================================================
   NECKLACE
   ========================================================================== */

function calculateNecklacePosition(landmarks, width, height, itemConfig = {}) {
  const chin = getLandmark(landmarks, LANDMARKS.CHIN);
  const jawLeft = getLandmark(landmarks, LANDMARKS.JAW_LEFT);
  const jawRight = getLandmark(landmarks, LANDMARKS.JAW_RIGHT);
  const forehead = getLandmark(landmarks, LANDMARKS.FOREHEAD);

  const chinPoint = toCanvasCoords(chin, width, height);
  const jawWidth = getDistance(jawLeft, jawRight, width, height);
  const faceHeight = getDistance(forehead, chin, width, height);

  const safeJawWidth = jawWidth > 0 ? jawWidth : width * 0.25;
  const safeFaceHeight = faceHeight > 0 ? faceHeight : height * 0.5;

  const scaleWidth = safeJawWidth * (itemConfig.scaleFactor || 1.6);
  const scaleHeight = scaleWidth * 0.62;

  const angle = getHeadRollAngle(landmarks);
  const rightDir = { x: Math.cos(angle), y: Math.sin(angle) };
  const downDir  = { x: -Math.sin(angle), y: Math.cos(angle) };

  const necklaceOffsetDown = (itemConfig.offsetY || 0.52) * safeFaceHeight;
  const necklaceOffsetX = (itemConfig.offsetX || 0) * safeJawWidth;

  // Center position of necklace below chin, following head tilt
  const necklaceCenterX = chinPoint.x + downDir.x * necklaceOffsetDown + rightDir.x * necklaceOffsetX;
  const necklaceCenterY = chinPoint.y + downDir.y * necklaceOffsetDown + rightDir.y * necklaceOffsetX;

  return {
    x: necklaceCenterX,
    y: necklaceCenterY,
    width: scaleWidth,
    height: scaleHeight,
    angle: angle
  };
}
