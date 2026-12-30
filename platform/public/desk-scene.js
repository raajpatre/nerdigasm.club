const stageWidth = 960;
const stageHeight = 640;
const uv = [0, 0, 1, 0, 0, 1, 1, 1];
const closedBook = { travel: 0, hinge: 0, lift: 0 };

function surface(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width * 2;
  canvas.height = height * 2;
  const context = canvas.getContext('2d');
  context.scale(2, 2);
  paint(context, width, height);
  return canvas;
}

function paper(context, width, height, color, tab) {
  const top = tab ? 23 : 1;
  context.beginPath();
  context.moveTo(1, height - 4);
  context.lineTo(1, top + 4);
  context.quadraticCurveTo(1, top, 5, top);
  if (tab) {
    context.lineTo(tab, top);
    context.lineTo(tab + 12, 2);
    context.lineTo(tab + 101, 2);
    context.lineTo(tab + 113, top);
  }
  context.lineTo(width - 5, top);
  context.quadraticCurveTo(width - 1, top, width - 1, top + 4);
  context.lineTo(width - 1, height - 4);
  context.quadraticCurveTo(width - 1, height - 1, width - 5, height - 1);
  context.lineTo(5, height - 1);
  context.quadraticCurveTo(1, height - 1, 1, height - 4);
  context.closePath();

  context.save();
  context.clip();
  context.fillStyle = color;
  context.fillRect(0, 0, width, height);

  const lighting = context.createLinearGradient(10, 15, width, height);
  lighting.addColorStop(0, '#ffe0a140');
  lighting.addColorStop(.52, '#ead4aa0a');
  lighting.addColorStop(1, '#462c1a53');
  context.fillStyle = lighting;
  context.fillRect(0, 0, width, height);

  // A repeating, deterministic grain keeps the paper from looking like flat plastic.
  let seed = 1049;
  for (let index = 0; index < width * height / 6; index++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const x = seed / 4294967296 * width;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const y = seed / 4294967296 * height;
    context.fillStyle = index % 2 ? '#271a120f' : '#fff6d61a';
    context.fillRect(x, y, .75, .75);
  }
  context.restore();
  context.strokeStyle = '#583b2480';
  context.stroke();
}

function stamp(context, text, x, y, size = 11) {
  context.font = '600 ' + size + 'px monospace';
  context.fillText(text.toUpperCase(), x, y);
}

function folderArt({ title, issue, setting }) {
  const front = surface(346, 254, (context, width, height) => {
    paper(context, width, height, '#c8a170', 209);
    context.fillStyle = '#70392a';
    stamp(context, issue, 229, 17, 10);
    context.strokeStyle = '#62432e75';
    context.strokeRect(33, 62, width - 66, height - 104);
    context.strokeRect(37, 66, width - 74, height - 112);
    context.textAlign = 'center';
    stamp(context, 'Latest case', width / 2, 100);
    context.fillStyle = '#33251b';
    context.font = '47px "EB Garamond", Georgia, serif';
    context.fillText(title, width / 2, 150, width - 89);
    stamp(context, setting, width / 2, 179, 10);
  });

  const inside = surface(346, 254, (context, width, height) => {
    paper(context, width, height, '#ab8252', 209);
    context.fillStyle = '#42281a22';
    context.fillRect(0, height - 22, width, 1);
    context.fillRect(8, 24, 1, height - 25);
  });

  function briefing(cover) {
    return surface(303, 215, (context, width, height) => {
      paper(context, width, height, '#eee2c5');
      context.fillStyle = '#633a28';
      stamp(context, 'Briefing / ' + issue, 17, 24, 10);
      context.fillStyle = '#3a2b1f';
      context.font = '30px "EB Garamond", Georgia, serif';
      context.fillText(title, 17, 54, width - 34);
      context.strokeStyle = '#78634e80';
      context.strokeRect(17, 66, width - 34, 115);
      if (cover) {
        const artHeight = cover.width * 114 / (width - 35);
        context.globalCompositeOperation = 'multiply';
        context.drawImage(cover, 0, (cover.height - artHeight) / 2, cover.width, artHeight, 17.5, 66.5, width - 35, 114);
        context.globalCompositeOperation = 'source-over';
      }
      stamp(context, setting, 17, 201, 10);
    });
  }

  return { front, inside, briefing };
}

const newspaperWidth = 311;
const newspaperHeight = 214;
const newspaperAngle = .18;

function newspaperArt(masthead, headline, portrait) {
  return surface(newspaperWidth, newspaperHeight, (context, width, height) => {
    paper(context, width - 24, height - 19, '#a89576');
    paper(context, width - 27, height - 22, '#c6b596');
    paper(context, width - 30, height - 25, '#ddd0b2');
    context.textAlign = 'center';
    context.fillStyle = '#4b3927';
    stamp(context, masthead, (width - 30) / 2, 23, 13);
    context.fillRect(10, 29, width - 51, 1);

    // The folded front leaf sits slightly askew over the exposed masthead.
    context.translate(23, 36);
    context.rotate(-.045);
    const leafWidth = width - 27;
    const leafHeight = height - 40;
    context.shadowColor = '#33221486';
    context.shadowBlur = 5;
    context.shadowOffsetY = 3;
    paper(context, leafWidth, leafHeight, '#a9997d');
    context.shadowColor = 'transparent';
    paper(context, leafWidth - 2, leafHeight - 5, '#e1d2b2');

    const crease = context.createLinearGradient(0, 58, 0, 70);
    crease.addColorStop(0, '#7e614000');
    crease.addColorStop(.38, '#684d322b');
    crease.addColorStop(.56, '#fff2ca6b');
    crease.addColorStop(1, '#fff2ca00');
    context.fillStyle = crease;
    context.fillRect(2, 58, leafWidth - 5, 12);

    context.fillStyle = '#4b3927';
    context.fillRect(11, 11, leafWidth - 25, 1);
    context.fillRect(11, 14, leafWidth - 25, .5);
    context.fillStyle = '#30251b';
    context.font = '34px "EB Garamond", Georgia, serif';
    context.fillText(headline, leafWidth / 2, 48, leafWidth - 24);

    context.save();
    context.globalCompositeOperation = 'multiply';
    if (portrait) {
      const height = Math.min(portrait.naturalHeight, portrait.naturalWidth * 83 / 125);
      const width = height * 125 / 83;
      context.drawImage(portrait, (portrait.naturalWidth - width) / 2, (portrait.naturalHeight - height) / 2,
        width, height, 11, 72, 125, 83);
    }
    context.restore();

    context.fillStyle = '#59463370';
    for (let row = 0; row < 14; row++) {
      const y = 73 + row * 6;
      context.fillRect(145, y, row % 4 === 3 ? 36 : 58, 1);
      context.fillRect(212, y, row % 5 === 4 ? 39 : 59, 1);
    }
  });
}

function project(x, y, z, squareToDesk) {
  const horizontal = squareToDesk ? x : x + .066 * (y - 320);
  const vertical = squareToDesk ? y : 65 + .85 * y;
  return [
    horizontal * 2 / stageWidth - 1,
    1 - (vertical - .53 * z) * 2 / stageHeight,
    -(y * .53 + z * .85) / stageHeight
  ];
}

function quad(x, y, z, width, height, angle, hinge = 0, lift = 1, squareToDesk = false) {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const corners = [[0, 0], [width, 0], [0, height], [width, height]];
  return corners.map(([u, v]) => {
    const across = u * Math.cos(hinge);
    return project(x + across * cosine - v * sine, y + across * sine + v * cosine, z + u * Math.sin(hinge) * lift, squareToDesk);
  });
}

function makeProgram(gl) {
  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(message);
    }
    return shader;
  }

  const vertex = compile(gl.VERTEX_SHADER, `
    attribute vec3 position;
    attribute vec2 uv;
    varying vec2 coords;
    void main() {
      coords = uv;
      gl_Position = vec4(position, 1.0);
    }
  `);
  const fragment = compile(gl.FRAGMENT_SHADER, `
    precision mediump float;
    uniform sampler2D artwork;
    uniform float brightness;
    uniform float lightFalloff;
    varying vec2 coords;
    void main() {
      vec4 color = texture2D(artwork, coords);
      if (color.a < 0.012) discard;
      float shade = brightness - lightFalloff * (coords.x + 1.0 - coords.y) * 0.5;
      gl_FragColor = vec4(color.rgb * shade, color.a);
    }
  `);
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  return program;
}

export function createDeskScene(canvas, newspaperLink, placeProp, casePhotos, archiveCover) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true });
  if (!gl) return;

  const program = makeProgram(gl);
  const buffer = gl.createBuffer();
  const vertexData = new Float32Array(20);
  const position = gl.getAttribLocation(program, 'position');
  const texCoord = gl.getAttribLocation(program, 'uv');
  const brightness = gl.getUniformLocation(program, 'brightness');
  const lightFalloff = gl.getUniformLocation(program, 'lightFalloff');
  const textures = [];
  let cameraX = 1;
  let cameraY = 1;

  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.enableVertexAttribArray(position);
  gl.enableVertexAttribArray(texCoord);
  gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 20, 0);
  gl.vertexAttribPointer(texCoord, 2, gl.FLOAT, false, 20, 12);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  function loadTexture(art, texture = gl.createTexture()) {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (!textures.includes(texture)) textures.push(texture);
    return texture;
  }

  function fit(corners) {
    return corners.map(([x, y, z]) => [x * cameraX, y * cameraY, z * cameraY]);
  }

  function draw(texture, corners, light = 1, falloff = 0) {
    const projected = fit(corners);
    for (let index = 0; index < 4; index++) {
      vertexData.set(projected[index], index * 5);
      vertexData.set(uv.slice(index * 2, index * 2 + 2), index * 5 + 3);
    }
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1f(brightness, light);
    gl.uniform1f(lightFalloff, falloff);
    gl.bufferData(gl.ARRAY_BUFFER, vertexData, gl.STREAM_DRAW);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  const art = folderArt(canvas.dataset);
  const portraitCase = Boolean(casePhotos.cover);
  function caseQuad(x, y, z, width, height, angle, hinge = 0) {
    return quad(x, y, z, width, height, angle, hinge, portraitCase ? .42 : 1, portraitCase);
  }
  const front = loadTexture(casePhotos.cover ?? art.front);
  const inside = loadTexture(casePhotos.liner ?? art.inside);
  const briefing = loadTexture(casePhotos.dossier ?? art.briefing());
  const masthead = newspaperLink.querySelector('.desk__gazette-masthead').textContent;
  const newspaper = loadTexture(newspaperArt(masthead, newspaperLink.querySelector('.desk__gazette-headline').textContent));
  const bookWidth = 366;
  const bookHeight = 488;
  const ledger = loadTexture(archiveCover ?? surface(bookWidth, bookHeight, (context, width, height) => {
    paper(context, width, height, '#55302a');
    context.fillStyle = '#dfc49c';
    context.fillRect(46, 345, width - 92, 85);
    context.fillStyle = '#432821';
    context.textAlign = 'center';
    stamp(context, 'Case archive', width / 2, 395, 23);
  }));
  const shadow = loadTexture(surface(360, 245, (context, width, height) => {
    context.filter = 'blur(13px)';
    context.fillStyle = '#1b0b03c7';
    context.fillRect(19, 16, width - 38, height - 32);
  }));

  let disposed = false;
  let casePose = closedBook;
  let highlighted;
  let newspaperOpen = false;
  let archiveOpen = false;

  function render() {
    if (disposed) return;
    const scale = Math.min(devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(canvas.clientWidth * scale));
    const height = Math.max(1, Math.round(canvas.clientHeight * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    // Fit the desk objects within the viewport while the wood fills the whole window.
    cameraX = Math.min(1, stageWidth * height / (stageHeight * width));
    cameraY = Math.min(1, stageHeight * width / (stageWidth * height));
    gl.viewport(0, 0, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const { travel, hinge, lift } = casePose;
    // On phones, let the left leaf swing past the edge so the briefing stays legible.
    const narrow = Math.min(1, Math.max(0, (700 - canvas.clientWidth) / 240));
    const widePage = (portraitCase ? .89 : 1) * narrow * travel;
    const liftHeight = 28 * lift;
    let x = (portraitCase ? 260 + 220 * travel : 190 + 278 * travel) - 324 * narrow * travel;
    let y = (portraitCase ? 134 - 82 * travel : 259 - 67 * travel) - liftHeight
      - (portraitCase ? bookHeight : 254) * widePage / 2;
    const angle = -.135 * (1 - travel);
    const size = 1 + (portraitCase ? .16 : .18) * travel + widePage;
    const folderWidth = (portraitCase ? bookWidth : 346) * size;
    const folderHeight = (portraitCase ? bookHeight : 254) * size;
    if (portraitCase) {
      // Keep the resting center fixed as the book rotates on the desk.
      const sine = Math.sin(angle);
      const turn = 1 - Math.cos(angle);
      x += (folderWidth * turn + folderHeight * sine) / 2;
      y += (folderHeight * turn - folderWidth * sine) / 2;
    }
    // Anchor the paper to the visible corner even when the camera fits a wide viewport.
    const visibleLeft = stageWidth * (1 - 1 / cameraX) / 2;
    const visibleBottom = stageHeight * (1 + 1 / cameraY) / 2;
    const visibleRight = stageWidth - visibleLeft;
    const visibleTop = stageHeight - visibleBottom;
    const ledgerY = visibleTop - 171 / cameraY + .53 * 7;
    const ledgerX = visibleRight - bookWidth + 76;
    const ledgerCorners = quad(ledgerX, ledgerY, 7, bookWidth, bookHeight, .12, 0, 1, true);
    const newspaperY = (visibleBottom - 174 / cameraY - 65 + .53 * 4) / .85;
    const newspaperX = visibleLeft - 16 - .066 * (newspaperY - 320);
    const newspaperCorners = quad(newspaperX, newspaperY, 4, newspaperWidth, newspaperHeight, newspaperAngle);

    gl.disable(gl.DEPTH_TEST);
    const openWidth = Math.max(0, -Math.cos(hinge)) * folderWidth;
    draw(shadow, caseQuad(x - 15 - openWidth, y - 11 + 1.35 * liftHeight, 0, folderWidth + openWidth + 35, folderHeight + 45, angle));
    if (!archiveOpen) draw(shadow, quad(ledgerX - 9, ledgerY - 5, 0, bookWidth + 25, bookHeight + 25, .12, 0, 1, true));
    if (!newspaperOpen) draw(shadow, quad(newspaperX - 10, newspaperY - 4, 0, newspaperWidth + 25, newspaperHeight + 21, newspaperAngle));

    gl.enable(gl.DEPTH_TEST);
    if (!archiveOpen) draw(ledger, ledgerCorners, highlighted === 'archive' ? .8 : .71, .23);
    placeProp('archive', fit(ledgerCorners));
    if (!newspaperOpen) draw(newspaper, newspaperCorners, highlighted === 'newspaper' ? 1.12 : 1);
    placeProp('newspaper', fit(newspaperCorners));

    if (travel > 0) gl.clear(gl.DEPTH_BUFFER_BIT);
    if (!portraitCase || hinge > 0) {
      draw(inside, caseQuad(x, y, 3, folderWidth, folderHeight, angle));
      const inserts = casePhotos.dossier
        ? caseQuad(x, y, 7, folderWidth, folderHeight, angle)
        : caseQuad(x + folderWidth * .049, y + folderHeight * .114, 7, folderWidth * .876, folderHeight * .847, angle);
      draw(briefing, inserts);
    }
    const cover = caseQuad(x, y, 12, folderWidth, folderHeight, angle, hinge);
    const [a, b, c] = cover;
    const reverse = (b[0] - a[0]) * (c[1] - a[1]) > (b[1] - a[1]) * (c[0] - a[0]);
    draw(reverse ? inside : front, cover, (1 - .22 * Math.sin(hinge)) * (highlighted === 'case' && travel === 0 ? 1.12 : 1));
    const rightLeaf = caseQuad(x, y, 7, folderWidth, folderHeight, angle);
    const clickableFile = reverse ? [cover[1], rightLeaf[1], cover[3], rightLeaf[3]] : rightLeaf;
    placeProp('case', fit(clickableFile));
    placeProp('briefing', fit(rightLeaf));
  }

  const resize = new ResizeObserver(render);
  resize.observe(canvas);

  if (!casePhotos.dossier) {
    const coverImage = new Image();
    coverImage.onload = () => {
      if (disposed) return;
      loadTexture(art.briefing(coverImage), briefing);
      render();
    };
    coverImage.src = canvas.dataset.cover;
  }

  let newspaperRevision = 0;
  async function setNewspaper(headline, portrait) {
    const revision = ++newspaperRevision;
    let photo = portrait;
    try {
      await photo.decode();
    } catch {
      photo = undefined;
    }
    if (disposed || revision !== newspaperRevision) return;
    loadTexture(newspaperArt(masthead, headline, photo), newspaper);
    render();
  }
  setNewspaper(newspaperLink.querySelector('.desk__gazette-headline').textContent, newspaperLink.querySelector('img'));

  return {
    setNewspaper,
    setHighlight(prop) {
      highlighted = prop;
      render();
    },
    setOpen(folder, pose = closedBook) {
      const showNewspaper = folder === 'newspaper';
      const showArchive = folder === 'archive';
      if (newspaperOpen === showNewspaper && archiveOpen === showArchive && casePose === pose) return;
      newspaperOpen = showNewspaper;
      archiveOpen = showArchive;
      casePose = pose;
      render();
    },
    dispose() {
      disposed = true;
      resize.disconnect();
      for (const texture of textures) gl.deleteTexture(texture);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    }
  };
}
