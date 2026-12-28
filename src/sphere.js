// The world around the figure. She stands in the centre of a sphere: black ground below, three rows of dimmed photographs, blue sky with clouds above.
import * as THREE from 'three';

const DEG = Math.PI / 180,
  R = 60,
  TILE_H = 7.8,
  TILE_W = 11.7,
  GAP = 0.4,
  ROWS = [-19.4, -11.2, -3],
  CENTRE = 2.6,
  TOP = ROWS.at(-1) + TILE_H / 2,
  TURN_SECONDS = 0.9, // a tile turns over like a card
  WAVE_SECONDS = 1.6, // from the middle of the screen to the far side of the sphere
  REST_SECONDS = 5; // between two tiles that change on their own

function patch(az, el, w, h) {
  const nx = 10,
    ny = 6,
    pos = [],
    uv = [],
    idx = [];
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const e = (el + (j / ny - 0.5) * h) * DEG,
        a = (az + (i / nx - 0.5) * w) * DEG;
      pos.push(Math.sin(a) * Math.cos(e) * R, Math.sin(e) * R, -Math.cos(a) * Math.cos(e) * R);
      uv.push(i / nx, j / ny);
    }
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i,
        b = a + 1,
        c = a + nx + 1,
        d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// The clouds are drawn once into a texture (azimuth across, height up), so they cost nothing per frame.
function paintClouds(renderer) {
  const rt = new THREE.WebGLRenderTarget(3072, 768, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  rt.texture.wrapS = THREE.RepeatWrapping;
  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      depthTest: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec2 vUv;
      float hash(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float noise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
      float fbm(vec3 p){ float s = 0., a = .5; for (int i = 0; i < 6; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
      float cloud(vec3 d){ vec3 p = vec3(d.x, d.y * 2.6, d.z) * 5.2 + 40.; return fbm(p + 1.1 * fbm(p * .7 + 11.)); }
      void main(){
        float a = vUv.x * 6.2831853, e = mix(-.2, 1.3, vUv.y); vec3 d = vec3(sin(a) * cos(e), sin(e), cos(a) * cos(e));
        float n = cloud(d), up = cloud(normalize(d + vec3(-.03, .05, .02)));
        gl_FragColor = vec4(smoothstep(.50, .74, n), clamp(.5 + (n - up) * 3.2, 0., 1.), 0., 1.);
      }`,
    }),
  );
  const was = renderer.getRenderTarget();
  renderer.setRenderTarget(rt);
  renderer.render(quad, new THREE.Camera());
  renderer.setRenderTarget(was);
  quad.geometry.dispose();
  quad.material.dispose();
  return rt.texture;
}

/** A photograph on the sphere: cropped to its tile, half drained of colour, dark until it has arrived. "face" is how much of it is seen while the tile turns: 1 is flat, 0 is edge-on. */
function tileMaterial(light) {
  return new THREE.ShaderMaterial({
    depthWrite: false,
    depthTest: false,
    blending: THREE.CustomBlending, // blends, yet is drawn before the figure
    uniforms: { map: { value: null }, light, on: { value: 0 }, aspect: { value: 1.5 }, face: { value: 1 } },
    vertexShader:
      'varying vec2 vUv; varying float el; void main(){ vUv = uv; el = degrees(asin(position.y / length(position))); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    // Crop to the tile, drain most of the colour, darken, and let the edges sink into black.
    fragmentShader: `uniform sampler2D map; uniform float light, on, aspect, face; varying vec2 vUv; varying float el; const float top = ${TOP.toFixed(2)}, low = ${(ROWS[0] - TILE_H / 2).toFixed(2)}, mid = ${((ROWS.at(-2) + ROWS.at(-1)) / 2).toFixed(2)};
        void main(){
          float t = ${(TILE_W / TILE_H).toFixed(3)}; vec2 k = aspect > t ? vec2(t / aspect, 1.) : vec2(1., aspect / t);
          vec2 card = vec2((vUv.x - .5) / max(face, .001) + .5, vUv.y); float inside = step(abs(card.x - .5), .5);
          vec3 c = texture2D(map, (clamp(card, 0., 1.) - .5) * k + .5).rgb * mix(.3, 1., face);
          c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, .5); c = c * c * .6 + c * .4;
          vec2 e = smoothstep(vec2(0.), vec2(.05, .075), card) * smoothstep(vec2(0.), vec2(.05, .075), 1. - card);
          // The upper row dissolves into the sky, the lower one into the black ground.
          float melt = 1. - smoothstep(top - 3.6, top - .2, el), sink = smoothstep(low, low + 5.5, el);
          gl_FragColor = vec4(c * light * on * mix(.12, 1., e.x * mix(1., e.y, step(card.y, .5) + step(el, mid))) * sink, inside * melt * mix(1., e.x, smoothstep(top - 4.5, top - 1., el)));
          #include <colorspace_fragment>
        }`,
  });
}

async function download(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  // Decoded away from the main thread, so the animation does not stumble.
  return createImageBitmap(await response.blob(), { imageOrientation: 'flipY' });
}

/** AVIF is less than half the size; browsers that cannot read it get the JPEG. */
const photograph = (file) => download(file.replace(/\.jpg$/, '.avif')).catch(() => download(file));

const wrapAngle = (a) => ((((a + 180) % 360) + 360) % 360) - 180;

/** @param {{ renderer, camera, calm: boolean }} options calm: photographs change without turning */
export function buildSphere({ renderer, camera, calm }) {
  const group = new THREE.Group();
  group.position.y = CENTRE;
  const light = { value: 0 };
  const sky = { value: 0 };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(R, 64, 40),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      uniforms: { clouds: { value: paintClouds(renderer) }, sky, drift: { value: 0 } },
      vertexShader:
        'varying vec3 dir; void main(){ dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform sampler2D clouds; uniform float sky, drift; varying vec3 dir;
      void main(){
        vec3 d = normalize(dir); float e = asin(d.y), a = atan(d.x, d.z) / 6.2831853;
        float rise = smoothstep(radians(${(TOP - 4.5).toFixed(2)}), radians(${(TOP + 0.6).toFixed(2)}), e); if (rise <= 0.) { gl_FragColor = vec4(0., 0., 0., 1.); return; }
        // The angle jumps where it wraps; take its slope from the reading that does not jump there.
        float b = fract(a), v = (e + .2) / 1.5; vec2 gx = vec2(abs(dFdx(a)) < abs(dFdx(b)) ? dFdx(a) : dFdx(b), dFdx(v)), gy = vec2(abs(dFdy(a)) < abs(dFdy(b)) ? dFdy(a) : dFdy(b), dFdy(v));
        vec2 c = textureGrad(clouds, vec2(b + drift, v), gx, gy).rg;
        vec3 blue = mix(vec3(.17, .42, .80), vec3(.035, .16, .50), smoothstep(-.05, .55, e));
        vec3 white = mix(vec3(.30, .38, .50), vec3(.93, .95, .97), c.g);
        gl_FragColor = vec4(mix(blue, white, c.r * .92) * rise * sky, 1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  dome.renderOrder = -11;
  dome.frustumCulled = false;
  group.add(dome);

  // One photograph hangs in several places. Each tile knows which one it shows or waits for.
  const tiles = [];
  for (const [row, el] of ROWS.entries()) {
    const narrowing = Math.cos(el * DEG);
    const columns = Math.round((360 / (TILE_W + GAP)) * narrowing);
    const step = 360 / columns;
    for (let c = 0; c < columns; c++) {
      const az = (c + (row % 2) * 0.5) * step;
      const material = tileMaterial(light);
      const mesh = new THREE.Mesh(patch(az, el, step - GAP / narrowing, TILE_H), material);
      mesh.renderOrder = -10;
      group.add(mesh);
      tiles.push({ az, el, uniforms: material.uniforms, photo: null, due: null, turn: null, next: null });
    }
  }

  let photos = [];
  let textures = []; // of these photographs: undefined until it arrives, null when it cannot be had
  const outdated = []; // of the conflict that was here before; freed once no tile shows them
  let clock = 0;
  let rest = REST_SECONDS;
  const gaze = new THREE.Vector3();

  /** The angle between a tile and the middle of the screen. */
  function aside(tile) {
    camera.getWorldDirection(gaze);
    const middle = Math.atan2(gaze.x, -gaze.z) / DEG + group.rotation.y / DEG;
    return Math.abs(wrapAngle(tile.az - middle));
  }

  /** The photograph for a tile: the one whose other copies are farthest away. "first" settles a draw. */
  function choose(tile, first) {
    let best = null;
    let widest = -1;
    for (let i = 0; i < photos.length; i++) {
      const photo = (i + first) % photos.length;
      if (photo === tile.photo) continue;
      const copies = tiles.filter((x) => x.photo === photo && x !== tile);
      const gap = Math.min(
        999,
        ...copies.map((x) => Math.hypot(wrapAngle(tile.az - x.az), (tile.el - x.el) * 2)),
      );
      if (gap > widest) {
        widest = gap;
        best = photo;
      }
    }
    return best;
  }

  async function load(file) {
    const image = await photograph(file);
    const texture = new THREE.Texture(image);
    texture.flipY = false; // the bitmap is already turned
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    texture.needsUpdate = true;
    renderer.initTexture(texture);
    return texture;
  }

  function put({ uniforms }, texture) {
    uniforms.map.value = texture;
    if (texture) uniforms.aspect.value = texture.image.width / texture.image.height;
    else uniforms.on.value = 0;
  }

  function move(tile, dt) {
    const { uniforms } = tile;
    if (tile.due !== null && tile.turn === null && clock >= tile.due && textures[tile.photo] !== undefined) {
      tile.due = null;
      tile.next = textures[tile.photo];
      if (calm || !uniforms.map.value) put(tile, tile.next);
      else tile.turn = 0;
    }
    if (tile.turn !== null) {
      const before = tile.turn;
      tile.turn = Math.min(1, before + dt / TURN_SECONDS);
      if (before < 0.5 && tile.turn >= 0.5) put(tile, tile.next);
      uniforms.face.value = Math.abs(Math.cos(tile.turn * Math.PI));
      if (tile.turn === 1) tile.turn = null;
    }
    if (uniforms.map.value) uniforms.on.value = Math.min(1, uniforms.on.value + dt * 0.8);
  }

  return {
    group,

    /**
     * Hangs these photographs instead of the ones that are here: tiles turn over in a wave that starts in the
     * middle of the screen. Downloads those in front of the visitor first, a few at a time.
     */
    async show(list) {
      outdated.push(...textures.filter(Boolean));
      photos = list;
      const own = (textures = Array(list.length));
      for (const tile of tiles) tile.photo = null;
      const nearest = list.map(() => 360);
      tiles.forEach((tile, i) => {
        const far = aside(tile);
        tile.photo = choose(tile, i * 7);
        tile.due = clock + (far / 180) * WAVE_SECONDS;
        if (tile.photo !== null) nearest[tile.photo] = Math.min(nearest[tile.photo], far);
      });
      if (!list.length)
        for (const tile of tiles) {
          Object.assign(tile, { due: null, turn: null });
          tile.uniforms.face.value = 1;
          put(tile, null);
        }
      const queue = list.map((_, i) => i).sort((a, b) => nearest[a] - nearest[b]);
      const work = async () => {
        while (queue.length && own === textures) {
          const i = queue.shift();
          const texture = await load(list[i].file).catch((e) => (console.warn(e.message), null));
          own[i] = texture;
          if (own !== textures && texture) outdated.push(texture); // another conflict was chosen meanwhile
        }
      };
      await Promise.all(Array.from({ length: 4 }, work));
    },

    /**
     * Moves the brightness of the photographs (light) and of the sky (day) towards the wanted values.
     * With "change", now and then one photograph in sight gives its place to another.
     */
    update({ light: wanted, day, spin, change, dt }) {
      clock += dt;
      group.rotation.y += spin * dt;
      light.value += (wanted - light.value) * Math.min(1, dt * 2.5);
      sky.value += (day - sky.value) * Math.min(1, dt * 1.6);
      if (spin) dome.material.uniforms.drift.value += dt * 0.0006;
      for (const tile of tiles) move(tile, dt);

      if (tiles.some((tile) => tile.due !== null || tile.turn !== null)) return;
      for (const texture of outdated.splice(0)) {
        texture.dispose();
        texture.image.close();
      }
      if (!change || (rest -= dt) > 0) return;
      rest = REST_SECONDS;
      const seen = tiles.filter((tile) => aside(tile) < 50);
      const tile = seen[Math.floor(Math.random() * seen.length)];
      const photo = tile && choose(tile, Math.floor(Math.random() * photos.length));
      if (photo != null && textures[photo]) Object.assign(tile, { photo, due: clock });
    },
  };
}
