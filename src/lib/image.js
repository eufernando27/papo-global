// Compressão de imagens no navegador antes do upload, para economizar
// armazenamento e banda do Supabase: foto de perfil ~≤50KB, capa ~≤150KB.
// Redimensiona no canvas e exporta JPEG, baixando a qualidade (e depois o
// tamanho) até caber no alvo. Retorna {blob, ext, contentType}.

const loadBitmap = async file => {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }) }
  catch {
    const url = URL.createObjectURL(file)
    try {
      const img = new Image()
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url })
      return img
    } finally { /* revoke depois do desenho, via img.src */ }
  }
}

const toBlob = (canvas, quality) =>
  new Promise(res => canvas.toBlob(res, 'image/jpeg', quality))

/**
 * @param {File} file
 * @param {{maxSize?:number, targetKB?:number, square?:boolean}} opts
 *   maxSize: maior lado em px (ou lado do quadrado, se square)
 *   square: recorta o centro em quadrado (avatar circular)
 */
export async function compressImage(file, { maxSize = 1024, targetKB = 150, square = false } = {}) {
  const name = (file.name || '').toLowerCase()
  if (file.type === 'image/heic' || file.type === 'image/heif' || /\.(heic|heif)$/.test(name))
    throw new Error('Esse formato de foto (HEIC do iPhone) não é suportado aqui. Escolha uma foto JPG ou PNG, ou em Ajustes > Câmera > Formatos do iPhone marque "Mais Compatível".')
  if (!file.type.startsWith('image/'))
    throw new Error('O arquivo escolhido não é uma imagem.')
  // GIF pequeno: mantém como está (preserva animação)
  if (file.type === 'image/gif' && file.size <= targetKB * 1024)
    return { blob: file, ext: 'gif', contentType: 'image/gif' }

  let bmp
  try { bmp = await loadBitmap(file) }
  catch { throw new Error('Não consegui ler essa foto. Tente outra imagem em JPG ou PNG.') }
  const iw = bmp.naturalWidth || bmp.width, ih = bmp.naturalHeight || bmp.height
  if (!iw || !ih) throw new Error('Não consegui ler essa foto. Tente outra imagem em JPG ou PNG.')

  // Já é pequena o bastante e não precisa de recorte: sobe o original
  if (!square && file.size <= targetKB * 1024 && Math.max(iw, ih) <= maxSize)
    return { blob: file, ext: (name.split('.').pop() || 'jpg').replace('jpeg', 'jpg'), contentType: file.type }

  // Região de origem (quadrado central p/ avatar) e tamanho de destino
  let sx = 0, sy = 0, sw = iw, sh = ih
  if (square) { const s = Math.min(iw, ih); sx = (iw - s) / 2; sy = (ih - s) / 2; sw = sh = s }
  let scale = Math.min(1, maxSize / Math.max(sw, sh))
  let blob = null
  for (let attempt = 0; attempt < 4; attempt++) {
    const w = Math.max(1, Math.round(sw * scale)), h = Math.max(1, Math.round(sh * scale))
    const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#0B0F19'; ctx.fillRect(0, 0, w, h) // achata transparência (PNG) no fundo do app
    ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, w, h)
    for (let q = 0.82; q >= 0.4; q -= 0.12) {
      blob = await toBlob(canvas, q)
      if (blob && blob.size <= targetKB * 1024) break
    }
    if (blob && blob.size <= targetKB * 1024) break
    scale *= 0.7 // ainda grande: encolhe e tenta de novo
  }
  if (bmp.close) bmp.close()
  if (!blob) throw new Error('Não consegui preparar essa foto. Tente outra imagem.')
  return { blob, ext: 'jpg', contentType: 'image/jpeg' }
}

export const compressAvatar = file => compressImage(file, { maxSize: 256, targetKB: 50, square: true })
export const compressCover = file => compressImage(file, { maxSize: 1024, targetKB: 150 })
