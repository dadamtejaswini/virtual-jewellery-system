/* ==========================================================================
   Virtual Jewellery Wearable System - Main Application Orchestrator
   ========================================================================== */

document.addEventListener("DOMContentLoaded", () => {
  // --- DOM Element References ---
  const videoElement = document.getElementById("camera-video");
  const overlayCanvas = document.getElementById("overlay-canvas");
  const cameraPlaceholder = document.getElementById("camera-placeholder");

  // Target Indicator & Guidance Elements (Requirements 3 & 4)
  const targetIndicator = document.getElementById("target-indicator");
  const targetBadge = document.getElementById("target-badge");
  const targetBadgeIcon = document.getElementById("target-badge-icon");
  const targetBadgeText = document.getElementById("target-badge-text");

  // In-Camera Guidance Popup Notification (Requirements 3 & 4)
  const cameraGuidancePopup = document.getElementById("camera-guidance-popup");
  const guidancePopupIcon = document.getElementById("guidance-popup-icon");
  const guidancePopupText = document.getElementById("guidance-popup-text");

  // Control Buttons & Toggles
  const btnStartCamera = document.getElementById("btn-start-camera");
  const btnConnectArduino = document.getElementById("btn-connect-arduino");
  const btnRemoveAll = document.getElementById("btn-remove-all");

  const chkWhiteBg = document.getElementById("chk-white-bg");
  const chkHighlightFace = document.getElementById("chk-highlight-face");
  const chkDebugLandmarks = document.getElementById("chk-debug-landmarks");

  // Status Indicators
  const dotCameraStatus = document.getElementById("dot-camera-status");
  const txtCameraStatus = document.getElementById("txt-camera-status");
  const dotFaceStatus = document.getElementById("dot-face-status");
  const txtFaceStatus = document.getElementById("txt-face-status");
  const dotArduinoStatus = document.getElementById("dot-arduino-status");
  const txtArduinoStatus = document.getElementById("txt-arduino-status");

  // Sidebar Catalog & Log Elements
  const serialLogContainer = document.getElementById("serial-log-container");
  const jewelleryGrid = document.getElementById("jewellery-grid");
  const categoryTabs = document.querySelectorAll(".category-tab");
  const activePillsContainer = document.getElementById("active-pills-container");

  let activeCategoryFilter = "all";
  let isAnimationLoopRunning = false;
  let guidanceTimeout = null;

  // Index into the currently filtered catalog for hardware navigation
  let browseIndex = -1;
  const savedDesigns = [];

  // Global App State
  const appState = {
    cameraConnected: false,
    arduinoConnected: false,
    faceDetected: false,
    faceCount: 0,
    distanceStatus: "NO_FACE",
    selectedJewellery: selectedJewelleryState
  };

  // Bind Canvas to Renderer
  jewelleryRenderer.setCanvas(overlayCanvas);

  // --- Toast Notification Helper ---
  function showToast(message, type = "info") {
    const container = document.getElementById("toast-container");
    if (!container) return;

    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;

    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = "0";
      setTimeout(() => toast.remove(), 300);
    }, 3800);
  }

  // --- In-Camera Guidance Notification Popup (Requirements 3 & 4) ---
  function showGuidancePopup(message, type = "warning", duration = 4000) {
    if (!cameraGuidancePopup || !guidancePopupText) return;

    guidancePopupText.textContent = message;

    if (guidancePopupIcon) {
      if (type === "error" || message.includes("Multiple")) {
        guidancePopupIcon.textContent = "🛑";
      } else if (type === "success") {
        guidancePopupIcon.textContent = "✓";
      } else {
        guidancePopupIcon.textContent = "⚠️";
      }
    }

    cameraGuidancePopup.className = `camera-guidance-popup visible ${type}`;

    clearTimeout(guidanceTimeout);
    guidanceTimeout = setTimeout(() => {
      if (cameraGuidancePopup) {
        cameraGuidancePopup.classList.remove("visible");
      }
    }, duration);
  }

  // --- Serial Logging Callback ---
  serialController.onLogCallback = (message, type) => {
    if (!serialLogContainer) return;
    const line = document.createElement("div");
    line.className = `serial-log-line ${type}`;
    line.textContent = `[${new Date().toLocaleTimeString()}] ${message}`;
    serialLogContainer.appendChild(line);
    serialLogContainer.scrollTop = serialLogContainer.scrollHeight;
  };

  // --- Serial Connection Status Handler ---
  serialController.onStatusChangeCallback = (isConnected) => {
    appState.arduinoConnected = isConnected;
    if (isConnected) {
      dotArduinoStatus.className = "status-dot active";
      txtArduinoStatus.textContent = "Arduino: Connected";
      btnConnectArduino.textContent = "Disconnect Arduino";
      btnConnectArduino.className = "btn btn-danger";
      showToast("Arduino connected via USB Serial!", "success");
    } else {
      dotArduinoStatus.className = "status-dot";
      txtArduinoStatus.textContent = "Arduino: Disconnected";
      btnConnectArduino.textContent = "Connect Arduino";
      btnConnectArduino.className = "btn btn-secondary";
    }
  };

  // --- Hardware Button Command Handler (Previous / Next / Save / ITEM:) ---
  serialController.onDataReceivedCallback = (line) => {
    const cmd = line.trim().toUpperCase();
    console.log("Arduino message received:", cmd);

    if (cmd === "PREV") {
      browseCatalog(-1);
      return;
    }

    if (cmd === "NEXT") {
      browseCatalog(1);
      return;
    }

    if (cmd === "SAVE") {
      saveCurrentDesignFromHardware();
      return;
    }

    if (cmd.startsWith("SAVED:")) {
      const itemId = cmd.substring(6).trim();
      const item = jewelleryCatalog.find(j => j.id.toUpperCase() === itemId);
      if (!item) {
        console.warn("Unknown saved Arduino jewellery item:", itemId);
        return;
      }

      showToast(`Saved ${item.name}`, "success");
      return;
    }

    if (cmd.startsWith("SHOW_SAVED:")) {
    const item = cmd.substring(11);
    showToast(`Showing saved jewellery: ${item}`, "success");
    return;
}

if (cmd.startsWith("DELETE:")) {
    const item = cmd.substring(7);
    showToast(`Deleted saved jewellery: ${item}`, "info");
    return;
}

if (cmd === "NO_SAVED_ITEMS") {
    showToast("No saved jewellery items", "info");
    return;
}

    if (cmd.startsWith("ITEM:")) {
      const itemId = cmd.substring(5).trim();
      const item = jewelleryCatalog.find(j => j.id.toUpperCase() === itemId);
      if (!item) {
        console.warn("Unknown Arduino jewellery item:", itemId);
        return;
      }

      if (selectedJewelleryState[item.type]?.id !== item.id) {
        applyItemSelection(item.id);
      }
      console.log("Arduino selected:", item.name);
    }
  };

  // --- Face Detection & Distance Guidance Callbacks (Requirements 3 & 4) ---

  // Direct notification popup hook for distance warnings and multi-face alerts
  faceTracker.onNotificationCallback = (message, type) => {
    showToast(message, type);
    showGuidancePopup(message, type);
  };

  // Face detection status toggle callback
  faceTracker.onStatusChangeCallback = (faceDetected, faceCount) => {
    appState.faceDetected = faceDetected;
    appState.faceCount = faceCount;

    if (faceDetected) {
      dotFaceStatus.className = "status-dot active";
      txtFaceStatus.textContent = faceCount > 1 
        ? `Faces: ${faceCount} (Single Tracked)` 
        : "Face: Detected";

      if (appState.arduinoConnected) {
        serialController.sendCommand("FACE_DETECTED");
      }
    } else {
      dotFaceStatus.className = "status-dot warning";
      txtFaceStatus.textContent = "Face: Looking for face...";
      resetTargetIndicatorUI();

      if (appState.arduinoConnected) {
        serialController.sendCommand("NO_FACE");
      }
    }
  };

  // Facial Distance & Multi-Face UI Indicator Handler
  faceTracker.onDistanceChangeCallback = ({ status, message, isMultiFace, faceCount }) => {
    appState.distanceStatus = status;

    if (!targetIndicator) return;

    if (!appState.faceDetected) {
      resetTargetIndicatorUI();
      return;
    }

    // Apply visual indicator states for target guide frame
    if (isMultiFace) {
      targetIndicator.className = "face-target-indicator active multi-face";
      if (targetBadgeIcon) targetBadgeIcon.textContent = "⚠️";
      if (targetBadgeText) targetBadgeText.textContent = `Multiple Faces (${faceCount}) - Single Active`;
      txtFaceStatus.textContent = `Faces: ${faceCount} (Single Tracked)`;
      return;
    }

    if (status === "TOO_FAR") {
      targetIndicator.className = "face-target-indicator active too-far";
      if (targetBadgeIcon) targetBadgeIcon.textContent = "↔️";
      if (targetBadgeText) targetBadgeText.textContent = "Move Closer";
      txtFaceStatus.textContent = "Face: Too Far";

    } else if (status === "TOO_NEAR") {
      targetIndicator.className = "face-target-indicator active too-near";
      if (targetBadgeIcon) targetBadgeIcon.textContent = "↔️";
      if (targetBadgeText) targetBadgeText.textContent = "Step Back";
      txtFaceStatus.textContent = "Face: Too Close";

    } else if (status === "OFF_CENTER") {
      targetIndicator.className = "face-target-indicator active off-center";
      if (targetBadgeIcon) targetBadgeIcon.textContent = "🎯";
      if (targetBadgeText) targetBadgeText.textContent = "Center Face";
      txtFaceStatus.textContent = "Face: Align to Center";

    } else {
      // OPTIMAL
      targetIndicator.className = "face-target-indicator active optimal";
      if (targetBadgeIcon) targetBadgeIcon.textContent = "✓";
      if (targetBadgeText) targetBadgeText.textContent = "Position Optimal";
      txtFaceStatus.textContent = "Face: Optimal Distance";
    }
  };

  function resetTargetIndicatorUI() {
    if (!targetIndicator) return;
    targetIndicator.className = "face-target-indicator";
    if (targetBadgeIcon) targetBadgeIcon.textContent = "🎯";
    if (targetBadgeText) targetBadgeText.textContent = "Align Face Here";
  }

  /**
   * Filter catalog by active category
   */
  function getFilteredCatalog() {
    return activeCategoryFilter === "all"
      ? jewelleryCatalog
      : jewelleryCatalog.filter(item => item.type === activeCategoryFilter);
  }

  /**
   * Select/deselect catalog item
   */
  function applyItemSelection(itemId) {
    const result = selectJewelleryItem(itemId);
    renderJewelleryCatalogUI();
    renderActiveItemsPills();

    if (result && result.action === "selected") {
      showToast(`Selected ${result.item.name}`, "success");
      if (appState.arduinoConnected) {
        const cmd = `${result.item.type.toUpperCase()}_SELECTED`;
        serialController.sendCommand(cmd, true);
      }
    } else if (result && result.action === "deselected") {
      showToast(`Deselected item`, "info");
    }

    return result;
  }

  /**
   * Hardware Browse Previous / Next
   */
  function browseCatalog(direction) {
    const list = getFilteredCatalog();
    if (list.length === 0) {
      showToast("No items in this category", "error");
      return;
    }

    browseIndex = (browseIndex + direction + list.length) % list.length;
    const item = list[browseIndex];
    applyItemSelection(item.id);

    const card = jewelleryGrid.querySelector(`[data-id="${item.id}"]`);
    if (card) {
      card.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  /**
   * Hardware Save current design
   */
  function saveCurrentDesignFromHardware() {
    const activeItems = Object.entries(selectedJewelleryState)
      .filter(([_, item]) => item !== null);

    if (activeItems.length === 0) {
      showToast("Wear at least one item before saving", "error");
      return;
    }

    const ticketNumber = savedDesigns.length + 1;
    const itemNames = activeItems.map(([, item]) => item.name);
    savedDesigns.push({ ticketNumber, items: itemNames });

    showToast(`Saved! Ticket #${ticketNumber}`, "success");

    if (serialLogContainer) {
      const line = document.createElement("div");
      line.className = "serial-log-line info";
      line.textContent = `[Saved] Ticket #${ticketNumber}: ${itemNames.join(", ")}`;
      serialLogContainer.appendChild(line);
      serialLogContainer.scrollTop = serialLogContainer.scrollHeight;
    }

    if (appState.arduinoConnected) {
      serialController.sendCommand("SAVED", true);
    }
  }

  // --- Render Jewellery Catalog UI Grid ---
  function renderJewelleryCatalogUI() {
    jewelleryGrid.innerHTML = "";
    const filteredCatalog = getFilteredCatalog();

    filteredCatalog.forEach(item => {
      const isSelected = selectedJewelleryState[item.type]?.id === item.id;
      const card = document.createElement("div");
      card.className = `jewellery-item-card ${isSelected ? 'selected' : ''}`;
      card.dataset.id = item.id;

      card.innerHTML = `
        <div class="item-thumb-wrapper">
          <img src="${item.image}" alt="${item.name}" loading="lazy" />
        </div>
        <div class="item-info">
          <div class="item-name">${item.name}</div>
          <div class="item-type">${item.type}</div>
        </div>
      `;

      card.addEventListener("click", () => {
        browseIndex = getFilteredCatalog().findIndex(i => i.id === item.id);
        applyItemSelection(item.id);
      });

      jewelleryGrid.appendChild(card);
    });
  }

  // --- Render Active Selection Pills ---
  function renderActiveItemsPills() {
    activePillsContainer.innerHTML = "";
    const activeItems = Object.entries(selectedJewelleryState)
      .filter(([_, item]) => item !== null);

    if (activeItems.length === 0) {
      activePillsContainer.innerHTML = `<span class="no-selection-text">No jewellery selected. Pick items from the catalog.</span>`;
      return;
    }

    activeItems.forEach(([category, item]) => {
      const pill = document.createElement("div");
      pill.className = "active-pill";
      pill.innerHTML = `
        <span>${item.name}</span>
        <span class="active-pill-remove" data-category="${category}">×</span>
      `;

      pill.querySelector(".active-pill-remove").addEventListener("click", (e) => {
        e.stopPropagation();
        removeJewelleryCategory(category);
        renderJewelleryCatalogUI();
        renderActiveItemsPills();
      });

      activePillsContainer.appendChild(pill);
    });
  }

  // --- Category Filter Tabs Listener ---
  categoryTabs.forEach(tab => {
    tab.addEventListener("click", () => {
      categoryTabs.forEach(t => t.classList.remove("active"));
      tab.classList.add("active");
      activeCategoryFilter = tab.dataset.category;
      browseIndex = -1;
      renderJewelleryCatalogUI();
    });
  });

  // --- Camera Toggle Handler ---
  btnStartCamera.addEventListener("click", async () => {
    if (!appState.cameraConnected) {
      btnStartCamera.disabled = true;
      btnStartCamera.textContent = "Starting Camera...";

      try {
        // 1. Initialize Background Segmentation (Requirement 2)
        if (typeof backgroundSegmenter !== "undefined") {
          await backgroundSegmenter.initialize();
        }

        // 2. Initialize Face Tracker Model with multi-face detection (Requirement 1 & 4)
        await faceTracker.initialize();

        // 3. Start Camera Feed
        await cameraController.startCamera(videoElement);

        appState.cameraConnected = true;
        dotCameraStatus.className = "status-dot active";
        txtCameraStatus.textContent = "Camera: Active";
        cameraPlaceholder.classList.add("hidden");

        btnStartCamera.textContent = "Stop Camera";
        btnStartCamera.className = "btn btn-danger";
        btnStartCamera.disabled = false;

        showToast("Camera & MediaPipe AI started successfully!", "success");

        // 4. Start Animation Processing Loop
        if (!isAnimationLoopRunning) {
          isAnimationLoopRunning = true;
          requestAnimationFrame(animationLoop);
        }

      } catch (err) {
        showToast(err.message, "error");
        btnStartCamera.textContent = "Start Camera";
        btnStartCamera.className = "btn btn-primary";
        btnStartCamera.disabled = false;
        dotCameraStatus.className = "status-dot";
        txtCameraStatus.textContent = "Camera: Error";
      }

    } else {
      // Stop Camera
      cameraController.stopCamera();
      appState.cameraConnected = false;
      appState.faceDetected = false;
      appState.faceCount = 0;
      isAnimationLoopRunning = false;

      dotCameraStatus.className = "status-dot";
      txtCameraStatus.textContent = "Camera: Off";
      dotFaceStatus.className = "status-dot";
      txtFaceStatus.textContent = "Face: Off";
      cameraPlaceholder.classList.remove("hidden");
      resetTargetIndicatorUI();

      btnStartCamera.textContent = "Start Camera";
      btnStartCamera.className = "btn btn-primary";

      jewelleryRenderer.clear();
      showToast("Camera stopped", "info");
    }
  });

  // --- Arduino Connection Button Handler ---
  btnConnectArduino.addEventListener("click", async () => {
    if (!appState.arduinoConnected) {
      try {
        await serialController.connectArduino();
      } catch (err) {
        // Error logging handled by serialController
      }
    } else {
      await serialController.disconnectArduino();
    }
  });

  // --- Remove All Button Handler ---
  btnRemoveAll.addEventListener("click", () => {
    removeAllJewellery();
    renderJewelleryCatalogUI();
    renderActiveItemsPills();
    showToast("Cleared all selected jewellery", "info");
    if (appState.arduinoConnected) {
      serialController.sendCommand("RESET");
    }
  });

  // --- White Background Toggle Handler (Requirement 2) ---
  if (chkWhiteBg) {
    chkWhiteBg.addEventListener("change", (e) => {
      const enabled = e.target.checked;
      if (typeof backgroundSegmenter !== "undefined") {
        backgroundSegmenter.setEnabled(enabled);
      }
      showToast(enabled ? "White background layer enabled" : "Original camera background restored", "info");
    });
  }

  // --- Highlight Active Face Toggle Handler (Requirement 4) ---
  if (chkHighlightFace) {
    chkHighlightFace.addEventListener("change", (e) => {
      jewelleryRenderer.highlightActiveFace = e.target.checked;
    });
  }

  // --- Debug Landmarks Checkbox ---
  if (chkDebugLandmarks) {
    chkDebugLandmarks.addEventListener("change", (e) => {
      jewelleryRenderer.showLandmarkDebug = e.target.checked;
    });
  }

  // --- Main Animation Frame Loop (requestAnimationFrame) ---
  async function animationLoop() {
    if (!isAnimationLoopRunning || !appState.cameraConnected) {
      return;
    }

    // 1. Resize canvas to match video dimensions
    const { width, height } = cameraController.getDimensions();
    jewelleryRenderer.resizeCanvas(width, height);

    // 2. Process video frame through face tracker & background segmenter
    await faceTracker.processFrame(videoElement);

    // 3. Render frame (White Background + Active Face Highlight + Virtual Jewellery)
    const landmarks = faceTracker.getLandmarks();
    jewelleryRenderer.renderFrame(landmarks, selectedJewelleryState, videoElement);

    // 4. Schedule next frame
    requestAnimationFrame(animationLoop);
  }

  // Initial UI Render
  renderJewelleryCatalogUI();
  renderActiveItemsPills();
});
