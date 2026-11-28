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
    ws.onclose = () => {
      this.onStatus('offline');
      this.retry++;
      setTimeout(() => this.connect(), Math.min(5000, 600 * this.retry));
    };
    ws.onerror = () => { /* onclose se encarga */ };
  }

  get open() { return this.ws && this.ws.readyState === 1; }

  send(m) {
    if (this.open) this.ws.send(JSON.stringify(m));
    else if (m.t !== 'in' && m.t !== 'ping') this.queue.push(m);
  }
}
