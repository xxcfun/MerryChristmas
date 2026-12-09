'use strict';

const canvas = document.querySelector('#sky');
const ctx = canvas.getContext('2d');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const TAU = Math.PI * 2;
const random = (min, max) => min + Math.random() * (max - min);
const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
const ice = ['#91c7ff', '#a2dcff', '#c9edff', '#e2f6ff', '#f7fdff', '#76a8db'];
const burstColors = [
  { core: '#fff1c2', edge: '#ffc675', glow: '255, 163, 73' },
  { core: '#e7faff', edge: '#81ceff', glow: '77, 137, 255' },
  { core: '#f6e6ff', edge: '#c4a4ff', glow: '150, 101, 255' },
];

let width, height, center, treeTop, treeHeight, treeWidth;
let rotation = 0;
let cosRotation = 1;
let sinRotation = 0;
let elapsed = 0;
let previousFrame;
let frameId;
const introDuration = 2.45;
let nextFirework = introDuration + .15;
let volley = 0;
const fireworks = [];

function treeRadius(level) {
  const skirt = Math.pow((level * 8.5) % 1, 1.65);
  return (.033 + .52 * Math.pow(level, .83)) * (.77 + .35 * skirt);
}

function growTree() {
  const needles = [];
  const lights = [];
  const ornaments = [];

  // Each bough carries outward-facing sprays of ice needles.
  for (let band = 0; band < 29; band++) {
    const level = .025 + band * .0325;
    const count = 8 + Math.floor(16 * level);
    for (let bough = 0; bough < count; bough++) {
      const angle = bough * TAU / count + band * 2.40 + random(-.075, .075);
      const reach = treeRadius(level) * random(.76, 1.20);
      for (let point = 0; point < 25; point++) {
        const along = .07 + .93 * Math.pow(Math.random(), .68);
        const side = random(-.24, .24) * Math.sin(along * Math.PI);
        const r = reach * along;
        needles.push({
          x: Math.cos(angle + side) * r,
          z: Math.sin(angle + side) * r,
          y: level + .072 * along * along + random(-.014, .014),
          size: random(.48, 1.38),
          phase: random(0, TAU),
          alpha: random(.40, .98) * (.64 + .36 * along),
          color: ice[Math.floor(random(0, ice.length))],
          tip: Math.random() > .65,
        });
      }
    }
  }

  for (let index = 0; index < 150; index++) {
    const y = random(.025, .995);
    const angle = index * 2.39996;
    const r = treeRadius(y) * random(.67, 1.14);
    lights.push({ x: Math.cos(angle) * r, z: Math.sin(angle) * r, y, phase: random(0, TAU), size: random(1.1, 3.5) });
  }

  for (let index = 0; index < 44; index++) {
    const y = .135 + .84 * index / 44 + random(-.012, .012);
    const angle = index * 2.39996;
    const r = treeRadius(y) * random(.88, 1.15);
    ornaments.push({
      x: Math.cos(angle) * r, z: Math.sin(angle) * r, y,
      size: 4 + y * 6 + random(-1.1, 1.1), color: index % 3,
    });
  }

  return { needles, lights, ornaments };
}

function makeGlow(rgb) {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 64;
  const paint = sprite.getContext('2d');
  const gradient = paint.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gradient.addColorStop(.10, 'rgba(218, 245, 255, .9)');
  gradient.addColorStop(.29, `rgba(${rgb}, .30)`);
  gradient.addColorStop(1, `rgba(${rgb}, 0)`);
  paint.fillStyle = gradient;
  paint.fillRect(0, 0, 64, 64);
  return sprite;
}

function makeOrnament(colors) {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 64;
  const paint = sprite.getContext('2d');
  const gradient = paint.createRadialGradient(23, 19, 1, 37, 40, 31);
  gradient.addColorStop(0, '#fffdf3');
  gradient.addColorStop(.18, colors[0]);
  gradient.addColorStop(.57, colors[1]);
  gradient.addColorStop(.89, colors[2]);
  gradient.addColorStop(1, colors[0]);
  paint.fillStyle = colors[0];
  paint.fillRect(28, 3, 8, 7);
  paint.fillStyle = gradient;
  paint.beginPath();
  paint.arc(32, 34, 25, 0, TAU);
  paint.fill();
  return sprite;
}

const tree = growTree();
const glow = makeGlow('91, 173, 255');
const violetGlow = makeGlow('175, 89, 255');
const mintGlow = makeGlow('64, 255, 207');
const ornamentSprites = [
  makeOrnament(['#ffe9a9', '#d59a3e', '#5b3119']),
  makeOrnament(['#cbf7ff', '#5798bd', '#193450']),
  makeOrnament(['#ffffff', '#a4bbde', '#3d5078']),
];
const snow = Array.from({ length: 350 }, () => ({
  x: Math.random(), y: Math.random(), size: random(.4, 2.7),
  speed: random(.008, .055), phase: random(0, TAU), drift: random(.006, .05),
}));

function resize() {
  const bounds = canvas.getBoundingClientRect();
  width = bounds.width;
  height = bounds.height;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const narrow = width <= 680;
  center = width * (narrow ? .54 : .565);
  treeTop = height * (narrow ? .22 : .127);
  treeHeight = Math.min(height * (narrow ? .50 : .68), width * (narrow ? 1.08 : .77));
  treeWidth = Math.min(treeHeight * 1.02, width * (narrow ? .80 : .62));
  draw();
}

function project(point) {
  const depth = point.x * sinRotation + point.z * cosRotation;
  const horizontal = point.x * cosRotation - point.z * sinRotation;
  const perspective = 1 + depth * .32;
  return {
    x: center + horizontal * treeWidth * perspective,
    y: treeTop + point.y * treeHeight + depth * treeWidth * .165,
    depth, perspective,
  };
}

function stamp(sprite, x, y, radius, opacity = 1) {
  ctx.globalAlpha = clamp(opacity, 0, 1);
  ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
}

function haze(x, y, radiusX, radiusY, rgb, opacity) {
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.translate(x, y);
  ctx.scale(radiusX, radiusY);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  gradient.addColorStop(0, `rgba(${rgb}, ${opacity})`);
  gradient.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = gradient;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function drawSnow() {
  const count = width < 680 ? 195 : snow.length;
  for (let index = 0; index < count; index++) {
    const flake = snow[index];
    const x = (flake.x + Math.sin(elapsed * .28 + flake.phase) * flake.drift) * width;
    const y = ((flake.y + flake.speed * elapsed) % 1.05) * height - .025 * height;
    const pulse = .5 + .32 * Math.sin(elapsed * 2 + flake.phase);
    if (flake.size > 2.05) {
      stamp(glow, x, y, flake.size * 3.2, pulse * .65);
    } else {
      ctx.fillStyle = '#c8e4ff';
      ctx.globalAlpha = pulse * .66;
      ctx.fillRect(x, y, flake.size, flake.size);
    }
  }
}

function drawGround() {
  const y = treeTop + treeHeight + treeWidth * .107;
  haze(center, y, treeWidth * .82, treeWidth * .21, '89, 161, 245', .42);
  ctx.strokeStyle = '#7dbaff';
  for (let ring = 1; ring <= 4; ring++) {
    ctx.globalAlpha = .14 - ring * .022;
    ctx.beginPath();
    ctx.ellipse(center, y, treeWidth * (.17 + ring * .125), treeWidth * (.019 + ring * .019), 0, 0, TAU);
    ctx.stroke();
  }
}

function drawNeedles() {
  const scale = clamp(treeWidth / 525, .55, 1.30);
  for (const point of tree.needles) {
    const { x, y, depth, perspective } = project(point);
    const flicker = .86 + .14 * Math.sin(point.phase + elapsed * 2.55);
    const size = point.size * scale * perspective;
    ctx.fillStyle = point.color;
    ctx.globalAlpha = point.alpha * flicker * clamp(.87 + depth * .64, .45, 1);
    if (point.tip) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((x - center) * .006);
      ctx.fillRect(0, 0, size * 1.06, size * 2.3);
      ctx.restore();
    } else {
      ctx.fillRect(x, y, size * 1.65, size);
    }
  }
}

function drawDecorations(front) {
  const scale = clamp(treeWidth / 525, .51, 1.38);
  for (const light of tree.lights) {
    const { x, y, depth } = project(light);
    if ((depth >= 0) !== front) continue;
    const pulse = .72 + .28 * Math.sin(elapsed * 3.1 + light.phase);
    stamp(glow, x, y, (4 + light.size * 4.2) * scale, pulse * (front ? 1 : .64));
    if (front && pulse > .88 && light.size > 2.5) {
      ctx.fillStyle = '#e7f9ff';
      ctx.globalAlpha = (pulse - .88) * 6;
      const ray = 5 * scale;
      ctx.fillRect(x - ray, y - .5, ray * 2, 1);
      ctx.fillRect(x - .5, y - ray, 1, ray * 2);
    }
  }
  for (const ornament of tree.ornaments) {
    const { x, y, depth, perspective } = project(ornament);
    if ((depth >= 0) !== front) continue;
    const radius = ornament.size * scale * perspective;
    stamp(glow, x, y, radius * 2.4, front ? .55 : .27);
    stamp(ornamentSprites[ornament.color], x, y + radius * .38, radius, front ? 1 : .50);
  }
}

function drawAurora() {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let band = 0; band < 3; band++) {
    const span = treeWidth * (1.9 + band * .22);
    const left = center - span * .57;
    const base = treeTop + treeHeight * (.19 + band * .085);
    const gradient = ctx.createLinearGradient(0, base - treeHeight * .25, 0, base + treeHeight * .19);
    gradient.addColorStop(0, 'transparent');
    gradient.addColorStop(.52, ['#32e3c02b', '#9865ff35', '#519cff30'][band]);
    gradient.addColorStop(.74, ['#55ffe12e', '#c190ff36', '#8bd6ff2a'][band]);
    gradient.addColorStop(1, 'transparent');
    const points = Array.from({ length: 33 }, (_, index) => {
      const fraction = index / 32;
      const phase = fraction * TAU * (1.1 + band * .14) + band * 1.6;
      return {
        x: left + fraction * span,
        y: base + treeHeight * (.075 * Math.sin(phase + elapsed * .38)
          + .055 * Math.cos(phase * 1.65 - elapsed * .29)),
      };
    });

    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (const point of points) ctx.lineTo(point.x, point.y);
    for (const point of points.reverse()) ctx.lineTo(point.x, point.y - treeHeight * .19);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawRibbon(front) {
  const count = 355;
  const spin = elapsed * 1.23;
  const wave = elapsed * .76;
  const scale = clamp(treeWidth / 475, .62, 1.32);
  let previous;
  for (let index = 0; index <= count; index++) {
    const level = index / count;
    const angle = level * TAU * 4.25 - spin;
    const radius = (.038 + .60 * Math.pow(level, .80)) * (1 + .022 * Math.sin(angle * 2 + wave));
    const depth = Math.sin(angle) * radius;
    if ((depth >= 0) !== front) {
      previous = undefined;
      continue;
    }

    const x = center + Math.cos(angle) * radius * treeWidth;
    const y = treeTop + treeHeight * (level * 1.02 + .01) + depth * treeWidth * .20;
    const wavePulse = Math.pow((1 + Math.cos(level * TAU * 3.3 - elapsed * 3.25)) / 2, 3);
    const strength = (front ? 1 : .42) * (.66 + .34 * wavePulse);
    const size = (1.35 + 1.55 * wavePulse) * scale;
    const tint = Math.sin(level * TAU * 1.6 - elapsed * .62);
    const ribbonGlow = tint > .48 ? violetGlow : tint < -.48 ? mintGlow : glow;
    if (previous) {
      ctx.strokeStyle = `hsl(${215 + 49 * tint} 97% 84%)`;
      ctx.globalAlpha = strength * (.40 + .45 * wavePulse);
      ctx.lineWidth = size;
      ctx.beginPath();
      ctx.moveTo(previous.x, previous.y);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    previous = { x, y };
    stamp(ribbonGlow, x, y, size * 6.1, strength);
    ctx.fillStyle = '#e9faff';
    ctx.globalAlpha = strength;
    ctx.beginPath();
    ctx.arc(x, y, size * .72, 0, TAU);
    ctx.fill();
  }
}

function drawCrown(visibility) {
  const y = treeTop - Math.min(12, treeHeight * .025);
  const radius = clamp(treeWidth * .066, 18, 43);
  const phase = elapsed * .62;
  const pulse = visibility * (.91 + .09 * Math.sin(phase * 2));
  const hue = 215 + 42 * Math.sin(phase);
  const bloom = motion.matches ? 1 : clamp((elapsed - introDuration * .79) / .85, 0, 1);

  haze(center, y, radius * 2.65, radius * 1.85, '92, 150, 255', .34 * pulse);
  stamp(Math.sin(phase) > 0 ? violetGlow : mintGlow, center, y, radius * 1.8, pulse * .78);

  ctx.save();
  ctx.translate(center, y);
  ctx.rotate(Math.sin(phase) * .09);
  ctx.scale(radius, radius);
  ctx.globalAlpha = pulse;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const crystal = ctx.createLinearGradient(-.8, -.85, .8, .85);
  crystal.addColorStop(0, '#f4fcff');
  crystal.addColorStop(.47, '#b6eaff');
  crystal.addColorStop(1, `hsl(${hue} 85% 76%)`);
  ctx.strokeStyle = crystal;
  ctx.lineWidth = .058;

  for (let arm = 0; arm < 6; arm++) {
    const opening = clamp((bloom - arm * .055) / .68, 0, 1);
    const reach = 1 - (1 - opening) ** 3;
    ctx.save();
    ctx.scale(.65 + .35 * reach, reach);
    ctx.globalAlpha = pulse * reach;
    ctx.beginPath();
    ctx.moveTo(0, -.18);
    ctx.lineTo(0, -1);
    ctx.moveTo(-.23, -.70);
    ctx.lineTo(0, -.49);
    ctx.lineTo(.23, -.70);
    ctx.moveTo(-.16, -.88);
    ctx.lineTo(0, -.73);
    ctx.lineTo(.16, -.88);
    ctx.stroke();
    ctx.restore();
    ctx.rotate(TAU / 6);
  }

  ctx.beginPath();
  for (let corner = 0; corner < 6; corner++) {
    const angle = corner * TAU / 6 - Math.PI / 2;
    ctx.lineTo(Math.cos(angle) * .23, Math.sin(angle) * .23);
  }
  ctx.closePath();
  ctx.fillStyle = '#79bce466';
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  const scatter = clamp((bloom - .43) / .57, 0, 1);
  if (scatter > 0 && scatter < 1) {
    for (let index = 0; index < 18; index++) {
      const angle = index * TAU / 18;
      const distance = radius * (.75 + Math.sqrt(scatter) * (1 + index % 3 * .25));
      stamp(index % 3 === 0 ? mintGlow : glow,
        center + Math.cos(angle) * distance, y + Math.sin(angle) * distance,
        radius * .21, pulse * (1 - scatter) * .75);
    }
  }

  for (let index = 0; index < 9; index++) {
    const angle = index * TAU / 9 + phase;
    stamp(index % 3 === 0 ? violetGlow : glow,
      center + Math.cos(angle) * radius * 1.34,
      y + Math.sin(angle) * radius * .39,
      radius * (.10 + .07 * (1 + Math.sin(angle))),
      pulse * (.30 + .48 * (1 + Math.sin(angle)) / 2));
  }
}

function launchFirework(x, y, color, size, delay = 0) {
  const scale = clamp(Math.min(width, height) / 695, .65, 1.22) * size;
  const count = Math.round((width < 680 ? 56 : 96) * clamp(size, .65, 1.20));
  const sparks = Array.from({ length: count }, (_, index) => {
    const angle = index * TAU / count + random(-.065, .065);
    const inner = index % 3 === 0;
    const ring = inner ? .53 : 1;
    const speed = random(105, 158) * scale * ring;
    return {
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: random(1.35, 2.18),
      inner,
      glitter: index % 4 === 0,
      phase: random(0, TAU),
    };
  });
  if (fireworks.length >= 10) fireworks.shift();
  fireworks.push({
    x, y, color, sparks, scale,
    born: elapsed + delay,
    launchTime: random(.74, 1.02),
    drift: random(-.044, .044),
  });
}

function drawFirework(firework) {
  const { color, sparks, scale, launchTime, drift } = firework;
  const x = firework.x * width;
  const y = firework.y * height;
  const age = elapsed - firework.born;
  if (age < 0) return;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  if (age < launchTime) {
    for (let index = 12; index >= 0; index--) {
      const progress = clamp((age - index * .026) / launchTime, 0, 1);
      const trailX = x + drift * width * (1 - progress) ** 2;
      const trailY = y + (.90 * height - y) * (1 - progress) ** 1.65;
      stamp(glow, trailX, trailY, (index === 0 ? 10 : 4.2) * scale, 1 - index / 13);
    }
    ctx.restore();
    return;
  }

  const time = age - launchTime;
  if (time < .4) {
    haze(x, y, 67 * scale, 67 * scale, color.glow, .39 * (1 - time / .4));
    stamp(glow, x, y, 43 * scale, 1 - time / .4);
  }
  // Drag slows the expansion as gravity curls the trails downwards.
  const distance = (1 - Math.exp(-time * 1.25)) / 1.25;
  const tailTime = Math.max(0, time - .105);
  const tailDistance = (1 - Math.exp(-tailTime * 1.25)) / 1.25;
  const gravity = 22 * scale;
  for (const spark of sparks) {
    if (time > spark.life) continue;
    const px = x + spark.vx * distance;
    const py = y + spark.vy * distance + gravity * time ** 2;
    const life = 1 - time / spark.life;
    const flicker = .73 + .27 * Math.cos(time * 20 + spark.phase);
    const opacity = Math.pow(life, .7) * flicker;
    ctx.globalAlpha = opacity * .77;
    ctx.strokeStyle = spark.inner ? '#ffe9ab' : color.edge;
    ctx.lineWidth = 1.35 * scale;
    ctx.beginPath();
    ctx.moveTo(x + spark.vx * tailDistance, y + spark.vy * tailDistance + gravity * tailTime ** 2);
    ctx.lineTo(px, py);
    ctx.stroke();
    stamp(spark.inner ? glow : violetGlow, px, py, 6.2 * scale, opacity * .80);
    ctx.globalAlpha = opacity;
    ctx.fillStyle = color.core;
    ctx.fillRect(px, py, 1.45 * scale, 1.45 * scale);

    // Lingering embers flare into small crosses after the main burst.
    if (spark.glitter && time > .48 && flicker > .91) {
      const ray = (2 + life * 4) * scale;
      ctx.globalAlpha = opacity * .9;
      ctx.fillStyle = '#fff6d6';
      ctx.fillRect(px - ray, py - .4, ray * 2, .8);
      ctx.fillRect(px - .4, py - ray, .8, ray * 2);
    }
  }
  ctx.restore();
}

function drawIntroEnergy(progress, rise, scanY) {
  const spread = treeWidth * (.055 + .63 * (1 - rise));
  const intensity = Math.sin(progress * Math.PI);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  if (intensity > 0) {
    haze(center, scanY, spread * 1.3, Math.max(8, treeHeight * .045),
      '104, 191, 255', .62 * intensity);
    for (let strand = 0; strand < 2; strand++) {
      for (let index = 0; index < 64; index++) {
        const trail = index / 64;
        const angle = progress * TAU * 3.5 - trail * TAU * 1.2 + strand * Math.PI;
        const radius = spread * (1 + trail * .26);
        const x = center + Math.cos(angle) * radius;
        const y = scanY + Math.sin(angle) * radius * .19 + trail * treeHeight * .13 * (1 - rise);
        stamp(strand ? violetGlow : mintGlow, x, y, 4 + 8 * (1 - trail),
          intensity * (1 - trail) ** 1.3);
      }
    }
  }

  const burst = clamp((progress - .79) / .21, 0, 1);
  if (burst > 0) {
    const starY = treeTop - Math.min(12, treeHeight * .025);
    const expansion = Math.sqrt(burst);
    for (let index = 0; index < 48; index++) {
      const angle = index * 2.39996;
      const distance = treeWidth * expansion * (.08 + .26 * ((index % 11) / 10));
      stamp(index % 2 ? mintGlow : violetGlow,
        center + Math.cos(angle) * distance,
        starY + Math.sin(angle) * distance * .66 + burst ** 2 * treeHeight * .055,
        4 + index % 5, (1 - burst) * expansion * 2);
    }
  }
  ctx.restore();
}

function draw() {
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, width, height);
  drawAurora();
  drawSnow();
  for (const firework of fireworks) drawFirework(firework);
  drawGround();

  const progress = motion.matches ? 1 : clamp(elapsed / introDuration, 0, 1);
  const rise = clamp((progress - .10) / .72, 0, 1);
  const reveal = rise * rise * (3 - 2 * rise);
  const scanY = treeTop + treeHeight * (1.19 - 1.27 * reveal);
  ctx.save();
  if (progress < 1) {
    ctx.beginPath();
    ctx.rect(0, scanY, width, height - scanY);
    ctx.clip();
  }
  drawRibbon(false);
  drawDecorations(false);
  drawNeedles();
  drawDecorations(true);
  drawRibbon(true);
  ctx.restore();
  if (progress < 1) drawIntroEnergy(progress, reveal, scanY);
  const crownVisibility = clamp((progress - .79) / .21, 0, 1);
  if (crownVisibility > 0) drawCrown(crownVisibility);
}

function animate(now) {
  const delta = previousFrame === undefined ? 0 : Math.min((now - previousFrame) / 1000, .045);
  previousFrame = now;
  elapsed += delta;
  rotation = elapsed * .24;
  cosRotation = Math.cos(rotation);
  sinRotation = Math.sin(rotation);

  if (elapsed >= nextFirework) {
    const narrow = width <= 680;
    const left = random(narrow ? .18 : .20, narrow ? .26 : .32);
    const right = random(.74, narrow ? .83 : .87);
    const color = volley % burstColors.length;
    const largeOnRight = volley % 2 === 0;
    launchFirework(largeOnRight ? right : left, random(.23, .36),
      burstColors[color], random(1.05, 1.32));
    launchFirework(largeOnRight ? left : right, random(.32, .47),
      burstColors[(color + 1) % burstColors.length], random(.48, .70), random(.22, .44));
    if (volley % 2 === 0) {
      launchFirework(right, random(.43, .56),
        burstColors[(color + 2) % burstColors.length], random(.72, .92), .64);
    }
    volley++;
    nextFirework = elapsed + random(1.55, 2.10);
  }

  for (let index = fireworks.length - 1; index >= 0; index--) {
    const firework = fireworks[index];
    if (elapsed > firework.born + firework.launchTime + 2.2) fireworks.splice(index, 1);
  }
  draw();
  frameId = requestAnimationFrame(animate);
}

function updateMotion() {
  cancelAnimationFrame(frameId);
  previousFrame = undefined;
  if (motion.matches) draw();
  else frameId = requestAnimationFrame(animate);
}

function populateSource() {
  const lines = [treeRadius, growTree, project, launchFirework].map(fn => fn.toString()).join('\n\n').split('\n');
  const highlight = /(\/\/.*$|\b(?:function|const|let|return|for|if|of)\b|\b\d+(?:\.\d+)?\b)/g;
  const block = document.createElement('pre');
  block.className = 'code-block';

  for (const [index, line] of lines.entries()) {
    const row = document.createElement('code');
    row.className = 'code-row';
    const number = document.createElement('span');
    number.className = 'code-number';
    number.textContent = String(index + 1).padStart(2, '0');
    row.append(number);
    line.split(highlight).forEach((part, position) => {
      if (position % 2 === 0) {
        row.append(part);
        return;
      }
      const token = document.createElement('span');
      token.className = part.startsWith('//') ? 'comment' : /^\d/.test(part) ? 'literal' : 'keyword';
      token.textContent = part;
      row.append(token);
    });
    block.append(row);
  }

  const track = document.querySelector('#source-track');
  track.style.setProperty('--scroll-duration', `${lines.length * .46}s`);
  track.append(block, block.cloneNode(true));
}

populateSource();
motion.addEventListener('change', updateMotion);
window.addEventListener('resize', resize);
resize();
updateMotion();
