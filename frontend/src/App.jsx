import React, { useEffect, useRef, useState } from 'react';
import Navbar from './components/Navbar.jsx';
import HomeView from './components/HomeView.jsx';
import DashboardView from './components/DashboardView.jsx';
import NotificationsView from './components/NotificationsView.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import Hardware from './components/Hardware.jsx';

function getPageFromPath(pathname) {
  const clean = pathname.replace(/\/+$/, '');
  if (clean === '/hardware') return 'hardware';
  if (clean === '/dashboard') return 'dashboard';
  if (clean === '/notifications') return 'notifications';
  return 'home';
}

const MAX_POINTS = 100;
const SETTINGS_STORAGE_KEY = 'grainguard_settings';

const DEFAULT_SETTINGS = {
  grainCrop: 'Paddy / Rice',
  safeMoistureThreshold: 14,
  rRefOhms: 4700,
  openMv: 3000,
  operationMode: 'AUTO',
  dryingAlertActive: false,
};

function loadSavedSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return { ...DEFAULT_SETTINGS, ...parsed };
    }
  } catch {
    // Ignore malformed localStorage
  }
  return null;
}

function persistSettingsLocally(nextSettings) {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(nextSettings));
  } catch {
    // Ignore storage quota errors
  }
}

export default function App() {
  const [activePage, setActivePage] = useState(() =>
    getPageFromPath(window.location.pathname)
  );
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [latest, setLatest] = useState(null);
  const [readings, setReadings] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [wsConnected, setWsConnected] = useState(false);

  const [settings, setSettings] = useState(() => loadSavedSettings() || DEFAULT_SETTINGS);
  const [batchStats, setBatchStats] = useState({
    totalBags: 0,
    wetBags: 0,
    avgMoisture: 0,
    peakMoisture: 0,
    lotName: 'Lot #A-01',
    lotSize: 100,
    inspectionMode: 'SAMPLE',
    recommendedSample: 10,
  });
  const [batchBanner, setBatchBanner] = useState('');
  const batchStatsRef = useRef({ totalBags: 0, wetBags: 0 });

  const [comPorts, setComPorts] = useState([]);
  const [selectedPort, setSelectedPort] = useState('');
  const [serialState, setSerialState] = useState({
    connected: false,
    port: null,
    baudRate: 115200,
    lastError: null,
  });

  async function refreshComPorts() {
    try {
      const res = await fetch('/api/serial/ports');
      if (!res.ok) return;
      const data = await res.json();
      setComPorts(data.ports || []);
      if (data.state) setSerialState(data.state);
      if (data.ports?.length > 0) {
        setSelectedPort((prev) => prev || data.ports[0]);
      }
    } catch {
      // Backend offline
    }
  }

  useEffect(() => {
    refreshComPorts();

    let ws;
    let reconnectTimer;
    let unmounted = false;

    function connectWs() {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}/ws`);

      ws.onopen = () => {
        if (!unmounted) setWsConnected(true);
      };

      ws.onclose = () => {
        if (unmounted) return;
        setWsConnected(false);
        reconnectTimer = setTimeout(connectWs, 2000);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'init') {
            setLatest(msg.data.latest || null);
            setReadings((msg.data.readings || []).slice(-MAX_POINTS));
            setAlerts(msg.data.alerts || []);
            if (msg.data.serial) setSerialState(msg.data.serial);
            if (msg.data.batchStats) {
              setBatchStats(msg.data.batchStats);
              batchStatsRef.current = {
                totalBags: msg.data.batchStats.totalBags ?? 0,
                wetBags: msg.data.batchStats.wetBags ?? 0,
              };
            }

            const localSaved = loadSavedSettings();
            if (localSaved) {
              const merged = {
                ...msg.data.settings,
                ...localSaved,
                dryingAlertActive:
                  msg.data.settings?.dryingAlertActive ?? localSaved.dryingAlertActive,
              };
              setSettings(merged);
              fetch('/api/settings', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(localSaved),
              }).catch(() => {});
            } else if (msg.data.settings) {
              setSettings(msg.data.settings);
            }
          } else if (msg.type === 'reading') {
            setLatest(msg.data);
            setReadings((prev) => [...prev.slice(-(MAX_POINTS - 1)), msg.data]);
          } else if (msg.type === 'alert') {
            setAlerts((prev) => [msg.data, ...prev.slice(0, 99)]);
          } else if (msg.type === 'alerts_cleared') {
            setAlerts([]);
          } else if (msg.type === 'settings') {
            setSettings(msg.data);
            persistSettingsLocally(msg.data);
          } else if (msg.type === 'serial_status') {
            setSerialState(msg.data);
          } else if (msg.type === 'batch_stats') {
            const prev = batchStatsRef.current;
            const nextTotal = msg.data?.totalBags ?? 0;
            const nextWet = msg.data?.wetBags ?? 0;
            batchStatsRef.current = { totalBags: nextTotal, wetBags: nextWet };
            setBatchStats(msg.data);
            if (nextTotal === 0) {
              setBatchBanner('Batch count reset to 0');
            } else if (nextWet > prev.wetBags) {
              setBatchBanner(`Wet bag #${nextWet} detected!`);
            } else if (nextTotal > prev.totalBags) {
              setBatchBanner(`Bag #${nextTotal} counted!`);
            }
          } else if (msg.type === 'batch_review_sent') {
            setBatchBanner(msg.data?.message || 'Sent Telegram Batch Summary!');
          }
        } catch {
          // Ignore invalid frame
        }
      };
    }

    connectWs();
    return () => {
      unmounted = true;
      clearTimeout(reconnectTimer);
      if (ws) ws.close();
    };
  }, []);

  async function handleToggleSerial() {
    if (serialState.connected) {
      await fetch('/api/serial/disconnect', { method: 'POST' });
      return;
    }
    if (!selectedPort) return;
    await fetch('/api/serial/connect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ port: selectedPort, baudRate: 115200 }),
    });
  }

  async function handleSimulate(mode) {
    await fetch('/api/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode }),
    });
  }

  async function handleToggleMode(mode) {
    const optimistic = { ...settings, operationMode: mode };
    setSettings(optimistic);
    persistSettingsLocally(optimistic);

    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operationMode: mode }),
    });
    if (res.ok) {
      const data = await res.json();
      setSettings(data.settings);
      persistSettingsLocally(data.settings);
    }
  }

  async function handleAlertControl() {
    const action = settings.dryingAlertActive ? 'silence' : 'trigger';
    const res = await fetch('/api/alert-control', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      const data = await res.json();
      setSettings(data.settings);
      persistSettingsLocally(data.settings);
    }
  }

  async function handleSaveSettings(nextSettings) {
    const optimistic = { ...settings, ...nextSettings };
    setSettings(optimistic);
    persistSettingsLocally(optimistic);
    setSettingsOpen(false);

    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextSettings),
      });
      if (res.ok) {
        const data = await res.json();
        setSettings(data.settings);
        persistSettingsLocally(data.settings);
      }
    } catch {
      // Keep localStorage persistence even if backend is temporarily offline
    }
  }

  async function handleClearAlerts() {
    await fetch('/api/alerts', { method: 'DELETE' });
    setAlerts([]);
  }

  function handleExportCsv() {
    window.location.href = '/api/readings/export.csv';
  }

  async function handleCountBag() {
    const res = await fetch('/api/bag-count', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        moisturePercent: latest?.moisturePercent ?? 0,
        status: latest?.status ?? 'DRY / AIR',
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.batchStats) setBatchStats(data.batchStats);
    }
  }

  async function handleResetBags() {
    const res = await fetch('/api/batch-reset', { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      if (data.batchStats) setBatchStats(data.batchStats);
    }
  }

  async function handleUpdateBatchConfig(partial) {
    setBatchStats((prev) => {
      const nextSize = Number(partial.lotSize) || prev.lotSize || 100;
      const rec =
        nextSize <= 10 ? nextSize : Math.min(nextSize, Math.max(5, Math.ceil(Math.sqrt(nextSize))));
      return { ...prev, ...partial, recommendedSample: rec };
    });
    const res = await fetch('/api/batch-config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(partial),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.batchStats) setBatchStats(data.batchStats);
    }
  }

  async function handleSendBatchSummary() {
    const res = await fetch('/api/batch-review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        crop: settings?.grainCrop,
        totalBags: batchStats?.totalBags ?? 0,
        wetBags: batchStats?.wetBags ?? 0,
        temperature: latest?.temperature ?? null,
        humidity: latest?.humidity ?? null,
        moisture:
          (batchStats?.peakMoisture ?? 0) > 0
            ? batchStats.peakMoisture
            : latest?.moisturePercent ?? 0,
        status: latest?.status ?? 'DRY / AIR',
      }),
    });
    return res.json();
  }

  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  const isRecentReading = Boolean(
    latest?.createdAt && nowMs - new Date(latest.createdAt).getTime() < 15000
  );

  const isProbeConnected = Boolean(
    serialState.connected ||
      (wsConnected && isRecentReading && latest?.source !== 'simulator')
  );

  useEffect(() => {
    const onPopState = () => {
      setActivePage(getPageFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  function handleNavigate(page) {
    setActivePage(page);
    const nextPath = page === 'home' ? '/' : `/${page}`;
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
  }

  return (
    <div className="min-h-screen bg-[#1B211A] text-white">
      <Navbar
        activePage={activePage}
        onNavigate={handleNavigate}
        onOpenSettings={() => setSettingsOpen(true)}
        alertCount={alerts.length}
      />

      {activePage === 'home' && (
        <HomeView onGoDashboard={() => handleNavigate('dashboard')} />
      )}

      {activePage === 'dashboard' && (
        <DashboardView
          latest={latest}
          readings={readings}
          settings={settings}
          batchStats={batchStats}
          batchBanner={batchBanner}
          onSetBatchBanner={setBatchBanner}
          serialState={serialState}
          comPorts={comPorts}
          selectedPort={selectedPort}
          onSelectPort={setSelectedPort}
          onRefreshPorts={refreshComPorts}
          onToggleSerial={handleToggleSerial}
          onSimulate={handleSimulate}
          onToggleMode={handleToggleMode}
          onAlertControl={handleAlertControl}
          onCountBag={handleCountBag}
          onResetBags={handleResetBags}
          onUpdateBatchConfig={handleUpdateBatchConfig}
          onSendBatchSummary={handleSendBatchSummary}
          isProbeConnected={isProbeConnected}
        />
      )}

      {activePage === 'hardware' && <Hardware />}

      {activePage === 'notifications' && (
        <NotificationsView
          alerts={alerts}
          onBack={() => handleNavigate('dashboard')}
          onClearAll={handleClearAlerts}
          onExportCsv={handleExportCsv}
        />
      )}

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
      />
    </div>
  );
}
