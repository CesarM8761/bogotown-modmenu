/* Bogotown MOD MENU — se pega en la consola de bogo.town (o se carga con un <script>).
   No modifica archivos del juego: usa las mismas instancias de módulos que ya tiene la página. */
(async () => {
  if (window.__bogoModMenu) { window.__bogoModMenu.toggle(); return }

  const mapa = document.querySelector('script[type="importmap"]')
  const imports = mapa ? JSON.parse(mapa.textContent).imports : {}
  const urlMod = n => new URL(imports['./' + n] || './' + n, location.href).href

  const [arsM, ropM, perM, carsM, ctrlM, ridesM, renderM, protM, autosM, armasM] = await Promise.all(
    ['arsenal.js', 'ropero.js', 'modelosPersonas.js', 'cars.js', 'control.js', 'rides.js', 'render.js', 'protagonista.js', 'autosReales.js', 'armasReales.js']
      .map(n => import(urlMod(n)))
  )
  const { arsenal, ARMAS, CALIBRES, pesos } = arsM
  const { ropero, PINTAS, personaDe } = ropM
  const { realistas, abrirPersona } = perM
  const { cars, perfilesCarro, revestirAuto, ubicarAuto } = carsM
  const { actor: p, blocked: bloqueo } = ctrlM
  const { rides, pose: poseRide } = ridesM
  const { T, scene, renderer, camera, suavizado } = renderM
  const { protagonista, PERSONA } = protM
  const { autoReal } = autosM
  const { armaReal } = armasM
  const REPO = 'CesarM8761/bogotown-modmenu'
  const REPO_CDN = 'https://cdn.jsdelivr.net/gh/' + REPO + '@main/'
  const REPO_RAW = 'https://raw.githubusercontent.com/' + REPO + '/main/'
  const SKINS_GLB = new Map()
  const NOMBRES_ARCHIVO = { shrek: 'Shrek', abelardo: 'Abelardo' }
  function claveArchivoGLB(nombre) {
    const base = nombre.replace(/\.glb$/i, ''), low = base.toLowerCase()
    if (/^shrek/.test(low)) return 'shrek'
    if (/^abelardo/.test(low)) return 'abelardo'
    return low.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'glb'
  }
  function registrarGLB(nombre) {
    const key = claveArchivoGLB(nombre)
    if (SKINS_GLB.has(key)) return key
    const base = nombre.replace(/\.glb$/i, '')
    const nombreBonito = NOMBRES_ARCHIVO[key] || base.replace(/[_\-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
    SKINS_GLB.set(key, {
      archivo: nombre, nombre: nombreBonito,
      urls: [REPO_CDN + encodeURIComponent(nombre), REPO_RAW + encodeURIComponent(nombre)]
    })
    return key
  }
  for (const f of ['shrek_rig.glb', 'abelardo.glb']) registrarGLB(f)
  // Cualquier .glb subido a la raíz del repo aparece como personaje automáticamente.
  try {
    const ctl = new AbortController(), lim = setTimeout(() => ctl.abort(), 1800)
    const r = await fetch('https://api.github.com/repos/' + REPO + '/contents/', { signal: ctl.signal })
    clearTimeout(lim)
    if (r.ok) {
      const lista = await r.json()
      if (Array.isArray(lista)) for (const it of lista) if (it && it.type === 'file' && /\.glb$/i.test(it.name || '')) registrarGLB(it.name)
    }
  } catch {}

  // Espera a que el juego haya terminado de cargar antes de tocar nada.
  async function listo() {
    const carga = document.getElementById('loading')
    if (!carga || carga.hidden) return
    await new Promise(res => {
      let hecho = false
      const fin = () => { if (!hecho) { hecho = true; res() } }
      addEventListener('juego-listo', fin, { once: true })
      const t = setInterval(() => { if (document.getElementById('loading')?.hidden) { clearInterval(t); fin() } }, 500)
    })
  }

  // ---- Persistencia propia del mod ----
  const CLAVE = 'bogotown.mod.menu'
  let cfg = {}
  try { cfg = JSON.parse(localStorage.getItem(CLAVE)) || {} } catch {}
  const guardarCfg = () => { try { localStorage.setItem(CLAVE, JSON.stringify(cfg)) } catch {} }

  // ---- Modelos de personaje ----
  const NOMBRES = {
    hombre20: 'Hombre joven (buzo)', hombre17: 'Hombre (buzo azul)', hombre07: 'Hombre (blazer gris)',
    hombre12: 'Hombre (chaqueta de jean)', hombre05: 'Hombre (chaleco beige)', hombre04: 'Hombre (buzo negro)',
    hombre03: 'Hombre (blazer de paño)', obrero01: 'Obrero (camisa de jean)', repartidor01: 'Repartidor',
    rappi01: 'Domiciliario Rappi', vigilante01: 'Vigilante', enfermera01: 'Enfermera',
    mujer07: 'Mujer (casual)', mujer14: 'Mujer (casual 2)', mujer04: 'Mujer (casual 3)',
    mujer11: 'Mujer (casual 4)', mujer08: 'Mujer (casual 5)', mujer05: 'Mujer (formal)',
    mujer09: 'Mujer (formal 2)', mujer68: 'Mujer (formal 3)', oficina06: 'Oficina (camisa blanca)',
    oficina05: 'Oficina (traje negro)', oficinaf04: 'Oficina (mujer 1)', oficinaf01: 'Oficina (mujer 2)',
    policia01: 'Policía'
  }
  for (const [k, v] of SKINS_GLB) NOMBRES[k] = v.nombre
  const MODELOS = [...new Set([
    ...(realistas.length ? realistas.map(r => r[0]) : ['casual-man', 'casual-woman', 'business-man', 'business-woman']),
    'policia01', ...SKINS_GLB.keys()
  ])]
  // Cuerpos que el ropero del juego aún no conoce: se añaden al catálogo en memoria.
  for (const id of MODELOS) if (!SKINS_GLB.has(id) && !PINTAS.some(q => q.id === id)) PINTAS.push({ id, nombre: NOMBRES[id] || id, precio: 0 })

  function aplicarModelo(id) {
    if (!MODELOS.includes(id) || SKINS_GLB.has(id)) return 'Modelo desconocido'
    const setItem = Storage.prototype.setItem
    const pagar = arsenal.pagar
    const plata = Object.getOwnPropertyDescriptor(arsenal, 'plata')
    let error = null
    try {
      // No tocar la partida guardada del jugador ni cobrar la pinta.
      Storage.prototype.setItem = function (k, v) {
        if (k === 'bogotown.ropero' || k === 'bogotown.arsenal') return
        return setItem.call(this, k, v)
      }
      arsenal.pagar = () => true
      try { Object.defineProperty(arsenal, 'plata', { get: () => 1e9, configurable: true }) } catch {}
      if (ropero.tiene(id)) error = ropero.poner(id)
      else error = ropero.comprar(id)
    } catch (e) {
      error = String(e && e.message || e)
    } finally {
      arsenal.pagar = pagar
      if (plata) try { Object.defineProperty(arsenal, 'plata', plata) } catch {}
      Storage.prototype.setItem = setItem
    }
    if (error && error !== 'Ya la tienes') return error
    cfg.persona = id
    activoGLB = null
    guardarCfg()
    enviarFichaMod()
    estadoSyncUI()
    return null
  }

  // ---- Personajes GLB del repo adaptados al rig y animaciones del juego ----
  let activoGLB = null // null | clave de SKINS_GLB
  const modelosGLB = new Map()   // clave -> { estado, tipo, clave, promesa }
  const glbFallidos = new Set()

  // ---- Estado de ataque/arma del jugador local (para las animaciones del avatar GLB) ----
  let localArma = 0, localModelo = 0, localNombreTxt = '', localFase = -1
  let localMantener = false, localDisparar = false, localAim = false
  function juegoActivo() {
    const ayuda = document.getElementById('help'), carga = document.getElementById('loading'), panelMod = document.getElementById('bogoMod')
    return !document.hidden && !(ayuda && !ayuda.hidden) && !(carga && !carga.hidden) && !(panelMod && !panelMod.hidden)
  }
  window.addEventListener('pointerdown', e => {
    if (!juegoActivo()) return
    const t = e.target
    if (e.button === 0 && e.pointerType === 'mouse' && t?.closest?.('#game')) { localMantener = true; localDisparar = true }
    else if (e.button === 0 && t?.closest?.('#golpear')) { localMantener = true; localDisparar = true }
    else if (e.button === 2 && t?.closest?.('#game')) localAim = true
  }, true)
  window.addEventListener('pointerup', e => {
    if (e.button === 0) localMantener = false
    if (e.button === 2) localAim = false
  }, true)
  window.addEventListener('pointercancel', () => { localMantener = false; localAim = false }, true)
  window.addEventListener('keydown', e => {
    if (e.code === 'KeyJ' && !e.repeat && juegoActivo()) { localMantener = true; localDisparar = true }
  }, true)
  window.addEventListener('keyup', e => { if (e.code === 'KeyJ') localMantener = false }, true)
  window.addEventListener('blur', () => { localMantener = false; localAim = false }, true)
  function estadoAtaqueLocal(dt) {
    const eq = document.getElementById('equipo')
    const arma = parseInt(eq?.dataset?.arma || '0', 10) || 0
    const txt = document.getElementById('nombreArma')?.textContent || ''
    if (arma === 0) {
      localArma = 0; localModelo = 0; localNombreTxt = txt
    } else if (arma !== localArma || txt !== localNombreTxt) {
      let idx = ARMAS.findIndex(a => a.precio && (txt === a.nombre || txt.startsWith(a.nombre)))
      if (idx < 0 || ARMAS[idx]?.clase !== arma) {
        const deClase = ARMAS.filter(a => a.clase === arma && a.precio)
        idx = deClase.length ? ARMAS.indexOf(deClase[0]) : 0
      }
      localArma = arma; localModelo = idx; localNombreTxt = txt
    }
    const def = ARMAS[localModelo]
    const cad = Math.max(.08, def?.cadencia || .3)
    if (localFase < 0 && juegoActivo() && (localDisparar || (localMantener && def?.auto))) {
      localFase = 0; localDisparar = false
    }
    if (localFase >= 0) {
      localFase += dt / cad
      if (localFase >= 1) {
        localFase = -1
        if (def?.auto && localMantener && juegoActivo()) localFase = 0
      }
    }
    return {
      arma: localArma, modelo: localModelo, ataque: localFase,
      apuntar: localArma > 0 && (localAim || localMantener || localFase >= 0),
      pitch: camera.rotation.x || 0
    }
  }

  // --- Adaptar el GLB de Shrek al rig de 17 huesos y animaciones del juego ---
  const fetchNativo = window.fetch.bind(window)
  const personaMods = new Map()
  let personaModSeq = 0
  try {
    window.fetch = function (input, init) {
      const u = typeof input === 'string' ? input : (input?.url || input?.href || String(input))
      if (u && personaMods.has(u)) {
        const buf = personaMods.get(u)
        return Promise.resolve(new Response(buf.slice(0), { status: 200, headers: { 'Content-Type': 'application/octet-stream' } }))
      }
      return fetchNativo(input, init)
    }
  } catch {}
  let plantillaJuegoP = null
  function obtenerPlantillaJuego() {
    if (!plantillaJuegoP) plantillaJuegoP = (async () => {
      const url = new URL('./calle/gente/' + PERSONA + '.bin', location.href).href
      const r = await fetchNativo(url)
      if (!r.ok) throw Error('plantilla del juego HTTP ' + r.status)
      let buf = await r.arrayBuffer()
      if (new Uint8Array(buf)[0] === 31) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
      return abrirPersona(buf)
    })()
    return plantillaJuegoP
  }
  function parseGLB(buf) {
    const dv = new DataView(buf)
    let off = 12, json, bin
    while (off < buf.byteLength) {
      const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true)
      const ch = new Uint8Array(buf, off + 8, len)
      if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(ch))
      else if (type === 0x004e4942) bin = ch
      off += 8 + len
    }
    return { json, bin }
  }
  function jsonDeGLB(buf) {
    try {
      const dv = new DataView(buf)
      if (dv.getUint32(0, true) !== 0x46546c67) return null
      const len = dv.getUint32(12, true)
      return JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, len)))
    } catch { return null }
  }
  function esGLBJuegoJSON(j) {
    if (!j?.skins?.[0] || !j.asset?.extras?.realista) return false
    const nodos = j.nodes || []
    const nombres = new Set((j.skins[0].joints || []).map(i => nodos[i]?.name))
    return ['Hips', 'Spine', 'Chest', 'Neck', 'Head', 'UpperArm_L', 'LowerArm_L', 'Hand_L', 'UpperArm_R', 'LowerArm_R', 'Hand_R', 'UpperLeg_L', 'LowerLeg_L', 'Foot_L', 'UpperLeg_R', 'LowerLeg_R', 'Foot_R'].every(n => nombres.has(n)) &&
      ['Idle', 'Walk'].every(n => (j.animations || []).some(a => a.name === n))
  }
  function tieneRigHumanoideJSON(j) {
    return !!j?.nodes?.some(n => /Bip01_Pelvis|ValveBiped|mixamorig:Hips/i.test(n.name || '')) && !!j.skins?.[0]
  }
  function registrarPersonaMod(buf) {
    const clave = 'modglb' + (++personaModSeq)
    const url = new URL('./calle/gente/' + clave + '.bin', location.href).href
    personaMods.set(url, buf)
    return clave
  }
﻿  function convertirGLBJuego(bufFuente, bufPlantilla) {
    const { Matrix4, Vector3, Quaternion } = T
    const src = parseGLB(bufFuente), tmp = parseGLB(bufPlantilla)
    const j = src.json, bin = src.bin
    const tipoComp = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }
    const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }
    function leerAcc(js, bn, idx) {
      const a = js.accessors[idx], bv = js.bufferViews[a.bufferView], C = tipoComp[a.componentType], n = comps[a.type], espec = C.BYTES_PER_ELEMENT * n
      const stride = bv.byteStride || espec, base = (bv.byteOffset || 0) + (a.byteOffset || 0)
      if (stride === espec) {
        const off = bn.byteOffset + base
        return { arr: new C(bn.buffer.slice(off, off + a.count * espec)), n, count: a.count }
      }
      const out = new C(a.count * n), dv = new DataView(bn.buffer, bn.byteOffset)
      for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) {
        const o = base + i * stride + k * C.BYTES_PER_ELEMENT
        out[i * n + k] = C === Float32Array ? dv.getFloat32(o, true) : C === Uint16Array ? dv.getUint16(o, true) : C === Uint8Array ? dv.getUint8(o) : C === Uint32Array ? dv.getUint32(o, true) : dv.getInt16(o, true)
      }
      return { arr: out, n, count: a.count }
    }
    const nodos = j.nodes, padres = {}
    nodos.forEach((n, i) => (n.children || []).forEach(c => padres[c] = i))
    function local(n) {
      const m = new Matrix4()
      if (n.matrix) m.fromArray(n.matrix)
      else m.compose(new Vector3().fromArray(n.translation || [0, 0, 0]), n.rotation ? new Quaternion().fromArray(n.rotation) : new Quaternion(), new Vector3().fromArray(n.scale || [1, 1, 1]))
      return m
    }
    const worldCache = new Map()
    function mundo(i) { if (worldCache.has(i)) return worldCache.get(i); let m = local(nodos[i]); if (padres[i] !== undefined) m = mundo(padres[i]).clone().multiply(m); worldCache.set(i, m); return m }
    const skin = j.skins[0], jointsNodo = skin.joints
    const ibm = leerAcc(j, bin, skin.inverseBindMatrices).arr
    const normNombre = n => (n || '').replace(/^mixamorig:/i, '').replace(/_\d+$/, '')
    const idx = re => jointsNodo.findIndex(ni => re.test(normNombre(nodos[ni]?.name)))
    const jointWorldInicial = jointsNodo.map(ni => mundo(ni).clone())
    const posJ = (k, ws = jointWorldInicial) => new Vector3().setFromMatrixPosition(ws[k])
    const iL = { up: idx(/Bip01_L_UpperArm$|^LeftArm$/), el: idx(/Bip01_L_Forearm$|^LeftForeArm$/), wr: idx(/Bip01_L_Hand$|^LeftHand$/) }
    const iR = { up: idx(/Bip01_R_UpperArm$|^RightArm$/), el: idx(/Bip01_R_Forearm$|^RightForeArm$/), wr: idx(/Bip01_R_Hand$|^RightHand$/) }
    const idxPel = idx(/Bip01_Pelvis$|^Hips$/), idxSp2 = idx(/Bip01_Spine2$|^Spine2$/), idxNeck = idx(/Bip01_Neck1$|^Neck$/), idxHead = idx(/Bip01_Head1$|^Head$/)
    const idxThL = idx(/Bip01_L_Thigh$|^LeftUpLeg$/), idxCaL = idx(/Bip01_L_Calf$|^LeftLeg$/), idxFtL = idx(/Bip01_L_Foot$|^LeftFoot$/), idxThR = idx(/Bip01_R_Thigh$|^RightUpLeg$/), idxCaR = idx(/Bip01_R_Calf$|^RightLeg$/), idxFtR = idx(/Bip01_R_Foot$|^RightFoot$/)
    const idxToeL = idx(/Bip01_L_Toe0$|^LeftToeBase$/), idxToeR = idx(/Bip01_R_Toe0$|^RightToeBase$/)
    if ([iL.up, iL.el, iL.wr, iR.up, iR.el, iR.wr, idxPel, idxSp2, idxNeck, idxHead, idxThL, idxCaL, idxFtL, idxThR, idxCaR, idxFtR].some(v => v < 0))
      throw Error('el rig no tiene los huesos humanos esperados')
    // Orientar el modelo hacia +Z usando la dirección media de los pies a los dedos.
    let theta = 0, sx = 0, sz = 0, nf = 0
    if (idxFtL >= 0 && idxToeL >= 0) { const f = posJ(idxToeL).sub(posJ(idxFtL)); sx += f.x; sz += f.z; nf++ }
    if (idxFtR >= 0 && idxToeR >= 0) { const f = posJ(idxToeR).sub(posJ(idxFtR)); sx += f.x; sz += f.z; nf++ }
    if (nf) theta = Math.atan2(-sx, sz)
    let jointWorld = jointWorldInicial
    if (Math.abs(theta) > .02) { const Ry = new Matrix4().makeRotationY(theta); jointWorld = jointWorldInicial.map(w => Ry.clone().multiply(w)) }
    const posedWorld = jointWorld.map(w => w.clone())
    function rotarBrazo(i, target) {
      const sh = posJ(i.up, jointWorld), el = posJ(i.el, jointWorld), vx = el.x - sh.x, vy = el.y - sh.y
      const ang = Math.atan2(vx * target[1] - vy * target[0], vx * target[0] + vy * target[1])
      const R = new Matrix4().makeTranslation(sh.x, sh.y, sh.z).multiply(new Matrix4().makeRotationZ(ang)).multiply(new Matrix4().makeTranslation(-sh.x, -sh.y, -sh.z))
      const set = new Set()
      const rec = ni => { const k = jointsNodo.indexOf(ni); if (k >= 0) set.add(k); for (const c of nodos[ni]?.children || []) rec(c) }
      rec(jointsNodo[i.up])
      for (const k of set) posedWorld[k] = R.clone().multiply(jointWorld[k])
    }
    rotarBrazo(iL, [0.642, -0.766]); rotarBrazo(iR, [-0.642, -0.766])
    const nombreEsqueleto = ['Hips', 'Spine', 'Chest', 'Neck', 'Head', 'UpperArm_L', 'LowerArm_L', 'Hand_L', 'UpperArm_R', 'LowerArm_R', 'Hand_R', 'UpperLeg_L', 'LowerLeg_L', 'Foot_L', 'UpperLeg_R', 'LowerLeg_R', 'Foot_R']
    const W = {}
    W.Hips = posJ(idxPel, jointWorld); W.Chest = posJ(idxSp2, jointWorld); W.Spine = W.Hips.clone().lerp(W.Chest, 0.44)
    W.Neck = posJ(idxNeck, jointWorld); W.Head = posJ(idxHead, jointWorld)
    W.UpperArm_L = posJ(iL.up, posedWorld); W.LowerArm_L = posJ(iL.el, posedWorld); W.Hand_L = posJ(iL.wr, posedWorld)
    W.UpperArm_R = posJ(iR.up, posedWorld); W.LowerArm_R = posJ(iR.el, posedWorld); W.Hand_R = posJ(iR.wr, posedWorld)
    W.UpperLeg_L = posJ(idxThL, jointWorld); W.LowerLeg_L = posJ(idxCaL, jointWorld); W.Foot_L = posJ(idxFtL, jointWorld)
    W.UpperLeg_R = posJ(idxThR, jointWorld); W.LowerLeg_R = posJ(idxCaR, jointWorld); W.Foot_R = posJ(idxFtR, jointWorld)
    function mapearPeso(nombre) {
      const s = normNombre(nombre)
      if (/Bip01_Pelvis$|^Hips$/.test(s)) return 'Hips'
      if (/Bip01_Spine$|Bip01_Spine1$|^Spine$|^Spine1$/.test(s)) return 'Spine'
      if (/Bip01_Spine2$|Bip01_Spine4$|^Spine2$/.test(s)) return 'Chest'
      if (/Bip01_Neck1$|^Neck$/.test(s)) return 'Neck'
      if (/Bip01_Head1$|^Head$|^HeadTop_End$/.test(s)) return 'Head'
      if (/Bip01_[LR]_Clavicle$|^LeftShoulder$|^RightShoulder$/.test(s)) return 'Chest'
      if (/Bip01_L_UpperArm$|^LeftArm$/.test(s)) return 'UpperArm_L'
      if (/Bip01_L_Forearm$|^LeftForeArm$/.test(s)) return 'LowerArm_L'
      if (/Bip01_L_(?:Hand|Wrist|Finger\w*)$|^LeftHand/.test(s)) return 'Hand_L'
      if (/Bip01_R_UpperArm$|^RightArm$/.test(s)) return 'UpperArm_R'
      if (/Bip01_R_Forearm$|^RightForeArm$/.test(s)) return 'LowerArm_R'
      if (/Bip01_R_(?:Hand|Wrist|Finger\w*)$|^RightHand/.test(s)) return 'Hand_R'
      if (/Bip01_L_Thigh$|^LeftUpLeg$/.test(s)) return 'UpperLeg_L'
      if (/Bip01_L_Calf$|^LeftLeg$/.test(s)) return 'LowerLeg_L'
      if (/Bip01_L_(?:Foot|Toe\w*)$|^LeftFoot$|^LeftToe/.test(s)) return 'Foot_L'
      if (/Bip01_R_Thigh$|^RightUpLeg$/.test(s)) return 'UpperLeg_R'
      if (/Bip01_R_Calf$|^RightLeg$/.test(s)) return 'LowerLeg_R'
      if (/Bip01_R_(?:Foot|Toe\w*)$|^RightFoot$|^RightToe/.test(s)) return 'Foot_R'
      return /root/i.test(s) ? 'Hips' : 'Head'
    }
    const huesoIdx = Object.fromEntries(nombreEsqueleto.map((n, i) => [n, i]))
    const mapaEsquema = jointsNodo.map(ni => mapearPeso(nodos[ni]?.name))
    const piezas = []
    for (const mesh of j.meshes) for (const pr of mesh.primitives) {
      const pos = leerAcc(j, bin, pr.attributes.POSITION), nor = pr.attributes.NORMAL !== undefined ? leerAcc(j, bin, pr.attributes.NORMAL) : null, uv = pr.attributes.TEXCOORD_0 !== undefined ? leerAcc(j, bin, pr.attributes.TEXCOORD_0) : null
      const jo = leerAcc(j, bin, pr.attributes.JOINTS_0), we = leerAcc(j, bin, pr.attributes.WEIGHTS_0), idxA = leerAcc(j, bin, pr.indices)
      const count = pos.count
      const P = new Float32Array(count * 3), N = new Float32Array(count * 3), U = uv ? new Float32Array(count * 2) : null, J = new Uint16Array(count * 4), Wt = new Float32Array(count * 4)
      for (let i = 0; i < count; i++) {
        const v = new Vector3(pos.arr[i * 3], pos.arr[i * 3 + 1], pos.arr[i * 3 + 2]), nn = nor ? new Vector3(nor.arr[i * 3], nor.arr[i * 3 + 1], nor.arr[i * 3 + 2]) : null
        const out = new Vector3(), on = new Vector3(), acum = new Array(17).fill(0)
        for (let k = 0; k < 4; k++) {
          const w = we.arr[i * 4 + k]; if (!w) continue
          const bi = jo.arr[i * 4 + k], mat = posedWorld[bi].clone().multiply(new Matrix4().fromArray(ibm, bi * 16))
          out.addScaledVector(v.clone().applyMatrix4(mat), w)
          if (nn) on.addScaledVector(nn.clone().transformDirection(mat), w)
          const dest = huesoIdx[mapaEsquema[bi]]; if (dest !== undefined) acum[dest] += w
        }
        if (out.lengthSq() === 0) out.copy(v)
        if (nn && on.lengthSq() === 0) on.copy(nn)
        P[i * 3] = out.x; P[i * 3 + 1] = out.y; P[i * 3 + 2] = out.z
        if (nn) { on.normalize(); N[i * 3] = on.x; N[i * 3 + 1] = on.y; N[i * 3 + 2] = on.z }
        if (U) { U[i * 2] = uv.arr[i * 2]; U[i * 2 + 1] = uv.arr[i * 2 + 1] }
        const pares = acum.map((w, k) => [w, k]).filter(x => x[0] > 1e-5).sort((a, b) => b[0] - a[0]).slice(0, 4)
        let suma = pares.reduce((s, x) => s + x[0], 0)
        if (!pares.length) { pares.push([1, huesoIdx.Hips]); suma = 1 }
        for (let k = 0; k < 4; k++) { const par = pares[k]; if (par) { J[i * 4 + k] = par[1]; Wt[i * 4 + k] = par[0] / suma } else { J[i * 4 + k] = huesoIdx.Hips; Wt[i * 4 + k] = 0 } }
      }
      piezas.push({ matNombre: j.materials[pr.material]?.name || 'Mat', mat: j.materials[pr.material], P, N, U, J, Wt, ind: idxA.arr })
    }
    let minX = 1e9, minY = 1e9, minZ = 1e9, maxX = -1e9, maxY = -1e9, maxZ = -1e9
    for (const z of piezas) for (let i = 0; i < z.P.length; i += 3) { minX = Math.min(minX, z.P[i]); maxX = Math.max(maxX, z.P[i]); minY = Math.min(minY, z.P[i + 1]); maxY = Math.max(maxY, z.P[i + 1]); minZ = Math.min(minZ, z.P[i + 2]); maxZ = Math.max(maxZ, z.P[i + 2]) }
    const alto = 1.85, escala = alto / (maxY - minY), cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2
    for (const z of piezas) for (let i = 0; i < z.P.length; i += 3) { z.P[i] = (z.P[i] - cx) * escala; z.P[i + 1] = (z.P[i + 1] - minY) * escala; z.P[i + 2] = (z.P[i + 2] - cz) * escala }
    for (const k of Object.keys(W)) { const v = W[k]; v.x = (v.x - cx) * escala; v.y = (v.y - minY) * escala; v.z = (v.z - cz) * escala }
    const ojos = W.Head.y + .09, coronilla = alto - W.Head.y
    piezas.sort((a, b) => b.P.length - a.P.length)
    const out = JSON.parse(JSON.stringify(tmp.json))
    const tb = tmp.bin
    const partesBin = [tb]
    let largoBin = tb.byteLength
    const pad4 = () => { const r = (4 - (largoBin % 4)) % 4; if (r) { partesBin.push(new Uint8Array(r)); largoBin += r } }
    const addBV = (bytes, target) => { pad4(); const byteOffset = largoBin; partesBin.push(bytes); largoBin += bytes.byteLength; out.bufferViews.push({ buffer: 0, byteOffset, byteLength: bytes.byteLength, ...(target ? { target } : {}) }); return out.bufferViews.length - 1 }
    const addAcc = obj => { out.accessors.push(obj); return out.accessors.length - 1 }
    out.nodes = out.nodes.slice(0, 17)
    const padreHueso = { Hips: null, Spine: 'Hips', Chest: 'Spine', Neck: 'Chest', Head: 'Neck', UpperArm_L: 'Chest', LowerArm_L: 'UpperArm_L', Hand_L: 'LowerArm_L', UpperArm_R: 'Chest', LowerArm_R: 'UpperArm_R', Hand_R: 'LowerArm_R', UpperLeg_L: 'Hips', LowerLeg_L: 'UpperLeg_L', Foot_L: 'LowerLeg_L', UpperLeg_R: 'Hips', LowerLeg_R: 'UpperLeg_R', Foot_R: 'LowerLeg_R' }
    nombreEsqueleto.forEach((nombre, i) => {
      const p = padreHueso[nombre], loc = p ? W[nombre].clone().sub(W[p]) : W[nombre].clone()
      const n = out.nodes[i]; n.translation = [loc.x, loc.y, loc.z]; delete n.rotation; delete n.scale
    })
    const ibmArr = new Float32Array(17 * 16)
    nombreEsqueleto.forEach((nombre, i) => { const w = W[nombre]; new Matrix4().makeTranslation(-w.x, -w.y, -w.z).toArray(ibmArr, i * 16) })
    const ibmAcc = addAcc({ bufferView: addBV(new Uint8Array(ibmArr.buffer)), componentType: 5126, count: 17, type: 'MAT4' })
    const imgsNuevas = new Map(), texturasNuevas = new Map()
    out.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }]
    out.images = []; out.textures = []
    function imagenNueva(si) {
      if (imgsNuevas.has(si)) return imgsNuevas.get(si)
      const im = j.images[si], bv = j.bufferViews[im.bufferView]
      const ini = bv.byteOffset || 0, ln = bv.byteLength
      const bvN = addBV(bin.slice(ini, ini + ln))
      out.images.push({ bufferView: bvN, mimeType: im.mimeType })
      const idxI = out.images.length - 1; imgsNuevas.set(si, idxI); return idxI
    }
    function texturaNueva(si) {
      if (texturasNuevas.has(si)) return texturasNuevas.get(si)
      const ii = imagenNueva(si); out.textures.push({ sampler: 0, source: ii }); const t = out.textures.length - 1; texturasNuevas.set(si, t); return t
    }
    out.meshes = []; out.materials = []
    const nodosMalla = []
    piezas.forEach((z, pi) => {
      const matSrc = z.mat || {}, pbr = matSrc.pbrMetallicRoughness || {}
      const ti = pbr.baseColorTexture?.index, fuenteImg = ti !== undefined ? j.textures[ti]?.source : undefined
      const matN = { name: z.matNombre, doubleSided: true, alphaMode: 'OPAQUE', pbrMetallicRoughness: { metallicFactor: pbr.metallicFactor ?? 0, roughnessFactor: pbr.roughnessFactor ?? .8 } }
      if (fuenteImg !== undefined) matN.pbrMetallicRoughness.baseColorTexture = { index: texturaNueva(fuenteImg) }
      out.materials.push(matN); const matIdx = out.materials.length - 1
      let mnp = [1e9, 1e9, 1e9], mxp = [-1e9, -1e9, -1e9]
      for (let i = 0; i < z.P.length; i += 3) for (let c = 0; c < 3; c++) { const v = z.P[i + c]; if (v < mnp[c]) mnp[c] = v; if (v > mxp[c]) mxp[c] = v }
      const accPos = addAcc({ bufferView: addBV(new Uint8Array(z.P.buffer), 34962), componentType: 5126, count: z.P.length / 3, type: 'VEC3', min: mnp, max: mxp })
      const accNor = addAcc({ bufferView: addBV(new Uint8Array(z.N.buffer), 34962), componentType: 5126, count: z.N.length / 3, type: 'VEC3' })
      const attrs = { POSITION: accPos, NORMAL: accNor }
      if (z.U) attrs.TEXCOORD_0 = addAcc({ bufferView: addBV(new Uint8Array(z.U.buffer), 34962), componentType: 5126, count: z.U.length / 2, type: 'VEC2' })
      attrs.JOINTS_0 = addAcc({ bufferView: addBV(new Uint8Array(z.J.buffer), 34962), componentType: 5123, count: z.J.length / 4, type: 'VEC4' })
      attrs.WEIGHTS_0 = addAcc({ bufferView: addBV(new Uint8Array(z.Wt.buffer), 34962), componentType: 5126, count: z.Wt.length / 4, type: 'VEC4' })
      const idxArr = z.ind.length > 65535 ? new Uint32Array(z.ind) : new Uint16Array(z.ind)
      const accI = addAcc({ bufferView: addBV(new Uint8Array(idxArr.buffer), 34963), componentType: idxArr instanceof Uint32Array ? 5125 : 5123, count: idxArr.length, type: 'SCALAR' })
      out.meshes.push({ name: z.matNombre, primitives: [{ attributes: attrs, indices: accI, material: matIdx, mode: 4 }] })
      const ni = out.nodes.length; out.nodes.push({ name: 'Mod_' + z.matNombre, mesh: pi, skin: 0 }); nodosMalla.push(ni)
    })
    out.skins = [{ name: 'Mod_Skin', skeleton: 0, joints: Array.from({ length: 17 }, (_, i) => i), inverseBindMatrices: ibmAcc }]
    const armN = out.nodes.length; out.nodes.push({ name: 'Armature', children: [0] })
    out.scenes = [{ name: tmp.json.asset?.extras?.title || 'Mod', nodes: [...nodosMalla, armN] }]
    for (const a of out.animations || []) a.channels = (a.channels || []).filter(c => c.target.path !== 'translation')
    const ex = {}
    ex.realista = true; ex.ojos = ojos; ex.coronilla = coronilla
    if (j.asset?.extras) { ex.rigOriginal = j.asset.extras.title || ''; ex.autorRig = j.asset.extras.author; ex.licenciaRig = j.asset.extras.license }
    out.asset = { version: '2.0', generator: 'mod bogotown', extras: ex }
    delete out.extensionsUsed; delete out.extensionsRequired
    const total = largoBin, finalBin = new Uint8Array(total)
    let o = 0; for (const p of partesBin) { finalBin.set(p, o); o += p.byteLength }
    out.buffers = [{ byteLength: total }]
    const jsonBytes = new TextEncoder().encode(JSON.stringify(out))
    const padJ = (4 - (jsonBytes.length % 4)) % 4, padB = (4 - (finalBin.length % 4)) % 4
    const totalLen = 12 + 8 + jsonBytes.length + padJ + 8 + finalBin.length + padB
    const res = new Uint8Array(totalLen), dv = new DataView(res.buffer)
    dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, totalLen, true)
    dv.setUint32(12, jsonBytes.length + padJ, true); dv.setUint32(16, 0x4e4f534a, true); res.set(jsonBytes, 20)
    for (let i = 0; i < padJ; i++) res[20 + jsonBytes.length + i] = 0x20
    let off = 20 + jsonBytes.length + padJ
    dv.setUint32(off, finalBin.length + padB, true); dv.setUint32(off + 4, 0x004e4942, true); res.set(finalBin, off + 8)
    return res.buffer
  }
  function obtenerModeloGLB(skin) {
    const def = SKINS_GLB.get(skin)
    if (!def) return Promise.reject(Error('modelo no disponible'))
    const previo = modelosGLB.get(skin)
    if (previo) return previo.promesa
    const entrada = { estado: 'cargando', skin, nombre: def.nombre }
    entrada.promesa = (async () => {
      let buf = null, ultimoError = null
      for (const url of def.urls) {
        try {
          const r = await fetchNativo(url)
          if (!r.ok) throw Error('HTTP ' + r.status)
          buf = await r.arrayBuffer(); break
        } catch (e) { ultimoError = e }
      }
      if (!buf) throw Error('no se pudo descargar ' + def.nombre + (ultimoError ? ': ' + (ultimoError.message || ultimoError) : ''))
      const json = jsonDeGLB(buf)
      let bufJuego = null
      if (json && esGLBJuegoJSON(json)) bufJuego = buf
      else if (json && tieneRigHumanoideJSON(json)) {
        const plantilla = await obtenerPlantillaJuego()
        const convertido = convertirGLBJuego(buf, plantilla)
        if (esGLBJuegoJSON(jsonDeGLB(convertido))) bufJuego = convertido
      }
      if (!bufJuego) throw Error('no se pudo adaptar ' + def.nombre + ' al rig del juego')
      const clave = registrarPersonaMod(bufJuego)
      Object.assign(entrada, { estado: 'listo', tipo: 'juego', clave, animacion: 'juego' })
      glbFallidos.delete(skin)
      return entrada
    })().catch(e => {
      entrada.estado = 'error'; entrada.error = String(e?.message || e)
      glbFallidos.add(skin)
      console.warn('MOD: no se pudo cargar ' + def.nombre, e)
      throw e
    })
    modelosGLB.set(skin, entrada)
    return entrada.promesa
  }
  function skinSyncActual() { return activoGLB || cfg.persona || '' }
  function claveSkin(skin) { return SKINS_GLB.has(skin) ? skin : PERSONA + '+' + skin }
  function esSkinRemotaValida(skin) { return typeof skin === 'string' && MODELOS.includes(skin) }

  // ---- Sync online del modelo entre clientes con el mod ----
  // Se usa la misma conexión WebSocket del juego. Mientras el jugador va a pie, el campo `ve`
  // de la ficha `f` (que los clientes sin mod ignoran porque no están en vehículo) lleva "@modelo".
  // Cada cliente con el mod lee ese campo y le cambia el avatar al jugador remoto.
  const skins = new Map()        // id -> id de modelo del juego o 'shrek'
  const posRemotas = new Map()   // id -> {x,z,t}
  const gruposId = new Map()     // id -> grupo de etiqueta en la escena
  let yoId = null, wsSync = null, ultimoF = { b: 0, v: 100 }
  const sockets = new WeakSet()
  const WSOrig = window.WebSocket
  function ModWS(url, protocolos) {
    const ws = protocolos === undefined ? new WSOrig(url) : new WSOrig(url, protocolos)
    if (/\/(plaza|sala)\//.test(String(url))) {
      sockets.add(ws)
      wsSync = ws
      ws.addEventListener('message', e => recibirSync(e.data))
      ws.addEventListener('open', () => estadoSyncUI())
      ws.addEventListener('close', () => { if (wsSync === ws) wsSync = null; estadoSyncUI() })
    }
    return ws
  }
  try {
    ModWS.prototype = WSOrig.prototype
    Object.setPrototypeOf(ModWS, WSOrig)
    window.WebSocket = ModWS
    const sendProto = WSOrig.prototype.send
    WSOrig.prototype.send = function (data) {
      return sendProto.call(this, sockets.has(this) ? prepararSalida(data) : data)
    }
  } catch (e) { console.warn('MOD: no se pudo enganchar WebSocket', e) }

  function prepararSalida(data) {
    if (typeof data !== 'string') return data
    let m
    try { m = JSON.parse(data) } catch { return data }
    if (m && m.t === 'f' && typeof m.ve === 'string') {
      ultimoF = { b: Number.isInteger(m.b) ? m.b : 0, v: Number.isInteger(m.v) ? m.v : 100 }
      const skin = skinSyncActual()
      if (!p.seat && m.ve === '' && skin) {
        m.ve = '@' + skin
        return JSON.stringify(m)
      }
    }
    return data
  }
  function enviarFichaMod() {
    if (!wsSync || wsSync.readyState !== 1 || p.seat) return
    const skin = skinSyncActual()
    if (!skin) return
    try { wsSync.send(JSON.stringify({ t: 'f', ve: '@' + skin, b: ultimoF.b, v: ultimoF.v })) } catch {}
  }
  function enviarResetSkin() {
    if (!wsSync || wsSync.readyState !== 1) return
    try { wsSync.send(JSON.stringify({ t: 'f', ve: '@-', b: ultimoF.b, v: ultimoF.v })) } catch {}
  }
  function procesarTokenVe(id, ve) {
    if (typeof id !== 'string' || typeof ve !== 'string' || !ve.startsWith('@')) return
    if (ve === '@-') { skins.delete(id); return }
    const skin = ve.slice(1)
    if (MODELOS.includes(skin)) skins.set(id, skin)
  }
  function guardarPosRemota(id, d, ahora) {
    if (typeof id !== 'string') return
    const x = +d[0], z = +d[1]
    if (!Number.isFinite(x) || !Number.isFinite(z)) return
    const prev = posRemotas.get(id)
    posRemotas.set(id, {
      x, z, t: ahora, ataque: prev?.ataque ?? -1,
      s: d.length > 6 ? !!d[6] : (prev?.s ?? false),
      m: d.length > 7 && Number.isInteger(d[7]) ? d[7] : (prev?.m ?? 0),
      ap: d.length > 8 ? !!d[8] : (prev?.ap ?? false),
      pi: d.length > 9 ? (+d[9] || 0) : (prev?.pi ?? 0),
      sa: d.length > 10 ? (+d[10] || 0) : (prev?.sa ?? 0)
    })
  }
  function recibirSync(raw) {
    if (typeof raw !== 'string' || raw.length > 32768) return
    let m
    try { m = JSON.parse(raw) } catch { return }
    if (m.t === 'hola') {
      yoId = m.id
      if (Array.isArray(m.jugadores)) for (const j of m.jugadores) {
        if (typeof j?.id !== 'string') continue
        if (typeof j.f?.ve === 'string') procesarTokenVe(j.id, j.f.ve)
        if (Array.isArray(j.d)) guardarPosRemota(j.id, j.d, performance.now())
      }
      estadoSyncUI()
    } else if (m.t === 'f') {
      if (typeof m.de === 'string' && typeof m.ve === 'string') procesarTokenVe(m.de, m.ve)
    } else if (m.t === 'l') {
      if (Array.isArray(m.j)) for (const fila of m.j) {
        if (!Array.isArray(fila) || fila.length < 3) continue
        guardarPosRemota(fila[0], fila.slice(1), performance.now())
      }
    } else if (m.t === 'tiro' || m.t === 'puno') {
      if (typeof m.de === 'string') {
        const r = posRemotas.get(m.de)
        if (r) r.ataque = 0
      }
    } else if (m.t === 'sale') {
      if (typeof m.de === 'string') { skins.delete(m.de); posRemotas.delete(m.de); gruposId.delete(m.de) }
    }
  }
  function estadoSyncUI() {
    const el = document.getElementById('bogoSyncEstado')
    if (!el) return
    const activo = !!(wsSync && wsSync.readyState === 1)
    el.style.color = activo ? '#39ff14' : '#ffb14a'
    el.textContent = activo
      ? 'Sync online activo: otros jugadores que usen el mod verán tu modelo (mientras vas a pie).'
      : 'Sync online: carga el mod antes de entrar a la sala, o sal y vuelve a entrar, para compartir tu modelo con otros usuarios del mod.'
  }

  // Reemplaza el avatar de otros jugadores con mod por uno cargado con su modelo elegido.
  const CUSTOM = new Map()
  function esGrupoEtiqueta(g) {
    if (!g?.isGroup) return false
    for (const c of g.children) {
      const img = c.isSprite && c.material?.map?.image
      if (img && img.width === 256 && img.height === 64) return true
    }
    return false
  }
  function ocultarOriginal(root) {
    if (root.userData.__modOculto) return
    root.userData.__modOculto = root.children.map(c => c.visible)
    for (const ch of root.children) ch.visible = false
  }
  function restaurarOriginal(root) {
    const v = root.userData.__modOculto
    if (!v) return
    root.children.forEach((ch, i) => { ch.visible = v[i] ?? true })
    delete root.userData.__modOculto
  }
  function crearCustom(root, skin, id) {
    const c = { root, skin, id, tipo: '', clave: claveSkin(skin), listo: false, lastX: root.position.x, lastZ: root.position.z, lastT: performance.now(), vel: 0, nuevo: null, raiz: null, mixer: null }
    CUSTOM.set(root, c)
    if (SKINS_GLB.has(skin)) {
      c.tipo = 'mod-pendiente'
      obtenerModeloGLB(skin).then(entrada => {
        if (CUSTOM.get(root) !== c) return
        const nuevo = protagonista(T, scene, { persona: entrada.clave, armasReales: id === '__local' })
        c.tipo = 'persona'; c.nuevo = nuevo
        nuevo.raiz.userData.__bogoModCustom = true
        nuevo.raiz.userData.__bogoModSkin = skin
        nuevo.raiz.name = 'ProtagonistaMod'
        nuevo.raiz.visible = false
        nuevo.listo.then(() => { c.listo = true }).catch(e => console.warn('MOD: no se pudo cargar ' + skin, e))
      }).catch(() => {
        if (CUSTOM.get(root) === c) { CUSTOM.delete(root); restaurarOriginal(root) }
      })
    } else {
      c.tipo = 'persona'
      const nuevo = protagonista(T, scene, { persona: c.clave })
      c.nuevo = nuevo
      nuevo.raiz.userData.__bogoModCustom = true
      nuevo.raiz.userData.__bogoModSkin = skin
      nuevo.raiz.name = 'ProtagonistaMod'
      nuevo.raiz.visible = false
      nuevo.listo.then(() => { c.listo = true }).catch(e => console.warn('MOD: no se pudo cargar el modelo remoto', c.clave, e))
    }
    return c
  }
  function quitarCustom(root, c) {
    if (c.raiz) {
      scene.remove(c.raiz)
      c.mixer?.stopAllAction()
    }
    if (c.nuevo?.raiz) {
      scene.remove(c.nuevo.raiz)
      c.nuevo.raiz.traverse(q => q.skeleton?.dispose())
    }
    CUSTOM.delete(root)
    restaurarOriginal(root)
  }
  let cacheEscena = { t: 0, raices: [], grupos: [] }
  function actualizarRemotos() {
    const ahora = performance.now()
    if (ahora - cacheEscena.t > 300) {
      cacheEscena.raices = scene.children.filter(o => o.name === 'Protagonista' && !o.userData?.__bogoModCustom)
      cacheEscena.grupos = scene.children.filter(esGrupoEtiqueta)
      cacheEscena.t = ahora
    }
    const raices = cacheEscena.raices, grupos = cacheEscena.grupos
    const usados = new Set()
    for (const [id, skin] of skins) {
      if (!skin || id === yoId || !esSkinRemotaValida(skin)) continue
      if (glbFallidos.has(skin)) continue
      const rp = posRemotas.get(id)
      if (!rp) continue
      let g = gruposId.get(id)
      if (!g || g.parent !== scene || Math.hypot(g.position.x - rp.x, g.position.z - rp.z) > 30) {
        let mejor = null, md = 20
        for (const q of grupos) {
          const d = Math.hypot(q.position.x - rp.x, q.position.z - rp.z)
          if (d < md) { md = d; mejor = q }
        }
        g = mejor
        if (g) gruposId.set(id, g)
        else { gruposId.delete(id); continue }
      }
      if (!g.visible) continue
      let root = null, rd = .25
      for (const o of raices) {
        if (usados.has(o)) continue
        const d = Math.hypot(o.position.x - g.position.x, o.position.z - g.position.z)
        if (d < rd) { rd = d; root = o }
      }
      if (!root) continue
      usados.add(root)
      let c = CUSTOM.get(root)
      if (c && c.clave !== claveSkin(skin)) { quitarCustom(root, c); c = null }
      if (!c) c = crearCustom(root, skin, id)
      c.id = id; c.skin = skin; c.clave = claveSkin(skin)
    }
    // Avatar GLB propio, si hay un modelo personalizado activo.
    const skinLocal = activoGLB && !glbFallidos.has(activoGLB) ? activoGLB : null
    if (skinLocal) {
      let rootLocal = null, rd = .15
      for (const o of raices) {
        if (usados.has(o)) continue
        const d = Math.hypot(o.position.x - p.x, o.position.z - p.z)
        if (d < rd) { rd = d; rootLocal = o }
      }
      if (rootLocal) {
        usados.add(rootLocal)
        let c = CUSTOM.get(rootLocal)
        if (c && c.clave !== claveSkin(skinLocal)) { quitarCustom(rootLocal, c); c = null }
        if (!c) c = crearCustom(rootLocal, skinLocal, '__local')
        c.id = '__local'; c.skin = skinLocal; c.clave = claveSkin(skinLocal)
      }
    } else {
      for (const [root, c] of [...CUSTOM]) if (c.id === '__local') quitarCustom(root, c)
    }
    for (const [root, c] of [...CUSTOM]) {
      if (!root.parent) { quitarCustom(root, c); continue }
      if (c.id === '__local') {
        if (!skinLocal || c.skin !== skinLocal) { quitarCustom(root, c); continue }
      } else if (skins.get(c.id) !== c.skin) { quitarCustom(root, c); continue }
      if (!c.listo) continue
      const dt = Math.min(.1, Math.max(0, (ahora - c.lastT) / 1000))
      // En vehículo: el jugador local que va en moto/bici usa la pose de montar del juego;
      // en carro/avión no se dibuja. Los remotos en vehículo no deben mostrarse caminando.
      if (c.id === '__local' && p.seat) {
        ocultarOriginal(root)
        c.lastX = root.position.x; c.lastZ = root.position.z; c.lastT = ahora; c.vel = 0
        if (c.raiz) c.raiz.visible = false
        if (c.nuevo?.raiz) {
          let montado = false
          if (p.seat.ride && c.nuevo.montar) {
            try { montado = !!c.nuevo.montar(dt, p.seat, p.v || 0) } catch { montado = false }
          }
          if (montado) c.nuevo.raiz.visible = true
          else c.nuevo.raiz.visible = false
        }
        continue
      }
      if (c.id !== '__local') {
        const rp = posRemotas.get(c.id)
        if (rp?.s) {
          ocultarOriginal(root)
          if (c.raiz) c.raiz.visible = false
          if (c.nuevo?.raiz) c.nuevo.raiz.visible = false
          continue
        }
      }
      const visible = root.visible
      if (!visible) {
        if (c.raiz) c.raiz.visible = false
        if (c.nuevo?.raiz) c.nuevo.raiz.visible = false
        continue
      }
      ocultarOriginal(root)
      const x = root.position.x, y = root.position.y, z = root.position.z
      if (dt > .0005) {
        const v = Math.hypot(x - c.lastX, z - c.lastZ) / dt
        c.vel += (Math.min(9, v) - c.vel) * Math.min(1, dt * 14)
      }
      c.lastX = x; c.lastZ = z; c.lastT = ahora
      if (c.tipo === 'glb') {
        c.raiz.visible = true
        c.raiz.position.copy(root.position)
        c.raiz.rotation.copy(root.rotation)
        if (c.mixer) c.mixer.update(dt * (0.45 + Math.min(2, c.vel / 2.2)))
      } else {
        const a = Math.PI - root.rotation.y
        let extra
        if (c.id === '__local') {
          extra = estadoAtaqueLocal(dt)
        } else {
          const rp = posRemotas.get(c.id)
          const modelo = rp?.m ?? 0, def = ARMAS[modelo]
          let ataque = -1
          if (rp && rp.ataque >= 0) {
            rp.ataque += dt / Math.max(def?.cadencia || .3, .08)
            ataque = rp.ataque
            if (rp.ataque >= 1) rp.ataque = -1
          }
          extra = {
            arma: def?.clase ?? 0, modelo, ataque,
            apuntar: !!rp?.ap, pitch: rp?.pi || 0
          }
        }
        c.nuevo.raiz.visible = true
        c.nuevo.actualizar(dt, {
          x, y, z, a, visible: true, velocidad: c.vel, salto: 0, vertical: 0,
          ataque: -1, arma: 0, modelo: 0, apuntar: false, pitch: 0, combo: 0, ...extra
        })
        c.nuevo.raiz.rotation.x = root.rotation.x
        c.nuevo.raiz.rotation.z = root.rotation.z
      }
    }
  }
  // Se actualiza justo antes de dibujar, cuando el juego ya movió a los demás en este cuadro.
  let actualizadoCuadro = false
  function actualizarUnaVez() {
    if (actualizadoCuadro) return
    actualizadoCuadro = true
    try { actualizarRemotos() } catch (e) { console.warn('MOD: sync remoto', e) }
    requestAnimationFrame(() => { actualizadoCuadro = false })
  }
  const renderOriginal = renderer.render
  renderer.render = function (...args) {
    actualizarUnaVez()
    return renderOriginal.apply(this, args)
  }
  // El suavizado temporal del juego (film.js) trata como "propio" el recuadro del jugador
  // local para reproyectar bien sus píxeles al moverse. El avatar de Shrek es más ancho y,
  // en moto, sobresale del recuadro de la moto: se amplía el recuadro para que no vibre/clipee.
  const propioOriginal = suavizado?.propio
  if (typeof propioOriginal === 'function') {
    try {
      suavizado.propio = function (o, x, y, z, alto, z0, persona) {
        let customLocal = false
        for (const cc of CUSTOM.values()) {
          if (cc.id === '__local' && cc.listo && (cc.nuevo?.raiz?.visible || cc.raiz?.visible)) { customLocal = true; break }
        }
        if (customLocal && o) {
          if (p.seat && p.seat.ride) return propioOriginal.call(suavizado, o, 1.0, 1.2, 1.4, 1.1, z0, persona)
          if (!p.seat) return propioOriginal.call(suavizado, o, 0.95, 1.0, 0.95, 1, 0, true)
        }
        return propioOriginal.call(suavizado, o, x, y, z, alto, z0, persona)
      }
    } catch (e) { console.warn('MOD: no se pudo ampliar el recuadro de suavizado', e) }
  }

  // ---- Estilos y panel ----
  const estilo = document.createElement('style')
  estilo.id = 'bogoModEstilo'
  estilo.textContent = `
  #bogoModBtn{position:fixed;left:50%;top:max(8px,env(safe-area-inset-top));transform:translateX(-50%);z-index:2147483000;
    padding:7px 15px;border:1px solid #6ef7c8;border-radius:999px;background:#07131df2;color:#6ef7c8;font:800 12px/1 system-ui,sans-serif;
    letter-spacing:.14em;box-shadow:0 4px 18px #0009;cursor:pointer;pointer-events:auto;touch-action:manipulation}
  #bogoModBtn:hover{background:#0d2530}
  #bogoMod{position:fixed;right:12px;top:calc(max(8px,env(safe-area-inset-top)) + 44px);z-index:2147483001;width:min(370px,calc(100vw - 24px));
    max-height:calc(100dvh - 70px);overflow:auto;pointer-events:auto;background:#08121bf5;color:#e8f2f7;border:1px solid #2d6f7d;
    border-radius:16px;box-shadow:0 14px 45px #000c;font:13px/1.4 system-ui,-apple-system,sans-serif;text-align:left;user-select:text}
  #bogoMod[hidden]{display:none!important}
  #bogoMod *{box-sizing:border-box;font-family:inherit}
  #bogoMod header{display:flex;align-items:center;gap:8px;padding:11px 13px;border-bottom:1px solid #ffffff18;position:sticky;top:0;
    background:#08121bf5;z-index:2;cursor:grab;touch-action:none;user-select:none}
  #bogoMod header:active{cursor:grabbing}
  #bogoMod header b{font-size:14px;letter-spacing:.1em;color:#6ef7c8;flex:1}
  #bogoMod header button{width:28px;height:28px;border:0;border-radius:8px;background:#ffffff1a;color:#fff;font-size:17px;cursor:pointer}
  #bogoMod nav{display:flex;gap:5px;padding:9px 11px 0;position:sticky;top:50px;background:#08121bf5;z-index:1}
  #bogoMod nav button{flex:1;padding:7px 5px;border:1px solid #ffffff20;border-radius:9px;background:#ffffff0d;color:#cfe3ea;font-size:12px;cursor:pointer}
  #bogoMod nav button.activo{background:#6ef7c8;border-color:#6ef7c8;color:#04151b;font-weight:800}
  #bogoMod section{padding:12px 13px 6px;display:none}
  #bogoMod section.activo{display:block}
  #bogoMod h4{margin:0 0 7px;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#8eb5c2}
  #bogoMod label{display:block;margin:8px 0 4px;color:#a9c7d2;font-size:12px}
  #bogoMod select,#bogoMod input[type=text],#bogoMod input[type=url]{width:100%;padding:8px 9px;border-radius:9px;border:1px solid #ffffff2e;background:#00000073;color:#fff;font-size:13px}
  #bogoMod input[type=file]{width:100%;padding:6px;border-radius:9px;border:1px solid #ffffff2e;background:#00000073;color:#bfe2d8;font-size:11px}
  #bogoMod input[type=color]{width:46px;height:34px;padding:2px;border-radius:9px;border:1px solid #ffffff2e;background:#00000073;cursor:pointer}
  #bogoMod .fila{display:flex;gap:7px;align-items:center;flex-wrap:wrap;margin-top:9px}
  #bogoMod .fila > select{flex:1;min-width:140px}
  #bogoMod button.acc{flex:1;min-width:90px;padding:8px 11px;border:0;border-radius:10px;background:#6ef7c8;color:#04151b;font-weight:800;font-size:12px;cursor:pointer}
  #bogoMod button.acc:hover{filter:brightness(1.08)}
  #bogoMod button.acc.sec{background:#ffffff1a;color:#dcebf0}
  #bogoMod button.acc.err{background:#ff5b6e;color:#fff}
  #bogoMod button.mini{padding:5px 9px;border:0;border-radius:8px;background:#ffffff1c;color:#dcebf0;font-size:11px;font-weight:700;cursor:pointer}
  #bogoMod button.mini:disabled{opacity:.4;cursor:default}
  #bogoMod .nota{margin:9px 0 0;color:#89a6b0;font-size:11px}
  #bogoMod .estado{margin:8px 0 0;color:#ffdb61;font-size:11px;min-height:15px}
  #bogoMod .lista{margin-top:9px;border-top:1px solid #ffffff14;max-height:280px;overflow:auto}
  #bogoMod .arma{display:flex;align-items:center;gap:6px;padding:7px 0;border-bottom:1px solid #ffffff10}
  #bogoMod .arma .info{flex:1;min-width:0}
  #bogoMod .arma .info b{display:block;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #bogoMod .arma .info small{color:#8ba7b2;font-size:10px}
  #bogoMod .arma .tiene{color:#6ef7c8;font-size:10px;white-space:nowrap}
  #bogoMod footer{padding:9px 13px 11px;border-top:1px solid #ffffff18;color:#7e99a4;font-size:10px}
  @media(max-width:520px){#bogoMod{left:8px;right:8px;width:auto;max-height:calc(100dvh - 60px)}}
  `
  document.head.appendChild(estilo)

  // Tema verde retro/matrix (segunda capa para no reescribir estilos viejos).
  const estiloMatrix = document.createElement('style')
  estiloMatrix.id = 'bogoModEstiloMatrix'
  estiloMatrix.textContent = `
  #bogoModBtn{position:fixed;left:50%;top:max(8px,env(safe-area-inset-top));transform:translateX(-50%);z-index:2147483000;
    padding:7px 15px;border:1px solid #39ff14;border-radius:3px;background:#020b05f2;color:#39ff14;font:900 12px/1 'Courier New',ui-monospace,monospace;
    letter-spacing:.18em;text-shadow:0 0 8px #39ff14;box-shadow:0 0 16px #39ff1466,inset 0 0 10px #39ff1422;cursor:pointer;pointer-events:auto;touch-action:manipulation}
  #bogoModBtn:hover{background:#07210e;box-shadow:0 0 22px #39ff14aa}
  #bogoMod{position:fixed;right:12px;top:calc(max(8px,env(safe-area-inset-top)) + 44px);z-index:2147483001;width:min(390px,calc(100vw - 24px));
    max-height:calc(100dvh - 70px);overflow:auto;pointer-events:auto;background:repeating-linear-gradient(0deg,#020b05f5 0 2px,#031108f5 2px 4px);
    color:#a8ffc0;border:1px solid #39ff14;border-radius:5px;box-shadow:0 0 26px #00ff884d,0 14px 40px #000c,inset 0 0 28px #00ff8814;
    font-family:'Courier New',ui-monospace,monospace;text-align:left;user-select:text;scrollbar-color:#39ff14 #031108}
  #bogoMod *{font-family:'Courier New',ui-monospace,monospace}
  #bogoMod header{background:#020b05;border-bottom:1px solid #39ff1466;color:#39ff14}
  #bogoMod header b{color:#39ff14;text-shadow:0 0 10px #39ff14;letter-spacing:.16em;font-size:14px}
  #bogoMod header button{width:28px;height:28px;border:1px solid #39ff1477;border-radius:3px;background:#031508;color:#39ff14;font-size:16px;cursor:pointer}
  #bogoMod header button:hover{background:#39ff14;color:#001a08}
  #bogoMod nav{background:#020b05;gap:4px}
  #bogoMod nav button{border:1px solid #39ff1455;border-radius:3px;background:#031508;color:#7dffa8;font-size:11px;text-transform:uppercase;letter-spacing:.07em}
  #bogoMod nav button:hover{background:#0a2a12;color:#d6ffe2}
  #bogoMod nav button.activo{background:#39ff14;border-color:#39ff14;color:#001a08;font-weight:900;box-shadow:0 0 12px #39ff1488}
  #bogoMod h4{color:#39ff14;text-shadow:0 0 6px #39ff1466;letter-spacing:.14em}
  #bogoMod label{color:#73d98f}
  #bogoMod select,#bogoMod input[type=text]{background:#031108;border:1px solid #39ff1466;border-radius:3px;color:#caffd8;font-size:12px;outline:none}
  #bogoMod select:focus,#bogoMod input:focus{box-shadow:0 0 9px #39ff1466;border-color:#39ff14}
  #bogoMod input[type=color]{border:1px solid #39ff1466;border-radius:3px;background:#031108}
  #bogoMod button.acc{border:1px solid #39ff14;border-radius:3px;background:#39ff14;color:#001a08;font-weight:900;text-transform:uppercase;letter-spacing:.04em;box-shadow:0 0 10px #39ff1444}
  #bogoMod button.acc:hover{background:#7dff9e;box-shadow:0 0 16px #39ff14aa;filter:none}
  #bogoMod button.acc.sec{background:#031508;color:#9dffb8;border-color:#39ff1477;box-shadow:none}
  #bogoMod button.acc.sec:hover{background:#0a2a12;color:#d6ffe2}
  #bogoMod button.mini{border:1px solid #39ff1466;border-radius:3px;background:#031508;color:#a8ffc0;font-size:10px;text-transform:uppercase}
  #bogoMod button.mini:hover{background:#39ff14;color:#001a08}
  #bogoMod .nota{color:#5f9f75}
  #bogoMod .estado{color:#b8ff6a;text-shadow:0 0 6px #b8ff6a33}
  #bogoMod .lista{border-top:1px solid #39ff1433}
  #bogoMod .arma{border-bottom:1px dashed #39ff1422}
  #bogoMod .arma .info small{color:#67b785}
  #bogoMod .arma .tiene{color:#39ff14}
  #bogoMod .prev-slot{position:relative;height:158px;margin:0 0 10px}
  #bogoMod .preview{position:absolute;inset:0;margin:0;height:auto;border:1px solid #39ff1466;border-radius:4px;overflow:hidden;
    background:radial-gradient(circle at 50% 38%,#0a3318 0,#031108 60%,#010703 100%);box-shadow:inset 0 0 24px #39ff1422}
  #bogoMod .preview canvas{display:block;width:100%;height:100%}
  #bogoMod .prev-etiqueta{position:absolute;left:8px;bottom:6px;right:8px;color:#39ff14;font-size:11px;font-weight:700;
    text-transform:uppercase;letter-spacing:.08em;text-shadow:0 0 6px #000,0 0 8px #39ff1466;pointer-events:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #bogoMod .prev-estado{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#39ff14;font-size:12px;
    letter-spacing:.12em;text-transform:uppercase;text-align:center;padding:8px;text-shadow:0 0 10px #39ff14;pointer-events:none}
  #bogoMod .prev-estado:empty{display:none}
  #bogoMod footer{background:#020b05cc;border-top:1px solid #39ff1444;color:#5f9f75}
  #bogoMod .social-banner{display:block;width:100%;height:auto;margin:0 0 8px;border:1px solid #39ff1477;border-radius:3px;
    box-shadow:0 0 10px #39ff1422,inset 0 0 10px #000;background:#050807}
  #bogoMod .social{display:flex;gap:6px;margin-bottom:9px}
  #bogoMod .social a{flex:1;display:flex;align-items:center;justify-content:center;gap:5px;text-align:center;text-decoration:none;padding:7px 4px;border:1px solid #39ff1477;border-radius:3px;background:#031508;
    color:#7dffa8;font-size:10px;font-weight:900;letter-spacing:.05em;box-shadow:inset 0 0 10px #39ff1414;cursor:pointer}
  #bogoMod .social a svg{width:14px;height:14px;flex:none;fill:currentColor}
  #bogoMod .social a:hover{background:#39ff14;color:#001a08;box-shadow:0 0 12px #39ff1488;text-decoration:none}
  @media(max-width:520px){#bogoMod{left:8px;right:8px;width:auto;max-height:calc(100dvh - 60px)}}
  `
  document.head.appendChild(estiloMatrix)

  const boton = document.createElement('button')
  boton.id = 'bogoModBtn'
  boton.type = 'button'
  boton.textContent = 'MOD'
  document.body.appendChild(boton)

  const panel = document.createElement('div')
  panel.id = 'bogoMod'
  panel.hidden = true
  panel.innerHTML = `
    <header><b>BOGOTOWN // MOD</b><button type="button" title="Cerrar (F2)" data-cerrar>×</button></header>
    <nav>
      <button type="button" data-tab="personaje" class="activo">Personaje</button>
      <button type="button" data-tab="armas">Armas</button>
      <button type="button" data-tab="vehiculos">Vehículos</button>
    </nav>
    <section data-panel="personaje" class="activo">
      <h4>Personaje</h4>
      <div class="prev-slot" data-slot="personaje"></div>
      <select id="bogoModeloSel"></select>
      <div class="fila">
        <button type="button" class="acc" id="bogoAplicar">Aplicar modelo</button>
        <button type="button" class="acc sec" id="bogoAleatorio">Aleatorio</button>
      </div>
      <p class="estado" id="bogoEstadoPersona"></p>
      <p class="nota">Los personajes GLB usan las animaciones del juego y se comparten en salas con otros usuarios del mod.</p>
      <p class="nota" id="bogoSyncEstado"></p>
    </section>
    <section data-panel="armas">
      <h4>Armas y munición</h4>
      <div class="prev-slot" data-slot="arma"></div>
      <label for="bogoArmaSel">Arma</label>
      <select id="bogoArmaSel"></select>
      <div class="fila">
        <button type="button" class="acc" id="bogoDarTodo">Darme todo</button>
        <button type="button" class="acc sec" id="bogoChaleco">Chaleco 100%</button>
      </div>
      <div class="fila">
        <button type="button" class="acc sec" data-dinero="100000">+$100.000</button>
        <button type="button" class="acc sec" data-dinero="1000000">+$1.000.000</button>
        <span id="bogoPlata" style="color:#b8ff6a;font-weight:700;font-size:12px"></span>
      </div>
      <label style="display:flex;gap:7px;align-items:center;margin-top:11px;color:#e8f2f7">
        <input type="checkbox" id="bogoInfinito"> Munición infinita (no gasta balas)
      </label>
      <div class="lista" id="bogoArmas"></div>
      <p class="estado" id="bogoEstadoArmas"></p>
      <p class="nota">Online: los disparos y el daño se sincronizan como en el juego normal.</p>
    </section>
    <section data-panel="vehiculos">
      <h4>Spawnear vehículo</h4>
      <div class="prev-slot" data-slot="vehiculo"></div>
      <label for="bogoCocheSel">Modelo</label>
      <select id="bogoCocheSel"></select>
      <div class="fila">
        <label for="bogoColor" style="margin:0">Color</label>
        <input type="color" id="bogoColor" value="#d8d8d5">
        <button type="button" class="acc" id="bogoSpawn" style="min-width:150px">Spawnear delante de mí</button>
      </div>
      <p class="estado" id="bogoEstadoCoche"></p>
      <p class="nota">Online: los demás ven el carro cuando te subes y lo manejas; un vehículo vacío spawneado solo existe en tu pantalla. Al viajar o reaparecer, los carros spawneados vuelven a su sitio.</p>
    </section>
    <footer>
      <img class="social-banner" src="https://cdn.jsdelivr.net/gh/CesarM8761/bogotown-modmenu@main/retromedia.png" onerror="this.onerror=null;this.src='https://raw.githubusercontent.com/CesarM8761/bogotown-modmenu/main/retromedia.png'" alt="RetroMedia — Kick y YouTube" loading="lazy">
      <div class="social">
        <a href="https://www.youtube.com/@Retro-http?sub_confirmation=1" target="_blank" rel="noopener noreferrer" title="YouTube" aria-label="YouTube">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8zM9.6 15.6V8.4L15.8 12l-6.2 3.6z"/></svg>
          <span>YOUTUBE</span>
        </a>
        <a href="https://kick.com/retro-http" target="_blank" rel="noopener noreferrer" title="Kick" aria-label="Kick">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 2h6v7h2V5h5v4h4v5h-4v4h-5v-4H8v8H2V2z"/></svg>
          <span>KICK</span>
        </a>
        <a href="https://www.tiktok.com/@retro_http" target="_blank" rel="noopener noreferrer" title="TikTok" aria-label="TikTok">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.6 2c.4 2.2 1.7 3.9 3.9 4.1v3.1c-1.4.1-2.7-.3-3.9-1.1v6.6c0 4-3.2 6.7-6.8 6.3-2.9-.3-5.2-2.6-5.5-5.5C3.9 12 6.6 9 10.3 9c.5 0 1 .1 1.5.2v3.3c-.4-.2-.9-.3-1.4-.3-1.7 0-3 1.4-3 3.1s1.3 3.1 3 3.1 3-1.3 3-3V2h3.2z"/></svg>
          <span>TIKTOK</span>
        </a>
      </div>
      <div>F2 o \` abre/cierra · Hecho para bogo.town usando los módulos del propio juego</div>
    </footer>
  `
  document.body.appendChild(panel)

  // Evita que teclas/clics del menú muevan al personaje o disparen.
  for (const ev of ['keydown', 'keyup', 'keypress']) panel.addEventListener(ev, e => e.stopPropagation())
  for (const ev of ['pointerdown', 'pointerup', 'click', 'dblclick', 'wheel', 'touchstart', 'touchmove', 'contextmenu'])
    panel.addEventListener(ev, e => e.stopPropagation())
  boton.addEventListener('pointerdown', e => e.stopPropagation())
  boton.addEventListener('click', e => { e.stopPropagation(); toggle() })

  // Arrastrar la ventana del menú desde su cabecera.
  const cabecera = panel.querySelector('header')
  let arrastre = null
  cabecera.addEventListener('pointerdown', e => {
    if (e.target.closest?.('[data-cerrar]')) return
    if (e.button !== undefined && e.button !== 0) return
    const r = panel.getBoundingClientRect()
    panel.style.left = r.left + 'px'; panel.style.top = r.top + 'px'; panel.style.right = 'auto'; panel.style.width = r.width + 'px'
    arrastre = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top }
    try { cabecera.setPointerCapture(e.pointerId) } catch {}
    e.preventDefault(); e.stopPropagation()
  })
  cabecera.addEventListener('pointermove', e => {
    if (!arrastre || e.pointerId !== arrastre.id) return
    const w = panel.offsetWidth, h = panel.offsetHeight
    const x = Math.min(Math.max(0, innerWidth - w), Math.max(0, e.clientX - arrastre.dx))
    const y = Math.min(Math.max(0, innerHeight - h), Math.max(0, e.clientY - arrastre.dy))
    panel.style.left = x + 'px'; panel.style.top = y + 'px'
    e.preventDefault()
  })
  const soltarArrastre = e => {
    if (arrastre && e.pointerId === arrastre.id) {
      arrastre = null
      try { cabecera.releasePointerCapture(e.pointerId) } catch {}
    }
  }
  cabecera.addEventListener('pointerup', soltarArrastre)
  cabecera.addEventListener('pointercancel', soltarArrastre)

  let abierto = false
  function toggle(forzar) {
    abierto = typeof forzar === 'boolean' ? forzar : !abierto
    panel.hidden = !abierto
    if (abierto) {
      document.activeElement?.blur?.()
      pintarArmas()
      estadoSyncUI()
    }
  }
  window.addEventListener('keydown', e => {
    if (e.code === 'F2' || e.code === 'Backquote') {
      e.preventDefault(); e.stopImmediatePropagation(); toggle(); return
    }
    if (abierto && e.code === 'Escape') {
      e.preventDefault(); e.stopImmediatePropagation(); toggle(false); return
    }
    if (abierto && !panel.contains(e.target) && !e.ctrlKey && !e.metaKey && !e.altKey &&
        !['F1', 'F5', 'F11', 'F12'].includes(e.code)) {
      e.preventDefault(); e.stopImmediatePropagation()
    }
  }, true)
  window.addEventListener('keyup', e => { if (abierto && !panel.contains(e.target)) e.stopImmediatePropagation() }, true)

  // Pestañas
  for (const b of panel.querySelectorAll('nav button')) b.onclick = () => {
    for (const o of panel.querySelectorAll('nav button')) o.classList.toggle('activo', o === b)
    for (const s of panel.querySelectorAll('section')) s.classList.toggle('activo', s.dataset.panel === b.dataset.tab)
    const prevKey = b.dataset.tab === 'armas' ? 'arma' : b.dataset.tab === 'vehiculos' ? 'vehiculo' : 'personaje'
    try { cambiarPestana(prevKey) } catch (e) { console.warn('MOD: preview', e) }
  }
  panel.querySelector('[data-cerrar]').onclick = () => toggle(false)

  // ---- Personaje ----
  const selModelo = panel.querySelector('#bogoModeloSel')
  const estadoPersona = panel.querySelector('#bogoEstadoPersona')
  for (const id of MODELOS) {
    const o = document.createElement('option')
    o.value = id; o.textContent = NOMBRES[id] ? `${NOMBRES[id]} — ${id}` : id
    selModelo.appendChild(o)
  }
  function ponerPersona(id, silencioso) {
    if (!id) return
    selModelo.value = id
    if (SKINS_GLB.has(id)) {
      const nombre = SKINS_GLB.get(id).nombre
      activoGLB = id
      cfg.persona = id
      guardarCfg()
      glbFallidos.delete(id)
      estadoPersona.style.color = '#b8ff6a'
      estadoPersona.textContent = silencioso ? 'Cargando ' + nombre + '…' : 'Cargando ' + nombre + ' (animaciones del juego)…'
      obtenerModeloGLB(id).then(() => {
        if (activoGLB !== id) return
        estadoPersona.textContent = nombre + ' activo · animaciones del juego' + (silencioso ? '' : ' · se comparte con otros usuarios del mod')
        estadoSyncUI()
      }).catch(e => {
        if (activoGLB === id) {
          activoGLB = null
          if (cfg.persona === id) { delete cfg.persona; guardarCfg() }
          estadoPersona.style.color = '#ff6a6a'
          estadoPersona.textContent = 'No se pudo cargar ' + nombre + ': ' + (e?.message || e)
          estadoSyncUI()
        }
      })
      enviarFichaMod()
      estadoSyncUI()
      try { actualizarPreviewPersonaje(id) } catch {}
      return
    }
    activoGLB = null
    if (!silencioso) estadoPersona.textContent = 'Aplicando modelo…'
    const error = aplicarModelo(id)
    if (error) { estadoPersona.textContent = 'Error: ' + error; estadoPersona.style.color = '#ff6a6a' }
    else {
      estadoPersona.style.color = '#b8ff6a'
      estadoPersona.textContent = 'Modelo aplicado: ' + (NOMBRES[id] || id) + (silencioso ? '' : ' (puede tardar un momento en cargar)')
    }
    estadoSyncUI()
    try { actualizarPreviewPersonaje(id) } catch {}
  }
  panel.querySelector('#bogoAplicar').onclick = () => ponerPersona(selModelo.value)
  selModelo.onchange = () => ponerPersona(selModelo.value)
  panel.querySelector('#bogoAleatorio').onclick = () => ponerPersona(MODELOS[Math.floor(Math.random() * MODELOS.length)])

  // ---- Armas ----
  const listaArmas = panel.querySelector('#bogoArmas')
  const estadoArmas = panel.querySelector('#bogoEstadoArmas')
  const plataTxt = panel.querySelector('#bogoPlata')
  const infCheck = panel.querySelector('#bogoInfinito')
  const selArma = panel.querySelector('#bogoArmaSel')
  for (const a of ARMAS) {
    const o = document.createElement('option')
    o.value = a.id; o.textContent = a.nombre
    selArma.appendChild(o)
  }
  selArma.onchange = () => { try { actualizarPreviewArma(selArma.value) } catch {} }
  const usarOriginal = arsenal.usar.bind(arsenal)
  function setInfinito(v) {
    cfg.infinito = !!v
    infCheck.checked = cfg.infinito
    arsenal.usar = cfg.infinito ? () => true : usarOriginal
    guardarCfg()
  }
  function darArma(a) {
    if (!a.precio) return
    if (!arsenal.tiene(a.id)) {
      const falta = a.precio - arsenal.plata
      if (falta > 0) arsenal.sumar(falta)
      const err = arsenal.comprar(a.id)
      if (err) estadoArmas.textContent = err
    }
  }
  function equipar(a) {
    selArma.value = a.id
    try { actualizarPreviewArma(a.id) } catch {}
    if (a.precio && !arsenal.tiene(a.id)) { estadoArmas.textContent = 'Primero dale el arma'; return }
    if (p.seat) { estadoArmas.textContent = 'Baja del vehículo para equipar'; return }
    const botones = document.querySelectorAll('#equipo button')
    const b = botones[a.clase]
    if (!b) return
    if (a.clase === 0) { b.click(); estadoArmas.textContent = 'Equipado: Puños'; return }
    const nombre = document.getElementById('nombreArma')
    for (let i = 0; i < 30; i++) {
      b.click()
      if (nombre && nombre.textContent.startsWith(a.nombre)) {
        estadoArmas.textContent = 'Equipado: ' + a.nombre + ' · ' + arsenal.balas(a.calibre) + ' balas'
        return
      }
    }
    estadoArmas.textContent = 'No se pudo equipar (¿estás en pausa o en un vehículo?)'
  }
  function pintarArmas() {
    plataTxt.textContent = pesos(arsenal.plata)
    listaArmas.replaceChildren()
    for (const a of ARMAS) {
      const fila = document.createElement('div'); fila.className = 'arma'
      const info = document.createElement('div'); info.className = 'info'
      const b = document.createElement('b'); b.textContent = a.nombre
      const s = document.createElement('small')
      s.textContent = a.calibre ? (a.tipo + ' · ' + CALIBRES[a.calibre].nombre + ' · ' + arsenal.balas(a.calibre) + ' balas') : 'Cuerpo a cuerpo'
      info.append(b, s)
      const tiene = document.createElement('span'); tiene.className = 'tiene'
      tiene.textContent = arsenal.tiene(a.id) ? 'Tienes' : ''
      fila.append(info, tiene)
      if (a.precio && !arsenal.tiene(a.id)) {
        const dar = document.createElement('button'); dar.type = 'button'; dar.className = 'mini'; dar.textContent = 'Dar'
        dar.onclick = () => { darArma(a); pintarArmas() }
        fila.appendChild(dar)
      }
      if (arsenal.tiene(a.id)) {
        const eq = document.createElement('button'); eq.type = 'button'; eq.className = 'mini'; eq.textContent = 'Equipar'
        eq.onclick = () => equipar(a)
        fila.appendChild(eq)
      }
      listaArmas.appendChild(fila)
    }
  }
  panel.querySelector('#bogoDarTodo').onclick = () => {
    estadoArmas.textContent = 'Dando armas…'
    if (arsenal.plata < 1000000) arsenal.sumar(1000000 - arsenal.plata)
    for (const a of ARMAS) if (a.precio && !arsenal.tiene(a.id)) arsenal.comprar(a.id)
    for (const k of Object.keys(CALIBRES)) for (let i = 0; i < 12; i++) arsenal.comprarBalas(k)
    if (arsenal.chaleco < 100) arsenal.comprarChaleco()
    estadoArmas.textContent = 'Todas las armas, munición y chaleco al máximo'
    pintarArmas()
  }
  panel.querySelector('#bogoChaleco').onclick = () => {
    if (arsenal.plata < 40000) arsenal.sumar(40000 - arsenal.plata)
    if (arsenal.chaleco < 100) arsenal.comprarChaleco()
    estadoArmas.textContent = 'Chaleco: ' + Math.round(arsenal.chaleco) + '%'
    pintarArmas()
  }
  for (const b of panel.querySelectorAll('[data-dinero]')) b.onclick = () => {
    arsenal.sumar(Number(b.dataset.dinero)); pintarArmas()
  }
  infCheck.onchange = () => {
    setInfinito(infCheck.checked)
    estadoArmas.textContent = infCheck.checked ? 'Munición infinita activada' : 'Munición infinita desactivada'
  }
  arsenal.alCambiar(() => { if (!panel.hidden) pintarArmas() })

  // ---- Vehículos ----
  const selCoche = panel.querySelector('#bogoCocheSel')
  const selColor = panel.querySelector('#bogoColor')
  const estadoCoche = panel.querySelector('#bogoEstadoCoche')
  const modelosCoche = []
  for (const perfil of perfilesCarro) {
    const clave = perfil[6]
    if (!clave || !(perfil[7] > 0) || modelosCoche.some(m => m.clave === clave)) continue
    modelosCoche.push({ clave, nombre: perfil[0] })
  }
  const modelosMontura = []
  for (const q of rides) {
    if (!q || q.ajena || !q.obj || q.spec == null) continue
    const clave = 'ride:' + q.spec
    if (modelosMontura.some(m => m.clave === clave)) continue
    const tipo = q.tipo === 'bike' ? 'Bici' : 'Moto'
    modelosMontura.push({ clave, nombre: tipo + ' · ' + (q.modelo || 'Moto/bici'), spec: q.spec })
  }
  const grupoCarros = document.createElement('optgroup'); grupoCarros.label = 'Carros'
  for (const m of modelosCoche) {
    const o = document.createElement('option')
    o.value = m.clave; o.textContent = m.nombre
    grupoCarros.appendChild(o)
  }
  selCoche.appendChild(grupoCarros)
  if (modelosMontura.length) {
    const grupoMonturas = document.createElement('optgroup'); grupoMonturas.label = 'Motos y bicicletas'
    for (const m of modelosMontura) {
      const o = document.createElement('option')
      o.value = m.clave; o.textContent = m.nombre
      grupoMonturas.appendChild(o)
    }
    selCoche.appendChild(grupoMonturas)
  }
  const esClaveMontura = clave => typeof clave === 'string' && clave.startsWith('ride:')
  const existeVehiculo = clave => modelosCoche.some(m => m.clave === clave) || modelosMontura.some(m => m.clave === clave)
  if (cfg.coche && existeVehiculo(cfg.coche)) selCoche.value = cfg.coche
  if (cfg.color && /^#[0-9a-f]{6}$/i.test(cfg.color)) selColor.value = cfg.color
  selColor.disabled = esClaveMontura(selCoche.value)
  const refrescarPrevCoche = () => {
    selColor.disabled = esClaveMontura(selCoche.value)
    try { actualizarPreviewCoche(selCoche.value, selCoche.selectedOptions[0]?.textContent, parseInt(selColor.value.slice(1), 16)) } catch {}
  }
  selCoche.onchange = refrescarPrevCoche
  selColor.oninput = refrescarPrevCoche

  function sitio(buscar) {
    const base = p.a || 0
    for (const d of buscar) for (const g of [0, 0.45, -0.45, 0.85, -0.85, 1.3, -1.3, 1.8, -1.8]) {
      const x = p.x + Math.sin(base + g) * d, z = p.z - Math.cos(base + g) * d
      let bloqueado = false
      try { bloqueado = !!bloqueo(x, z, 1.25, p.seat, true, 0) } catch {}
      if (!bloqueado) return { x, z, a: base + g }
    }
    const d = buscar[0]
    return { x: p.x + Math.sin(base) * d, z: p.z - Math.cos(base) * d, a: base }
  }
  function placa() {
    const letras = 'ABCDEFGHJKLMNPRSTUVWXYZ'
    let s = ''
    for (let i = 0; i < 3; i++) s += letras[Math.floor(Math.random() * letras.length)]
    return s + ' ' + String(100 + Math.floor(Math.random() * 900))
  }
  let turnoCoche = 0
  function escogerCoche() {
    const validos = cars.filter(q => q.pool && q.obj?.visible && !q.tomado && !q.guiado && q !== p.seat && !q.sport)
    if (validos.length) {
      validos.sort((a, b) => (a.__modTurno || 0) - (b.__modTurno || 0))
      return validos[0]
    }
    const otros = cars.filter(q => q !== p.seat && q.obj?.visible && !q.tomado && !q.guiado && !q.sport)
    return otros.find(q => q.real) || otros[0] || null
  }
  let turnoRide = 0
  function traerMontura(spec, etiqueta) {
    const q = rides.find(r => r && !r.ajena && r.obj && r.spec === spec)
    if (!q) { estadoCoche.style.color = '#ff8a95'; estadoCoche.textContent = 'No se encontró esa moto/bici'; return }
    if (q === p.seat) { estadoCoche.style.color = '#b8ff6a'; estadoCoche.textContent = 'Ya vas en ' + (etiqueta || q.modelo || 'esa montura'); return }
    const { x, z, a } = sitio([4, 6, 9, 13])
    q.__modTurno = ++turnoRide
    try {
      Object.assign(q, { tomado: false, vuelco: null, px: null, pz: null, nivel: 0, ocultaCapo: false, x, z, a })
      q.obj.visible = true
      poseRide(q)
      estadoCoche.style.color = '#b8ff6a'
      estadoCoche.textContent = 'Montura traída: ' + (etiqueta || q.modelo || 'moto/bici') + ' — a unos ' + Math.round(Math.hypot(x - p.x, z - p.z)) + ' m'
    } catch (e) {
      estadoCoche.style.color = '#ff8a95'
      estadoCoche.textContent = 'No se pudo traer la montura: ' + (e && e.message || e)
    }
  }
  panel.querySelector('#bogoSpawn').onclick = () => {
    const clave = selCoche.value
    cfg.coche = clave; cfg.color = selColor.value; guardarCfg()
    if (esClaveMontura(clave)) {
      traerMontura(Number(clave.slice(5)), selCoche.selectedOptions[0]?.textContent)
      return
    }
    const color = parseInt(selColor.value.slice(1), 16)
    const q = escogerCoche()
    if (!q) { estadoCoche.textContent = 'No hay ningún carro libre cerca'; estadoCoche.style.color = '#ff8a95'; return }
    const { x, z, a } = sitio([6, 9, 12, 16, 21])
    const num = placa()
    const ok = revestirAuto(q, clave, color, num, false)
    Object.assign(q, { salud: 100, desplazado: true, tomado: false, bahia: false, contacto: 0, apoyo: 0, inclinacionVial: undefined, marcha: 0, __modTurno: ++turnoCoche })
    try { ubicarAuto(q, x, z, a) } catch {}
    q.obj.visible = true
    if (q.obj) q.obj.matrixWorldNeedsUpdate = true
    estadoCoche.style.color = '#b8ff6a'
    estadoCoche.textContent = ok
      ? 'Carro spawneado: ' + selCoche.selectedOptions[0].textContent + ' (' + num + ') — a unos ' + Math.round(Math.hypot(x - p.x, z - p.z)) + ' m'
      : 'Carro movido, pero no se pudo cambiar el modelo'
  }

  // ---- Previews 3D (personaje, vehículo y arma) ----
  const prevSlots = {
    personaje: panel.querySelector('[data-slot="personaje"]'),
    arma: panel.querySelector('[data-slot="arma"]'),
    vehiculo: panel.querySelector('[data-slot="vehiculo"]')
  }
  const prevCont = document.createElement('div')
  prevCont.className = 'preview'
  const prevCanvas = document.createElement('canvas')
  const prevEtiqueta = document.createElement('div'); prevEtiqueta.className = 'prev-etiqueta'
  const prevEstado = document.createElement('div'); prevEstado.className = 'prev-estado'
  let prevRenderer = null
  try {
    prevRenderer = new T.WebGLRenderer({ canvas: prevCanvas, alpha: true, antialias: true, powerPreference: 'low-power' })
    prevRenderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.6))
    prevRenderer.setSize(340, 160, false)
    prevCont.appendChild(prevCanvas)
  } catch (e) { console.warn('MOD: sin preview 3D', e) }
  prevCont.append(prevEstado, prevEtiqueta)
  const prevScene = new T.Scene()
  const prevCam = new T.PerspectiveCamera(33, 340 / 160, .05, 100)
  prevScene.add(new T.HemisphereLight(0xf0fff5, 0x0c130e, 2.2))
  const prevDir = new T.DirectionalLight(0xffffff, 2.6); prevDir.position.set(2.5, 4, 4); prevScene.add(prevDir)
  const prevRim = new T.DirectionalLight(0x39ff14, 1.1); prevRim.position.set(-3, 2, -4); prevScene.add(prevRim)
  prevScene.add(new T.AmbientLight(0x405048, .8))
  let prevTipo = '', prevToken = 0, prevObjeto = null, prevAvatar = null, prevListo = false

  function limpiarPrev() {
    prevToken++
    prevListo = false; prevObjeto = null; prevAvatar = null
    for (const o of [...prevScene.children]) {
      if (o.isLight) continue
      o.traverse?.(q => { if (q.skeleton) q.skeleton.dispose() })
      prevScene.remove(o)
    }
  }
  function etiquetaPrev(txt) { prevEtiqueta.textContent = txt || '' }
  function estadoPrev(txt, grande) {
    prevEstado.textContent = txt || ''
    prevEstado.style.fontSize = grande ? '22px' : '12px'
  }
  function encuadrarPrevCam(dx, dy, dz, cx = 0, cy = 0, cz = 0) {
    const r = Math.max(.5, Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)))
    prevCam.position.set(cx + dx, cy + dy, cz + dz)
    prevCam.near = .02; prevCam.far = 100
    prevCam.lookAt(cx, cy, cz); prevCam.updateProjectionMatrix()
  }
  function actualizarPreviewPersonaje(id) {
    prevTipo = 'personaje'
    limpiarPrev(); const tok = prevToken
    etiquetaPrev(NOMBRES[id] || id); estadoPrev('')
    if (!prevRenderer) return
    const crear = async () => {
      let persona
      if (SKINS_GLB.has(id)) {
        estadoPrev('CARGANDO ' + (SKINS_GLB.get(id).nombre || id).toUpperCase() + '...')
        const e = await obtenerModeloGLB(id)
        if (tok !== prevToken) return
        persona = e.clave
      } else persona = personaDe(id)
      if (tok !== prevToken) return
      const av = protagonista(T, prevScene, { persona })
      if (tok !== prevToken) { prevScene.remove(av.raiz); av.raiz.traverse(q => q.skeleton?.dispose()); return }
      prevAvatar = av; prevObjeto = av.raiz
      prevCam.position.set(.9, 1.18, 3.35); prevCam.near = .05; prevCam.far = 30
      prevCam.lookAt(0, .96, 0); prevCam.updateProjectionMatrix()
      await av.listo
      if (tok !== prevToken) return
      estadoPrev('')
      prevListo = true
    }
    crear().catch(e => { if (tok === prevToken) { estadoPrev('SIN PREVIEW'); console.warn('MOD: preview personaje', e) } })
  }
  function actualizarPreviewCoche(clave, nombre, color) {
    prevTipo = 'vehiculo'
    limpiarPrev(); const tok = prevToken
    const m = modelosCoche.find(x => x.clave === clave) || modelosMontura.find(x => x.clave === clave)
    etiquetaPrev(nombre || m?.nombre || clave); estadoPrev('')
    if (!prevRenderer) return
    let g = null
    if (esClaveMontura(clave)) {
      const spec = Number(clave.slice(5))
      const r = rides.find(x => x && !x.ajena && x.obj && x.spec === spec)
      if (!r || !r.obj) { estadoPrev('SIN PREVIEW'); return }
      try {
        g = r.obj.clone(true)
        g.position.set(0, 0, 0)
        g.quaternion.identity()
        g.scale.set(1, 1, 1)
        g.visible = true
        g.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.visible = true } })
      } catch (e) { g = null }
      if (!g) { estadoPrev('SIN PREVIEW'); return }
      g.rotation.y = .65
    } else {
      let datos = null
      try { datos = autoReal(clave, false) } catch {}
      if (!datos || !datos.partes) { estadoPrev('SIN PREVIEW'); return }
      g = new T.Group()
      const matChapa = new T.MeshStandardMaterial({ vertexColors: true, metalness: .35, roughness: .42, color: new T.Color(color || 0xd8d8d5) })
      const matBajo = new T.MeshStandardMaterial({ vertexColors: true, metalness: .15, roughness: .72 })
      const matLuna = new T.MeshStandardMaterial({ color: 0x0a2620, transparent: true, opacity: .55, roughness: .15, metalness: .25, side: T.DoubleSide })
      for (const [k, geo] of Object.entries(datos.partes)) {
        const mat = k === 'chapa' ? matChapa : k === 'luna' ? matLuna : matBajo
        const malla = new T.Mesh(geo, mat); malla.frustumCulled = false; g.add(malla)
      }
      g.rotation.y = .65
    }
    const caja = new T.Box3().setFromObject(g), tam = caja.getSize(new T.Vector3()), maxd = Math.max(tam.x, tam.y, tam.z) || 1
    g.scale.multiplyScalar(3.1 / maxd)
    const caja2 = new T.Box3().setFromObject(g), c = caja2.getCenter(new T.Vector3()), r = Math.max(.5, caja2.getSize(new T.Vector3()).length() / 2)
    g.position.sub(c)
    prevScene.add(g); prevObjeto = g
    encuadrarPrevCam(r * 1.55, r * .95, r * 1.75)
    prevListo = true
  }
  function actualizarPreviewArma(id) {
    prevTipo = 'arma'
    limpiarPrev(); const tok = prevToken
    const a = ARMAS.find(x => x.id === id) || ARMAS[0]
    etiquetaPrev(a.nombre)
    if (!prevRenderer) return
    if (id === 'punos') { estadoPrev('PUÑOS', true); return }
    estadoPrev('CARGANDO ARMA...')
    armaReal(id).then(ar => {
      if (tok !== prevToken) return
      if (!ar || !ar.partes) { estadoPrev('SIN PREVIEW'); return }
      const g = new T.Group()
      for (const [k, geo] of Object.entries(ar.partes)) {
        const mat = new T.MeshStandardMaterial({ vertexColors: !!geo.attributes.color, color: geo.attributes.color ? 0xffffff : 0x9adfb0, metalness: .55, roughness: .38, side: T.DoubleSide })
        const malla = new T.Mesh(geo, mat); malla.frustumCulled = false; g.add(malla)
      }
      const caja = new T.Box3().setFromObject(g), tam = caja.getSize(new T.Vector3()), maxd = Math.max(tam.x, tam.y, tam.z) || 1
      g.scale.setScalar(2.6 / maxd)
      const caja2 = new T.Box3().setFromObject(g), c = caja2.getCenter(new T.Vector3()), r = Math.max(.3, caja2.getSize(new T.Vector3()).length() / 2)
      g.position.sub(c)
      g.rotation.set(.12, .55, 0)
      prevScene.add(g); prevObjeto = g
      encuadrarPrevCam(r * 1.35, r * .85, r * 1.75)
      estadoPrev('')
      prevListo = true
    }).catch(e => { if (tok === prevToken) { estadoPrev('SIN PREVIEW'); console.warn('MOD: preview arma', e) } })
  }
  function cambiarPestana(tab) {
    const slot = prevSlots[tab]
    if (slot && prevCont.parentNode !== slot) slot.replaceChildren(prevCont)
    if (tab === 'personaje') actualizarPreviewPersonaje(selModelo.value || MODELOS[0])
    else if (tab === 'vehiculo') { selColor.disabled = esClaveMontura(selCoche.value); actualizarPreviewCoche(selCoche.value, selCoche.selectedOptions[0]?.textContent, parseInt(selColor.value.slice(1), 16)) }
    else if (tab === 'arma') actualizarPreviewArma(selArma.value || ARMAS[0].id)
  }
  let prevUltimo = 0, prevErrorLog = false
  function buclePrev(t) {
    if (!panel.hidden && !document.hidden && prevRenderer && prevListo) {
      if (t - prevUltimo > 45) {
        const dt = Math.min(.1, (t - prevUltimo) / 1000); prevUltimo = t
        if (prevTipo === 'personaje' && prevAvatar) {
          try { prevAvatar.actualizar(dt, { x: 0, y: 0, z: 0, a: Math.PI - .35, visible: true, velocidad: 0, salto: 0, vertical: 0, ataque: -1, arma: 0, modelo: 0, apuntar: false, pitch: 0, combo: 0 }) } catch (e) { if (!prevErrorLog) { prevErrorLog = true; console.warn('MOD: preview actualizar', e) } }
        } else if (prevObjeto && prevTipo !== 'personaje') {
          prevObjeto.rotation.y += dt * .55
        }
        try { prevRenderer.render(prevScene, prevCam) } catch (e) { if (!prevErrorLog) { prevErrorLog = true; console.warn('MOD: preview render', e) } }
      }
    }
    requestAnimationFrame(buclePrev)
  }
  requestAnimationFrame(buclePrev)

  window.__bogoModMenu = { toggle, abrir: () => toggle(true), cerrar: () => toggle(false), panel, arsenal, ropero, cars, actor: p,
    glb: { activo: () => activoGLB, modelos: modelosGLB },
    preview: { scene: prevScene, camera: prevCam, renderer: prevRenderer, get objeto() { return prevObjeto }, get tipo() { return prevTipo }, get listo() { return prevListo } },
    sync: { skins, posRemotas, CUSTOM, get ws() { return wsSync }, get yo() { return yoId } } }
  await listo()

  if (cfg.infinito) setInfinito(true)
  if (cfg.persona && MODELOS.includes(cfg.persona)) ponerPersona(cfg.persona, true)
  pintarArmas()
  try { cambiarPestana('personaje') } catch {}
  toggle(true)
})()
