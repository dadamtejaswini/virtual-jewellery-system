/* ==========================================================================
   Virtual Jewellery Wearable System
   Jewellery Positioning & Transformation Engine
   ========================================================================== */

/*
 * MediaPipe FaceMesh landmark indices
 *
 * 152  = Chin
 * 10   = Forehead
 * 9    = Between eyebrows / Bindi area
 * 1    = Nose tip
 * 168  = Nose bridge
 * 240  = Left nostril area
 * 460  = Right nostril area
 * 127  = Left side of face (temple)
 * 356  = Right side of face (temple)
 * 234  = Left cheek / face contour
 * 454  = Right cheek / face contour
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

  LEFT_NOSTRIL: 98,
  RIGHT_NOSTRIL: 327,

  LEFT_EAR: 127,
  RIGHT_EAR: 356,
  LEFT_FACE_EDGE: 234,
  RIGHT_FACE_EDGE: 454,

  JAW_LEFT: 172,
  JAW_RIGHT: 397,

  LEFT_EYE: 33,
  RIGHT_EYE: 263
};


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
 * Calculate head roll angle.
 */
function getHeadRollAngle(landmarks) {

  const leftEye = getLandmark(
    landmarks,
    LANDMARKS.LEFT_EYE
  );

  const rightEye = getLandmark(
    landmarks,
    LANDMARKS.RIGHT_EYE
  );

  if (!isValidLandmark(leftEye) || !isValidLandmark(rightEye)) {
    return 0;
  }

  return Math.atan2(
    rightEye.y - leftEye.y,
    rightEye.x - leftEye.x
  );
}


/* ==========================================================================
   BINDI
   ========================================================================== */

function calculateBindiPosition(
  landmarks,
  width,
  height,
  itemConfig = {}
) {

  const glabella = getLandmark(
    landmarks,
    LANDMARKS.GLABELLA
  );

  const leftEye = getLandmark(
    landmarks,
    LANDMARKS.LEFT_EYE
  );

  const rightEye = getLandmark(
    landmarks,
    LANDMARKS.RIGHT_EYE
  );

  const glabellaPoint = toCanvasCoords(
    glabella,
    width,
    height
  );

  const eyeDistance = getDistance(
    leftEye,
    rightEye,
    width,
    height
  );

  const scale =
    eyeDistance * (itemConfig.scaleFactor || 0.16);

  const angle = getHeadRollAngle(landmarks);

  return {
    x:
      glabellaPoint.x +
      (itemConfig.offsetX || 0) * eyeDistance,

    y:
      glabellaPoint.y +
      (itemConfig.offsetY || 0) * eyeDistance,

    width: scale,
    height: scale,
    angle: angle
  };
}


/* ==========================================================================
   TIKKA
   ========================================================================== */

function calculateTikkaPosition(
  landmarks,
  width,
  height,
  itemConfig = {}
) {

  const forehead = getLandmark(
    landmarks,
    LANDMARKS.FOREHEAD
  );

  const glabella = getLandmark(
    landmarks,
    LANDMARKS.GLABELLA
  );

  const chin = getLandmark(
    landmarks,
    LANDMARKS.CHIN
  );

  const foreheadPoint = toCanvasCoords(
    forehead,
    width,
    height
  );

  const glabellaPoint = toCanvasCoords(
    glabella,
    width,
    height
  );

  const faceHeight = getDistance(
    forehead,
    chin,
    width,
    height
  );

  const scale =
    faceHeight * (itemConfig.scaleFactor || 0.5);

  const angle = getHeadRollAngle(landmarks);

  const centerX =
    (foreheadPoint.x + glabellaPoint.x) / 2;

  const centerY =
    (foreheadPoint.y + glabellaPoint.y) / 2;

  return {
    x: centerX,

    y:
      centerY +
      (itemConfig.offsetY || 0) * faceHeight,

    width: scale * 0.55,
    height: scale,

    angle: angle
  };
}


/* ==========================================================================
   NOSE RING
   ========================================================================== */

function calculateNoseRingPosition(
  landmarks,
  width,
  height,
  itemConfig = {}
) {

  const noseTip = getLandmark(
    landmarks,
    LANDMARKS.NOSE_TIP
  );

  const noseBridge = getLandmark(
    landmarks,
    LANDMARKS.NOSE_BRIDGE
  );

  const leftNostril = getLandmark(
    landmarks,
    LANDMARKS.LEFT_NOSTRIL
  );

  const rightNostril = getLandmark(
    landmarks,
    LANDMARKS.RIGHT_NOSTRIL
  );

  const leftEar = getLandmark(
    landmarks,
    LANDMARKS.LEFT_EAR
  );

  const rightEar = getLandmark(
    landmarks,
    LANDMARKS.RIGHT_EAR
  );


  const validNostrils = [leftNostril, rightNostril].filter(isValidLandmark);
  const screenRightNostril = validNostrils.length
    ? validNostrils.reduce(
        (rightmost, nostril) => nostril.x < rightmost.x ? nostril : rightmost
      )
    : null;

  let anchor;
  if (screenRightNostril && isValidLandmark(noseTip)) {
    anchor = {
      x: screenRightNostril.x,
      y: (screenRightNostril.y * 0.65) + (noseTip.y * 0.35)
    };
  } else if (screenRightNostril) {
    anchor = screenRightNostril;
  } else if (isValidLandmark(noseTip)) {
    anchor = { x: noseTip.x - 0.04, y: noseTip.y };
  } else if (isValidLandmark(noseBridge)) {
    anchor = noseBridge;
  } else {
    anchor = { x: 0.5, y: 0.5 };
  }


  const nosePoint = toCanvasCoords(
    anchor,
    width,
    height
  );


  /*
   * Face width is used only to determine jewellery size.
   */

  const faceWidth = getDistance(
    leftEar,
    rightEar,
    width,
    height
  );


  const safeFaceWidth =
    faceWidth > 0 ? faceWidth : width * 0.3;


  const scale =
    safeFaceWidth *
    (itemConfig.scaleFactor || 0.42);


  const angle = getHeadRollAngle(landmarks);


  return {

    x:
      nosePoint.x +
      (itemConfig.offsetX || 0) * safeFaceWidth,

    y:
      nosePoint.y +
      (itemConfig.offsetY || 0) * safeFaceWidth,

    width: scale,
    height: scale,

    angle: angle
  };
}


/* ==========================================================================
   EARRINGS
   Estimate each earlobe between the outer cheek contour and jaw angle.
   Returned x / y is the centre of the earring image.
   ========================================================================== */

function calculateEarringPosition(landmarks, width, height, itemConfig = {}) {

  const outward = itemConfig.outward ?? 0.05;
  const size    = itemConfig.size ?? itemConfig.scaleFactor ?? 0.18;  // earring width

  const leftEye  = getLandmark(landmarks, LANDMARKS.LEFT_EYE);
  const rightEye = getLandmark(landmarks, LANDMARKS.RIGHT_EYE);
  const nose     = getLandmark(landmarks, LANDMARKS.NOSE_TIP);
  const leftFaceEdge = getLandmark(landmarks, LANDMARKS.LEFT_FACE_EDGE);
  const rightFaceEdge = getLandmark(landmarks, LANDMARKS.RIGHT_FACE_EDGE);
  const leftJaw = getLandmark(landmarks, LANDMARKS.JAW_LEFT);
  const rightJaw = getLandmark(landmarks, LANDMARKS.JAW_RIGHT);

  if (
    !isValidLandmark(leftEye) ||
    !isValidLandmark(rightEye) ||
    !isValidLandmark(nose) ||
    !isValidLandmark(leftFaceEdge) ||
    !isValidLandmark(rightFaceEdge) ||
    !isValidLandmark(leftJaw) ||
    !isValidLandmark(rightJaw)
  ) {
    return null;
  }

  const eyeDist = getDistance(leftEye, rightEye, width, height);
  const leftSidePx = toCanvasCoords(leftFaceEdge, width, height);
  const rightSidePx = toCanvasCoords(rightFaceEdge, width, height);
  const leftJawPx = toCanvasCoords(leftJaw, width, height);
  const rightJawPx = toCanvasCoords(rightJaw, width, height);

  // Directions that rotate with head tilt
  const angle    = getHeadRollAngle(landmarks);
  const rightDir = { x: Math.cos(angle),  y: Math.sin(angle) };
  const downDir  = { x: -Math.sin(angle), y: Math.cos(angle) };

  const earringWidth  = eyeDist * size;
  const earringHeight = earringWidth * 1.6;
  const attachmentOffset = earringHeight * 0.35 + (itemConfig.offsetY || 0) * eyeDist;
  const outwardPx = eyeDist * outward;

  // Estimate each earlobe between the outer cheek contour and jaw angle.
  const leftAnchor = {
    x: leftSidePx.x * 0.4 + leftJawPx.x * 0.6,
    y: leftSidePx.y * 0.4 + leftJawPx.y * 0.6
  };
  const rightAnchor = {
    x: rightSidePx.x * 0.4 + rightJawPx.x * 0.6,
    y: rightSidePx.y * 0.4 + rightJawPx.y * 0.6
  };

  // Hide the far-side earring when the head is turned
  const turn = (nose.x - leftEye.x) / ((rightEye.x - nose.x) || 0.0001);

  return {
    left: {
      x: leftAnchor.x - rightDir.x * outwardPx + downDir.x * attachmentOffset,
      y: leftAnchor.y - rightDir.y * outwardPx + downDir.y * attachmentOffset,
      width: earringWidth,
      height: earringHeight,
      angle: angle,
      flipHorizontal: false,
      visible: turn > 0.55
    },

    right: {
      x: rightAnchor.x + rightDir.x * outwardPx + downDir.x * attachmentOffset,
      y: rightAnchor.y + rightDir.y * outwardPx + downDir.y * attachmentOffset,
      width: earringWidth,
      height: earringHeight,
      angle: angle,
      flipHorizontal: true,
      visible: turn < 1.8
    }
  };
}

/* ==========================================================================
   NECKLACE
   ========================================================================== */

function calculateNecklacePosition(
  landmarks,
  width,
  height,
  itemConfig = {}
) {

  const chin = getLandmark(
    landmarks,
    LANDMARKS.CHIN
  );

  const jawLeft = getLandmark(
    landmarks,
    LANDMARKS.JAW_LEFT
  );

  const jawRight = getLandmark(
    landmarks,
    LANDMARKS.JAW_RIGHT
  );

  const forehead = getLandmark(
    landmarks,
    LANDMARKS.FOREHEAD
  );


  const chinPoint = toCanvasCoords(
    chin,
    width,
    height
  );


  const jawWidth = getDistance(
    jawLeft,
    jawRight,
    width,
    height
  );


  const faceHeight = getDistance(
    forehead,
    chin,
    width,
    height
  );


  const safeJawWidth =
    jawWidth > 0
      ? jawWidth
      : width * 0.25;


  const safeFaceHeight =
    faceHeight > 0
      ? faceHeight
      : height * 0.5;


  const scaleWidth =
    safeJawWidth *
    (itemConfig.scaleFactor || 1.6);


  const scaleHeight =
    scaleWidth * 0.62;


  const angle =
    getHeadRollAngle(landmarks);


  const necklaceCenterY =
    chinPoint.y +
    (itemConfig.offsetY || 0.5) *
    safeFaceHeight;


  return {

    x: chinPoint.x,

    y: necklaceCenterY,

    width: scaleWidth,

    height: scaleHeight,

    angle: angle
  };
}