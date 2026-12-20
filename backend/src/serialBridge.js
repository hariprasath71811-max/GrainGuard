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
  let stopping = false;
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
    stopping = true;
    if (child) {
      child.kill();
      child = null;
    }
    state = { ...state, connected: false, lastError: null };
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
      $ErrorActionPreference = "Stop"
      $ProgressPreference = "SilentlyContinue"
      [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
      $port = New-Object System.IO.Ports.SerialPort "${cleanPort}", ${safeBaud}, "None", 8, "One"
      $port.ReadTimeout = 500
      $port.NewLine = "\`n"
      $port.DtrEnable = $false
      $port.RtsEnable = $false
      try {
        $port.Open()
        [Console]::Out.WriteLine("__SERIAL_OPEN__")
        [Console]::Out.Flush()
        while ($port.IsOpen) {
          try {
            $line = $port.ReadLine()
            if ($line) {
              [Console]::Out.WriteLine($line.Trim())
              [Console]::Out.Flush()
            }
          } catch [System.TimeoutException] {
          }
        }
      } catch {
        [Console]::Out.WriteLine("__SERIAL_ERROR__:" + $_.Exception.Message)
        [Console]::Out.Flush()
        exit 1
      } finally {
        if ($port -and $port.IsOpen) { $port.Close() }
      }
    `;

    const encoded = Buffer.from(psScript, 'utf16le').toString('base64');

    stopping = false;
    state = { connected: false, port: cleanPort, baudRate: safeBaud, lastError: null };
    child = spawn(
      'powershell.exe',
      ['-NoProfile', '-OutputFormat', 'Text', '-EncodedCommand', encoded],
      {
        stdio: ['ignore', 'pipe', 'pipe'],
      }
    );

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
        if (trimmed.startsWith('__SERIAL_ERROR__:')) {
          if (stopping) continue;
          const msg = trimmed.slice('__SERIAL_ERROR__:'.length).trim();
          state = { ...state, connected: false, lastError: msg || 'Failed to open serial port' };
          emitState();
          continue;
        }
        if (onLine) onLine(trimmed);
      }
    });

    let errBuffer = '';
    child.stderr.on('data', (chunk) => {
      if (stopping) return;
      errBuffer += chunk.toString('utf8');
      const stripped = errBuffer
        .replace(/#< CLIXML[\r\n]*/g, '')
        .replace(/<Objs[\s\S]*?<\/Objs>/g, '')
        .trim();
      if (stripped && !stripped.startsWith('<Objs') && !state.lastError) {
        state = { ...state, connected: false, lastError: stripped };
        emitState();
      }
    });

    child.on('exit', (code) => {
      child = null;
      if (stopping) {
        stopping = false;
        return;
      }
      if (state.connected || (code && code !== 0 && !state.lastError)) {
        state = {
          ...state,
          connected: false,
          lastError:
            state.lastError ||
            (code && code !== 0 ? `Serial bridge exited (${code})` : null),
        };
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
