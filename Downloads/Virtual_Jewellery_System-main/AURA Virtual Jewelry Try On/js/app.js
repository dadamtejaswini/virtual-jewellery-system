/* ==========================================================================
   Virtual Jewellery Wearable System - Main Application Orchestrator
   ========================================================================== */

document.addEventListener("DOMContentLoaded", () => {
  // --- DOM Element References ---
  const videoElement = document.getElementById("camera-video");
  const overlayCanvas = document.getElementById("overlay-canvas");
  const stageWrapper = document.getElementById("stage-wrapper");
  const jewelleryInfoOverlay = document.getElementById("jewellery-info-overlay");
  const cameraPlaceholder = document.getElementById("camera-placeholder");
  const targetIndicator = document.getElementById("target-indicator");

  const btnStartCamera = document.getElementById("btn-start-camera");
  const btnConnectArduino = document.getElementById("btn-connect-arduino");
  const btnRemoveAll = document.getElementById("btn-remove-all");
  const chkDebugLandmarks = document.getElementById("chk-debug-landmarks");

  const dotCameraStatus = document.getElementById("dot-camera-status");
  const txtCameraStatus = document.getElementById("txt-camera-status");
  const dotFaceStatus = document.getElementById("dot-face-status");
  const txtFaceStatus = document.getElementById("txt-face-status");
  const dotArduinoStatus = document.getElementById("dot-arduino-status");
  const txtArduinoStatus = document.getElementById("txt-arduino-status");

  const serialLogContainer = document.getElementById("serial-log-container");
  const jewelleryGrid = document.getElementById("jewellery-grid");
  const categoryTabs = document.querySelectorAll(".category-tab");
  const activePillsContainer = document.getElementById("active-pills-container");

  let activeCategoryFilter = "all";
  let isAnimationLoopRunning = false;

  // Index into the currently filtered catalog, used only by the hardware
  // Previous/Next buttons so they know which item to move to next.
  let browseIndex = -1;

  const SAVED_ITEMS_STORAGE_KEY = "virtualJewellery.savedItemIds";
  let savedItemIds = loadSavedItemIds();

  function loadSavedItemIds() {
    try {
      const stored = localStorage.getItem(SAVED_ITEMS_STORAGE_KEY);
      if (!stored) return [];

      const parsed = JSON.parse(stored);
      if (!Array.isArray(parsed)) return [];

      const catalogIds = new Set(jewelleryCatalog.map(item => item.id));
      return [...new Set(parsed.filter(itemId =>
        typeof itemId === "string" && catalogIds.has(itemId)
      ))];
    } catch (error) {
      console.warn("Could not restore saved jewellery items:", error);
      return [];
    }
  }

  function persistSavedItemIds() {
    try {
      localStorage.setItem(
        SAVED_ITEMS_STORAGE_KEY,
        JSON.stringify(savedItemIds)
      );
      return true;
    } catch (error) {
      console.warn("Could not store saved jewellery items:", error);
      showToast("Saved items are available this session, but browser storage is unavailable", "warning");
      return false;
    }
  }

  // Global App State
  const appState = {
    cameraConnected: false,
    arduinoConnected: false,
    faceDetected: false,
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
    }, 3500);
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

  function findCatalogItemById(itemKey) {
    const normalizedKey = itemKey.trim().toLowerCase();
    return jewelleryCatalog.find(
      item => item.id.toLowerCase() === normalizedKey
    ) || null;
  }

  function findArduinoItem(itemKey) {
    const normalizedKey = itemKey.trim().toLowerCase();
    const itemById = findCatalogItemById(normalizedKey);
    if (itemById) return itemById;

    const categoryTypes = ["necklace", "earrings", "noseRing", "bindi", "tikka"];
    const categoryAliases = {
      "necklace": "necklace",
      "earrings": "earrings",
      "nose-ring": "noseRing",
      "bindi": "bindi",
      "tikka": "tikka"
    };
    const numericCategoryIndex = Number(normalizedKey) - 1;
    const categoryType = categoryAliases[normalizedKey] ||
      (Number.isInteger(numericCategoryIndex) &&
       numericCategoryIndex >= 0 &&
       numericCategoryIndex < categoryTypes.length
        ? categoryTypes[numericCategoryIndex]
        : null);

    return categoryType
      ? jewelleryCatalog.find(item => item.type === categoryType) || null
      : null;
  }

  function warnAboutLegacySavedItemCode() {
    const msg = "Arduino sent a category-only save code, so the exact saved item cannot be identified. Upload the V40 firmware and save the items again.";
    showToast(msg, "error");
    serialController.log(`Warning: ${msg}`, "error");
  }

  function rememberSavedItem(item) {
    if (savedItemIds.includes(item.id)) return false;
    savedItemIds.push(item.id);
    persistSavedItemIds();
    return true;
  }

  function forgetSavedItem(itemId) {
    const savedIndex = savedItemIds.indexOf(itemId);
    if (savedIndex < 0) return false;
    savedItemIds.splice(savedIndex, 1);
    persistSavedItemIds();
    return true;
  }

  function activateSavedCategory() {
    activeCategoryFilter = "saved";
    browseIndex = -1;
    categoryTabs.forEach(tab => {
      tab.classList.toggle("active", tab.dataset.category === "saved");
    });
  }

  // --- Hardware Button Command Handler (Previous / Next / Save) ---
  // This is the piece that was missing: serial.js now actually listens to
  // the Arduino, and this callback decides what PREV / NEXT / SAVE do.

serialController.onDataReceivedCallback = (line) => {
  const cmd = line.trim().toUpperCase();

  console.log("Arduino message received:", cmd);

  if (cmd.includes("FIRMWARE:") && !cmd.includes("FIRMWARE:ALL_ITEMS_V40")) {
    const msg = "Old Arduino firmware detected. Upload arduino/virtual_jewellery/virtual_jewelry/virtual_jewelry.ino in Arduino IDE.";
    showToast(msg, "error");
    serialController.log(`Warning: ${msg}`, "error");
    return;
  }

  // Support the existing PREV/NEXT/SAVE commands
  if (cmd === "PREV") {
    browseCatalog(-1);
    return;
  }

  if (cmd === "NEXT") {
    browseCatalog(1);
    return;
  }

  if (cmd === "SAVE" || cmd === "SAVED") {
    warnAboutLegacySavedItemCode();
    return;
  }

  if (cmd.startsWith("SAVED:")) {
    const savedItemKey = cmd.substring("SAVED:".length).trim().toLowerCase();
    const savedItem = findCatalogItemById(savedItemKey);
    if (!savedItem) {
      warnAboutLegacySavedItemCode();
      return;
    }

    saveArduinoItem(savedItem);
    return;
  }

  if (cmd.startsWith("SAVED_LIST:")) {
    const itemIds = cmd.substring("SAVED_LIST:".length)
      .split(",")
      .map(itemId => itemId.trim().toLowerCase())
      .filter(Boolean);
    const savedItems = itemIds.map(findCatalogItemById);
    if (savedItems.some(item => !item)) {
      warnAboutLegacySavedItemCode();
      return;
    }

    savedItemIds = [...new Set(savedItems.map(item => item.id))];
    persistSavedItemIds();
    if (activeCategoryFilter === "saved") {
      renderJewelleryCatalogUI();
    }
    return;
  }

  if (cmd === "NO_SAVED_ITEMS") {
    activateSavedCategory();
    renderJewelleryCatalogUI();
    showToast("No saved jewellery items", "info");
    return;
  }

  if (cmd.startsWith("DELETE_ALL:")) {
    savedItemIds = [];
    persistSavedItemIds();
    removeAllJewellery();
    renderJewelleryCatalogUI();
    renderActiveItemsPills();
    showToast("All Arduino-saved jewellery deleted", "info");
    return;
  }

  if (cmd.startsWith("DELETE:")) {
    const deletedItemKey = cmd.substring("DELETE:".length).trim().toLowerCase();
    const deletedItem = findArduinoItem(deletedItemKey);
    if (!deletedItem) {
      console.warn("Unknown deleted Arduino item:", deletedItemKey);
      return;
    }

    const wasSaved = forgetSavedItem(deletedItem.id);
    const activeItem = selectedJewelleryState[deletedItem.type];
    const isCategoryCode = /^\d+$/.test(deletedItemKey);
    let removedFromTryOn = false;
    if (activeItem && (activeItem.id === deletedItem.id || isCategoryCode)) {
      removeJewelleryCategory(deletedItem.type);
      renderActiveItemsPills();
      removedFromTryOn = true;
    }
    if (activeCategoryFilter === "saved" || removedFromTryOn) {
      renderJewelleryCatalogUI();
    }
    if (wasSaved) {
      showToast(`Removed ${deletedItem.name} from saved items`, "info");
    } else if (removedFromTryOn) {
      showToast(`Removed ${activeItem.name} from try-on`, "info");
    }
    return;
  }

  if (cmd.startsWith("SHOW_SAVED:")) {
    const savedItemKey = cmd.substring("SHOW_SAVED:".length).trim().toLowerCase();
    const savedItem = findCatalogItemById(savedItemKey);
    if (savedItem) {
      rememberSavedItem(savedItem);
      activateSavedCategory();
      selectHardwareItem(savedItem, true);
    } else {
      warnAboutLegacySavedItemCode();
    }
    return;
  }

  if (cmd.startsWith("ALREADY_SAVED:")) {
    const itemKey = cmd.substring("ALREADY_SAVED:".length).trim().toLowerCase();
    const savedItem = findCatalogItemById(itemKey);
    if (!savedItem) {
      warnAboutLegacySavedItemCode();
      return;
    }
    rememberSavedItem(savedItem);
    if (activeCategoryFilter === "saved") {
      renderJewelleryCatalogUI();
    }
    showToast(`${savedItem.name} is already saved on the Arduino`, "info");
    return;
  }

  // Handle category messages sent by the Arduino
  if (cmd.startsWith("ITEM:")) {
    const itemKey = cmd.substring(5).trim().toLowerCase();

    const matchedItem = jewelleryCatalog.find(
      jewellery => jewellery.id.toLowerCase() === itemKey
    );

    if (matchedItem) {
      selectHardwareItem(matchedItem);
      return;
    }

    const category = itemKey;

    const categoryMap = {
      "necklace": "necklace",
      "earrings": "earrings",
      "nose-ring": "noseRing",
      "bindi": "bindi",
      "tikka": "tikka"
    };

    const jewelleryType = categoryMap[category];

    if (!jewelleryType) {
      console.warn("Unknown Arduino category:", category);
      return;
    }

    const item = jewelleryCatalog.find(
      jewellery => jewellery.type === jewelleryType
    );

    if (!item) {
      console.warn("No catalogue item found for:", jewelleryType);
      return;
    }

    selectHardwareItem(item);
  }
};


  // --- Face Detection Status Change Handler ---
  faceTracker.onStatusChangeCallback = (faceDetected) => {
    appState.faceDetected = faceDetected;
    if (faceDetected) {
      dotFaceStatus.className = "status-dot active";
      txtFaceStatus.textContent = "Face: Detected";
      targetIndicator.classList.add("detected");

      // Notify Arduino of face detection state (deduplicated)
      if (appState.arduinoConnected) {
        serialController.sendCommand("FACE_DETECTED");
      }
    } else {
      dotFaceStatus.className = "status-dot warning";
      txtFaceStatus.textContent = "Face: Looking for face...";
      targetIndicator.classList.remove("detected");

      if (appState.arduinoConnected) {
        serialController.sendCommand("NO_FACE");
      }
    }
  };

  /**
   * The catalog items currently visible in the grid (respects the active
   * category tab). Used by both the on-screen render and the hardware
   * Previous/Next buttons, so they always agree on what "next" means.
   */
  function getFilteredCatalog() {
    if (activeCategoryFilter === "all") {
      return jewelleryCatalog;
    }
    if (activeCategoryFilter === "saved") {
      return savedItemIds
        .map(itemId => findCatalogItemById(itemId))
        .filter(item => item !== null);
    }
    return jewelleryCatalog.filter(item => item.type === activeCategoryFilter);
  }

  function scrollCatalogCardIntoView(itemId) {
    const card = jewelleryGrid.querySelector(`[data-id="${itemId}"]`);
    if (!card) return;

    const gridBounds = jewelleryGrid.getBoundingClientRect();
    let cardBounds = card.getBoundingClientRect();
    const gridInset = 8;
    if (cardBounds.top < gridBounds.top + gridInset) {
      jewelleryGrid.scrollTop -= gridBounds.top + gridInset - cardBounds.top;
    } else if (cardBounds.bottom > gridBounds.bottom - gridInset) {
      jewelleryGrid.scrollTop += cardBounds.bottom - gridBounds.bottom + gridInset;
    }

    cardBounds = card.getBoundingClientRect();
    const viewportInset = 16;
    if (cardBounds.bottom > window.innerHeight - viewportInset) {
      window.scrollBy(0, cardBounds.bottom - window.innerHeight + viewportInset);
    } else if (cardBounds.top < viewportInset) {
      window.scrollBy(0, cardBounds.top - viewportInset);
    }
  }

  /**
   * Select (or deselect) one catalog item and update everything that
   * depends on it: the grid UI, the active-items pills, a toast, and the
   * Arduino display. Shared by mouse clicks and the hardware buttons so
   * both behave identically.
   */
  function applyItemSelection(itemId) {
    const result = selectJewelleryItem(itemId);
    renderJewelleryCatalogUI();
    renderActiveItemsPills();

    if (result && result.action === "selected") {
      scrollCatalogCardIntoView(itemId);
     
      showToast(`Selected ${result.item.name}`, "success");
      if (appState.arduinoConnected) {
        const cmd = `SELECT:${result.item.type}:${result.item.name}`;
        serialController.sendCommand(cmd, true);
      }
    } else if (result && result.action === "deselected") {
      showToast(`Deselected item`, "info");
    }

    return result;
  }

  function selectHardwareItem(item, keepSavedFilter = false) {
    if (activeCategoryFilter !== "all" &&
        !(keepSavedFilter && activeCategoryFilter === "saved") &&
        activeCategoryFilter !== item.type) {
      activeCategoryFilter = item.type;
      categoryTabs.forEach(tab => {
        tab.classList.toggle("active", tab.dataset.category === activeCategoryFilter);
      });
    }

    browseIndex = getFilteredCatalog().findIndex(
      catalogueItem => catalogueItem.id === item.id
    );

    removeAllJewellery();
    applyItemSelection(item.id);
  }

  
function handleArduinoData(line) {
  console.log("Message received from Arduino:", line);

  // Expected Arduino message: ITEM:necklace
  if (!line.startsWith("ITEM:")) {
    console.log("Ignoring non-selection message:", line);
    return;
  }

  const rawCategory = line.substring(5).trim().toLowerCase();

  // Match Arduino category names to your website's category names.
  const categoryAliases = {
    "necklace": "necklace",
    "earrings": "earrings",
    "nose-ring": "nose-ring",
    "nose ring": "nose-ring",
    "bindi": "bindi",
    "tikka": "tikka"
  };

  const category = categoryAliases[rawCategory] || rawCategory;

  // Find a jewellery item belonging to the requested category.
  const item = jewelleryCatalog.find(j =>
    String(j.type).trim().toLowerCase() === category
  );

  if (!item) {
    console.warn(
      "No catalogue item found for category:",
      category,
      "Available categories:",
      [...new Set(jewelleryCatalog.map(j => j.type))]
    );
    return;
  }

  // Avoid toggling the item off if Arduino sends the same selection again.
  if (selectedJewelleryState[item.type]?.id === item.id) {
    console.log("This jewellery is already selected:", item.name);
    return;
  }

  // Reuse your existing selection and UI-refresh function.
  const result = applyItemSelection(item.id);

  if (result) {
    console.log("Arduino selected jewellery:", item.name);
  }
}


  /**
   * Move to the previous/next item in the current category and try it on,
   * triggered by the hardware Previous/Next buttons.
   * @param {number} direction -1 for Previous, +1 for Next
   */
  function browseCatalog(direction) {
    const list = getFilteredCatalog();
    if (list.length === 0) {
      showToast("No items in this category", "error");
      return;
    }

    // When browsing starts, Next begins at item 1 and Previous begins at
    // the last item. This prevents the first item from being skipped.
    if (browseIndex < 0) {
      browseIndex = direction > 0 ? 0 : list.length - 1;
    } else {
      browseIndex = (browseIndex + direction + list.length) % list.length;
    }
    const item = list[browseIndex];

    selectHardwareItem(item);

  }

  function saveArduinoItem(item) {
    const alreadySaved = !rememberSavedItem(item);
    if (alreadySaved) {
      showToast(`${item.name} is already saved`, "info");
      return;
    }

    if (activeCategoryFilter === "saved") {
      renderJewelleryCatalogUI();
    }

    showToast(`${item.name} saved`, "success");

    if (serialLogContainer) {
      const line = document.createElement("div");
      line.className = "serial-log-line info";
      line.textContent = `[Saved] ${item.name}`;
      serialLogContainer.appendChild(line);
      serialLogContainer.scrollTop = serialLogContainer.scrollHeight;
    }
  }

  // --- Render Jewellery Selection UI Grid ---
  function renderJewelleryCatalogUI() {
    jewelleryGrid.innerHTML = "";

    const filteredCatalog = getFilteredCatalog();
    if (filteredCatalog.length === 0) {
      const emptyState = document.createElement("div");
      emptyState.className = "catalog-empty-state";
      emptyState.textContent = activeCategoryFilter === "saved"
        ? "No saved items yet. Press Save on Arduino to add jewellery."
        : "No jewellery items in this category.";
      jewelleryGrid.appendChild(emptyState);
      return;
    }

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
        // Keep the hardware browse cursor in sync with manual clicks too.
        browseIndex = getFilteredCatalog().findIndex(i => i.id === item.id);
        applyItemSelection(item.id);
      });

      jewelleryGrid.appendChild(card);
    });
  }

  // --- Render Top-Right Jewellery Details Overlay ---
  function renderTopRightJewelleryInfo(activeItems) {
    if (!jewelleryInfoOverlay) return;

    jewelleryInfoOverlay.innerHTML = "";

    if (!activeItems || activeItems.length === 0) {
      jewelleryInfoOverlay.classList.add("hidden");
      return;
    }

    jewelleryInfoOverlay.classList.remove("hidden");

    activeItems.forEach(([, item]) => {
      const card = document.createElement("div");
      card.className = "jewellery-info-card";

      const nameEl = document.createElement("div");
      nameEl.className = "jewellery-info-name";
      nameEl.textContent = item.name;

      const typeEl = document.createElement("div");
      typeEl.className = "jewellery-info-meta";
      typeEl.textContent = `Type: ${item.typeLabel || item.type}`;

      const caratEl = document.createElement("div");
      caratEl.className = "jewellery-info-meta";
      caratEl.textContent = `Carat: ${item.karat || "—"}`;

      const weightEl = document.createElement("div");
      weightEl.className = "jewellery-info-weight";
      weightEl.textContent = `Weight: ${item.weight || "—"}`;

      card.appendChild(nameEl);
      card.appendChild(typeEl);
      card.appendChild(caratEl);
      card.appendChild(weightEl);
      jewelleryInfoOverlay.appendChild(card);
    });
  }

  // --- Render Active Selection Pills ---
  function renderActiveItemsPills() {
    const activeItems = Object.entries(selectedJewelleryState)
      .filter(([_, item]) => item !== null);

    renderTopRightJewelleryInfo(activeItems);

    if (!activePillsContainer) return;
    activePillsContainer.innerHTML = "";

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
      browseIndex = -1; // start browsing fresh in the new category
      renderJewelleryCatalogUI();
    });
  });

  // --- Camera Toggle Handler ---
  btnStartCamera.addEventListener("click", async () => {
    if (!appState.cameraConnected) {
      btnStartCamera.disabled = true;
      btnStartCamera.textContent = "Starting Camera...";

      try {
        // 1. Initialize Face Tracker & Person Segmentation Models
        await faceTracker.initialize();
        const segmentationReady = await personSegmenter.initialize();

        // 2. Start Camera Feed
        await cameraController.startCamera(videoElement);

        appState.cameraConnected = true;
        dotCameraStatus.className = "status-dot active";
        txtCameraStatus.textContent = "Camera: Active";
        cameraPlaceholder.classList.add("hidden");
        if (!segmentationReady) {
          showToast("White background removal is unavailable. Check the connection and reload.", "warning");
        }

        btnStartCamera.textContent = "Stop Camera";
        btnStartCamera.className = "btn btn-danger";
        btnStartCamera.disabled = false;

        showToast("Camera started successfully!", "success");

        // 3. Start Animation Processing Loop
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
      personSegmenter.reset();
      appState.cameraConnected = false;
      appState.faceDetected = false;
      isAnimationLoopRunning = false;

      dotCameraStatus.className = "status-dot";
      txtCameraStatus.textContent = "Camera: Off";
      dotFaceStatus.className = "status-dot";
      txtFaceStatus.textContent = "Face: Off";
      cameraPlaceholder.classList.remove("hidden");
      if (stageWrapper) {
        stageWrapper.classList.remove("dark-backdrop");
      }
      targetIndicator.classList.remove("detected");

      btnStartCamera.textContent = "Start Camera";
      btnStartCamera.className = "btn btn-primary";

      jewelleryRenderer.clear();
      showToast("Camera stopped", "info");
    }
  });

  // --- Arduino Connection Button Handler ---
  btnConnectArduino.addEventListener("click", async () => {
    if (!appState.arduinoConnected) {
      btnConnectArduino.disabled = true;
      try {
        await serialController.connectArduino();
      } catch (err) {
        if (err && err.name === "NotFoundError") {
          showToast("Arduino connection cancelled.", "info");
        } else {
          const message = err && err.message
            ? err.message
            : "Unknown connection error";
          const portIsBusy = /access is denied|in use|busy|cannot open port/i.test(message);
          const advice = portIsBusy
            ? " Close Arduino IDE Serial Monitor/Plotter and other apps using the port, then retry."
            : "";
          console.error("Arduino connection failed:", err);
          showToast(`Arduino connection failed: ${message}.${advice}`, "error");
        }
      } finally {
        btnConnectArduino.disabled = false;
      }
    } else {
      await serialController.disconnectArduino();
    }
  });

  // --- Remove All Button Handler ---
  if (btnRemoveAll) btnRemoveAll.addEventListener("click", () => {
    removeAllJewellery();
    renderJewelleryCatalogUI();
    renderActiveItemsPills();
    showToast("Cleared all selected jewellery", "info");
    if (appState.arduinoConnected) {
      serialController.sendCommand("RESET");
    }
  });

  // --- Debug Landmarks Checkbox ---
  chkDebugLandmarks.addEventListener("change", (e) => {
    jewelleryRenderer.showLandmarkDebug = e.target.checked;
  });

  // --- Main Animation Frame Loop (requestAnimationFrame) ---
  async function animationLoop() {
    if (!isAnimationLoopRunning || !appState.cameraConnected) {
      return;
    }

    // 1. Resize canvas to match video dimensions
    const { width, height } = cameraController.getDimensions();
    jewelleryRenderer.resizeCanvas(width, height);

    // 2. Process video frame through face tracker and person segmentation
    await faceTracker.processFrame(videoElement);
    if (personSegmenter.isInitialized) {
      await personSegmenter.processFrame(videoElement);
    }

    // 3. Render the segmented person on a dark backdrop with the jewellery overlay
    const landmarks = faceTracker.getLandmarks();
    const segmentationResult = personSegmenter.isInitialized
      ? personSegmenter.getSegmentationResult()
      : null;
    const darkBackdropEnabled = Boolean(
      segmentationResult &&
      segmentationResult.segmentationMask &&
      segmentationResult.image
    );
    if (stageWrapper) {
      stageWrapper.classList.toggle("dark-backdrop", darkBackdropEnabled);
    }
    jewelleryRenderer.renderFrame(
      landmarks,
      selectedJewelleryState,
      segmentationResult,
      darkBackdropEnabled
    );

    // 4. Schedule next frame
    requestAnimationFrame(animationLoop);
  }

  // Initial UI Render
  renderJewelleryCatalogUI();
  renderActiveItemsPills();
});