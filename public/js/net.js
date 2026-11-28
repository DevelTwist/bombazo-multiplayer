// Conexión WebSocket con reconexión automática.
export class Net {
  constructor({ onMessage, onStatus }) {
    this.onMessage = onMessage;
    this.onStatus = onStatus;
    this.queue = [];
    this.retry = 0;
    this.connect();
  }

  url() {
    const custom = new URLSearchParams(location.search).get('server') || window.BOMBAZO_SERVER;
    if (custom) return custom.replace(/^http/, 'ws');
    return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`;
  }

  connect() {
    this.onStatus(this.retry ? 'reconnecting' : 'connecting');
    const ws = new WebSocket(this.url());
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      this.onStatus('online');
      for (const m of this.queue) ws.send(JSON.stringify(m));
      this.queue = [];
    };
    ws.onmessage = (ev) => {
      let m;
      try { m = JSON.parse(ev.data); } catch { return; }
      this.onMessage(m);
    };
    ws.onclose = (ev) => {
      this.onStatus('offline');
      this.retry++;
      // 1008 = el servidor nos ha cortado (demasiadas conexiones): esperar más antes de reintentar
      const wait = ev.code === 1008 ? 20000 : Math.min(5000, 600 * this.retry);
      setTimeout(() => this.connect(), wait);
    };
    ws.onerror = () => { /* onclose se encarga */ };
  }

  get open() { return this.ws && this.ws.readyState === 1; }

  send(m) {
    if (this.open) this.ws.send(JSON.stringify(m));
    else if (m.t !== 'in' && m.t !== 'ping') this.queue.push(m);
  }
}
