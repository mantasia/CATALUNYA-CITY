// Servidor de Catalunya City: sirve el juego y comparte las posiciones de los jugadores.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PUERTO = process.env.PORT || 3000;
const MAX = 100;
const juego = path.join(__dirname, 'index.html');

const web = http.createServer((pet, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  fs.createReadStream(juego).pipe(res);
});

const wss = new WebSocketServer({ server: web, path: '/juego', maxPayload: 32768 });
let siguiente = 1;

// Solo se reenvían estos datos, con su tipo y tamaño comprobados
function limpiar(d) {
  const n = (v) => (Number.isFinite(v) ? v : 0);
  const t = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  return { x: n(d.x), y: n(d.y), z: n(d.z), r: n(d.r), m: n(d.m), c: n(d.c), o: n(d.o),
           h: n(d.h), n: t(d.n, 14), s: t(d.s, 100) };
}

wss.on('connection', (ws) => {
  if (wss.clients.size > MAX) return ws.close(1013, 'Servidor lleno');
  ws.id = 'j' + siguiente++;
  ws.estado = null;
  ws.vivo = true;
  ws.cuenta = 0;
  ws.on('message', (texto) => {
    if (++ws.cuenta > 120) return; // máximo de mensajes por segundo
    try {
      const d = JSON.parse(texto);
      if (d.v) { // voz: se entrega solo al jugador indicado, para que los navegadores conecten entre sí
        const destino = [...wss.clients].find((c) => c.id === d.v.para);
        if (destino && destino !== ws && destino.readyState === 1) destino.send(JSON.stringify({ v: { de: ws.id, dato: d.v.dato } }));
        return;
      }
      ws.estado = limpiar(d);
    } catch (e) { /* mensaje no válido */ }
  });
  ws.on('pong', () => { ws.vivo = true; });
  ws.on('error', () => {});
});

// 10 veces por segundo, cada jugador recibe a los demás
setInterval(() => {
  const jugadores = [...wss.clients].filter((c) => c.estado).map((c) => ({ id: c.id, estado: c.estado }));
  for (const c of wss.clients) {
    if (c.readyState === 1 && c.bufferedAmount < 200000) c.send(JSON.stringify({ tu: c.id, jugadores }));
  }
}, 100);
setInterval(() => { for (const c of wss.clients) c.cuenta = 0; }, 1000);
setInterval(() => {
  for (const c of wss.clients) {
    if (!c.vivo) { c.terminate(); continue; }
    c.vivo = false;
    c.ping();
  }
}, 30000);

web.listen(PUERTO, () => console.log('Catalunya City en el puerto ' + PUERTO));
