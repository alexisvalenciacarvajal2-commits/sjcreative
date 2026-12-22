import { MachineStatus } from './types';

export interface SerialPortLike {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
}

export class LaserHardwareController {
  private serialPort: SerialPortLike | null = null;
  private serialWriter: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private serialReader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private serialLineBuffer = '';
  private okResolvers: Array<() => void> = [];
  private ws: WebSocket | null = null;

  private isPaused = false;
  private isAborted = false;
  private pauseResolvers: Array<() => void> = [];

  public onStatusChange?: (status: MachineStatus) => void;
  public onLog?: (msg: string, level?: 'info' | 'tx' | 'rx' | 'err') => void;
  public onProgress?: (sent: number, total: number) => void;

  public isSerialSupported(): boolean {
    return typeof navigator !== 'undefined' && 'serial' in navigator;
  }

  public isSerialConnected(): boolean {
    return this.serialPort !== null && this.serialWriter !== null;
  }

  public isWsConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  private log(msg: string, level: 'info' | 'tx' | 'rx' | 'err' = 'info') {
    this.onLog?.(msg, level);
  }

  // ==================== WEB SERIAL DIRECT COM ====================

  public async connectSerial(baudRate = 115200): Promise<boolean> {
    if (!this.isSerialSupported()) {
      this.log('Web Serial API no soportada en este navegador (usa Chrome/Edge escritorio o Puente WebSocket).', 'err');
      return false;
    }

    try {
      const navSerial = (navigator as any).serial;
      const port: SerialPortLike = await navSerial.requestPort();
      await port.open({ baudRate });
      this.serialPort = port;
      if (port.writable) {
        this.serialWriter = port.writable.getWriter();
      }
      this.startSerialReadLoop(port);
      this.onStatusChange?.('en_espera');
      this.log(`Puerto COM conectado vía Web Serial (${baudRate} bps).`, 'info');
      return true;
    } catch (err: any) {
      this.log(`Error conectando COM: ${err?.message || 'Cancelado por usuario'}`, 'err');
      this.onStatusChange?.('desconectado');
      return false;
    }
  }

  private async startSerialReadLoop(port: SerialPortLike) {
    if (!port.readable) return;
    const decoder = new TextDecoder();
    this.serialReader = port.readable.getReader();
    try {
      while (true) {
        const { value, done } = await this.serialReader.read();
        if (done) break;
        if (value) {
          this.serialLineBuffer += decoder.decode(value, { stream: true });
          const lines = this.serialLineBuffer.split(/\r?\n/);
          this.serialLineBuffer = lines.pop() || '';
          for (const line of lines) {
            const clean = line.trim();
            if (!clean) continue;
            this.log(`< ${clean}`, 'rx');
            if (clean.toLowerCase().startsWith('ok')) {
              const res = this.okResolvers.shift();
              res?.();
            } else if (clean.toLowerCase().includes('alarm') || clean.toLowerCase().includes('error')) {
              this.onStatusChange?.('alarma');
              const res = this.okResolvers.shift();
              res?.();
            }
          }
        }
      }
    } catch {
      // Closed
    }
  }

  public async disconnectSerial() {
    this.isAborted = true;
    try {
      await this.serialReader?.cancel();
      this.serialReader?.releaseLock();
    } catch {
      // Ignore
    }
    try {
      await this.serialWriter?.close();
      this.serialWriter?.releaseLock();
    } catch {
      // Ignore
    }
    try {
      await this.serialPort?.close();
    } catch {
      // Ignore
    }
    this.serialReader = null;
    this.serialWriter = null;
    this.serialPort = null;
    this.okResolvers.forEach((r) => r());
    this.okResolvers = [];
    this.onStatusChange?.(this.isWsConnected() ? 'en_espera' : 'desconectado');
    this.log('Puerto COM desconectado.', 'info');
  }

  private async writeSerialRaw(text: string): Promise<void> {
    if (!this.serialWriter) throw new Error('Puerto serial no conectado');
    const encoder = new TextEncoder();
    await this.serialWriter.write(encoder.encode(text));
  }

  private waitForSerialOk(timeoutMs = 8000): Promise<void> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(), timeoutMs);
      this.okResolvers.push(() => {
        clearTimeout(timer);
        resolve();
      });
    });
  }

  // ==================== WEBSOCKET / RUIDA BRIDGE ====================

  public connectWebSocket(url: string): Promise<boolean> {
    return new Promise((resolve) => {
      try {
        this.disconnectWebSocket(true);
        const socket = new WebSocket(url);
        const timeout = setTimeout(() => {
          if (socket.readyState !== WebSocket.OPEN) {
            socket.close();
            this.log(`Tiempo de espera agotado conectando a ${url}. Inicia scripts/laser_bridge.py en el PC del láser.`, 'err');
            resolve(false);
          }
        }, 3500);

        socket.onopen = () => {
          clearTimeout(timeout);
          this.ws = socket;
          this.onStatusChange?.('en_espera');
          this.log(`Conectado al Puente Ruida / Hardware (${url}).`, 'info');
          socket.send(JSON.stringify({ action: 'ping' }));
          resolve(true);
        };

        socket.onmessage = (evt) => {
          try {
            const payload = JSON.parse(String(evt.data));
            if (payload.type === 'progress') {
              this.onProgress?.(payload.sent, payload.total);
              if (payload.sent >= payload.total) {
                this.onStatusChange?.('en_espera');
              }
            } else if (payload.message) {
              this.log(`< [Bridge] ${payload.message}`, 'rx');
            }
          } catch {
            this.log(`< ${String(evt.data)}`, 'rx');
          }
        };

        socket.onerror = () => {
          clearTimeout(timeout);
          this.log(`No se detectó servidor WebSocket en ${url}.`, 'err');
          this.onStatusChange?.(this.isSerialConnected() ? 'en_espera' : 'desconectado');
          resolve(false);
        };

        socket.onclose = () => {
          if (this.ws === socket) {
            this.ws = null;
            this.onStatusChange?.(this.isSerialConnected() ? 'en_espera' : 'desconectado');
          }
        };
      } catch (err: any) {
        this.log(`URL WebSocket inválida: ${err?.message || url}`, 'err');
        resolve(false);
      }
    });
  }

  public disconnectWebSocket(silent = false) {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
      if (!silent) {
        this.log('Puente WebSocket desconectado.', 'info');
      }
    }
    if (!this.isSerialConnected()) {
      this.onStatusChange?.('desconectado');
    }
  }

  // ==================== COMMANDS & STREAMING ====================

  public async sendImmediateCommand(cmd: string): Promise<void> {
    this.log(`> ${cmd}`, 'tx');
    if (this.isSerialConnected()) {
      await this.writeSerialRaw(`${cmd}\n`);
      return;
    }
    if (this.isWsConnected() && this.ws) {
      this.ws.send(JSON.stringify({ action: 'command', command: cmd }));
      return;
    }
    throw new Error('Sin conexión física activa');
  }

  public async sendJog(axis: 'X' | 'Y', deltaMm: number, feedMmMin = 3000): Promise<void> {
    const cmd = `$J=G91 G21 ${axis}${deltaMm} F${Math.round(feedMmMin)}`;
    if (this.isSerialConnected() || this.isWsConnected()) {
      await this.sendImmediateCommand(cmd);
    } else {
      this.log(`[Simulación Local] Jog ${axis}${deltaMm >= 0 ? '+' : ''}${deltaMm}mm @ F${feedMmMin}`, 'tx');
    }
  }

  public async sendHome(): Promise<void> {
    if (this.isSerialConnected() || this.isWsConnected()) {
      await this.sendImmediateCommand('$H');
    } else {
      this.log('[Simulación Local] Home ($H -> X0 Y0)', 'tx');
    }
  }

  public async setOriginHere(): Promise<void> {
    const cmd = 'G92 X0 Y0';
    if (this.isSerialConnected() || this.isWsConnected()) {
      await this.sendImmediateCommand(cmd);
    } else {
      this.log('[Simulación Local] Origen de trabajo fijado aquí (G92 X0 Y0)', 'tx');
    }
  }

  public pause(): void {
    this.isPaused = true;
    this.onStatusChange?.('pausado');
    if (this.isSerialConnected()) {
      this.writeSerialRaw('!').catch(() => {});
    } else if (this.isWsConnected() && this.ws) {
      this.ws.send(JSON.stringify({ action: 'command', command: '!' }));
    }
    this.log('Trabajo PAUSADO (!).', 'info');
  }

  public resume(): void {
    this.isPaused = false;
    this.onStatusChange?.('cortando');
    if (this.isSerialConnected()) {
      this.writeSerialRaw('~').catch(() => {});
    } else if (this.isWsConnected() && this.ws) {
      this.ws.send(JSON.stringify({ action: 'command', command: '~' }));
    }
    this.pauseResolvers.forEach((r) => r());
    this.pauseResolvers = [];
    this.log('Trabajo REANUDADO (~).', 'info');
  }

  public emergencyStop(): void {
    this.isAborted = true;
    this.isPaused = false;
    this.pauseResolvers.forEach((r) => r());
    this.pauseResolvers = [];
    this.okResolvers.forEach((r) => r());
    this.okResolvers = [];
    this.onStatusChange?.('alarma');

    if (this.isSerialConnected()) {
      // GRBL Ctrl-X soft reset + M5 laser off + M112 halt
      this.writeSerialRaw('\x18\nM5\nM112\n').catch(() => {});
    }
    if (this.isWsConnected() && this.ws) {
      this.ws.send(JSON.stringify({ action: 'stop' }));
    }
    this.log('PARO DE EMERGENCIA ACTIVADO (M5 / Reset Ctrl-X).', 'err');
  }

  public async streamGCodeLines(
    lines: string[],
    modeLabel = 'CORTE'
  ): Promise<{ completed: boolean; sentCount: number }> {
    const executable = lines.filter((l) => l.trim().length > 0 && !l.trim().startsWith(';'));
    const total = executable.length;
    this.isAborted = false;
    this.isPaused = false;
    this.onStatusChange?.('cortando');
    this.log(`Iniciando envío [${modeLabel}]: ${total} bloques G-Code.`, 'info');

    // Bridge fast batch send if WebSocket connected and not serial
    if (!this.isSerialConnected() && this.isWsConnected() && this.ws) {
      this.ws.send(JSON.stringify({ action: 'job', gcode: executable.join('\n') }));
      return { completed: true, sentCount: total };
    }

    let sent = 0;
    for (const line of executable) {
      if (this.isAborted) {
        return { completed: false, sentCount: sent };
      }
      if (this.isPaused) {
        await new Promise<void>((resolve) => this.pauseResolvers.push(resolve));
        if (this.isAborted) return { completed: false, sentCount: sent };
      }

      if (this.isSerialConnected()) {
        await this.writeSerialRaw(`${line}\n`);
        await this.waitForSerialOk(6000);
      } else {
        // Offline / Head Simulation cadence
        await new Promise((r) => setTimeout(r, 12));
      }

      sent++;
      this.onProgress?.(sent, total);
    }

    this.onStatusChange?.(this.isSerialConnected() || this.isWsConnected() ? 'en_espera' : 'desconectado');
    this.log(`Trabajo [${modeLabel}] completado (${sent}/${total} bloques).`, 'info');
    return { completed: true, sentCount: sent };
  }
}
