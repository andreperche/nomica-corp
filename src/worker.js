// Entrega os arquivos de /video/ em partes (HTTP Range), que o Safari e o iPhone
// exigem para tocar vídeo. O resto do site não passa por aqui (ver wrangler.jsonc).
export default {
  async fetch(request, env) {
    const range = request.headers.get('Range');
    const headers = new Headers(request.headers);
    headers.delete('Range');
    const asset = await env.ASSETS.fetch(new Request(request, { headers }));

    const size = Number(asset.headers.get('Content-Length'));
    if (asset.status !== 200 || !size) { const d = new Response(asset.body, asset); d.headers.set('X-Debug', JSON.stringify([asset.status, [...asset.headers]])); return d; }

    const out = new Headers(asset.headers);
    out.set('Accept-Ranges', 'bytes');
    const full = () => new Response(asset.body, { status: 200, headers: out });

    const ifRange = request.headers.get('If-Range');
    if (request.method !== 'GET' || !range || (ifRange && ifRange !== asset.headers.get('ETag'))) return full();

    // Só um intervalo por pedido; outros formatos recebem o arquivo inteiro.
    const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!m || (!m[1] && !m[2])) return full();
    const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (m[1] && m[2] && Number(m[2]) < start) return full();

    if (start >= size) {
      await asset.body?.cancel();
      out.delete('Content-Length');
      out.set('Content-Range', `bytes */${size}`);
      return new Response(null, { status: 416, headers: out });
    }

    const length = end - start + 1;
    out.set('Content-Range', `bytes ${start}-${end}/${size}`);
    out.set('Content-Length', String(length));
    return new Response(slice(asset.body, start, length), { status: 206, headers: out });
  },
};

// Repassa só os bytes pedidos, sem carregar o arquivo inteiro na memória.
function slice(body, start, length) {
  const reader = body.getReader();
  let skip = start;
  let left = length;
  const stream = new ReadableStream({
    async pull(controller) {
      while (left > 0) {
        const { done, value } = await reader.read();
        if (done) return controller.error(new Error('arquivo menor que o esperado'));
        if (skip >= value.byteLength) {
          skip -= value.byteLength;
          continue;
        }
        const chunk = value.subarray(skip, skip + left);
        skip = 0;
        left -= chunk.byteLength;
        controller.enqueue(chunk);
        break;
      }
      if (left === 0) {
        controller.close();
        await reader.cancel();
      }
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });
  // FixedLengthStream mantém o Content-Length na resposta do Worker.
  return stream.pipeThrough(new FixedLengthStream(length));
}
