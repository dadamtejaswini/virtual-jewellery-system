/* ==========================================================================
   Virtual Jewellery Wearable System - Jewellery Catalog & State Management
   ========================================================================== */

const jewelleryCatalog = [
  // --- Necklaces ---
  { id: "necklace-01", name: "NECKLACE 001", type: "necklace", typeLabel: "Necklace", karat: "22K Gold", weight: "46.8 g", image: "assets/jewellery/necklace/n1.svg", scaleFactor: 1.35, offsetY: 0.52, offsetX: 0 },
  { id: "necklace-02", name: "NECKLACE 002", type: "necklace", typeLabel: "Necklace", karat: "22K Gold", weight: "52.4 g", image: "assets/jewellery/necklace/n2.svg", scaleFactor: 1.35, offsetY: 0.52, offsetX: 0 },
  { id: "necklace-03", name: "NECKLACE 003", type: "necklace", typeLabel: "Necklace", karat: "24K Gold", weight: "58.1 g", image: "assets/jewellery/necklace/n3.svg", scaleFactor: 1.35, offsetY: 0.52, offsetX: 0 },
  { id: "necklace-04", name: "NECKLACE 004", type: "necklace", typeLabel: "Necklace", karat: "22K Gold", weight: "49.3 g", image: "assets/jewellery/necklace/n4.svg", scaleFactor: 1.35, offsetY: 0.52, offsetX: 0 },
  { id: "necklace-05", name: "NECKLACE 005", type: "necklace", typeLabel: "Necklace", karat: "22K Gold", weight: "61.5 g", image: "assets/jewellery/necklace/n6.svg", scaleFactor: 1.35, offsetY: 0.52, offsetX: 0 },
  { id: "necklace-06", name: "NECKLACE 006", type: "necklace", typeLabel: "Necklace", karat: "18K Gold", weight: "28.7 g", image: "assets/jewellery/necklace/necklace_1_solitaire.svg", scaleFactor: 1.35, offsetY: 0.52, offsetX: 0 },
  { id: "necklace-07", name: "NECKLACE 007", type: "necklace", typeLabel: "Necklace", karat: "18K Gold", weight: "31.2 g", image: "assets/jewellery/necklace/necklace_3_solitaire.svg", scaleFactor: 1.35, offsetY: 0.52, offsetX: 0 },
  { id: "necklace-08", name: "NECKLACE 008", type: "necklace", typeLabel: "Necklace", karat: "18K Rose Gold", weight: "34.6 g", image: "assets/jewellery/necklace/necklace_4_rosegold.svg", scaleFactor: 1.35, offsetY: 0.52, offsetX: 0 },
  { id: "necklace-09", name: "NECKLACE 009", type: "necklace", typeLabel: "Necklace", karat: "18K White Gold", weight: "24.9 g", image: "assets/jewellery/necklace/necklace_5_silver_chain.svg", scaleFactor: 1.35, offsetY: 0.52, offsetX: 0 },

  // --- Earrings ---
  { id: "earring-01", name: "EARRING 0001", type: "earrings", typeLabel: "Earrings", karat: "22K Gold", weight: "14.2 g", image: "assets/jewellery/earrings/earring_right_01.svg", scaleFactor: 0.18, offsetY: 0.02, offsetX: 0 },
  { id: "earring-02", name: "EARRING 0002", type: "earrings", typeLabel: "Earrings", karat: "22K Gold", weight: "16.8 g", image: "assets/jewellery/earrings/earring_right_02.svg", scaleFactor: 0.18, offsetY: 0.02, offsetX: 0 },
  { id: "earring-03", name: "EARRING 0003", type: "earrings", typeLabel: "Earrings", karat: "18K Gold", weight: "11.5 g", image: "assets/jewellery/earrings/earring_right_03.svg", scaleFactor: 0.18, offsetY: 0.02, offsetX: 0 },
  { id: "earring-04", name: "EARRING 0004", type: "earrings", typeLabel: "Earrings", karat: "22K Gold", weight: "18.4 g", image: "assets/jewellery/earrings/earring_right_04.svg", scaleFactor: 0.18, offsetY: 0.02, offsetX: 0 },
  { id: "earring-05", name: "EARRING 0005", type: "earrings", typeLabel: "Earrings", karat: "24K Gold", weight: "15.1 g", image: "assets/jewellery/earrings/earring_right_05.svg", scaleFactor: 0.18, offsetY: 0.02, offsetX: 0 },
  { id: "earring-06", name: "EARRING 0006", type: "earrings", typeLabel: "Earrings", karat: "18K Gold", weight: "9.6 g", image: "assets/jewellery/earrings/earring_right_06.svg", scaleFactor: 0.18, offsetY: 0.02, offsetX: 0 },
  { id: "earring-07", name: "EARRING 0007", type: "earrings", typeLabel: "Earrings", karat: "22K Gold", weight: "13.7 g", image: "assets/jewellery/earrings/earring_right_07.svg", scaleFactor: 0.18, offsetY: 0.02, offsetX: 0 },
  { id: "earring-08", name: "EARRING 0008", type: "earrings", typeLabel: "Earrings", karat: "18K Rose Gold", weight: "10.9 g", image: "assets/jewellery/earrings/earring_right_08.svg", scaleFactor: 0.18, offsetY: 0.02, offsetX: 0 },
  { id: "earring-09", name: "EARRING 0009", type: "earrings", typeLabel: "Earrings", karat: "22K Gold", weight: "17.3 g", image: "assets/jewellery/earrings/earring_right_09.svg", scaleFactor: 0.18, offsetY: 0.02, offsetX: 0 },
  { id: "earring-10", name: "EARRING 0010", type: "earrings", typeLabel: "Earrings", karat: "24K Gold", weight: "19.2 g", image: "assets/jewellery/earrings/earring_right_10.svg", scaleFactor: 0.18, offsetY: 0.02, offsetX: 0 },

  // --- Nose Rings ---
  { id: "nosering-01", name: "NOSE RING 01", type: "noseRing", typeLabel: "Nose Ring", karat: "22K Gold", weight: "3.2 g", image: "assets/jewellery/nose-rings/nr1.svg", scaleFactor: 0.42, offsetY: 0, offsetX: 0 },
  { id: "nosering-02", name: "NOSE RING 02", type: "noseRing", typeLabel: "Nose Ring", karat: "22K Gold", weight: "2.8 g", image: "assets/jewellery/nose-rings/nr2.svg", scaleFactor: 0.42, offsetY: 0, offsetX: 0 },
  { id: "nosering-03", name: "NOSE RING 03", type: "noseRing", typeLabel: "Nose Ring", karat: "18K Gold", weight: "2.1 g", image: "assets/jewellery/nose-rings/nr3.svg", scaleFactor: 0.42, offsetY: 0, offsetX: 0 },
  { id: "nosering-04", name: "NOSE RING 04", type: "noseRing", typeLabel: "Nose Ring", karat: "22K Gold", weight: "3.6 g", image: "assets/jewellery/nose-rings/nr4.svg", scaleFactor: 0.42, offsetY: 0, offsetX: 0 },
  { id: "nosering-05", name: "NOSE RING 05", type: "noseRing", typeLabel: "Nose Ring", karat: "24K Gold", weight: "4.1 g", image: "assets/jewellery/nose-rings/nr5.svg", scaleFactor: 0.42, offsetY: 0, offsetX: 0 },
  { id: "nosering-06", name: "NOSE RING 06", type: "noseRing", typeLabel: "Nose Ring", karat: "18K Gold", weight: "2.4 g", image: "assets/jewellery/nose-rings/nr6.svg", scaleFactor: 0.42, offsetY: 0, offsetX: 0 },
  { id: "nosering-07", name: "NOSE RING 07", type: "noseRing", typeLabel: "Nose Ring", karat: "22K Gold", weight: "3.5 g", image: "assets/jewellery/nose-rings/nr7.svg", scaleFactor: 0.42, offsetY: 0, offsetX: 0 },
  { id: "nosering-08", name: "NOSE RING 08", type: "noseRing", typeLabel: "Nose Ring", karat: "18K Rose Gold", weight: "1.9 g", image: "assets/jewellery/nose-rings/nr8.svg", scaleFactor: 0.42, offsetY: 0, offsetX: 0 },
  { id: "nosering-09", name: "NOSE RING 09", type: "noseRing", typeLabel: "Nose Ring", karat: "22K Gold", weight: "2.9 g", image: "assets/jewellery/nose-rings/nr9.svg", scaleFactor: 0.42, offsetY: 0, offsetX: 0 },
  { id: "nosering-10", name: "NOSE RING 10", type: "noseRing", typeLabel: "Nose Ring", karat: "24K Gold", weight: "3.8 g", image: "assets/jewellery/nose-rings/nr10.svg", scaleFactor: 0.42, offsetY: 0, offsetX: 0 },

  // --- Bindi ---
  { id: "bindi-01", name: "RED BINDI 01", type: "bindi", typeLabel: "Bindi", karat: "22K Gold", weight: "1.8 g", image: "assets/jewellery/bindi/jewel_01_red_pendant.svg", scaleFactor: 0.12, offsetY: -0.10, offsetX: 0 },
  { id: "bindi-02", name: "RED BINDI 02", type: "bindi", typeLabel: "Bindi", karat: "22K Gold", weight: "1.5 g", image: "assets/jewellery/bindi/jewel_02_red_stone_ring.svg", scaleFactor: 0.12, offsetY: -0.10, offsetX: 0 },
  { id: "bindi-03", name: "RED BINDI 03", type: "bindi", typeLabel: "Bindi", karat: "18K Rose Gold", weight: "1.4 g", image: "assets/jewellery/bindi/jewel_03_pink_stone_ring.svg", scaleFactor: 0.12, offsetY: -0.10, offsetX: 0 },
  { id: "bindi-04", name: "RED BINDI 04", type: "bindi", typeLabel: "Bindi", karat: "18K Gold", weight: "1.2 g", image: "assets/jewellery/bindi/jewel_04_clear_gem.svg", scaleFactor: 0.12, offsetY: -0.10, offsetX: 0 },
  { id: "bindi-05", name: "RED BINDI 05", type: "bindi", typeLabel: "Bindi", karat: "24K Gold", weight: "2.1 g", image: "assets/jewellery/bindi/jewel_05_red_gold_round.svg", scaleFactor: 0.12, offsetY: -0.10, offsetX: 0 }
];

// Active selection state object as required in Section 19 & 25
const selectedJewelleryState = {
  necklace: null,
  earrings: null,
  noseRing: null,
  bindi: null,
  tikka: null
};

// Image element cache to avoid re-instantiating image objects frame by frame
const loadedImageCache = new Map();

/**
 * Preload all jewellery images in background
 */
function preloadJewelleryImages() {
  jewelleryCatalog.forEach(item => {
    const img = new Image();
    img.src = item.image;
    loadedImageCache.set(item.id, img);
  });
}

/**
 * Select a jewellery item by ID (replaces existing item in same category)
 * @param {string} id 
 * @returns {object|null} newly selected item or null
 */
function selectJewelleryItem(id) {
  const item = jewelleryCatalog.find(j => j.id === id);
  if (!item) return null;

  // Toggle deselect if clicking already selected item
  if (selectedJewelleryState[item.type]?.id === id) {
    selectedJewelleryState[item.type] = null;
    return { item: null, category: item.type, action: 'deselected' };
  }

  selectedJewelleryState[item.type] = item;
  return { item, category: item.type, action: 'selected' };
}

/**
 * Remove selected item from a category
 * @param {string} category 
 */
function removeJewelleryCategory(category) {
  if (selectedJewelleryState.hasOwnProperty(category)) {
    selectedJewelleryState[category] = null;
  }
}

/**
 * Reset all active jewellery selections
 */
function removeAllJewellery() {
  Object.keys(selectedJewelleryState).forEach(cat => {
    selectedJewelleryState[cat] = null;
  });
}

/**
 * Get Image HTML element from cache
 * @param {string} id 
 */
function getJewelleryImage(id) {
  return loadedImageCache.get(id) || null;
}

// Preload assets upon script load
preloadJewelleryImages();
