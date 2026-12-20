#include <Arduino.h>
#include <cmath>
#include <cstring>
#include <DHT.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClient.h>
#include <WiFiClientSecure.h>
#include "config.h"

struct DebouncedButton {
    uint8_t pin;
    bool lastSteadyState;
    bool lastFlickerState;
    uint32_t lastDebounceMs;
};

static DHT dht(PIN_DHT, DHT_TYPE);
static DebouncedButton bagButton    = {PIN_BTN_BAG, HIGH, HIGH, 0};
static DebouncedButton reviewButton = {PIN_BTN_REVIEW, HIGH, HIGH, 0};

static bool continuousMode = true;
static float activeRefOhms = R_REF_OHMS;
static uint32_t bagCount = 0;
static uint32_t lastDhtReadMs = 0;
static float lastValidTemp = NAN;
static float lastValidHum  = NAN;
static ProbeReading latestReading{};

static void setDriveHighZ() {
    digitalWrite(DRIVE_PIN, LOW);  // Brief discharge before releasing pin
    delayMicroseconds(50);
    pinMode(DRIVE_PIN, INPUT);     // High-Z prevents probe corrosion when idle
}

static float computeMoisturePercent(float rProbe, bool isOpen) {
    if (isOpen || rProbe >= DAMP_OHMS) {
        return 0.0f;
    }
    if (rProbe <= SUBMERGED_OHMS) {
        return 100.0f;
    }

    // Logarithmic mapping calibrated for 47 kOhm divider: 400 kOhm => 0%, 2 kOhm => 100%
    const float logMax = log10f(DAMP_OHMS);
    const float logMin = log10f(SUBMERGED_OHMS);
    const float pct = 100.0f * (logMax - log10f(rProbe)) / (logMax - logMin);

    if (pct < 0.0f) return 0.0f;
    if (pct > 100.0f) return 100.0f;
    return pct;
}

static const char* classifyReading(float rProbe, bool isOpen) {
    if (isOpen || rProbe >= DAMP_OHMS) {
        return "DRY / AIR";
    }
    if (rProbe < WET_OHMS) {
        return "WET / WATER";
    }
    return "DAMP / TOUCH";
}

static void refreshDhtIfDue(bool force = false) {
    const uint32_t now = millis();
    if (!force && lastDhtReadMs != 0 && (now - lastDhtReadMs) < DHT_INTERVAL_MS) {
        return;
    }
    lastDhtReadMs = now;

    const float h = dht.readHumidity();
    const float t = dht.readTemperature();
    if (!isnan(h) && !isnan(t)) {
        lastValidHum  = h;
        lastValidTemp = t;
    }
}

static ProbeReading readSensors(bool forceDht = false) {
    uint32_t rawSum = 0;
    float mvSum = 0.0f;

    // 1. Energize 47 kOhm voltage divider for this measurement burst only
    pinMode(DRIVE_PIN, OUTPUT);
    digitalWrite(DRIVE_PIN, HIGH);
    delay(SETTLE_MS);

    // 2. Capture 16 ADC1 samples spaced 100 us apart
    for (uint8_t i = 0; i < SAMPLE_COUNT; ++i) {
        rawSum += static_cast<uint32_t>(analogRead(SENSE_PIN));
        const int32_t mvSample = analogReadMilliVolts(SENSE_PIN);
        mvSum += static_cast<float>(mvSample > 0 ? mvSample : 0);
        if (i + 1 < SAMPLE_COUNT) {
            delayMicroseconds(SAMPLE_SPACING_US);
        }
    }

    // 3. Discharge briefly and return DRIVE_PIN to High-Z INPUT
    setDriveHighZ();

    ProbeReading reading{};
    reading.raw    = static_cast<uint16_t>(rawSum / SAMPLE_COUNT);
    reading.mv     = mvSum / static_cast<float>(SAMPLE_COUNT);
    reading.isOpen = (reading.mv >= OPEN_MV);

    // 4. Low-side divider: rProbe = activeRefOhms * mv / (DRIVE_MV - mv)
    if (reading.isOpen || reading.mv >= DRIVE_MV) {
        reading.rProbe = 0.0f;
    } else {
        reading.rProbe = activeRefOhms * reading.mv / (DRIVE_MV - reading.mv);
    }

    reading.moisturePercent = computeMoisturePercent(reading.rProbe, reading.isOpen);
    reading.status          = classifyReading(reading.rProbe, reading.isOpen);

    // 5. Read DHT11 on D4 (non-blocking rate limit; never drops probe data if NaN)
    refreshDhtIfDue(forceDht);
    reading.dhtValid    = (!isnan(lastValidTemp) && !isnan(lastValidHum));
    reading.temperature = lastValidTemp;
    reading.humidity    = lastValidHum;

    return reading;
}

static void updateWarningLed(const ProbeReading& r) {
    const bool alertActive =
        (r.moisturePercent > SAFE_MOISTURE_THRESHOLD) ||
        (strcmp(r.status, "WET / WATER") == 0);
    digitalWrite(PIN_LED_WARN, alertActive ? HIGH : LOW);
}

static void blinkConfirmLed(uint8_t flashes = 2) {
    for (uint8_t i = 0; i < flashes; ++i) {
        digitalWrite(PIN_LED_WARN, HIGH);
        delay(60);
        digitalWrite(PIN_LED_WARN, LOW);
        delay(60);
    }
    updateWarningLed(latestReading);
}

static String buildTelemetryJson(const ProbeReading& r, const char* eventName) {
    String json;
    json.reserve(256);
    json += F("{\"deviceId\":\"");
    json += DEVICE_ID;
    json += F("\",\"raw\":");
    json += r.raw;
    json += F(",\"mv\":");
    json += String(r.mv, 1);
    json += F(",\"rProbe\":");
    json += String(r.rProbe, 1);
    json += F(",\"moisturePercent\":");
    json += String(r.moisturePercent, 1);
    json += F(",\"status\":\"");
    json += r.status;
    json += F("\",\"bagCount\":");
    json += bagCount;
    if (r.dhtValid) {
        json += F(",\"temperature\":");
        json += String(r.temperature, 1);
        json += F(",\"humidity\":");
        json += String(r.humidity, 1);
    }
    if (eventName != nullptr) {
        json += F(",\"event\":\"");
        json += eventName;
        json += F("\"");
    }
    json += F("}");
    return json;
}

static String buildBatchReviewJson(const ProbeReading& r) {
    String json;
    json.reserve(224);
    json += F("{\"crop\":\"");
    json += DEFAULT_CROP;
    json += F("\",\"bagCount\":");
    json += bagCount;
    json += F(",\"temperature\":");
    json += r.dhtValid ? String(r.temperature, 1) : String(F("null"));
    json += F(",\"humidity\":");
    json += r.dhtValid ? String(r.humidity, 1) : String(F("null"));
    json += F(",\"moisture\":");
    json += String(r.moisturePercent, 1);
    json += F(",\"status\":\"");
    json += r.status;
    json += F("\"}");
    return json;
}

static void postJson(const char* url, const String& payload) {
#if ENABLE_WIFI
    if (WiFi.status() != WL_CONNECTED) {
        return;
    }
    HTTPClient http;
    http.setTimeout(5000);
    if (strncmp(url, "https://", 8) == 0) {
        WiFiClientSecure client;
        client.setInsecure();
        if (http.begin(client, url)) {
            http.addHeader(F("Content-Type"), F("application/json"));
            http.POST(payload);
            http.end();
        }
    } else {
        WiFiClient client;
        if (http.begin(client, url)) {
            http.addHeader(F("Content-Type"), F("application/json"));
            http.POST(payload);
            http.end();
        }
    }
#else
    (void)url;
    (void)payload;
#endif
}

static void publishReading(const ProbeReading& r, const char* eventName = nullptr) {
    updateWarningLed(r);
    const String payload = buildTelemetryJson(r, eventName);
    Serial.println(payload);
    postJson(SERVER_URL, payload);
}

static void sendBatchReviewToBackend(const ProbeReading& r) {
    // Emit event="batch_review" over Serial so USB bridge triggers Telegram report + PNG card
    Serial.println(buildTelemetryJson(r, "batch_review"));
    // Also POST directly when Wi-Fi is enabled
    postJson(BATCH_REVIEW_URL, buildBatchReviewJson(r));
    blinkConfirmLed(2);
}

static bool pollButtonPressed(DebouncedButton& btn) {
    const bool reading = digitalRead(btn.pin);
    const uint32_t now = millis();

    if (reading != btn.lastFlickerState) {
        btn.lastDebounceMs = now;
        btn.lastFlickerState = reading;
    }

    if ((now - btn.lastDebounceMs) >= DEBOUNCE_MS) {
        if (reading != btn.lastSteadyState) {
            btn.lastSteadyState = reading;
            if (btn.lastSteadyState == LOW) {
                return true;
            }
        }
    }
    return false;
}

static void handleButtons() {
    if (pollButtonPressed(bagButton)) {
        ++bagCount;
        publishReading(latestReading, "bag_incremented");
    }
    if (pollButtonPressed(reviewButton)) {
        latestReading = readSensors(false);
        sendBatchReviewToBackend(latestReading);
    }
}

static void handleSerialCommands() {
    while (Serial.available() > 0) {
        const char cmd = static_cast<char>(Serial.read());
        if (cmd == 'r' || cmd == 'R') {
            latestReading = readSensors(false);
            publishReading(latestReading);
        } else if (cmd == 'c' || cmd == 'C') {
            continuousMode = !continuousMode;
            Serial.print(F("{\"info\":\"continuous="));
            Serial.print(continuousMode ? F("true") : F("false"));
            Serial.println(F("\"}"));
        } else if (cmd == 'b' || cmd == 'B') {
            bagCount = 0;
            publishReading(latestReading, "bag_reset");
        } else if (cmd == 't' || cmd == 'T') {
            latestReading = readSensors(false);
            sendBatchReviewToBackend(latestReading);
        } else if (cmd == '4') {
            activeRefOhms = 4700.0f;
            Serial.println(F("{\"info\":\"R_ref set to 4.7 kOhm\"}"));
        } else if (cmd == '7') {
            activeRefOhms = 47000.0f;
            Serial.println(F("{\"info\":\"R_ref set to 47 kOhm\"}"));
        }
    }
}

void setup() {
    Serial.begin(115200);
    delay(200);

    // Keep DRIVE_PIN idle in High-Z INPUT and configure 12-bit ADC1 on SENSE_PIN
    pinMode(DRIVE_PIN, INPUT);
    pinMode(SENSE_PIN, INPUT);
    analogReadResolution(12);
    analogSetPinAttenuation(SENSE_PIN, ADC_11db);

    pinMode(PIN_LED_WARN, OUTPUT);
    digitalWrite(PIN_LED_WARN, LOW);

    pinMode(PIN_BTN_BAG, INPUT_PULLUP);
    pinMode(PIN_BTN_REVIEW, INPUT_PULLUP);
    bagButton.lastSteadyState    = digitalRead(PIN_BTN_BAG);
    bagButton.lastFlickerState   = bagButton.lastSteadyState;
    reviewButton.lastSteadyState = digitalRead(PIN_BTN_REVIEW);
    reviewButton.lastFlickerState = reviewButton.lastSteadyState;

    dht.begin();

#if ENABLE_WIFI
    WiFi.mode(WIFI_STA);
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    const uint32_t startMs = millis();
    while (WiFi.status() != WL_CONNECTED && (millis() - startMs) < 10000) {
        delay(250);
    }
#endif

    latestReading = readSensors(true);
    Serial.println(F("{\"info\":\"GrainGuard ESP32 ready (D32/D34 47kOhm, DHT11 D4, LED D25, Btns D18/D19)\"}"));
    publishReading(latestReading);
}

void loop() {
    static uint32_t lastBurstMs = 0;

    handleButtons();
    handleSerialCommands();

    const uint32_t now = millis();
    if (continuousMode && (now - lastBurstMs >= PROBE_INTERVAL_MS)) {
        lastBurstMs = now;
        latestReading = readSensors(false);
        publishReading(latestReading);
    }
}
