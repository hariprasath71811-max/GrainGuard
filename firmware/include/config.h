#pragma once

#include <Arduino.h>
#include <stdint.h>

// ============================================================================
// GrainGuard - DOIT ESP32 DEVKIT V1 Hardware & Sensor Configuration
//
// Verified Breadboard Wiring:
//   - Power Rails : 3V3 -> Top inner rail (+), GND -> Top outer rail (-)
//                   (bridge left & right halves of top '-' rail across Row 30)
//   - HW-080 Probe: D32 (GPIO 32) -> 47 kOhm resistor -> Row 21 (D34 + Probe Pin 1)
//                   Probe Pin 2 -> GND (-)
//   - DHT11 Sensor: '+' -> 3V3 (+), '-' -> GND (-), 'OUT' -> D4 (GPIO 4)
//   - Red LED     : D25 (GPIO 25) -> 220 Ohm resistor -> LED (+) -> LED (-) -> GND
//   - Button 1    : D18 (GPIO 18) <-> GND (Bag Counter button, INPUT_PULLUP)
//   - Button 2    : D19 (GPIO 19) <-> GND (Telegram Batch Review button, INPUT_PULLUP)
// ============================================================================

// --- Pin Assignments (Verified physical ESP32 pins) ---
constexpr uint8_t DRIVE_PIN      = 32;  // GPIO 32 (D32): Pulsed 3.3V excitation -> 47 kOhm
constexpr uint8_t SENSE_PIN      = 34;  // GPIO 34 (D34): Input-only ADC1_CH6 divider junction
constexpr uint8_t PIN_DHT        = 4;   // GPIO 4  (D4) : DHT11 OUT pin (Air Quality & Temp)
constexpr uint8_t PIN_LED_WARN   = 25;  // GPIO 25 (D25): Red spoilage warning LED
constexpr uint8_t PIN_BTN_BAG    = 18;  // GPIO 18 (D18): Bag counter push button (active LOW)
constexpr uint8_t PIN_BTN_REVIEW = 19;  // GPIO 19 (D19): Telegram batch review button (active LOW)

#define DHT_TYPE DHT11

// --- ESP32 12-bit ADC1 & Low-Side Probe Voltage Divider Constants ---
// Topology: D32 (3.3V pulsed) -> 47 kOhm -> D34 (ADC1) + Probe Pin 1 | Probe Pin 2 -> GND
// Dry/Open air reads ~3134 mV on ESP32 ADC_11db (>= OPEN_MV = 3000 mV => 0% DRY / AIR).
constexpr float R_REF_OHMS = 47000.0f;  // 47 kOhm (Yellow-Violet-Black-Red-Brown)
constexpr float DRIVE_MV   = 3300.0f;   // 3.3V GPIO drive voltage
constexpr float OPEN_MV    = 3000.0f;   // >= 3000 mV indicates open circuit / dry air

// --- Pulsed Sampling & Debounce Timing ---
constexpr uint32_t PROBE_INTERVAL_MS = 500;   // Fast 0.5s probe updates for live response
constexpr uint32_t DHT_INTERVAL_MS   = 2500;  // Safe >= 2s polling interval for DHT11
constexpr uint16_t SETTLE_MS         = 8;     // Settle time after DRIVE_PIN HIGH
constexpr uint8_t  SAMPLE_COUNT      = 16;    // Averaged ADC1 samples per burst
constexpr uint16_t SAMPLE_SPACING_US = 100;   // Microseconds between burst samples
constexpr uint32_t DEBOUNCE_MS       = 15;    // Fast push button debounce window

// --- Moisture Classification & LED Alert Threshold (Calibrated for 47 kOhm) ---
constexpr float SUBMERGED_OHMS          = 2000.0f;    // <= 2 kOhm   => 100%
constexpr float WET_OHMS                = 25000.0f;   // < 25 kOhm   => "WET / WATER"
constexpr float DAMP_OHMS               = 400000.0f;  // 25k..400k   => "DAMP / TOUCH"; >= 400k => "DRY / AIR"
constexpr float SAFE_MOISTURE_THRESHOLD = 14.0f;      // Active warning LED threshold (%)

// --- Wi-Fi & Backend Endpoints (Optional; USB Serial works with ENABLE_WIFI 0) ---
#define ENABLE_WIFI 0
constexpr char WIFI_SSID[]        = "YOUR_WIFI_SSID";
constexpr char WIFI_PASSWORD[]    = "YOUR_WIFI_PASSWORD";
constexpr char SERVER_URL[]       = "http://192.168.1.100:4000/api/telemetry";
constexpr char BATCH_REVIEW_URL[] = "http://192.168.1.100:4000/api/batch-review";
constexpr char DEVICE_ID[]        = "grainguard-esp32-01";
constexpr char DEFAULT_CROP[]     = "Paddy / Rice";

struct ProbeReading {
    uint16_t raw;
    float mv;
    float rProbe;
    float moisturePercent;
    const char* status;
    bool isOpen;
    float temperature;
    float humidity;
    bool dhtValid;
};
