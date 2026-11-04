
#include <Wire.h>
#include <LiquidCrystal_I2C.h>

// LCD configuration
LiquidCrystal_I2C lcd(0x27, 16, 2);

// Button pins
const int PREV_BTN = 2;
const int NEXT_BTN = 3;
const int SAVE_BTN = 4;
const int SHOW_BTN = 5;
const int DELETE_BTN = 6;

// LED pins
const int LEDS[5] = {8, 9, 10, 11, 12};

// Jewellery categories
const char* names[5] = {
  "Necklace",
  "Earrings",
  "Nose Ring",
  "Bindi",
  "Tikka"
};

const char* ids[5] = {
  "necklace",
  "earrings",
  "nose-ring",
  "bindi",
  "tikka"
};

// Button pin array
const int buttonPins[5] = {
  PREV_BTN,
  NEXT_BTN,
  SAVE_BTN,
  SHOW_BTN,
  DELETE_BTN
};

// Saved jewellery
bool saved[5] = {false, false, false, false, false};

// Current category
int current = 0;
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


// ------------------------------------------------
// UPDATE LCD AND LEDS
// ------------------------------------------------

void updateDisplay() {

  lcd.clear();

  lcd.setCursor(0, 0);
  lcd.print("Jewellery:");

  lcd.setCursor(0, 1);
  lcd.print(names[current]);

  // Only selected category LED glows
  for (int i = 0; i < 5; i++) {
    digitalWrite(LEDS[i], LOW);
  }

  digitalWrite(LEDS[current], HIGH);

  // Send selected category to website
  Serial.print("ITEM:");
  Serial.println(ids[current]);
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
// PREVIOUS CATEGORY
// ------------------------------------------------

void previousCategory() {

  current = (current + 4) % 5;

  Serial.println("PREV");

  updateDisplay();
}


// ------------------------------------------------
// NEXT CATEGORY
// ------------------------------------------------

void nextCategory() {

  current = (current + 1) % 5;

  Serial.println("NEXT");

  updateDisplay();
}


// ------------------------------------------------
// SAVE CURRENT CATEGORY
// ------------------------------------------------

void saveCurrent() {

  saved[current] = true;

  lcd.clear();

  lcd.setCursor(0, 0);
  lcd.print("Saved:");

  lcd.setCursor(0, 1);
  lcd.print(names[current]);

  Serial.print("SAVE");
  Serial.println();

  Serial.print("SAVED:");
  Serial.println(ids[current]);
}


// ------------------------------------------------
// SHOW SAVED CATEGORIES ONE BY ONE
// ------------------------------------------------

void showSaved() {

  bool found = false;

  for (int checked = 0; checked < 5; checked++) {

    int i = (showIndex + checked) % 5;

    if (saved[i]) {

      found = true;

      showIndex = (i + 1) % 5;

      lcd.clear();

      lcd.setCursor(0, 0);
      lcd.print("Saved item:");

      lcd.setCursor(0, 1);
      lcd.print(names[i]);

      Serial.print("SHOW_SAVED:");
      Serial.println(ids[i]);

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
// DELETE CURRENT CATEGORY
// ------------------------------------------------

void deleteCurrent() {

  if (saved[current]) {

    saved[current] = false;

    lcd.clear();

    lcd.setCursor(0, 0);
    lcd.print("Deleted:");

    lcd.setCursor(0, 1);
    lcd.print(names[current]);

    Serial.print("DELETE:");
    Serial.println(ids[current]);

  } else {

    lcd.clear();

    lcd.setCursor(0, 0);
    lcd.print("Not saved:");

    lcd.setCursor(0, 1);
    lcd.print(names[current]);
  }
}


// ------------------------------------------------
// SETUP
// ------------------------------------------------

void setup() {

  Serial.begin(9600);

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

  // PREVIOUS BUTTON
  if (wasPressed(0)) {
    previousCategory();
  }

  // NEXT BUTTON
  if (wasPressed(1)) {
    nextCategory();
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
