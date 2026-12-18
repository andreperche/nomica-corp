// Entrega os arquivos de /video/ em partes (HTTP Range), que o Safari e o iPhone
// exigem para tocar vídeo. O resto do site não passa por aqui (ver wrangler.jsonc).
export default {
  async fetch(request, env) {
    const headers = new Headers(request.headers);
    headers.delete('Range');
    const getAsset = () => env.ASSETS.fetch(new Request(request, { headers }));
    const asset = await getAsset();
    if (asset.status !== 200) return asset;

    const out = new Headers(asset.headers);
    out.set('Accept-Ranges', 'bytes');
    const full = () => new Response(asset.body, { status: 200, headers: out });

    const range = request.headers.get('Range');
    const etag = asset.headers.get('ETag');
    const ifRange = request.headers.get('If-Range');
    if (request.method !== 'GET' || !range || (ifRange && ifRange !== etag)) return full();

    // Só um intervalo por pedido; outros formatos recebem o arquivo inteiro.
    const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!m || (!m[1] && !m[2])) return full();
    if (m[1] && m[2] && Number(m[2]) < Number(m[1])) return full();

    const size = await sizeOf(etag && new URL(request.url).pathname + etag, getAsset);
    const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;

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

// O binding ASSETS não informa o Content-Length. Na primeira vez, conta os bytes
// do arquivo (sem guardá-lo) e memoriza o tamanho por versão (ETag).
const sizes = new Map();
async function sizeOf(key, getAsset) {
  if (key && sizes.has(key)) return sizes.get(key);
  let size = 0;
  for await (const chunk of (await getAsset()).body) size += chunk.byteLength;
  if (key) sizes.set(key, size);
  return size;
}
