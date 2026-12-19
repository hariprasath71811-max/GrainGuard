#pragma once

#include <stdint.h>

// ============================================================================
// GrainGuard - Verified Hardware & Sensor Readout Configuration
// Target: DOIT ESP32 DEVKIT V1 (30-pin)
//
// Verified Breadboard Wiring:
//   Sensor       : Direct 2-pin HW-080 resistive fork probe (no LM393 board)
//   GPIO 32      : DRIVE_PIN -> Leg 1 of 4.7 kOhm (4700 Ohm) reference resistor
//   GPIO 34      : SENSE_PIN (ADC1_CH6) -> Leg 2 of 4.7 kOhm resistor + Probe Pin 1 (blue wire)
//   GND          : Directly connected to Probe Pin 2 (purple wire)
// ============================================================================

// --- Pin Assignment (ADC1 only; safe alongside Wi-Fi) ---
constexpr uint8_t DRIVE_PIN = 32;  // GPIO 32: Pulsed excitation (INPUT High-Z when idle)
constexpr uint8_t SENSE_PIN = 34;  // GPIO 34: Input-only ADC1_CH6 divider junction

// --- Verified Voltage Divider & ADC Constants ---
constexpr float R_REF_OHMS = 4700.0f;   // 4.7 kOhm reference resistor (MUST be 4700.0f)
constexpr float DRIVE_MV   = 3300.0f;   // 3.3V GPIO drive voltage
constexpr float OPEN_MV    = 3000.0f;   // >= 3000 mV indicates open circuit / dry air

// --- Pulsed Excitation Timing (Anti-Corrosion) ---
constexpr uint32_t SAMPLE_INTERVAL_MS = 300;  // Measurement burst interval (300 ms)
constexpr uint16_t SETTLE_MS          = 2;    // Settle time after DRIVE_PIN HIGH
constexpr uint8_t  SAMPLE_COUNT       = 16;   // ADC samples per burst
constexpr uint16_t SAMPLE_SPACING_US  = 100;  // Spacing between burst samples (100 us)

// --- Classification & Logarithmic Moisture Calibration ---
constexpr float SUBMERGED_OHMS = 1000.0f;    // <= 1 kOhm maps to 100% moisture
constexpr float WET_OHMS       = 10000.0f;   // < 10 kOhm => "WET / WATER"
constexpr float DAMP_OHMS      = 100000.0f;  // 10 kOhm..100 kOhm => "DAMP / TOUCH"; >= 100 kOhm => "DRY / AIR"

// --- Optional Wi-Fi Telemetry (Set ENABLE_WIFI to 1 to POST to backend) ---
#define ENABLE_WIFI 0
constexpr char WIFI_SSID[]     = "YOUR_WIFI_SSID";
constexpr char WIFI_PASSWORD[] = "YOUR_WIFI_PASSWORD";
constexpr char SERVER_URL[]    = "http://192.168.1.100:4000/api/telemetry";
constexpr char DEVICE_ID[]     = "grainguard-esp32-01";

struct ProbeReading {
    uint16_t raw;
    float mv;
    float rProbe;
    float moisturePercent;
    const char* status;
    bool isOpen;
};
