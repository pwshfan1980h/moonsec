import { connectedPad } from './systems/Controls';
import { GLYPHS, epx } from './ui/font/glyphs';

const link = document.getElementById('link')!;
const glyphs = new Map(GLYPHS.map((glyph) => [glyph.ch, epx(glyph)]));

function pixelText(node: HTMLElement) {
  const text = node.innerText;
  const canvas = document.createElement('canvas');
  const letters = [...text].map((letter) => glyphs.get(letter)!);
  canvas.width = letters.reduce((w, glyph) => w + glyph.w + 2, -2);
  canvas.height = 14;
  const paint = canvas.getContext('2d')!;
  paint.fillStyle = getComputedStyle(node).color;
  let x = 0;
  for (const glyph of letters) {
    glyph.px.forEach((pixel, index) => {
      if (pixel) paint.fillRect(x + (index % glyph.w), Math.floor(index / glyph.w), 1, 1);
    });
    x += glyph.w + 2;
  }
  const image = new Image();
  image.src = canvas.toDataURL();
  image.alt = text;
  node.replaceChildren(image);
}

link.querySelectorAll<HTMLElement>('[data-pixel]').forEach(pixelText);

function connect() {
  if (!connectedPad()) {
    requestAnimationFrame(connect);
    return;
  }
  link.classList.add('linked');
  void import('./game');
}
connect();
