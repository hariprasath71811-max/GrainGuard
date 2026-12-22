import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  Activity,
  BellRing,
  Cable,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Droplets,
  Layers,
  Lightbulb,
  MousePointerClick,
  Move3d,
  Radio,
  RotateCcw,
  Send,
  ShieldAlert,
  Sliders,
  Thermometer,
  Wifi,
  Zap,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

/**
 * GrainGuard 3D Hardware Components Showcase (/hardware).
 * Interactive Three.js 3D bench matching the physical build, flanked by
 * 3-column component cards and a wide Overview / Pinout / Specifications panel below.
 */

const FILTERS = [
  { id: "all", label: "All" },
  { id: "inputs", label: "Inputs (Sensors & Buttons)" },
  { id: "outputs", label: "Outputs (LED & Alerts)" },
];

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "pinout", label: "Pinout" },
  { id: "specs", label: "Specifications" },
];

const DEFAULT_CAM_POS = [0.9, 10.6, 12.2];
const DEFAULT_CAM_TARGET = [0.65, 0.1, 0.65];

const COMPONENTS = [
  {
    id: 1,
    side: "left",
    name: "DOIT ESP32 DEVKIT V1",
    subtitle: "Main Microcontroller",
    category: "Core Controller",
    filterGroups: ["inputs", "outputs"],
    badgeTone: "sage",
    iconKey: "cpu",
    gpioSummary: "30-Pin · 3.3V Logic",
    cardSummary: "Reads sensors, runs spoilage logic, and sends Wi-Fi alerts.",
    tags: ["Wi-Fi", "ADC1", "GPIO"],
    anchor3D: [-2.6, 1.55, -2.5],
    focusTarget: [-1.8, 0.3, -1.4],
    overview: {
      role: "Reads sensors, runs the grain spoilage logic, serves the dashboard, and sends Telegram alerts over Wi-Fi.",
      highlights: [
        { icon: "cpu", text: "Dual-core Xtensa LX6 running up to 240 MHz" },
        { icon: "wifi", text: "Built-in 2.4 GHz Wi-Fi & Bluetooth radio" },
        { icon: "zap", text: "3.3V regulated power rail via onboard AMS1117" },
        { icon: "activity", text: "Uses ADC1 (GPIO 34) so reads stay reliable with Wi-Fi ON" },
      ],
    },
    pinout: [
      { pin: "3V3 & GND", target: "Breadboard Power Rails", note: "Regulated 3.3V supply" },
      { pin: "D4 (GPIO 4)", target: "DHT11 OUT", note: "Digital air temperature & humidity" },
      { pin: "D32 / D34", target: "HW-080 Divider", note: "Pulsed drive + ADC1 sense" },
      { pin: "D25 (GPIO 25)", target: "Red Warning LED", note: "Via 220–330 Ω resistor" },
      { pin: "D18 / D19", target: "Push Buttons 1 & 2", note: "INPUT_PULLUP to GND" },
    ],
    specs: [
      { label: "Board", value: "DOIT ESP32 DEVKIT V1 (30-Pin)" },
      { label: "CPU", value: "Dual-core up to 240 MHz" },
      { label: "Wireless", value: "Wi-Fi 802.11 b/g/n & Bluetooth" },
      { label: "Logic Level", value: "3.3V DC (5V via Micro-USB)" },
      { label: "Serial Baud", value: "115200 bps" },
    ],
  },
  {
    id: 2,
    side: "left",
    name: "DHT11 Sensor",
    subtitle: "Temperature & Humidity",
    category: "Input · Sensor",
    filterGroups: ["inputs"],
    badgeTone: "sand",
    iconKey: "thermometer",
    gpioSummary: "GPIO 4 (D4)",
    cardSummary: "Tracks warehouse ambient temperature and relative humidity.",
    tags: ["D4", "3.3V–5V", "Digital"],
    anchor3D: [-3.1, 1.25, 6.25],
    focusTarget: [-2.0, 0.1, 3.8],
    overview: {
      role: "Tracks warehouse ambient temperature and relative humidity.",
      highlights: [
        { icon: "thermometer", text: "Single-wire digital signal output connected to D4" },
        { icon: "zap", text: "Operates cleanly across 3.3V–5V supply voltage" },
        { icon: "shield", text: "Powers Air Quality & Insect Risk classification tiers" },
      ],
    },
    pinout: [
      { pin: "VCC (+)", target: "ESP32 3V3 Rail", note: "Brown wire · 3.3V supply" },
      { pin: "OUT (DATA)", target: "ESP32 D4 (GPIO 4)", note: "Blue wire · 1-wire data" },
      { pin: "GND (-)", target: "Common GND Rail", note: "Black wire · ground return" },
    ],
    specs: [
      { label: "Output Type", value: "Digital signal output" },
      { label: "Supply Voltage", value: "3.3V – 5V DC" },
      { label: "Sample Interval", value: "2000 ms (0.5 Hz)" },
      { label: "Temperature Range", value: "0 °C to 50 °C (±2 °C)" },
      { label: "Humidity Range", value: "20% to 90% RH (±5%)" },
    ],
  },
  {
    id: 3,
    side: "right",
    name: "HW-080 Moisture Probe",
    subtitle: "In-Bag Grain Moisture",
    category: "Input · Sensor",
    filterGroups: ["inputs"],
    badgeTone: "sage",
    iconKey: "droplets",
    gpioSummary: "GPIO 32 + GPIO 34",
    cardSummary: "Measures grain moisture levels directly inside the storage bag.",
    tags: ["D34 ADC1", "D32 Pulse", "Dual Fork"],
    anchor3D: [7.25, 1.15, 1.6],
    focusTarget: [4.2, 0.1, 1.1],
    overview: {
      role: "Measures grain moisture levels directly inside the bag.",
      highlights: [
        { icon: "droplets", text: "Analog resistive fork module wired to breadboard divider" },
        { icon: "activity", text: "GPIO 34 (ADC1_CH6) avoids Wi-Fi ADC2 conflicts" },
        { icon: "zap", text: "Pulsed excitation on GPIO 32 slows probe electrode corrosion" },
      ],
    },
    pinout: [
      { pin: "Probe Pin 1", target: "GPIO 34 (D34)", note: "Blue wire · ADC1 divider node" },
      { pin: "Ref Resistor", target: "GPIO 32 (D32) → D34", note: "Series excitation divider" },
      { pin: "Probe Pin 2", target: "Common GND Rail", note: "Grey wire · ground return" },
    ],
    specs: [
      { label: "Signal Mode", value: "Analog output divider" },
      { label: "ADC Pin", value: "GPIO 34 (12-bit, ADC1_CH6)" },
      { label: "Probe Design", value: "Corrosion-sensitive dual fork" },
      { label: "Excitation", value: "Pulsed 3.3V on GPIO 32" },
      { label: "Safe Threshold", value: "Crop-specific (e.g., Paddy ≤ 14%)" },
    ],
  },
  {
    id: 4,
    side: "right",
    name: "Red Warning LED",
    subtitle: "220–330 Ω Resistor Alert",
    category: "Output · Alert",
    filterGroups: ["outputs"],
    badgeTone: "rose",
    iconKey: "lightbulb",
    gpioSummary: "GPIO 25 (D25)",
    cardSummary: "Visual danger alert when moisture or temp crosses crop thresholds.",
    tags: ["D25", "220–330 Ω", "Alert"],
    anchor3D: [3.6, 1.45, -2.1],
    focusTarget: [2.2, 0.3, -1.2],
    overview: {
      role: "Visual danger alert when grain moisture or temperature crosses safe crop thresholds.",
      highlights: [
        { icon: "lightbulb", text: "Driven HIGH on ESP32 D25 during spoilage threshold alerts" },
        { icon: "shield", text: "Series 220–330 Ω axial resistor limits forward current" },
        { icon: "bell", text: "Gives immediate warehouse-floor warning without checking a screen" },
      ],
    },
    pinout: [
      { pin: "Anode (+ Long Leg)", target: "220–330 Ω → D25", note: "Orange jumper from D25" },
      { pin: "Cathode (- Short Leg)", target: "Common GND Rail", note: "Tied to breadboard GND" },
    ],
    specs: [
      { label: "ESP32 Pin", value: "GPIO 25 (D25, Digital Output)" },
      { label: "Current Limiter", value: "220 Ω – 330 Ω axial resistor" },
      { label: "LED Type", value: "5 mm Diffused Red Indicator" },
      { label: "Trigger State", value: "HIGH when moisture > crop limit" },
    ],
  },
  {
    id: 5,
    side: "left",
    name: "Push Button 1 (Count Bag)",
    subtitle: "Batch Bag Counter",
    category: "Input · Tactile",
    filterGroups: ["inputs"],
    badgeTone: "sand",
    iconKey: "button",
    gpioSummary: "GPIO 18 (D18)",
    cardSummary: "Increments the active batch bag count cleanly on each press.",
    tags: ["D18", "PULLUP", "250 ms"],
    anchor3D: [1.35, 1.1, 2.55],
    focusTarget: [0.8, 0.2, 1.6],
    overview: {
      role: "Increments the active batch bag count on press.",
      highlights: [
        { icon: "button", text: "Wired between GPIO 18 and GND using internal INPUT_PULLUP" },
        { icon: "sliders", text: "250 ms software debounce eliminates double-counts" },
        { icon: "activity", text: "Updates live Total Bags (and Wet Bags if wet) on the dashboard" },
      ],
    },
    pinout: [
      { pin: "Switch Pin A", target: "ESP32 D18 (GPIO 18)", note: "Grey jumper · INPUT_PULLUP" },
      { pin: "Switch Pin B", target: "Common GND Rail", note: "Black jumper · Active LOW" },
    ],
    specs: [
      { label: "GPIO Pin", value: "GPIO 18 (D18)" },
      { label: "Input Mode", value: "INPUT_PULLUP to GND" },
      { label: "Debounce", value: "250 ms filter" },
      { label: "Trigger Edge", value: "Active LOW (falling press)" },
    ],
  },
  {
    id: 6,
    side: "right",
    name: "Push Button 2 (Send Alert)",
    subtitle: "Telegram Batch Dispatch",
    category: "Input → Telegram Output",
    filterGroups: ["inputs", "outputs"],
    badgeTone: "olive",
    iconKey: "send",
    gpioSummary: "GPIO 19 (D19)",
    cardSummary: "Triggers /api/batch-review summary text and PNG card to Telegram.",
    tags: ["D19", "Telegram", "250 ms"],
    anchor3D: [3.45, 1.1, 2.55],
    focusTarget: [2.1, 0.2, 1.6],
    overview: {
      role: "Triggers the /api/batch-review summary text and PNG card alert to Telegram.",
      highlights: [
        { icon: "send", text: "Dispatches combined Telegram sendPhoto card + caption on demand" },
        { icon: "bell", text: "Includes Crop, Total/Wet Bags, Temp, Air Quality & Insect Risk" },
        { icon: "sliders", text: "GPIO 19 wired with INPUT_PULLUP to GND and 250 ms debounce" },
      ],
    },
    pinout: [
      { pin: "Switch Pin A", target: "ESP32 D19 (GPIO 19)", note: "Beige jumper · INPUT_PULLUP" },
      { pin: "Switch Pin B", target: "Common GND Rail", note: "Black jumper · Active LOW" },
      { pin: "Backend Hook", target: "POST /api/batch-review", note: "Sends Telegram PNG summary" },
    ],
    specs: [
      { label: "GPIO Pin", value: "GPIO 19 (D19)" },
      { label: "Input Mode", value: "INPUT_PULLUP to GND" },
      { label: "Debounce", value: "250 ms filter" },
      { label: "Alert Channel", value: "Telegram Bot API (sendPhoto)" },
    ],
  },
];

function renderComponentIcon(key, className = "w-4 h-4") {
  switch (key) {
    case "cpu":
      return <Cpu className={className} />;
    case "thermometer":
      return <Thermometer className={className} />;
    case "droplets":
      return <Droplets className={className} />;
    case "lightbulb":
      return <Lightbulb className={className} />;
    case "button":
      return <MousePointerClick className={className} />;
    case "send":
      return <Send className={className} />;
    case "wifi":
      return <Wifi className={className} />;
    case "zap":
      return <Zap className={className} />;
    case "activity":
      return <Activity className={className} />;
    case "shield":
      return <ShieldAlert className={className} />;
    case "bell":
      return <BellRing className={className} />;
    case "sliders":
      return <Sliders className={className} />;
    default:
      return <Layers className={className} />;
  }
}

function getToneClasses(tone, isSelected) {
  if (tone === "rose") {
    return isSelected
      ? "border-[#fb7185]/80 bg-[#fb7185]/20 text-[#fda4af]"
      : "border-[#fb7185]/40 bg-[#fb7185]/10 text-[#fda4af]";
  }
  if (tone === "sand") {
    return isSelected
      ? "border-[#EBD5AB]/80 bg-[#EBD5AB]/20 text-[#EBD5AB]"
      : "border-[#EBD5AB]/35 bg-[#EBD5AB]/10 text-[#EBD5AB]";
  }
  return isSelected
    ? "border-[#8BAE66]/85 bg-[#628141]/30 text-[#EBD5AB]"
    : "border-[#8BAE66]/40 bg-[#628141]/15 text-[#8BAE66]";
}

export default function Hardware() {
  const [selectedId, setSelectedId] = useState(1);
  const [activeTab, setActiveTab] = useState("overview");
  const [activeFilter, setActiveFilter] = useState("all");
  const [cameraCommand, setCameraCommand] = useState(null);

  const selected = useMemo(
    () => COMPONENTS.find((c) => c.id === selectedId) || COMPONENTS[0],
    [selectedId]
  );

  const matchesFilter = (comp) => {
    if (activeFilter === "all") return true;
    return comp.filterGroups.includes(activeFilter);
  };

  const leftCards = [1, 2, 5].map((id) => COMPONENTS.find((c) => c.id === id));
  const rightCards = [3, 4, 6].map((id) => COMPONENTS.find((c) => c.id === id));

  const issueCameraCommand = (type) => {
    setCameraCommand({ type, seq: Date.now() });
  };

  const handleStep = (delta) => {
    const idx = COMPONENTS.findIndex((c) => c.id === selectedId);
    const nextIdx = (idx + delta + COMPONENTS.length) % COMPONENTS.length;
    setSelectedId(COMPONENTS[nextIdx].id);
  };

  return (
    <div className="relative min-h-[calc(100vh-4rem)] bg-[#161B15] text-[#EBD5AB] selection:bg-[#628141]/40">
      {/* Subtle Radial Backdrop */}
      <div
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          backgroundImage:
            "radial-gradient(circle at 50% 30%, rgba(98, 129, 65, 0.16), transparent 60%), radial-gradient(rgba(139, 174, 102, 0.12) 1px, transparent 1px)",
          backgroundSize: "100% 100%, 26px 26px",
        }}
      />

      <div className="relative mx-auto max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8 space-y-5">
        {/* Header + Filter Pills */}
        <header className="flex flex-col gap-4 border-b border-[#2F392D] pb-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#8BAE66]">
              <Radio className="h-3.5 w-3.5" />
              Hardware Components
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Meet the GrainGuard
            </h1>
          </div>

          <div
            className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-[#2F392D] bg-[#1B211A] p-1.5"
            role="group"
            aria-label="Filter hardware components"
          >
            {FILTERS.map((filter) => {
              const active = activeFilter === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => setActiveFilter(filter.id)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all duration-150 ${
                    active
                      ? "bg-[#628141] text-white shadow-sm"
                      : "text-[#A8B59E] hover:bg-[#222921] hover:text-[#EBD5AB]"
                  }`}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>
        </header>

        {/* Full-Width 3-Column Showcase Grid */}
        <section className="rounded-2xl border border-[#2F392D] bg-[#1B211A]/85 p-4 sm:p-6 shadow-2xl">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
            {/* Left Column (1, 2, 5) */}
            <div className="order-2 flex w-full flex-col justify-start gap-3 lg:order-1 lg:w-[255px] xl:w-[265px] shrink-0">
              {leftCards.map((comp) => (
                <ComponentCard
                  key={comp.id}
                  comp={comp}
                  isSelected={selectedId === comp.id}
                  isHighlighted={matchesFilter(comp)}
                  onClick={() => setSelectedId(comp.id)}
                />
              ))}
            </div>

            {/* Center Column: Interactive Three.js 3D Viewport + External Orbit Toolbar */}
            <div className="order-1 flex flex-1 min-w-0 flex-col lg:order-2">
              <HardwareScene3D
                components={COMPONENTS}
                selectedId={selectedId}
                activeFilter={activeFilter}
                cameraCommand={cameraCommand}
                onSelect={setSelectedId}
              />

              {/* Clean 3D Camera Controls Outside & Below Viewport */}
              <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-[#2F392D] bg-[#222921] px-3 py-1.5 shadow-lg">
                  <button
                    type="button"
                    onClick={() => issueCameraCommand("zoomOut")}
                    title="Zoom Out"
                    className="rounded-full p-1.5 text-[#A8B59E] transition hover:bg-[#2F392D] hover:text-[#EBD5AB]"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => issueCameraCommand("zoomIn")}
                    title="Zoom In"
                    className="rounded-full p-1.5 text-[#A8B59E] transition hover:bg-[#2F392D] hover:text-[#EBD5AB]"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                  <span className="mx-1 h-4 w-px bg-[#2F392D]" />
                  <button
                    type="button"
                    onClick={() => issueCameraCommand("reset")}
                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-[#8BAE66] transition hover:bg-[#2F392D] hover:text-white"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset View
                  </button>
                </div>

                <span className="inline-flex items-center gap-1.5 text-[11px] text-[#8A9680]">
                  <Move3d className="h-3.5 w-3.5 text-[#8BAE66]" />
                  Left-drag: Rotate · Scroll: Zoom · Right-drag: Pan
                </span>
              </div>
            </div>

            {/* Right Column (3, 4, 6) */}
            <div className="order-3 flex w-full flex-col justify-start gap-3 lg:w-[255px] xl:w-[265px] shrink-0">
              {rightCards.map((comp) => (
                <ComponentCard
                  key={comp.id}
                  comp={comp}
                  isSelected={selectedId === comp.id}
                  isHighlighted={matchesFilter(comp)}
                  onClick={() => setSelectedId(comp.id)}
                />
              ))}
            </div>
          </div>
        </section>

        {/* Full-Width Horizontal Inspector Panel Below */}
        <section className="rounded-2xl border border-[#2F392D] bg-[#222921] shadow-2xl overflow-hidden">
          <div className="flex flex-col gap-4 border-b border-[#2F392D] bg-[#1B211A]/75 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-3.5">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${getToneClasses(
                  selected.badgeTone,
                  true
                )}`}
              >
                {renderComponentIcon(selected.iconKey, "h-5 w-5")}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-[#628141]/30 px-2 py-0.5 font-mono text-xs font-bold text-[#8BAE66]">
                    PIN #{selected.id}
                  </span>
                  <span className="text-xs font-medium uppercase tracking-wider text-[#A8B59E]">
                    {selected.category}
                  </span>
                  <span className="rounded-full border border-[#2F392D] bg-[#161B15] px-2.5 py-0.5 font-mono text-xs text-[#EBD5AB]">
                    {selected.gpioSummary}
                  </span>
                </div>
                <h2 className="mt-1 text-xl font-bold text-white">{selected.name}</h2>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-1 rounded-xl border border-[#2F392D] bg-[#161B15] p-1">
                {TABS.map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`rounded-lg px-4 py-1.5 text-xs font-semibold uppercase tracking-wider transition-all ${
                        active
                          ? "bg-[#628141] text-white"
                          : "text-[#8A9680] hover:text-[#EBD5AB]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleStep(-1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#2F392D] bg-[#1B211A] px-3 py-1.5 text-xs font-medium text-[#CBD4C3] transition hover:border-[#628141] hover:text-white"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>
                <div className="flex items-center gap-1.5 px-1">
                  {COMPONENTS.map((comp) => (
                    <button
                      key={comp.id}
                      type="button"
                      aria-label={`Select component ${comp.id}`}
                      onClick={() => setSelectedId(comp.id)}
                      className={`h-2 rounded-full transition-all ${
                        comp.id === selectedId
                          ? "w-5 bg-[#8BAE66]"
                          : "w-2 bg-[#3B4638] hover:bg-[#628141]"
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => handleStep(1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#2F392D] bg-[#1B211A] px-3 py-1.5 text-xs font-medium text-[#CBD4C3] transition hover:border-[#628141] hover:text-white"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6">
            {activeTab === "overview" && (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="lg:col-span-5 rounded-xl border border-[#2F392D] bg-[#1B211A]/80 p-4 flex flex-col justify-center">
                  <span className="text-[11px] font-semibold uppercase tracking-widest text-[#8BAE66]">
                    Hardware Role · {selected.subtitle}
                  </span>
                  <p className="mt-2 text-sm leading-relaxed text-[#EBD5AB]">
                    {selected.overview.role}
                  </p>
                </div>
                <div className="lg:col-span-7 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {selected.overview.highlights.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-3 rounded-xl border border-[#2F392D] bg-[#1B211A]/75 px-4 py-3"
                    >
                      <span className="mt-0.5 shrink-0 text-[#8BAE66]">
                        {renderComponentIcon(item.icon, "h-4 w-4")}
                      </span>
                      <span className="text-xs leading-relaxed text-[#CBD4C3]">
                        {item.text}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === "pinout" && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#8BAE66]">
                  <Cable className="h-4 w-4" />
                  Verified ESP32 & Breadboard Wiring
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {selected.pinout.map((row, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-[#2F392D] bg-[#1B211A]/80 px-4 py-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-[#EBD5AB]">
                          {row.pin}
                        </span>
                        <span className="font-mono text-xs font-semibold text-[#8BAE66]">
                          {row.target}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-[#A8B59E]">{row.note}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === "specs" && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {selected.specs.map((spec, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#2F392D] bg-[#1B211A]/80 px-4 py-3"
                  >
                    <span className="text-xs text-[#9AA690]">{spec.label}</span>
                    <span className="text-right font-mono text-xs font-semibold text-[#EBD5AB]">
                      {spec.value}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function ComponentCard({ comp, isSelected, isHighlighted, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex w-full flex-col justify-between rounded-xl border p-4 text-left transition-all duration-200 ${
        isSelected
          ? "border-[#8BAE66] bg-[#222921] shadow-[0_0_0_1px_rgba(139,174,102,0.4),0_14px_30px_-10px_rgba(0,0,0,0.65)]"
          : "border-[#2F392D] bg-[#161B15]/95 hover:border-[#628141]/75 hover:bg-[#222921]/85"
      } ${!isHighlighted ? "opacity-35 grayscale-[40%]" : "opacity-100"}`}
    >
      <div>
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5">
            <span
              className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-mono text-xs font-bold ${getToneClasses(
                comp.badgeTone,
                isSelected
              )}`}
            >
              {comp.id}
            </span>
            <h3 className="text-sm font-bold leading-snug text-white">
              {comp.name}
            </h3>
          </div>
          <span className="mt-0.5 shrink-0 text-[#8BAE66] transition-transform group-hover:scale-110">
            {renderComponentIcon(comp.iconKey, "h-4 w-4")}
          </span>
        </div>

        <p className="mt-2.5 text-xs leading-relaxed text-[#A8B59E]">
          {comp.cardSummary}
        </p>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {comp.tags.map((tag) => (
          <span
            key={tag}
            className="rounded-md border border-[#2F392D] bg-[#1B211A] px-2 py-0.5 font-mono text-[10px] font-medium text-[#CBD4C3]"
          >
            {tag}
          </span>
        ))}
      </div>
    </button>
  );
}

// ---------- Procedural Canvas Textures for Realistic 3D Surfaces ----------

function createBreadboardTopTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 660;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#F0EFE8";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle horizontal dovetail seam between the two 830-pt breadboards
  ctx.fillStyle = "#C9C7BE";
  ctx.fillRect(0, 328, canvas.width, 4);

  // Power rail stripes (Top outer, middle split, bottom outer)
  const drawStripe = (y, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(36, y, canvas.width - 72, 3);
  };
  drawStripe(24, "#3A74B4");
  drawStripe(58, "#C94C4C");
  drawStripe(294, "#3A74B4");
  drawStripe(316, "#C94C4C");
  drawStripe(344, "#3A74B4");
  drawStripe(366, "#C94C4C");
  drawStripe(602, "#3A74B4");
  drawStripe(634, "#C94C4C");

  // Tie-point hole matrix
  ctx.fillStyle = "#222621";
  const drawHole = (x, y) => {
    ctx.fillRect(x - 3, y - 3, 6, 6);
  };

  // Power rail holes grouped by 5s
  [36, 48, 608, 622].forEach((y) => {
    for (let i = 0; i < 42; i++) {
      if (i % 6 === 5) continue;
      drawHole(48 + i * 16.2, y);
    }
  });

  // Main terminal strips (top board & bottom board, above/below center channels)
  const stripRows = [
    86, 102, 118, 134, 150, // Top board upper half
    196, 212, 228, 244, 260, // Top board lower half
    396, 412, 428, 444, 460, // Bottom board upper half
    506, 522, 538, 554, 570, // Bottom board lower half
  ];
  stripRows.forEach((y) => {
    for (let col = 0; col < 40; col++) {
      drawHole(56 + col * 16.8, y);
    }
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createEspShieldTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, "#E5E6E1");
  grad.addColorStop(0.5, "#C7CAC2");
  grad.addColorStop(1, "#9EA39B");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = "#81867E";
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, 488, 488);

  ctx.fillStyle = "#1E241D";
  ctx.font = "bold 40px monospace";
  ctx.textAlign = "center";
  ctx.fillText("ESP32-WROOM-32", 256, 220);
  ctx.font = "600 26px monospace";
  ctx.fillStyle = "#464D44";
  ctx.fillText("Wi-Fi + BLE", 256, 275);
  ctx.fillText("DOIT DEVKIT V1", 256, 325);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createEspPcbTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 540;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#171B16";
  ctx.fillRect(0, 0, 1024, 540);

  // Subtle circuit traces
  ctx.strokeStyle = "#252D23";
  ctx.lineWidth = 4;
  for (let i = 0; i < 15; i++) {
    const x = 110 + i * 56;
    ctx.beginPath();
    ctx.moveTo(x, 30);
    ctx.lineTo(x, 120);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, 510);
    ctx.lineTo(x, 420);
    ctx.stroke();
  }

  // Gold PCB zigzag antenna on right end
  ctx.strokeStyle = "#D7B46A";
  ctx.lineWidth = 10;
  ctx.lineCap = "square";
  ctx.beginPath();
  ctx.moveTo(895, 110);
  ctx.lineTo(975, 110);
  ctx.lineTo(975, 165);
  ctx.lineTo(910, 165);
  ctx.lineTo(910, 220);
  ctx.lineTo(975, 220);
  ctx.lineTo(975, 275);
  ctx.lineTo(910, 275);
  ctx.lineTo(910, 330);
  ctx.lineTo(975, 330);
  ctx.lineTo(975, 385);
  ctx.lineTo(895, 385);
  ctx.stroke();

  // Silkscreen text
  ctx.fillStyle = "#D3D6CE";
  ctx.font = "bold 24px monospace";
  ctx.fillText("DOIT ESP32 DEVKIT V1", 115, 455);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDhtGridTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#2E84C6";
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = "#113A5E";
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      ctx.fillRect(28 + c * 54, 28 + r * 54, 34, 34);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createResistorTexture(bands) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#DFCCA3";
  ctx.fillRect(0, 0, 256, 64);

  bands.forEach((color, idx) => {
    ctx.fillStyle = color;
    ctx.fillRect(46 + idx * 42, 0, 18, 64);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRoundedSlabGeometry(width, depth, height, radius) {
  const shape = new THREE.Shape();
  const hw = width / 2;
  const hd = depth / 2;
  shape.moveTo(-hw + radius, -hd);
  shape.lineTo(hw - radius, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + radius);
  shape.lineTo(hw, hd - radius);
  shape.quadraticCurveTo(hw, hd, hw - radius, hd);
  shape.lineTo(-hw + radius, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - radius);
  shape.lineTo(-hw, -hd + radius);
  shape.quadraticCurveTo(-hw, -hd, -hw + radius, -hd);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
    bevelSegments: 3,
  });
  geo.rotateX(Math.PI / 2);
  return geo;
}

// ---------- True 3D Three.js Scene Component ----------

function HardwareScene3D({ components, selectedId, activeFilter, cameraCommand, onSelect }) {
  const containerRef = useRef(null);
  const badgeRefs = useRef({});
  const stateRef = useRef({
    selectedId,
    activeFilter,
    components,
    onSelect,
  });
  const sceneApiRef = useRef(null);
  const didMountRef = useRef(false);

  useEffect(() => {
    stateRef.current = { selectedId, activeFilter, components, onSelect };
  }, [selectedId, activeFilter, components, onSelect]);

  // Trigger camera commands (zoomIn / zoomOut / reset)
  useEffect(() => {
    if (!cameraCommand || !sceneApiRef.current) return;
    sceneApiRef.current.runCameraCommand(cameraCommand.type);
  }, [cameraCommand]);

  // Subtle camera focus shift when user picks a component (skip initial mount hero view)
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    if (!sceneApiRef.current) return;
    const comp = components.find((c) => c.id === selectedId);
    if (comp) {
      sceneApiRef.current.focusOnComponent(comp.focusTarget);
    }
  }, [selectedId, components]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    // Scene, Camera & Renderer
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#141913");

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 480;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(...DEFAULT_CAM_POS);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    // OrbitControls (180° upper-hemisphere orbit, scroll/pinch zoom, right-drag pan)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 6.0;
    controls.maxDistance = 24;
    controls.minPolarAngle = 0.15;
    controls.maxPolarAngle = Math.PI / 2 - 0.12;
    controls.minAzimuthAngle = -Math.PI / 2;
    controls.maxAzimuthAngle = Math.PI / 2;
    controls.target.set(...DEFAULT_CAM_TARGET);
    controls.update();

    let animGoal = null;
    controls.addEventListener("start", () => {
      animGoal = null; // Let user take immediate control without fighting camera
    });

    // Studio Lighting (Ambient + Warm Key Directional + Sage Rim Light + LED PointLight)
    const hemiLight = new THREE.HemisphereLight(0xf3ebd8, 0x1e261d, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4df, 1.85);
    keyLight.position.set(7, 15, 9);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 42;
    keyLight.shadow.camera.left = -14;
    keyLight.shadow.camera.right = 14;
    keyLight.shadow.camera.top = 14;
    keyLight.shadow.camera.bottom = -14;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x8bae66, 0.85);
    rimLight.position.set(-10, 7, -10);
    scene.add(rimLight);

    const ledPointLight = new THREE.PointLight(0xfb7185, 0.45, 7, 1.8);
    ledPointLight.position.set(3.6, 1.0, -2.1);
    scene.add(ledPointLight);

    // Track disposable textures/geometries/materials & interactive component buckets
    const disposables = [];
    const track = (obj) => {
      disposables.push(obj);
      return obj;
    };

    // Subtle bench ground shadow catcher + radial grid ring
    const floorGeo = track(new THREE.PlaneGeometry(60, 60));
    const floorMat = track(new THREE.ShadowMaterial({ color: 0x050705, opacity: 0.55 }));
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.9;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const gridHelper = track(new THREE.GridHelper(32, 32, 0x2f392d, 0x20271f));
    gridHelper.position.y = -0.89;
    scene.add(gridHelper);

    const componentGroups = new Map();
    const interactiveMeshes = [];
    const wireGroups = new Map();

    const registerCompMesh = (mesh, compId) => {
      mesh.userData.compId = compId;
      interactiveMeshes.push(mesh);
      return mesh;
    };

    const getBucket = (compId) => {
      if (!componentGroups.has(compId)) {
        componentGroups.set(compId, []);
      }
      return componentGroups.get(compId);
    };

    const registerHighlightMat = (compId, mat, baseEmissiveHex = 0x000000, baseEmissiveIntensity = 0) => {
      mat.transparent = true;
      mat.userData.baseOpacity = mat.opacity ?? 1;
      mat.userData.baseEmissive = new THREE.Color(baseEmissiveHex);
      mat.userData.baseEmissiveIntensity = baseEmissiveIntensity;
      getBucket(compId).push(mat);
      return track(mat);
    };

    // =========================================================================
    // 1. COMPACT DOUBLE 830-POINT WHITE BREADBOARD BASE
    // =========================================================================
    const bbGroup = new THREE.Group();
    const bbTex = track(createBreadboardTopTexture());
    const bbBodyGeo = track(createRoundedSlabGeometry(11.8, 10.2, 0.78, 0.32));
    const bbSideMat = track(
      new THREE.MeshStandardMaterial({ color: 0xdedcd3, roughness: 0.55, metalness: 0.04 })
    );
    const bbBodyMesh = new THREE.Mesh(bbBodyGeo, bbSideMat);
    bbBodyMesh.position.y = -0.05;
    bbBodyMesh.castShadow = true;
    bbBodyMesh.receiveShadow = true;
    bbGroup.add(bbBodyMesh);

    const bbTopGeo = track(new THREE.PlaneGeometry(11.5, 9.9));
    const bbTopMat = track(
      new THREE.MeshStandardMaterial({ map: bbTex, roughness: 0.6, metalness: 0.02 })
    );
    const bbTopMesh = new THREE.Mesh(bbTopGeo, bbTopMat);
    bbTopMesh.rotation.x = -Math.PI / 2;
    bbTopMesh.position.y = 0.005;
    bbTopMesh.receiveShadow = true;
    bbGroup.add(bbTopMesh);

    // Two recessed center divider strips
    const channelGeo = track(new THREE.BoxGeometry(11.0, 0.04, 0.42));
    const channelMat = track(new THREE.MeshStandardMaterial({ color: 0xcbc9be, roughness: 0.7 }));
    [-2.5, 2.55].forEach((zPos) => {
      const ch = new THREE.Mesh(channelGeo, channelMat);
      ch.position.set(0, 0.0, zPos);
      ch.receiveShadow = true;
      bbGroup.add(ch);
    });

    scene.add(bbGroup);

    // Shared Metallic & Dupont Materials
    const goldMat = track(new THREE.MeshStandardMaterial({ color: 0xd9b86c, metalness: 0.85, roughness: 0.28 }));
    const silverMat = track(new THREE.MeshStandardMaterial({ color: 0xd8dcd4, metalness: 0.88, roughness: 0.24 }));
    const dupontMat = track(new THREE.MeshStandardMaterial({ color: 0x1a1d19, roughness: 0.7, metalness: 0.08 }));

    // =========================================================================
    // 2. DOIT ESP32 DEVKIT V1 (Left half, elevated on headers across Z=-2.5)
    // =========================================================================
    const espGroup = new THREE.Group();
    espGroup.position.set(-2.6, 0.68, -2.5);

    const espPcbTex = track(createEspPcbTexture());
    const espPcbMat = registerHighlightMat(
      1,
      new THREE.MeshStandardMaterial({ map: espPcbTex, roughness: 0.58, metalness: 0.1 })
    );
    const espPcbGeo = track(new THREE.BoxGeometry(5.2, 0.14, 2.8));
    const espPcbMesh = registerCompMesh(new THREE.Mesh(espPcbGeo, espPcbMat), 1);
    espPcbMesh.castShadow = true;
    espPcbMesh.receiveShadow = true;
    espGroup.add(espPcbMesh);

    // Twin black plastic header strips + 30 gold pins descending into breadboard
    const hdrStripGeo = track(new THREE.BoxGeometry(4.3, 0.16, 0.22));
    [-1.18, 1.18].forEach((zOff) => {
      const strip = registerCompMesh(new THREE.Mesh(hdrStripGeo, dupontMat), 1);
      strip.position.set(0, -0.15, zOff);
      espGroup.add(strip);
    });
    const pinGeo = track(new THREE.CylinderGeometry(0.035, 0.035, 0.68, 8));
    for (let i = 0; i < 15; i++) {
      const xOff = -2.0 + i * 0.285;
      [-1.18, 1.18].forEach((zOff) => {
        const pin = new THREE.Mesh(pinGeo, goldMat);
        pin.position.set(xOff, -0.34, zOff);
        espGroup.add(pin);
      });
    }

    // Raised brushed silver RF metal shield ("ESP32-WROOM-32")
    const shieldTex = track(createEspShieldTexture());
    const shieldMat = registerHighlightMat(
      1,
      new THREE.MeshStandardMaterial({
        map: shieldTex,
        metalness: 0.82,
        roughness: 0.28,
      })
    );
    const shieldGeo = track(new THREE.BoxGeometry(1.9, 0.34, 1.8));
    const shieldMesh = registerCompMesh(new THREE.Mesh(shieldGeo, shieldMat), 1);
    shieldMesh.position.set(0.75, 0.24, 0);
    shieldMesh.castShadow = true;
    espGroup.add(shieldMesh);

    // Silver Micro-USB Port protruding from LEFT edge
    const usbGeo = track(new THREE.BoxGeometry(0.62, 0.26, 0.82));
    const usbMesh = registerCompMesh(new THREE.Mesh(usbGeo, silverMat), 1);
    usbMesh.position.set(-2.65, 0.18, 0);
    usbMesh.castShadow = true;
    espGroup.add(usbMesh);

    // EN & BOOT micro tactile buttons + small red power LED
    const microBtnGeo = track(new THREE.BoxGeometry(0.32, 0.12, 0.26));
    [-0.68, 0.68].forEach((zOff) => {
      const b = registerCompMesh(new THREE.Mesh(microBtnGeo, silverMat), 1);
      b.position.set(-2.05, 0.12, zOff);
      espGroup.add(b);
    });
    const pwrLedMat = track(
      new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0xe11d48, emissiveIntensity: 1.4 })
    );
    const pwrLed = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.08, 0.1)), pwrLedMat);
    pwrLed.position.set(-1.35, 0.11, 0.55);
    espGroup.add(pwrLed);

    scene.add(espGroup);

    // =========================================================================
    // 3. DHT11 SENSOR (Off-board, BOTTOM-LEFT, tucked closer)
    // =========================================================================
    const dhtGroup = new THREE.Group();
    dhtGroup.position.set(-3.1, -0.42, 6.25);
    dhtGroup.rotation.y = 0.26;
    dhtGroup.rotation.x = -0.14;

    const dhtPcbMat = registerHighlightMat(
      2,
      new THREE.MeshStandardMaterial({ color: 0x263f22, roughness: 0.58 })
    );
    const dhtPcb = registerCompMesh(
      new THREE.Mesh(track(new THREE.BoxGeometry(1.8, 0.14, 2.2)), dhtPcbMat),
      2
    );
    dhtPcb.castShadow = true;
    dhtGroup.add(dhtPcb);

    const dhtTex = track(createDhtGridTexture());
    const dhtCubeMat = registerHighlightMat(
      2,
      new THREE.MeshStandardMaterial({ map: dhtTex, roughness: 0.45 })
    );
    const dhtCube = registerCompMesh(
      new THREE.Mesh(track(new THREE.BoxGeometry(1.35, 0.68, 1.55)), dhtCubeMat),
      2
    );
    dhtCube.position.set(-0.08, 0.41, 0.12);
    dhtCube.castShadow = true;
    dhtGroup.add(dhtCube);

    // 3 Right-angle header pins + Dupont block on back edge
    const dhtHeader = registerCompMesh(
      new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 0.24, 0.45)), dupontMat),
      2
    );
    dhtHeader.position.set(0.05, 0.18, -1.05);
    dhtGroup.add(dhtHeader);

    [-0.28, 0, 0.28].forEach((xOff) => {
      const p = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8)), silverMat);
      p.rotation.x = Math.PI / 2;
      p.position.set(xOff + 0.05, 0.18, -1.25);
      dhtGroup.add(p);
    });

    scene.add(dhtGroup);

    // =========================================================================
    // 4. HW-080 MOISTURE PROBE (Off-board, close to compact RIGHT edge)
    // =========================================================================
    const probeGroup = new THREE.Group();
    probeGroup.position.set(7.25, -0.35, 1.6);
    probeGroup.rotation.y = -0.06;

    // Black 2-pin connector housing at top of probe
    const probeHeadMat = registerHighlightMat(
      3,
      new THREE.MeshStandardMaterial({ color: 0x1a1e1a, roughness: 0.62 })
    );
    const probeHead = registerCompMesh(
      new THREE.Mesh(track(new THREE.BoxGeometry(1.3, 0.42, 1.15)), probeHeadMat),
      3
    );
    probeHead.position.set(0, 0.24, -2.5);
    probeHead.castShadow = true;
    probeGroup.add(probeHead);

    // Probe Yoke PCB Collar
    const probeYokeMat = registerHighlightMat(
      3,
      new THREE.MeshStandardMaterial({ color: 0x263423, roughness: 0.55 })
    );
    const probeYoke = registerCompMesh(
      new THREE.Mesh(track(new THREE.BoxGeometry(1.55, 0.2, 1.05)), probeYokeMat),
      3
    );
    probeYoke.position.set(0, 0.05, -1.55);
    probeYoke.castShadow = true;
    probeGroup.add(probeYoke);

    // Tapered Dual Metallic Fork Blades
    const forkShape = new THREE.Shape();
    forkShape.moveTo(-0.22, 0);
    forkShape.lineTo(0.22, 0);
    forkShape.lineTo(0.2, 3.85);
    forkShape.lineTo(0, 4.45);
    forkShape.lineTo(-0.2, 3.85);
    forkShape.closePath();

    const forkBladeGeo = track(
      new THREE.ExtrudeGeometry(forkShape, {
        depth: 0.14,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.02,
        bevelSegments: 2,
      })
    );
    forkBladeGeo.rotateX(Math.PI / 2);

    const forkMetalMat = registerHighlightMat(
      3,
      new THREE.MeshStandardMaterial({ color: 0xd0d4cc, metalness: 0.88, roughness: 0.22 })
    );
    [-0.42, 0.42].forEach((xOff) => {
      const blade = registerCompMesh(new THREE.Mesh(forkBladeGeo, forkMetalMat), 3);
      blade.position.set(xOff, 0.06, -1.15);
      blade.castShadow = true;
      probeGroup.add(blade);
    });

    // Divider Resistor on upper breadboard for probe (D32 -> D34)
    const probeResTex = track(createResistorTexture(["#7c3aed", "#ca8a04", "#92400e"]));
    const probeResMat = registerHighlightMat(
      3,
      new THREE.MeshStandardMaterial({ map: probeResTex, roughness: 0.45 })
    );
    const probeRes = registerCompMesh(
      new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.11, 0.56, 12)), probeResMat),
      3
    );
    probeRes.rotation.z = Math.PI / 2;
    probeRes.position.set(0.85, 0.22, -3.68);
    scene.add(probeRes);

    scene.add(probeGroup);

    // =========================================================================
    // 5. RED WARNING LED + AXIAL RESISTOR (Upper-middle/right of ESP32)
    // =========================================================================
    const ledGroup = new THREE.Group();
    ledGroup.position.set(3.6, 0, -2.1);

    // Thin metallic legs
    [-0.14, 0.14].forEach((xOff) => {
      const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 8)), silverMat);
      leg.position.set(xOff, 0.25, 0);
      ledGroup.add(leg);
    });

    const ledMat = registerHighlightMat(
      4,
      new THREE.MeshPhysicalMaterial({
        color: 0xe11d48,
        emissive: 0xfb7185,
        emissiveIntensity: 0.45,
        roughness: 0.18,
        metalness: 0.05,
        transparent: true,
        opacity: 0.88,
      }),
      0xfb7185,
      0.45
    );

    const ledRim = registerCompMesh(
      new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.34, 0.14, 24)), ledMat),
      4
    );
    ledRim.position.y = 0.48;
    ledGroup.add(ledRim);

    const ledShaft = registerCompMesh(
      new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.28, 0.34, 24)), ledMat),
      4
    );
    ledShaft.position.y = 0.68;
    ledShaft.castShadow = true;
    ledGroup.add(ledShaft);

    const ledDome = registerCompMesh(
      new THREE.Mesh(track(new THREE.SphereGeometry(0.28, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2)), ledMat),
      4
    );
    ledDome.position.y = 0.85;
    ledDome.castShadow = true;
    ledGroup.add(ledDome);

    // 220-330 Ohm Axial Resistor horizontally beside LED
    const resTex = track(createResistorTexture(["#dc2626", "#dc2626", "#78350f", "#ca8a04"]));
    const resBodyMat = registerHighlightMat(
      4,
      new THREE.MeshStandardMaterial({ map: resTex, roughness: 0.45 })
    );
    const resBody = registerCompMesh(
      new THREE.Mesh(track(new THREE.CylinderGeometry(0.13, 0.13, 0.72, 14)), resBodyMat),
      4
    );
    resBody.rotation.z = Math.PI / 2;
    resBody.position.set(-1.35, 0.24, -1.05);
    resBody.castShadow = true;
    ledGroup.add(resBody);

    // Axial leads dropping into breadboard holes
    [-1.9, -0.8].forEach((xOff) => {
      const lead = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.025, 0.26, 8)), silverMat);
      lead.position.set(xOff, 0.12, -1.05);
      ledGroup.add(lead);
    });
    const leadTopBar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.025, 1.12, 8)), silverMat);
    leadTopBar.rotation.z = Math.PI / 2;
    leadTopBar.position.set(-1.35, 0.24, -1.05);
    ledGroup.add(leadTopBar);

    scene.add(ledGroup);

    // =========================================================================
    // 6. TWO TACTILE PUSH BUTTONS SIDE BY SIDE (Lower-middle breadboard)
    // =========================================================================
    const buildTactileButton = (compId, xPos, zPos, capAccentColor) => {
      const g = new THREE.Group();
      g.position.set(xPos, 0, zPos);

      const baseMat = registerHighlightMat(
        compId,
        new THREE.MeshStandardMaterial({ color: 0x1e221e, roughness: 0.6 })
      );
      const base = registerCompMesh(
        new THREE.Mesh(track(new THREE.BoxGeometry(0.98, 0.4, 0.98)), baseMat),
        compId
      );
      base.position.y = 0.22;
      base.castShadow = true;
      g.add(base);

      const bezel = registerCompMesh(
        new THREE.Mesh(track(new THREE.BoxGeometry(0.84, 0.06, 0.84)), silverMat),
        compId
      );
      bezel.position.y = 0.43;
      g.add(bezel);

      const plungerMat = registerHighlightMat(
        compId,
        new THREE.MeshStandardMaterial({ color: 0x151815, roughness: 0.45 })
      );
      const plunger = registerCompMesh(
        new THREE.Mesh(track(new THREE.CylinderGeometry(0.26, 0.28, 0.24, 20)), plungerMat),
        compId
      );
      plunger.position.y = 0.56;
      plunger.castShadow = true;
      g.add(plunger);

      const capRingMat = registerHighlightMat(
        compId,
        new THREE.MeshStandardMaterial({ color: capAccentColor, roughness: 0.4 })
      );
      const capRing = registerCompMesh(
        new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 16)), capRingMat),
        compId
      );
      capRing.position.y = 0.69;
      g.add(capRing);

      // 4 tactile switch legs into breadboard
      [
        [-0.44, -0.44],
        [0.44, -0.44],
        [-0.44, 0.44],
        [0.44, 0.44],
      ].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.2, 0.08)), silverMat);
        leg.position.set(lx, 0.08, lz);
        g.add(leg);
      });

      scene.add(g);
    };

    buildTactileButton(5, 1.35, 2.55, 0x8bae66); // Push Button 1 (Count Bag - Sage cap)
    buildTactileButton(6, 3.45, 2.55, 0xebd5ab); // Push Button 2 (Send Alert - Sand cap)

    // =========================================================================
    // 7. 3D CURVED JUMPER WIRES (TubeGeometry along CatmullRomCurve3)
    // =========================================================================
    const addJumperWire = (compId, colorHex, pointsArr) => {
      const vecs = pointsArr.map((p) => new THREE.Vector3(...p));
      const curve = new THREE.CatmullRomCurve3(vecs);
      const tubeGeo = track(new THREE.TubeGeometry(curve, 36, 0.068, 10, false));
      const mat = track(
        new THREE.MeshStandardMaterial({
          color: colorHex,
          roughness: 0.42,
          metalness: 0.08,
          transparent: true,
          opacity: 0.92,
        })
      );
      mat.userData.baseColor = new THREE.Color(colorHex);
      const wireMesh = registerCompMesh(new THREE.Mesh(tubeGeo, mat), compId);
      wireMesh.castShadow = true;

      // Dupont pin boots at start and end points
      const bootGeo = track(new THREE.BoxGeometry(0.18, 0.28, 0.18));
      const startBoot = new THREE.Mesh(bootGeo, dupontMat);
      startBoot.position.copy(vecs[0]).setY(vecs[0].y + 0.06);
      const endBoot = new THREE.Mesh(bootGeo, dupontMat);
      endBoot.position.copy(vecs[vecs.length - 1]).setY(vecs[vecs.length - 1].y + 0.06);

      if (!wireGroups.has(compId)) wireGroups.set(compId, []);
      wireGroups.get(compId).push(mat);

      scene.add(wireMesh, startBoot, endBoot);
    };

    // #1 ESP32 Power Rail Jumpers (Beige & Black)
    addJumperWire(1, 0xdfd0ab, [
      [-4.3, 0.05, -3.68],
      [-4.5, 0.9, -4.1],
      [-4.1, 0.05, -4.52],
    ]);
    addJumperWire(1, 0x262925, [
      [-1.8, 0.05, -1.3],
      [-2.1, 1.2, 1.8],
      [-3.8, 0.05, 4.52],
    ]);

    // #2 DHT11 Sensor Jumpers (Brown, Black, Blue) from off-board bottom-left up to board
    addJumperWire(2, 0x7c5338, [
      [-3.05, -0.25, 5.12],
      [-2.85, 0.65, 4.85],
      [-2.8, 0.05, 4.65],
    ]);
    addJumperWire(2, 0x252825, [
      [-3.37, -0.25, 5.2],
      [-2.45, 0.85, 4.75],
      [-2.2, 0.05, 4.52],
    ]);
    addJumperWire(2, 0x3b74b8, [
      [-3.68, -0.25, 5.28],
      [-1.7, 1.75, 2.0],
      [-1.35, 0.05, -1.3],
    ]);

    // #3 HW-080 Probe Jumpers (Blue & Grey) arching cleanly from right off-board probe
    addJumperWire(3, 0x3b74b8, [
      [6.9, -0.1, -1.35],
      [4.8, 2.45, -2.5],
      [1.9, 1.9, -3.3],
      [0.6, 0.05, -3.68],
    ]);
    addJumperWire(3, 0x9ca3af, [
      [7.6, -0.1, -1.35],
      [5.8, 2.05, -2.85],
      [4.4, 1.4, -4.15],
      [4.1, 0.05, -4.52],
    ]);

    // #4 Red Warning LED & Resistor Jumpers (Orange, Brown-Orange, Black)
    addJumperWire(4, 0xd98245, [
      [-2.35, 0.05, -3.68],
      [-0.4, 1.25, -4.0],
      [1.7, 0.05, -3.15],
    ]);
    addJumperWire(4, 0xa8603a, [
      [2.8, 0.05, -3.15],
      [3.15, 0.7, -2.65],
      [3.46, 0.05, -2.1],
    ]);
    addJumperWire(4, 0x262925, [
      [3.74, 0.05, -2.1],
      [4.1, 0.95, -3.35],
      [3.85, 0.05, -4.52],
    ]);

    // #5 Push Button 1 Jumpers (Grey & Black)
    addJumperWire(5, 0xa4abb3, [
      [-0.75, 0.05, -1.3],
      [0.2, 1.35, 0.45],
      [0.91, 0.05, 2.11],
    ]);
    addJumperWire(5, 0x262925, [
      [1.79, 0.05, 2.99],
      [1.5, 0.7, 3.8],
      [1.05, 0.05, 4.52],
    ]);

    // #6 Push Button 2 Jumpers (Beige & Black)
    addJumperWire(6, 0xdfd0ab, [
      [-0.45, 0.05, -1.3],
      [1.5, 1.5, 0.55],
      [3.01, 0.05, 2.11],
    ]);
    addJumperWire(6, 0x262925, [
      [3.89, 0.05, 2.99],
      [3.6, 0.7, 3.8],
      [3.15, 0.05, 4.52],
    ]);

    // Raycaster for direct 3D clicks on meshes & wires
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = null;

    const handlePointerDown = (e) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerUp = (e) => {
      if (!pointerDownPos) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      pointerDownPos = null;
      if (dist > 6) return; // Was a drag-orbit, not a click

      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      if (hits.length > 0 && hits[0].object.userData.compId) {
        stateRef.current.onSelect(hits[0].object.userData.compId);
      }
    };

    const handlePointerMove = (e) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      renderer.domElement.style.cursor = hits.length > 0 ? "pointer" : "grab";
    };

    renderer.domElement.addEventListener("pointerdown", handlePointerDown);
    renderer.domElement.addEventListener("pointerup", handlePointerUp);
    renderer.domElement.addEventListener("pointermove", handlePointerMove);

    // Responsive ResizeObserver
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = entry.contentRect.width;
        const h = entry.contentRect.height;
        if (w > 0 && h > 0) {
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
      }
    });
    resizeObserver.observe(container);

    // Camera transition helpers exposed to parent buttons & component selection
    sceneApiRef.current = {
      runCameraCommand(type) {
        if (type === "reset") {
          animGoal = {
            target: new THREE.Vector3(...DEFAULT_CAM_TARGET),
            position: new THREE.Vector3(...DEFAULT_CAM_POS),
          };
        } else if (type === "zoomIn" || type === "zoomOut") {
          const offset = camera.position.clone().sub(controls.target);
          const scale = type === "zoomIn" ? 0.8 : 1.25;
          const nextDist = THREE.MathUtils.clamp(offset.length() * scale, 6.0, 24);
          offset.setLength(nextDist);
          animGoal = {
            target: controls.target.clone(),
            position: controls.target.clone().add(offset),
          };
        }
      },
      focusOnComponent(focusCoords) {
        // Gentle target nudge keeping the full bench nicely framed
        const base = new THREE.Vector3(...DEFAULT_CAM_TARGET);
        const focus = new THREE.Vector3(...focusCoords);
        const blendedTarget = base.lerp(focus, 0.35);
        animGoal = {
          target: blendedTarget,
          position: null,
        };
      },
    };

    // Main Render & Animation Loop
    let rafId = 0;
    const tempVec = new THREE.Vector3();
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const { selectedId: curSel, activeFilter: curFilter, components: curComps } = stateRef.current;

      // Smoothly lerp camera / controls when triggered by click or toolbar
      if (animGoal) {
        controls.target.lerp(animGoal.target, 0.08);
        if (animGoal.position) {
          camera.position.lerp(animGoal.position, 0.08);
        }
        const targetDone = controls.target.distanceTo(animGoal.target) < 0.02;
        const posDone = !animGoal.position || camera.position.distanceTo(animGoal.position) < 0.05;
        if (targetDone && posDone) animGoal = null;
      }

      controls.update();

      // Pulse selected component + LED glow + jumper wire emphasis
      const pulse = 0.5 + 0.5 * Math.sin(t * 3.5);
      ledPointLight.intensity = curSel === 4 ? 1.7 + pulse * 0.9 : 0.4;

      componentGroups.forEach((mats, compId) => {
        const comp = curComps.find((c) => c.id === compId);
        const visibleByFilter =
          curFilter === "all" || (comp && comp.filterGroups.includes(curFilter));
        const isSel = curSel === compId;

        mats.forEach((mat) => {
          if (isSel) {
            const hlColor = compId === 4 ? 0xfb7185 : comp?.badgeTone === "sand" ? 0xebd5ab : 0x8bae66;
            mat.emissive.setHex(hlColor);
            mat.emissiveIntensity = compId === 4 ? 0.8 + pulse * 0.5 : 0.18 + pulse * 0.16;
          } else {
            mat.emissive.copy(mat.userData.baseEmissive);
            mat.emissiveIntensity = mat.userData.baseEmissiveIntensity;
          }
          mat.opacity = visibleByFilter ? mat.userData.baseOpacity : 0.28;
          mat.depthWrite = visibleByFilter;
        });
      });

      wireGroups.forEach((mats, compId) => {
        const isSel = curSel === compId;
        const isHub = curSel === 1;
        mats.forEach((mat) => {
          if (isSel) {
            mat.opacity = 1;
            mat.emissive.copy(mat.userData.baseColor);
            mat.emissiveIntensity = 0.3 + pulse * 0.18;
          } else if (isHub) {
            mat.opacity = 0.82;
            mat.emissive.setHex(0x000000);
            mat.emissiveIntensity = 0;
          } else {
            mat.opacity = 0.24;
            mat.emissive.setHex(0x000000);
            mat.emissiveIntensity = 0;
          }
        });
      });

      renderer.render(scene, camera);

      // Update projected 2D HTML/CSS numbered badges (1–6) so they always face camera cleanly
      curComps.forEach((comp) => {
        const el = badgeRefs.current[comp.id];
        if (!el) return;
        tempVec.set(...comp.anchor3D).project(camera);
        if (tempVec.z > 1) {
          el.style.opacity = "0";
          return;
        }
        const xPct = (tempVec.x * 0.5 + 0.5) * 100;
        const yPct = (-tempVec.y * 0.5 + 0.5) * 100;
        el.style.left = `${xPct}%`;
        el.style.top = `${yPct}%`;
        const matches = curFilter === "all" || comp.filterGroups.includes(curFilter);
        el.style.opacity = matches ? "1" : "0.3";
      });
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointerdown", handlePointerDown);
      renderer.domElement.removeEventListener("pointerup", handlePointerUp);
      renderer.domElement.removeEventListener("pointermove", handlePointerMove);
      controls.dispose();
      scene.traverse((obj) => {
        if (obj.geometry && typeof obj.geometry.dispose === "function") {
          obj.geometry.dispose();
        }
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            if (m?.map?.dispose) m.map.dispose();
            if (m?.dispose) m.dispose();
          });
        }
      });
      disposables.forEach((d) => d?.dispose && d.dispose());
      renderer.renderLists?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneApiRef.current = null;
    };
  }, []);

  const selected = components.find((c) => c.id === selectedId) || components[0];

  return (
    <div className="relative w-full overflow-hidden rounded-xl border border-[#2F392D] bg-[#141913] h-[420px] sm:h-[460px]">
      {/* Selected Component Overlay Badge */}
      <div className="pointer-events-none absolute left-3.5 top-3.5 z-20 flex items-center gap-2 rounded-full border border-[#2F392D] bg-[#1B211A]/90 px-3 py-1 text-xs font-medium text-[#EBD5AB] backdrop-blur-sm">
        <span className="h-2 w-2 rounded-full bg-[#8BAE66]" />
        <span>
          #{selected.id} · {selected.name}
        </span>
      </div>

      {/* Interactive WebGL Canvas Mount */}
      <div ref={containerRef} className="h-full w-full" />

      {/* Projected 2D Numbered Pin Badges (1–6) */}
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        {components.map((comp) => {
          const active = comp.id === selectedId;
          const toneStyle =
            comp.badgeTone === "rose"
              ? active
                ? "border-white bg-[#e11d48] text-white shadow-[0_0_16px_rgba(251,113,133,0.85)]"
                : "border-[#fda4af] bg-[#9f1239]/90 text-white"
              : comp.badgeTone === "sand"
              ? active
                ? "border-white bg-[#628141] text-white shadow-[0_0_16px_rgba(235,213,171,0.75)]"
                : "border-[#EBD5AB] bg-[#222921]/90 text-[#EBD5AB]"
              : active
              ? "border-white bg-[#628141] text-white shadow-[0_0_16px_rgba(139,174,102,0.85)]"
              : "border-[#8BAE66] bg-[#222921]/90 text-[#8BAE66]";

          return (
            <button
              key={comp.id}
              ref={(node) => {
                badgeRefs.current[comp.id] = node;
              }}
              type="button"
              onClick={() => onSelect(comp.id)}
              title={`${comp.id}. ${comp.name}`}
              style={{ left: "50%", top: "50%", transform: "translate(-50%, -50%)" }}
              className={`pointer-events-auto absolute flex h-7 w-7 items-center justify-center rounded-full border-2 font-mono text-xs font-extrabold transition-transform duration-150 hover:scale-115 ${toneStyle} ${
                active ? "scale-115 ring-4 ring-[#8BAE66]/35" : ""
              }`}
            >
              {comp.id}
            </button>
          );
        })}
      </div>
    </div>
  );
}
