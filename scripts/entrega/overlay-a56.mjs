// Cuadro a cuadro: qué caja pinta la pantalla de revisión frente a qué rect reporta el
// motor, en la MISMA sesión del A56 (CDP por el tendido de `ancla-local-a56.mjs`:
// `adb reverse tcp:3100 tcp:3120` + `adb forward tcp:9223 localabstract:chrome_devtools_remote`,
// Chrome del celular arrancado sobre la app). Uso: `node scripts/entrega/overlay-a56.mjs <foto>`.
const list = await (await fetch('http://127.0.0.1:9223/json')).json();
const page = list.find((t) => t.type === 'page' && /localhost:3100/.test(t.url || ''));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let n = 0; const pend = new Map(); const logs = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); return; }
  if (m.method === 'Runtime.consoleAPICalled') {
    const t = (m.params.args || []).map((a) => (typeof a.value === 'string' ? a.value : a.description ?? JSON.stringify(a.value ?? ''))).join(' ');
    if (/\[molde\] tinta/.test(t)) logs.push(t);
  }
});
const call = (method, params) => new Promise((r) => { const id = ++n; pend.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expression, awaitPromise = false) => {
  const r = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise });
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 200));
  return r.result?.result?.value;
};
await call('Runtime.enable', {}); await call('Page.enable', {});
const nombre = process.argv[2];
await call('Page.navigate', { url: 'http://localhost:3100/' });
let listo = false;
for (let i = 0; i < 40 && !listo; i++) { await new Promise((r) => setTimeout(r, 1500)); listo = await ev(`document.querySelectorAll("input[type=file]").length>0`); }
await ev(`(() => { const b=[...document.querySelectorAll("button")].find(x=>/Entendido|Cerrar|Empezar/i.test(x.textContent)); if(b) b.click(); return 1; })()`);
console.log('input listo:', listo);
await new Promise((r) => setTimeout(r, 2000));
console.log('import:', await ev(`(async () => { const r=await fetch('/dev-fixtures/${nombre}'); if(!r.ok) return 'FETCH '+r.status; const b=await r.blob(); const dt=new DataTransfer(); dt.items.add(new File([b],'${nombre}',{type:b.type||'image/jpeg'})); const i=document.querySelector('input[type=file]:not([capture])'); if(!i) return 'SIN INPUT'; i.files=dt.files; i.dispatchEvent(new Event('change',{bubbles:true})); return 'OK '+b.size; })()`, true));
let cajas = null;
for (let i = 0; i < 40; i++) {
  await new Promise((r) => setTimeout(r, 5000));
  cajas = await ev(`(() => {
    const img=document.querySelector("img"); if(!img) return null;
    const ir=img.getBoundingClientRect();
    const le=[...document.querySelectorAll("[data-testid=campo-manuscrito]")].map(e=>{const r=e.getBoundingClientRect();return {q:"manuscrito",st:(e.getAttribute("style")||"").replace(/\s+/g," ").slice(0,86),x:+(r.x).toFixed(0),y:+(r.y).toFixed(0),w:+(r.width).toFixed(0),h:+(r.height).toFixed(0)};});
    const md=[...document.querySelectorAll("[data-testid=campo-medido]")].map(e=>{const r=e.getBoundingClientRect();return {q:"medido",st:(e.getAttribute("style")||"").replace(/\s+/g," ").slice(0,86),x:+(r.x).toFixed(0),y:+(r.y).toFixed(0),w:+(r.width).toFixed(0),h:+(r.height).toFixed(0)};});
    const rot=[...document.querySelectorAll("[data-testid=campo-manuscrito] ~ *, [data-testid=campo-manuscrito]")].length;
    return JSON.stringify({img:{x:Math.round(ir.x),y:Math.round(ir.y),w:Math.round(ir.width),h:Math.round(ir.height)},tit:(document.body.innerText.match(/NO SE PUDO VERIFICAR|DATOS INCOMPLETOS|ÓPTIMA|ADVERTENCIA/)||[""])[0],cajas:[...le,...md]});
  })()`);
  if (cajas && JSON.parse(cajas).cajas.length) break;
}
if (!cajas) { console.log('SIN OVERLAY'); process.exit(1); }
const d = JSON.parse(cajas);
console.log('pantalla:', d.tit, '· img', JSON.stringify(d.img), '· cajas pintadas:', d.cajas.length);
for (const c of d.cajas) console.log(`  ${c.q}  px ${c.x},${c.y} ${c.w}x${c.h}  :: ${c.st}`);
console.log('--- tinta leída en esta misma sesión ---');
for (const l of logs) console.log('  ' + l.slice(l.indexOf('[molde] tinta'), 260));
ws.close();
