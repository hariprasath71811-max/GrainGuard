#include <Arduino.h>
#include <cmath>
#include "config.h"

#if ENABLE_WIFI
#include <WiFi.h>
#include <HTTPClient.h>
#endif

static bool continuousMode = true;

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

    // Logarithmic mapping: 100 kOhm (log10=5) => 0%, 1 kOhm (log10=3) => 100%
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

static ProbeReading readMoistureProbe() {
    uint32_t rawSum = 0;
    float mvSum = 0.0f;

    // 1. Energize voltage divider for this burst only
    pinMode(DRIVE_PIN, OUTPUT);
    digitalWrite(DRIVE_PIN, HIGH);
    delay(SETTLE_MS);

    // 2. Capture 16 samples spaced 100 us apart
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
    reading.raw = static_cast<uint16_t>(rawSum / SAMPLE_COUNT);
    reading.mv  = mvSum / static_cast<float>(SAMPLE_COUNT);
    reading.isOpen = (reading.mv >= OPEN_MV);

    // 4. Low-side divider: rProbe = R_ref * mv / (DRIVE_MV - mv)
    if (reading.isOpen || reading.mv >= DRIVE_MV) {
        reading.rProbe = 0.0f;
    } else {
        reading.rProbe = R_REF_OHMS * reading.mv / (DRIVE_MV - reading.mv);
    }

    reading.moisturePercent = computeMoisturePercent(reading.rProbe, reading.isOpen);
    reading.status          = classifyReading(reading.rProbe, reading.isOpen);
    return reading;
}

static String buildJsonPayload(const ProbeReading& r) {
    String json;
    json.reserve(192);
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
    json += F("\"}");
    return json;
}

static void publishReading(const ProbeReading& r) {
    const String payload = buildJsonPayload(r);
    Serial.println(payload);

#if ENABLE_WIFI
    if (WiFi.status() == WL_CONNECTED) {
        HTTPClient http;
        http.setTimeout(3000);
        http.begin(SERVER_URL);
        http.addHeader(F("Content-Type"), F("application/json"));
        http.POST(payload);
        http.end();
    }
#endif
}

static void handleSerialCommands() {
    while (Serial.available() > 0) {
        const char cmd = static_cast<char>(Serial.read());
        if (cmd == 'r' || cmd == 'R') {
            publishReading(readMoistureProbe());
        } else if (cmd == 'c' || cmd == 'C') {
            continuousMode = !continuousMode;
            Serial.print(F("{\"info\":\"continuous="));
            Serial.print(continuousMode ? F("true") : F("false"));
            Serial.println(F("\"}"));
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

#if ENABLE_WIFI
    WiFi.mode(WIFI_STA);
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    const uint32_t startMs = millis();
    while (WiFi.status() != WL_CONNECTED && (millis() - startMs) < 10000) {
        delay(250);
    }
#endif

    Serial.println(F("{\"info\":\"GrainGuard ESP32 ready (4.7kOhm pulsed divider)\"}"));
}

void loop() {
    static uint32_t lastBurstMs = 0;

    handleSerialCommands();

    const uint32_t now = millis();
    if (continuousMode && (now - lastBurstMs >= SAMPLE_INTERVAL_MS)) {
        lastBurstMs = now;
        publishReading(readMoistureProbe());
    }
}
