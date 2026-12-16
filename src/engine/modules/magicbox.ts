// Magic box: a tiny web page living on a scrapbook page. Its code (HTML + JS) runs in a
// sealed sandbox — no access to the app, files or network — and talks to the book only
// through a small SDK (window.scrapbook). New interactions are just new code: paste what
// Claude writes, or add one from a pack. No app update needed, ever.
import { registerModule } from '../modules';
import { play, type Sfx } from '../../fx/sound';
import { haptic, type HapticKind } from '../../fx/haptics';
import { registerFrameSource, storeFrame } from '../frames';

const SDK = `
<script>
(function () {
  var L = {};
  function emit(t, d) { (L[t] || []).forEach(function (f) { try { f(d); } catch (e) { console.error(e); } }); }
  var sb = window.scrapbook = {
    state: __STATE__, playing: __PLAYING__, width: __W__, height: __H__,
    on: function (t, f) { (L[t] = L[t] || []).push(f); },
    save: function (patch) { Object.assign(sb.state, patch); parent.postMessage({ __sb: 1, type: 'save', patch: patch }, '*'); },
    sound: function (name, opts) { parent.postMessage({ __sb: 1, type: 'sound', name: name, opts: opts || {} }, '*'); },
    haptic: function (kind) { parent.postMessage({ __sb: 1, type: 'haptic', kind: kind || 'light' }, '*'); }
  };
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || !d.__sb) return;
    if (d.type === 'playing') { sb.playing = d.playing; emit('playing', d.playing); }
    if (d.type === 'tilt') emit('tilt', { x: d.x, y: d.y });
    if (d.type === 'night') emit('night', d.on);
    if (d.type === 'frame') snap(d.id);
  });
  // a picture of the box for the book's page turn: its canvases over a picture of its page
  function snap(id) {
    var W = innerWidth, H = innerHeight, out = document.createElement('canvas');
    out.width = W; out.height = H;
    var g = out.getContext('2d');
    function finish() {
      try {
        Array.prototype.forEach.call(document.querySelectorAll('canvas'), function (c) {
          var r = c.getBoundingClientRect();
          if (r.width && r.height) g.drawImage(c, r.left, r.top, r.width, r.height);
        });
        parent.postMessage({ __sb: 1, type: 'frame', id: id, url: out.toDataURL('image/png') }, '*');
      } catch (e) { parent.postMessage({ __sb: 1, type: 'frame', id: id, url: null }, '*'); }
    }
    try {
      if (sb.frame) { var u = sb.frame(); parent.postMessage({ __sb: 1, type: 'frame', id: id, url: u || null }, '*'); return; }
      var html = new XMLSerializer().serializeToString(document.documentElement);
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '"><foreignObject width="100%" height="100%">' + html + '</foreignObject></svg>';
      var img = new Image();
      img.onload = function () { try { g.drawImage(img, 0, 0); g.getImageData(0, 0, 1, 1); } catch (e) { g.clearRect(0, 0, W, H); } finish(); };
      img.onerror = finish;
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    } catch (e) { finish(); }
  }
})();
</script>
<style>html,body{margin:0;height:100%;overflow:hidden;background:transparent;-webkit-user-select:none;user-select:none;touch-action:none}</style>`;

const SOUNDS = new Set(['snip', 'tear', 'tape', 'tapeRip', 'peel', 'place', 'stamp', 'page', 'cover', 'ring', 'staple', 'clip', 'pop', 'click', 'sparkle', 'whoosh', 'unfold', 'buzz']);

function doc(code: string, state: unknown, playing: boolean, w: number, h: number) {
  const sdk = SDK.replace('__STATE__', JSON.stringify(state ?? {}).replace(/</g, '\\u003c'))
    .replace('__PLAYING__', String(playing)).replace('__W__', String(Math.round(w))).replace('__H__', String(Math.round(h)));
  return /<head[^>]*>/i.test(code) ? code.replace(/<head[^>]*>/i, (m) => m + sdk) : `<!doctype html><html><head><meta charset="utf-8">${sdk}</head><body>${code}</body></html>`;
}

registerModule({
  id: 'magicbox',
  name: 'Sihirli kutu',
  description: 'Her türlü küçük etkileşim: Claude’un kodunu yapıştır ya da paketten seç.',
  icon: '🪄',
  defaultSize: [600, 500],
  defaultConfig: { title: 'Magic box', code: '<div style="display:grid;place-items:center;height:100%;font:600 28px system-ui;color:#7c2d12">🪄 paste code in the box settings</div>', state: {} },
  hidden: true,
  mount(el, ctx0) {
    let ctx = ctx0;
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.setAttribute('title', String(ctx.config.title ?? 'Magic box'));
    Object.assign(frame.style, { width: '100%', height: '100%', border: '0', display: 'block', background: 'transparent', pointerEvents: ctx.playing ? 'auto' : 'none' });
    let code = String(ctx.config.code ?? '');
    const load = () => { frame.srcdoc = doc(code, ctx.config.state, ctx.playing, ctx.width, ctx.height); };
    load();
    el.appendChild(frame);

    const onMsg = (e: MessageEvent) => {
      if (e.source !== frame.contentWindow) return;
      const d = e.data as { __sb?: number; type?: string; patch?: Record<string, unknown>; name?: string; opts?: { pitch?: number; volume?: number }; kind?: string };
      if (!d || !d.__sb) return;
      if (d.type === 'save' && d.patch && typeof d.patch === 'object') {
        const json = JSON.stringify({ ...(ctx.config.state as object), ...d.patch });
        if (json.length < 200_000) ctx.saveConfig({ state: JSON.parse(json) });
      } else if (d.type === 'sound' && d.name && SOUNDS.has(d.name)) {
        play(d.name as Sfx, { pitch: Number(d.opts?.pitch) || 1, volume: Math.min(1, Number(d.opts?.volume) || 1) });
      } else if (d.type === 'frame' && typeof (d as { url?: unknown }).url === 'string' && ctx.layerId) {
        const url = (d as { url: string }).url;
        if (url.startsWith('data:image/png;base64,') && url.length < 8_000_000) storeFrame(ctx.layerId, url);
      } else if (d.type === 'haptic') {
        haptic((['tick', 'light', 'medium', 'heavy', 'success', 'warning'].includes(String(d.kind)) ? d.kind : 'light') as HapticKind);
      }
    };
    window.addEventListener('message', onMsg);
    const onTilt = (e: DeviceOrientationEvent) => {
      if (!ctx.playing || e.gamma == null || e.beta == null) return;
      frame.contentWindow?.postMessage({ __sb: 1, type: 'tilt', x: Math.max(-1, Math.min(1, e.gamma / 30)), y: Math.max(-1, Math.min(1, (e.beta - 40) / 30)) }, '*');
    };
    window.addEventListener('deviceorientation', onTilt);
    const unregister = ctx.layerId && ctx.playing
      ? registerFrameSource(ctx.layerId, () => frame.contentWindow?.postMessage({ __sb: 1, type: 'frame', id: 1 }, '*'))
      : () => undefined;

    return {
      update(c) {
        const wasPlaying = ctx.playing;
        ctx = c;
        frame.style.pointerEvents = c.playing ? 'auto' : 'none';
        const next = String(c.config.code ?? '');
        if (next !== code) {
          code = next;
          load();
        } else if (wasPlaying !== c.playing) {
          frame.contentWindow?.postMessage({ __sb: 1, type: 'playing', playing: c.playing }, '*');
        }
      },
      destroy() {
        unregister();
        window.removeEventListener('message', onMsg);
        window.removeEventListener('deviceorientation', onTilt);
        frame.remove();
      },
    };
  },
});
