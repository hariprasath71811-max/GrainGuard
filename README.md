# GrainGuard — Verified Hardware & Companion Telemetry System

## 1. Verified Hardware & Breadboard Connections (`DOIT ESP32 DEVKIT V1`, 30-pin)

- **Sensor:** Direct 2-pin HW-080 resistive moisture fork probe (no LM393 comparator board).
- **Double 830-Point Breadboard:** ESP32 mounted vertically across Rows `1–15` straddling the center seam (micro-USB off Row `1` edge), leaving `Right-b`..`Right-e` open.

| ESP32 Pin | Function | Breadboard / Wire Connection |
| :--- | :--- | :--- |
| **`GPIO 32` (`D32`)** | `DRIVE_PIN` (Pulsed 3.3V / High-Z idle) | **Leg 1** of **4.7 kΩ (`4700 Ω`)** reference resistor |
| **`GPIO 34` (`D34`)** | `SENSE_PIN` (`ADC1_CH6`) | **Leg 2** of **4.7 kΩ** resistor **+ HW-080 Pin 1 (Blue wire)** |
| **`GND`** | Ground return | **HW-080 Pin 2 (Purple wire)** |

---

## 2. Firmware Logic (`firmware/include/config.h` & `firmware/src/main.cpp`)

- **Anti-Corrosion Pulsed Burst (every `300 ms`):**
  1. `DRIVE_PIN` (`GPIO 32`) set `OUTPUT HIGH`, waits `2 ms` to settle.
  2. Captures `16` samples spaced `100 µs` apart via `analogRead(34)` and `analogReadMilliVolts(34)`.
  3. Drives `DRIVE_PIN` `LOW` briefly to discharge, then returns immediately to `INPUT` (High-Z).
- **Math & Status Classification (`R_ref = 4700.0f`):**
  - `isOpen = (mv >= 3000.0f)`
  - `rProbe = isOpen ? 0.0f : 4700.0f * mv / (3300.0f - mv)`
  - **`DRY / AIR`:** `isOpen` or `rProbe >= 100 kΩ` (`0%` moisture)
  - **`DAMP / TOUCH`:** `10 kΩ <= rProbe < 100 kΩ` (`0–50%` logarithmic moisture)
  - **`WET / WATER`:** `rProbe < 10 kΩ` (`50–100%` logarithmic moisture, `100%` at `<= 1 kΩ`)
- **Serial Output (`115200` baud):** Emits one JSON line every `300 ms`:
  `{"deviceId":"grainguard-esp32-01","raw":2150,"mv":1780.2,"rProbe":5500.8,"moisturePercent":63.0,"status":"WET / WATER"}`

---

## 3. Running the Companion Backend & Dashboard

### Backend (`D:\GrainGuard\backend`)
- **HTTP Ingest:** `POST /api/telemetry`
- **USB Serial Ingest:** Set `SERIAL_PORT=COMx` (optional) or send readings via `POST /api/serial/ingest` / live `SerialPort` listener, plus `GET /api/readings`, `GET /api/status`, and WebSocket broadcast on `ws://localhost:4000/ws`.
- Start: `cd D:\GrainGuard\backend` $\rightarrow$ `npm install` $\rightarrow$ `npm start`

### Frontend (`D:\GrainGuard\frontend`)
- Real-time React + Vite + Tailwind dashboard displaying `raw`, `mv`, `rProbe` (`Ω` / `kΩ`), `moisturePercent`, and status badges (`DRY / AIR`, `DAMP / TOUCH`, `WET / WATER`), live trend chart, and spoilage risk alerts.
- Start: `cd D:\GrainGuard\frontend` $\rightarrow$ `npm install` $\rightarrow$ `npm run dev`
