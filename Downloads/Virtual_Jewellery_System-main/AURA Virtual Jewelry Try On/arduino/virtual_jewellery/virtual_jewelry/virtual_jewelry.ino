#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <EEPROM.h>
#include <stdio.h>
#include <string.h>
#include <avr/pgmspace.h>

// LCD configuration
LiquidCrystal_I2C lcd(0x27, 16, 2);

// Button pins
const int PREV_BUTTON = 2;
const int NEXT_BUTTON = 3;
const int SAVE_BUTTON = 4;
const int SHOW_BUTTON = 5;
const int DELETE_BUTTON = 6;

// LED pins
const int ledPins[] = {8, 9, 10, 11, 12};

// Jewellery names
const char* jewellery[] = {
  "NECKLACE",
  "EARRINGS",
  "NOSE RING",
  "BINDI",
  "TIKKA"
};

const int TOTAL_CATALOG_ITEMS = 34;

const char catalogItemNames[TOTAL_CATALOG_ITEMS][24] PROGMEM = {
  "NECKLACE 001", "NECKLACE 002", "NECKLACE 003",
  "NECKLACE 004", "NECKLACE 005", "NECKLACE 006",
  "NECKLACE 007", "NECKLACE 008", "NECKLACE 009",
  "EARRING 0001", "EARRING 0002", "EARRING 0003",
  "EARRING 0004", "EARRING 0005", "EARRING 0006",
  "EARRING 0007", "EARRING 0008", "EARRING 0009",
  "EARRING 0010",
  "NOSE RING 01", "NOSE RING 02", "NOSE RING 03",
  "NOSE RING 04", "NOSE RING 05", "NOSE RING 06",
  "NOSE RING 07", "NOSE RING 08", "NOSE RING 09",
  "NOSE RING 10",
  "RED BINDI 01", "RED BINDI 02", "RED BINDI 03",
  "RED BINDI 04", "RED BINDI 05"
};

const char catalogItemIDs[TOTAL_CATALOG_ITEMS][12] PROGMEM = {
  "necklace-01",
  "necklace-02",
  "necklace-03",
  "necklace-04",
  "necklace-05",
  "necklace-06",
  "necklace-07",
  "necklace-08",
  "necklace-09",
  "earring-01",
  "earring-02",
  "earring-03",
  "earring-04",
  "earring-05",
  "earring-06",
  "earring-07",
  "earring-08",
  "earring-09",
  "earring-10",
  "nosering-01",
  "nosering-02",
  "nosering-03",
  "nosering-04",
  "nosering-05",
  "nosering-06",
  "nosering-07",
  "nosering-08",
  "nosering-09",
  "nosering-10",
  "bindi-01",
  "bindi-02",
  "bindi-03",
  "bindi-04",
  "bindi-05"
};

const char* jewelleryIDs[] = {
  "necklace",
  "earrings",
  "nose-ring",
  "bindi",
  "tikka"
};

const int TOTAL_ITEMS = 5;
const int MAX_SAVED = 20;
const int EEPROM_SIGNATURE_ADDRESS = 0;
const int EEPROM_COUNT_ADDRESS = 2;
const int EEPROM_ITEMS_ADDRESS = 3;
const byte EEPROM_SIGNATURE_1 = 0x56;
const byte EEPROM_SIGNATURE_2 = 0x4C;

// Current selection and saved items
int currentItem = 0;
int currentCatalogItem = 0;
byte savedItems[MAX_SAVED];
int savedCount = 0;
int savedPosition = 0;
bool savedViewActive = false;
bool hasShownSavedItem = false;

// Button debounce
const unsigned long DEBOUNCE_DELAY = 40;
const size_t DISPLAY_TEXT_SIZE = 28;

struct Button {
  int pin;
  const char* name;   // used only for the RAW diagnostic prints below
  int stableState;
  int lastReading;
  unsigned long lastChange;
};

Button prevBtn   = {PREV_BUTTON,   "PREV",   HIGH, HIGH, 0};
Button nextBtn   = {NEXT_BUTTON,   "NEXT",   HIGH, HIGH, 0};
Button saveBtn   = {SAVE_BUTTON,   "SAVE",   HIGH, HIGH, 0};
Button showBtn   = {SHOW_BUTTON,   "SHOW",   HIGH, HIGH, 0};
Button deleteBtn = {DELETE_BUTTON, "DELETE", HIGH, HIGH, 0};

// --- Non-blocking "flash a message, then return to normal display" ---------
// The original version used delay(700)/delay(800)/delay(900) after Save /
// Show / Delete. While delay() is running, the Arduino is NOT reading any
// pins, so a button pressed during that ~0.7-0.9s window is silently
// dropped. If you tend to press Next right after Save/Show/Delete, that
// press can vanish. This version never blocks: it shows the message, notes
// WHEN it should go away, and the normal display comes back on its own in
// loop() while every button keeps being read every single cycle.
bool showingMessage = false;
unsigned long messageUntil = 0;
const unsigned long MESSAGE_DURATION = 1800;
const unsigned long SCROLL_INTERVAL = 350;
char currentDisplayName[DISPLAY_TEXT_SIZE] = "ROYAL NCK-01";
char secondLineText[DISPLAY_TEXT_SIZE] = "";
size_t secondLineScrollOffset = 0;
unsigned long lastSecondLineScroll = 0;
char serialInputBuffer[48];
size_t serialInputLength = 0;
const unsigned long DELETE_DOUBLE_PRESS_WINDOW = 1000;
bool deletePressPending = false;
unsigned long deleteFirstPressAt = 0;

void writeLcdLine(byte row, const char* text) {
  const size_t textLength = strlen(text);
  lcd.setCursor(0, row);
  for (byte column = 0; column < 16; column++) {
    lcd.print(column < textLength ? text[column] : ' ');
  }
}

void updateSecondLine(bool force = false) {
  const size_t textLength = strlen(secondLineText);
  const unsigned long now = millis();

  if (textLength <= 16) {
    if (force) {
      writeLcdLine(1, secondLineText);
    }
    return;
  }

  if (!force && now - lastSecondLineScroll < SCROLL_INTERVAL) {
    return;
  }

  if (!force) {
    secondLineScrollOffset =
      (secondLineScrollOffset + 1) % (textLength + 3);
  }
  lastSecondLineScroll = now;

  lcd.setCursor(0, 1);
  for (byte column = 0; column < 16; column++) {
    const size_t position = secondLineScrollOffset + column;
    const char character = position < textLength
      ? secondLineText[position]
      : ' ';
    lcd.print(character);
  }
}

void setSecondLine(const char* text) {
  strncpy(secondLineText, text, sizeof(secondLineText) - 1);
  secondLineText[sizeof(secondLineText) - 1] = '\0';
  secondLineScrollOffset = 0;
  lastSecondLineScroll = millis();
  updateSecondLine(true);
}

void displayCategoryAndItem(int categoryIndex, const char* name) {
  if (categoryIndex < 0 || categoryIndex >= TOTAL_ITEMS) {
    categoryIndex = 0;
  }
  writeLcdLine(0, jewellery[categoryIndex]);
  setSecondLine(name);
}

void showItemMessage(
  const char* itemName,
  unsigned long duration = MESSAGE_DURATION
) {
  displayCategoryAndItem(currentItem, itemName);
  showingMessage = true;
  messageUntil = millis() + duration;
}

void showMessage(
  const char* line1,
  const char* line2 = "",
  unsigned long duration = MESSAGE_DURATION
) {
  writeLcdLine(0, line1);
  setSecondLine(line2);
  showingMessage = true;
  messageUntil = millis() + duration;
}

void showItemActionMessage(
  const char* action,
  const char* itemName,
  unsigned long duration = MESSAGE_DURATION
) {
  const int categoryIndex =
    currentItem >= 0 && currentItem < TOTAL_ITEMS ? currentItem : 0;
  char statusLine[17];

  if (categoryIndex == 2 && strcmp(action, "DELETED") == 0) {
    strcpy(statusLine, "NOSERING DELETED");
  } else {
    snprintf(statusLine, sizeof(statusLine), "%s %s", jewellery[categoryIndex], action);
  }

  showMessage(statusLine, itemName, duration);
}

void setDefaultDisplayName() {
  for (int i = 0; i < TOTAL_CATALOG_ITEMS; i++) {
    if (categoryForCatalogItem(i) == currentItem) {
      currentCatalogItem = i;
      strncpy_P(currentDisplayName, catalogItemNames[i], sizeof(currentDisplayName) - 1);
      break;
    }
  }
  currentDisplayName[sizeof(currentDisplayName) - 1] = '\0';
}

int categoryIndexFromName(const char* name) {
  if (strcmp(name, "NECKLACE") == 0) return 0;
  if (strcmp(name, "EARRINGS") == 0) return 1;
  if (strcmp(name, "NOSERING") == 0 || strcmp(name, "NOSE RING") == 0) return 2;
  if (strcmp(name, "BINDI") == 0) return 3;
  if (strcmp(name, "TIKKA") == 0) return 4;
  return -1;
}

byte categoryForCatalogItem(int index) {
  if (index < 0) return 0;
  if (index >= TOTAL_CATALOG_ITEMS) return 3;
  if (index < 9) return 0;
  if (index < 19) return 1;
  if (index < 29) return 2;
  return 3;
}

void sendCurrentCatalogItem();
void sendSavedItemsList();
void displayCurrentItem(bool notifyWebsite);

void handleSerialCommand(char* command) {
  if (strcmp(command, "READY") == 0) {
    Serial.println("FIRMWARE:ALL_ITEMS_V40");
    sendCurrentCatalogItem();
    sendSavedItemsList();
    return;
  }

  if (strncmp(command, "SELECT:", 7) == 0) {
    char* category = command + 7;
    char* separator = strchr(category, ':');
    if (!separator) return;

    *separator = '\0';
    const int selectedCategory = categoryIndexFromName(category);
    const char* selectedName = separator + 1;
    if (selectedCategory < 0 || selectedName[0] == '\0') return;

    currentItem = selectedCategory;
    for (int i = 0; i < TOTAL_CATALOG_ITEMS; i++) {
      if (categoryForCatalogItem(i) == selectedCategory &&
          strcmp_P(selectedName, catalogItemNames[i]) == 0) {
        currentCatalogItem = i;
        break;
      }
    }
    strncpy(currentDisplayName, selectedName, sizeof(currentDisplayName) - 1);
    currentDisplayName[sizeof(currentDisplayName) - 1] = '\0';
    const bool wasSavedViewActive = savedViewActive;
    const bool hadShownSavedItem = hasShownSavedItem;
    displayCurrentItem(false);
    if (wasSavedViewActive) {
      savedViewActive = true;
      hasShownSavedItem = hadShownSavedItem;
    }
    return;
  }

  if (strcmp(command, "SAVED") == 0) {
    showItemActionMessage("SAVED", currentDisplayName);
  } else if (strcmp(command, "RESET") == 0) {
    showMessage("ITEMS CLEARED");
  }
}

void readSerialCommands() {
  while (Serial.available() > 0) {
    const char character = Serial.read();
    if (character == '\r') continue;

    if (character == '\n') {
      serialInputBuffer[serialInputLength] = '\0';
      if (serialInputLength > 0) {
        handleSerialCommand(serialInputBuffer);
      }
      serialInputLength = 0;
    } else if (serialInputLength < sizeof(serialInputBuffer) - 1) {
      serialInputBuffer[serialInputLength++] = character;
    } else {
      serialInputLength = 0;
    }
  }
}

void persistSavedItems() {
  EEPROM.update(EEPROM_SIGNATURE_ADDRESS, EEPROM_SIGNATURE_1);
  EEPROM.update(EEPROM_SIGNATURE_ADDRESS + 1, EEPROM_SIGNATURE_2);
  EEPROM.update(EEPROM_COUNT_ADDRESS, savedCount);

  for (int i = 0; i < MAX_SAVED; i++) {
    const byte item = i < savedCount ? savedItems[i] : 0xFF;
    EEPROM.update(EEPROM_ITEMS_ADDRESS + i, item);
  }
}

bool loadSavedItems() {
  for (int i = 0; i < MAX_SAVED; i++) {
    savedItems[i] = -1;
  }

  const bool validSignature =
    EEPROM.read(EEPROM_SIGNATURE_ADDRESS) == EEPROM_SIGNATURE_1 &&
    EEPROM.read(EEPROM_SIGNATURE_ADDRESS + 1) == EEPROM_SIGNATURE_2;

  if (!validSignature) {
    savedCount = 0;
    persistSavedItems();
    return true;
  }

  const byte storedCount = EEPROM.read(EEPROM_COUNT_ADDRESS);
  if (storedCount > MAX_SAVED) {
    savedCount = 0;
    persistSavedItems();
    return true;
  }

  savedCount = 0;
  bool repairedData = false;
  for (int i = 0; i < storedCount; i++) {
    const byte item = EEPROM.read(EEPROM_ITEMS_ADDRESS + i);
    if (item >= TOTAL_CATALOG_ITEMS) {
      repairedData = true;
      continue;
    }

    bool duplicate = false;
    for (int j = 0; j < savedCount; j++) {
      if (savedItems[j] == item) {
        duplicate = true;
        repairedData = true;
        break;
      }
    }

    if (!duplicate) {
      savedItems[savedCount++] = item;
    }
  }

  if (repairedData || savedCount != storedCount) {
    persistSavedItems();
  }

  return false;
}

// Detect a new, debounced button press. Also prints a RAW line the instant
// any electrical change is seen on the pin -- BEFORE debouncing -- so you
// can tell from Serial Monitor alone whether the Arduino is seeing the
// press at all. If you press a button and no RAW line appears, the problem
// is 100% wiring (that pin is not actually reaching the Arduino) -- it is
// not something this sketch can fix in software.
bool pressed(Button &btn) {
  int reading = digitalRead(btn.pin);
  unsigned long now = millis();

  if (reading != btn.lastReading) {
    Serial.print("RAW ");
    Serial.print(btn.name);
    Serial.print(" (pin ");
    Serial.print(btn.pin);
    Serial.print(") -> ");
    Serial.println(reading == LOW ? "LOW (pressed)" : "HIGH (released)");

    btn.lastReading = reading;
    btn.lastChange = now;
  }

  if (now - btn.lastChange >= DEBOUNCE_DELAY) {
    if (reading != btn.stableState) {
      btn.stableState = reading;

      // INPUT_PULLUP: LOW means pressed
      if (btn.stableState == LOW) {
        return true;
      }
    }
  }

  return false;
}

// Send selected jewellery category to website
void sendSelectedItem() {
  Serial.print("ITEM:");
  Serial.println(jewelleryIDs[currentItem]);
}

void sendCatalogItemMessage(const char* prefix, int catalogIndex) {
  if (catalogIndex < 0 || catalogIndex >= TOTAL_CATALOG_ITEMS) {
    return;
  }

  char itemId[12];
  strncpy_P(itemId, catalogItemIDs[catalogIndex], sizeof(itemId) - 1);
  itemId[sizeof(itemId) - 1] = '\0';
  Serial.print(prefix);
  Serial.println(itemId);
}

void sendCurrentCatalogItem() {
  sendCatalogItemMessage("ITEM:", currentCatalogItem);
}

void sendSavedItemsList() {
  Serial.print("SAVED_LIST:");
  char itemId[12];

  for (int i = 0; i < savedCount; i++) {
    if (i > 0) {
      Serial.print(',');
    }

    strncpy_P(itemId, catalogItemIDs[savedItems[i]], sizeof(itemId) - 1);
    itemId[sizeof(itemId) - 1] = '\0';
    Serial.print(itemId);
  }

  Serial.println();
}

// Update LEDs according to selection
void updateLEDs() {
  for (int i = 0; i < TOTAL_ITEMS; i++) {
    digitalWrite(ledPins[i], i == currentItem ? HIGH : LOW);
  }
}

// Display selected jewellery
void displayCurrentItem(bool notifyWebsite) {
  savedViewActive = false;
  hasShownSavedItem = false;
  showingMessage = false;
  displayCategoryAndItem(currentItem, currentDisplayName);

  updateLEDs();
  if (notifyWebsite) {
    sendSelectedItem();
  }
}

void displayNoSavedItems() {
  showingMessage = false;
  writeLcdLine(0, "NO ITEMS SAVED");
  setSecondLine("PRESS SAVE");
}

void displaySavedItem() {
  if (savedCount == 0) {
    displayNoSavedItems();
    return;
  }

  if (savedPosition >= savedCount) {
    savedPosition = 0;
  }

  currentCatalogItem = savedItems[savedPosition];
  if (currentCatalogItem >= TOTAL_CATALOG_ITEMS) {
    savedCount = 0;
    savedPosition = 0;
    hasShownSavedItem = false;
    persistSavedItems();
    displayNoSavedItems();
    return;
  }

  currentItem = categoryForCatalogItem(currentCatalogItem);
  strncpy_P(currentDisplayName, catalogItemNames[currentCatalogItem], sizeof(currentDisplayName) - 1);
  currentDisplayName[sizeof(currentDisplayName) - 1] = '\0';
  hasShownSavedItem = true;
  showItemActionMessage("SAVED", currentDisplayName);
  showingMessage = false;
  updateLEDs();
}

// Previous jewellery
void previousItem() {
  currentCatalogItem =
    (currentCatalogItem + TOTAL_CATALOG_ITEMS - 1) % TOTAL_CATALOG_ITEMS;
  currentItem = categoryForCatalogItem(currentCatalogItem);
  strncpy_P(currentDisplayName, catalogItemNames[currentCatalogItem], sizeof(currentDisplayName) - 1);
  currentDisplayName[sizeof(currentDisplayName) - 1] = '\0';
  displayCurrentItem(false);
  sendCurrentCatalogItem();
}

// Next jewellery
void nextItem() {
  currentCatalogItem = (currentCatalogItem + 1) % TOTAL_CATALOG_ITEMS;
  currentItem = categoryForCatalogItem(currentCatalogItem);
  strncpy_P(currentDisplayName, catalogItemNames[currentCatalogItem], sizeof(currentDisplayName) - 1);
  currentDisplayName[sizeof(currentDisplayName) - 1] = '\0';
  displayCurrentItem(false);
  sendCurrentCatalogItem();
}

// Save selected jewellery
void saveCurrentItem() {
  savedViewActive = false;
  hasShownSavedItem = false;

  // Prevent duplicate saves
  for (int i = 0; i < savedCount; i++) {
    if (savedItems[i] == currentCatalogItem) {
      showItemActionMessage("SAVED", currentDisplayName);
      sendCatalogItemMessage("ALREADY_SAVED:", currentCatalogItem);
      return;
    }
  }

  if (savedCount >= MAX_SAVED) {
    showMessage("MEMORY FULL", currentDisplayName);
    Serial.println("MEMORY_FULL");
    return;
  }

  savedItems[savedCount] = currentCatalogItem;
  savedCount++;
  persistSavedItems();

  showItemActionMessage("SAVED", currentDisplayName);
  sendCatalogItemMessage("SAVED:", currentCatalogItem);
}

// Show one saved item per press, cycling through the saved list.
void showSavedItems() {
  savedViewActive = true;

  if (savedCount == 0) {
    hasShownSavedItem = false;
    displayNoSavedItems();
    Serial.println("NO_SAVED_ITEMS");
    return;
  }

  if (!hasShownSavedItem) {
    savedPosition = 0;
  } else {
    savedPosition = (savedPosition + 1) % savedCount;
  }

  displaySavedItem();

  sendCatalogItemMessage("SHOW_SAVED:", currentCatalogItem);
}

// Delete currently selected jewellery from saved items
void deleteCurrentItem() {
  int foundIndex = -1;

  if (savedViewActive && hasShownSavedItem && savedCount > 0) {
    foundIndex = savedPosition;
  } else {
    // Find the selected item in the saved list
    for (int i = 0; i < savedCount; i++) {
      if (savedItems[i] == currentCatalogItem) {
        foundIndex = i;
        break;
      }
    }
  }

  if (foundIndex == -1) {
    showItemMessage(currentDisplayName);
    sendCatalogItemMessage("DELETE:", currentCatalogItem);
    return;
  }

  int deletedItem = savedItems[foundIndex];
  char deletedName[DISPLAY_TEXT_SIZE];
  strncpy(deletedName, currentDisplayName, sizeof(deletedName) - 1);
  deletedName[sizeof(deletedName) - 1] = '\0';

  // Shift remaining items left
  for (int i = foundIndex; i < savedCount - 1; i++) {
    savedItems[i] = savedItems[i + 1];
  }

  savedCount--;
  persistSavedItems();

  if (savedViewActive) {
    if (savedCount == 0) {
      savedPosition = 0;
      hasShownSavedItem = false;
    } else if (savedPosition >= savedCount) {
      savedPosition = 0;
    }
  } else {
    if (foundIndex < savedPosition) {
      savedPosition--;
    }
    if (savedCount == 0 || savedPosition >= savedCount) {
      savedPosition = 0;
    }
  }

  showItemActionMessage("DELETED", deletedName);
  sendCatalogItemMessage("DELETE:", deletedItem);
}

// Clear the complete saved-items list after a double press of DELETE.
void deleteAllSavedItems() {
  int deletedCount = savedCount;

  for (int i = 0; i < MAX_SAVED; i++) {
    savedItems[i] = -1;
  }

  savedCount = 0;
  savedPosition = 0;
  hasShownSavedItem = false;
  persistSavedItems();

  showMessage("ALL SAVED ITEMS", "DELETED");
  Serial.print("DELETE_ALL:");
  Serial.println(deletedCount);
}

// Setup
void setup() {
  Serial.begin(9600);
  const bool savedListInitialized = loadSavedItems();
  Serial.println("FIRMWARE:ALL_ITEMS_V40");
  if (savedListInitialized) {
    Serial.println("EEPROM_SAVED_LIST_INITIALIZED");
  }

  pinMode(PREV_BUTTON, INPUT_PULLUP);
  pinMode(NEXT_BUTTON, INPUT_PULLUP);
  pinMode(SAVE_BUTTON, INPUT_PULLUP);
  pinMode(SHOW_BUTTON, INPUT_PULLUP);
  pinMode(DELETE_BUTTON, INPUT_PULLUP);

  for (int i = 0; i < TOTAL_ITEMS; i++) {
    pinMode(ledPins[i], OUTPUT);
    digitalWrite(ledPins[i], LOW);
  }

  lcd.init();
  lcd.backlight();
  lcd.clear();

  lcd.setCursor(0, 0);
  lcd.print("AURA VIRTUAL");

  lcd.setCursor(0, 1);
  lcd.print("JEWELRY TRY ON");

  // --- Boot-time wiring sanity check -----------------------------------
  // Every button should read HIGH here (not pressed). If any line below
  // prints LOW, that button is wired wrong at rest (e.g. shorted to GND,
  // or not actually using the internal pull-up) -- fix that before
  // worrying about anything else.
  Serial.println("==========================================");
  Serial.println(" Boot check -- all lines below should say HIGH ");
  Serial.print("PREV (pin 2): ");   Serial.println(digitalRead(PREV_BUTTON)   == HIGH ? "HIGH (ok)" : "LOW (check wiring!)");
  Serial.print("NEXT (pin 3): ");   Serial.println(digitalRead(NEXT_BUTTON)   == HIGH ? "HIGH (ok)" : "LOW (check wiring!)");
  Serial.print("SAVE (pin 4): ");   Serial.println(digitalRead(SAVE_BUTTON)   == HIGH ? "HIGH (ok)" : "LOW (check wiring!)");
  Serial.print("SHOW (pin 5): ");   Serial.println(digitalRead(SHOW_BUTTON)   == HIGH ? "HIGH (ok)" : "LOW (check wiring!)");
  Serial.print("DELETE (pin 6): "); Serial.println(digitalRead(DELETE_BUTTON) == HIGH ? "HIGH (ok)" : "LOW (check wiring!)");
  Serial.println("==========================================");

  delay(1200); // fine here -- nothing to miss before the first real press
  setDefaultDisplayName();
  displayCurrentItem(true);
}

// Main loop -- every button is read every single cycle, with nothing
// blocking in between, so no press is ever missed.
void loop() {
  readSerialCommands();

  if (pressed(prevBtn)) {
    previousItem();
  }

  if (pressed(nextBtn)) {
    nextItem();
  }

  if (pressed(saveBtn)) {
    saveCurrentItem();
  }

  if (pressed(showBtn)) {
    showSavedItems();
  }

  if (pressed(deleteBtn)) {
    unsigned long now = millis();

    if (deletePressPending &&
        now - deleteFirstPressAt <= DELETE_DOUBLE_PRESS_WINDOW) {
      deletePressPending = false;
      deleteAllSavedItems();
    } else {
      deletePressPending = true;
      deleteFirstPressAt = now;
      deleteCurrentItem();
    }
  }

  if (deletePressPending &&
      millis() - deleteFirstPressAt > DELETE_DOUBLE_PRESS_WINDOW) {
    deletePressPending = false;
  }

  // Bring back the normal display once a flashed message's time is up.
  if (showingMessage && millis() >= messageUntil) {
    if (savedViewActive) {
      if (savedCount == 0) {
        displayNoSavedItems();
      } else {
        displaySavedItem();
      }
    } else {
      displayCurrentItem(false);
    }
  }

  updateSecondLine();
}
