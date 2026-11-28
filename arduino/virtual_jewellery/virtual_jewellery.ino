
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <EEPROM.h>
#include <string.h>

// LCD configuration
LiquidCrystal_I2C lcd(0x27, 16, 2);

// Button pins
const int PREV_BTN = 2;
const int NEXT_BTN = 3;
const int SAVE_BTN = 4;
const int SHOW_BTN = 5;
const int DELETE_BTN = 6;
int freedCategory = -1;   // category just unfrozen by Delete

// LED pins
const int LEDS[5] = {8, 9, 10, 11, 12};

// Jewellery catalogue; IDs match the browser's jewelleryCatalog.
const int ITEM_COUNT = 12;
const char* itemNames[ITEM_COUNT] = {
  "Kundan Royal Choker",
  "Emerald Diamond Choker",
  "Temple Gold Haar",
  "Royal Gold Jhumkas",
  "Sapphire Diamond Drop",
  "Ruby Floral Danglers",
  "Maharani Pearl Nath",
  "Diamond Stud Ring",
  "Crimson Royal Bindi",
  "Crystal Marquise Bindi",
  "Kundan Maang Tikka",
  "Emerald Royal Tikka"
};

const char* itemIds[ITEM_COUNT] = {
  "necklace-01",
  "necklace-02",
  "necklace-03",
  "earring-01",
  "earring-02",
  "earring-03",
  "nosering-01",
  "nosering-02",
  "bindi-01",
  "bindi-02",
  "tikka-01",
  "tikka-02"
};

const char* categoryNames[5] = {
  "Necklace",
  "Earrings",
  "Nose Ring",
  "Bindi",
  "Tikka"
};

const int itemCategories[ITEM_COUNT] = {
  0, 0, 0, 1, 1, 1, 2, 2, 3, 3, 4, 4
};

// Button pin array
const int buttonPins[5] = {
  PREV_BTN,
  NEXT_BTN,
  SAVE_BTN,
  SHOW_BTN,
  DELETE_BTN
};

// Saved jewellery items are persisted in EEPROM so serial reconnects do not clear them.
bool saved[ITEM_COUNT] = {false};

// Current jewellery item
int currentItem = 0;
int showIndex = 0;

// Button debounce variables
bool lastReading[5] = {
  HIGH, HIGH, HIGH, HIGH, HIGH
};

bool stableState[5] = {
  HIGH, HIGH, HIGH, HIGH, HIGH
};

unsigned long lastChange[5] = {
  0, 0, 0, 0, 0
};

const unsigned long debounceMs = 50;
const unsigned long savedMessageDurationMs = 5000;
const unsigned long savedMessageScrollIntervalMs = 350;

bool savedMessageActive = false;
unsigned long savedMessageStartedAt = 0;
unsigned long lastSavedMessageScrollAt = 0;
size_t savedMessageOffset = 0;

void loadSavedItems() {
  for (int i = 0; i < ITEM_COUNT; i++) {
    saved[i] = EEPROM.read(i) == 1;
  }
}


// ------------------------------------------------
// UPDATE LCD AND LEDS
// ------------------------------------------------

void updateDisplay() {
  savedMessageActive = false;

  lcd.clear();

  lcd.setCursor(0, 0);
  lcd.print(categoryNames[itemCategories[currentItem]]);

  lcd.setCursor(0, 1);
  lcd.print(itemNames[currentItem]);

  // Light the LED for the current item's category.
  for (int i = 0; i < 5; i++) {
    digitalWrite(LEDS[i], LOW);
  }

  digitalWrite(LEDS[itemCategories[currentItem]], HIGH);

  // Send the exact selected item to the website.
  Serial.print("ITEM:");
  Serial.println(itemIds[currentItem]);
}

void renderSavedMessage() {
  const char* itemName = itemNames[currentItem];
  const size_t itemNameLength = strlen(itemName);

  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print(categoryNames[itemCategories[currentItem]]);
  lcd.print(" saved");          // e.g. "Necklace saved"

  lcd.setCursor(0, 1);
  for (size_t column = 0; column < 16; column++) {
    const size_t idx = savedMessageOffset + column;
    lcd.print(idx < itemNameLength ? itemName[idx] : ' ');
  }
}

// Next/previous item inside one category (wraps within the category)
int findInCategory(int category, int direction) {
  int candidate = currentItem;
  for (int checked = 0; checked < ITEM_COUNT; checked++) {
    candidate = (candidate + direction + ITEM_COUNT) % ITEM_COUNT;
    if (itemCategories[candidate] == category) {
      return candidate;
    }
  }
  return currentItem;
}

void moveItem(int direction) {
  int target = -1;

  // Right after a delete, stay in the freed category first
  if (freedCategory >= 0 && !isCategorySaved(freedCategory)) {
    target = findInCategory(freedCategory, direction);
  }
  freedCategory = -1;

  if (target < 0) {
    target = findNextAvailableItem(direction);   // skips saved categories
  }

  if (target < 0) {
    showAllCategoriesSaved();
    return;
  }

  currentItem = target;
  updateDisplay();
}

void previousItem() { moveItem(-1); }
void nextItem()     { moveItem(1);  }

void saveCurrent() {
  saved[currentItem] = true;
  EEPROM.update(currentItem, 1);
  freedCategory = -1;

  savedMessageActive = true;
  savedMessageStartedAt = millis();
  lastSavedMessageScrollAt = savedMessageStartedAt;
  savedMessageOffset = 0;
  renderSavedMessage();

  Serial.print("SAVED:");
  Serial.println(itemIds[currentItem]);
}

void deleteCurrent() {
  savedMessageActive = false;

  lcd.clear();
  lcd.setCursor(0, 0);

  if (saved[currentItem]) {
    saved[currentItem] = false;
    EEPROM.update(currentItem, 0);
    freedCategory = itemCategories[currentItem];   // unfreeze this category

    lcd.print("Deleted:");
    Serial.print("DELETE:");
    Serial.println(itemIds[currentItem]);
  } else {
    lcd.print("Not saved:");
  }

  lcd.setCursor(0, 1);
  lcd.print(itemNames[currentItem]);
}

void updateSavedMessage() {
  if (!savedMessageActive) {
    return;
  }

  const unsigned long now = millis();
  if (now - savedMessageStartedAt >= savedMessageDurationMs) {
    savedMessageActive = false;
    updateDisplay();
    return;
  }

  const size_t itemNameLength = strlen(itemNames[currentItem]);
  const size_t maxOffset = itemNameLength > 16 ? itemNameLength - 16 : 0;
  if (maxOffset == 0 || now - lastSavedMessageScrollAt < savedMessageScrollIntervalMs) {
    return;
  }

  if (savedMessageOffset < maxOffset) {
    savedMessageOffset++;
    lastSavedMessageScrollAt = now;
    lcd.setCursor(0, 1);
    for (size_t column = 0; column < 16; column++) {
      const size_t characterIndex = savedMessageOffset + column;
      lcd.print(characterIndex < itemNameLength ? itemNames[currentItem][characterIndex] : ' ');
    }
  }
}


// ------------------------------------------------
// CHECK BUTTON PRESS WITH DEBOUNCING
// ------------------------------------------------

bool wasPressed(int index) {

  bool reading = digitalRead(buttonPins[index]);

  if (reading != lastReading[index]) {

    lastChange[index] = millis();

    lastReading[index] = reading;
  }

  if (millis() - lastChange[index] >= debounceMs) {

    if (reading != stableState[index]) {

      stableState[index] = reading;

      // INPUT_PULLUP means LOW = pressed
      if (stableState[index] == LOW) {
        return true;
      }
    }
  }

  return false;
}


// ------------------------------------------------
// PREVIOUS JEWELLERY ITEM
// ------------------------------------------------

bool isCategorySaved(int category) {
  for (int i = 0; i < ITEM_COUNT; i++) {
    if (saved[i] && itemCategories[i] == category) {
      return true;
    }
  }

  return false;
}

int findNextAvailableItem(int direction) {
  int candidate = currentItem;

  for (int checked = 0; checked < ITEM_COUNT; checked++) {
    candidate = (candidate + direction + ITEM_COUNT) % ITEM_COUNT;
    if (!isCategorySaved(itemCategories[candidate])) {
      return candidate;
    }
  }

  return -1;
}

void showAllCategoriesSaved() {
  savedMessageActive = false;
  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("All categories");
  lcd.setCursor(0, 1);
  lcd.print("already saved");
}

// void previousItem() {
//   const int nextItemIndex = findNextAvailableItem(-1);
//   if (nextItemIndex < 0) {
//     showAllCategoriesSaved();
//     return;
//   }

//   currentItem = nextItemIndex;
//   updateDisplay();
// }


// ------------------------------------------------
// NEXT JEWELLERY ITEM
// ------------------------------------------------

// void nextItem() {
//   const int nextItemIndex = findNextAvailableItem(1);
//   if (nextItemIndex < 0) {
//     showAllCategoriesSaved();
//     return;
//   }

//   currentItem = nextItemIndex;
//   updateDisplay();
// }


// ------------------------------------------------
// SAVE CURRENT JEWELLERY ITEM
// ------------------------------------------------

// void saveCurrent() {

//   saved[currentItem] = true;
//   EEPROM.update(currentItem, 1);

//   savedMessageActive = true;
//   savedMessageStartedAt = millis();
//   lastSavedMessageScrollAt = savedMessageStartedAt;
//   savedMessageOffset = 0;
//   renderSavedMessage();

//   Serial.print("SAVED:");
//   Serial.println(itemIds[currentItem]);
// }


// ------------------------------------------------
// SHOW SAVED JEWELLERY ITEMS ONE BY ONE
// ------------------------------------------------

void showSaved() {

  bool found = false;

  for (int checked = 0; checked < ITEM_COUNT; checked++) {

    int i = (showIndex + checked) % ITEM_COUNT;

    if (saved[i]) {

      found = true;

      showIndex = (i + 1) % ITEM_COUNT;
      currentItem = i;
      updateDisplay();

      lcd.clear();

      lcd.setCursor(0, 0);
      lcd.print("Saved item:");

      lcd.setCursor(0, 1);
      lcd.print(itemNames[i]);

      Serial.print("SHOW_SAVED:");
      Serial.println(itemIds[i]);

      return;
    }
  }

  if (!found) {

    lcd.clear();

    lcd.setCursor(0, 0);
    lcd.print("No saved items");

    Serial.println("NO_SAVED_ITEMS");
  }
}


// ------------------------------------------------
// DELETE CURRENT JEWELLERY ITEM
// ------------------------------------------------

// void deleteCurrent() {
//   savedMessageActive = false;

//   if (saved[currentItem]) {

//     saved[currentItem] = false;
//     EEPROM.update(currentItem, 0);

//     lcd.clear();

//     lcd.setCursor(0, 0);
//     lcd.print("Deleted:");

//     lcd.setCursor(0, 1);
//     lcd.print(itemNames[currentItem]);

//     Serial.print("DELETE:");
//     Serial.println(itemIds[currentItem]);

//   } else {

//     lcd.clear();

//     lcd.setCursor(0, 0);
//     lcd.print("Not saved:");

//     lcd.setCursor(0, 1);
//     lcd.print(itemNames[currentItem]);
//   }
// }


// ------------------------------------------------
// SETUP
// ------------------------------------------------

void setup() {

  Serial.begin(9600);
  loadSavedItems();

  // Initialize LCD
  lcd.init();
  lcd.backlight();

  // Configure buttons
  for (int i = 0; i < 5; i++) {

    pinMode(buttonPins[i], INPUT_PULLUP);

    lastReading[i] = digitalRead(buttonPins[i]);
    stableState[i] = lastReading[i];

    // Configure LEDs
    pinMode(LEDS[i], OUTPUT);

    digitalWrite(LEDS[i], LOW);
  }

  lcd.clear();

  lcd.setCursor(0, 0);
  lcd.print("Jewellery System");

  lcd.setCursor(0, 1);
  lcd.print("System Ready");

  delay(1500);

  updateDisplay();
}


// ------------------------------------------------
// MAIN LOOP
// ------------------------------------------------

void loop() {
  updateSavedMessage();

  // PREVIOUS BUTTON
  if (wasPressed(0)) {
    previousItem();
  }

  // NEXT BUTTON
  if (wasPressed(1)) {
    nextItem();
  }

  // SAVE BUTTON
  if (wasPressed(2)) {
    saveCurrent();
  }

  // SHOW SAVED BUTTON
  if (wasPressed(3)) {
    showSaved();
  }

  // DELETE BUTTON
  if (wasPressed(4)) {
    deleteCurrent();
  }
}
