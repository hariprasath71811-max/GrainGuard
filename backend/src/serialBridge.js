import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/**
 * Lists available COM ports on Windows using .NET SerialPort without native addons.
 */
export async function listComPorts() {
  if (process.platform !== 'win32') {
    return [];
  }
  try {
    const { stdout } = await execFileAsync('powershell.exe', [
      '-NoProfile',
      '-Command',
      '[System.IO.Ports.SerialPort]::GetPortNames() | Sort-Object',
    ]);
    return stdout
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function createSerialBridge({ onLine, onStatus }) {
  let child = null;
  let state = {
    connected: false,
    port: null,
    baudRate: 115200,
    lastError: null,
  };

  function emitState() {
    if (onStatus) onStatus({ ...state });
  }

  function stop() {
    if (child) {
      child.kill();
      child = null;
    }
    state = { ...state, connected: false };
    emitState();
  }

  function start(port, baudRate = 115200) {
    if (!port || !/^COM\d+$/i.test(port.trim())) {
      throw new Error('Invalid COM port name (expected e.g. COM3)');
    }
    stop();

    const cleanPort = port.trim().toUpperCase();
    const safeBaud = Number(baudRate) || 115200;

    const psScript = `
      $port = New-Object System.IO.Ports.SerialPort "${cleanPort}", ${safeBaud}, "None", 8, "One"
      $port.ReadTimeout = 1000
      $port.DtrEnable = $false
      $port.RtsEnable = $false
      $port.Open()
      Write-Output "__SERIAL_OPEN__"
      try {
        while ($port.IsOpen) {
          try {
            $line = $port.ReadLine()
            if ($line) { Write-Output $line }
          } catch [System.TimeoutException] {
          }
        }
      } finally {
        if ($port.IsOpen) { $port.Close() }
      }
    `;

    state = { connected: false, port: cleanPort, baudRate: safeBaud, lastError: null };
    child = spawn('powershell.exe', ['-NoProfile', '-Command', psScript], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let buffer = '';
    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const trimmed = rawLine.trim();
        if (!trimmed) continue;
        if (trimmed === '__SERIAL_OPEN__') {
          state = { ...state, connected: true, lastError: null };
          emitState();
          continue;
        }
        if (onLine) onLine(trimmed);
      }
    });

    child.stderr.on('data', (chunk) => {
      const errMsg = chunk.toString('utf8').trim();
      if (errMsg) {
        state = { ...state, lastError: errMsg };
        emitState();
      }
    });

    child.on('exit', () => {
      child = null;
      if (state.connected) {
        state = { ...state, connected: false };
        emitState();
      }
    });

    emitState();
    return { ...state };
  }

  return {
    start,
    stop,
    getState: () => ({ ...state }),
  };
}
