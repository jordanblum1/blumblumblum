const SVG_NS = 'http://www.w3.org/2000/svg';
const SNAP_PX = 48;

export function catchLetters(mark, { onWin, onEnd }) {
  // Keep each path inside its own SVG. The entire letter bounds accept a finger.
  const board = document.createElement('div');
  board.className = 'letter-board';
  const slots = [...mark.querySelectorAll('.logo-piece')];
  const pieces = slots.map((slot, i) => {
    const piece = document.createElement('button');
    piece.type = 'button';
    piece.className = 'loose-letter';
    piece.setAttribute('aria-label', 'Return ' + 'BLUM'[i]);
    const svg = document.createElementNS(SVG_NS, 'svg');
    const box = slot.getBBox();
    svg.setAttribute('viewBox', [box.x, box.y, box.width, box.height].join(' '));
    svg.append(slot.querySelector('path').cloneNode());
    piece.append(svg);
    board.append(piece);
    piece.addEventListener('click', event => {
      if (!event.detail) returnPiece(piece);
    });
    return piece;
  });
  document.body.append(board);
  const lanes = pieces.map((_, i) => i).sort(() => Math.random() - 0.5);
  const turns = pieces.map(() => [-2, -1, 1, 2][Math.floor(Math.random() * 4)]);
  let drag;
  let stopped = false;

  let width, height;
  function layout(animate = false) {
    const area = board.getBoundingClientRect();
    if (width === area.width && height === area.height) return;
    width = area.width;
    height = area.height;
    const lane = Math.min(area.width / pieces.length, 240);
    const left = area.left + (area.width - lane * pieces.length) / 2;
    const boxes = slots.map(slot => slot.getBoundingClientRect());
    if (drag) {
      drag.piece.classList.remove('is-held');
      drag = null;
    }
    pieces.forEach((piece, i) => {
      piece.style.transition = 'none';
      const box = boxes[i];
      piece.style.left = box.left - area.left + 'px';
      piece.style.top = box.top - area.top + 'px';
      piece.style.width = box.width + 'px';
      piece.style.height = box.height + 'px';
      if (piece.disabled) return;
      const [w, h] = turns[i] % 2 ? [box.height, box.width] : [box.width, box.height];
      piece.style.scale = String(Math.min(1, (lane - 12) / w, area.height * 0.28 / h));
    });
    if (animate) board.getBoundingClientRect();
    pieces.forEach((piece, i) => {
      if (piece.disabled) return;
      const box = boxes[i];
      const x = left + lane * (lanes[i] + 0.5);
      const y = area.top + area.height * 0.77;
      if (animate) {
        const time = (780 + i * 90) + 'ms';
        piece.style.transition = `translate ${time} steps(12, end), rotate ${time} steps(${Math.abs(turns[i])}, end)`;
      }
      piece.style.translate = `${x - box.left - box.width / 2}px ${y - box.top - box.height / 2}px`;
      piece.style.rotate = `${turns[i] * 90}deg`;
    });
  }

  function goHome(piece) {
    piece.disabled = true;
    piece.classList.remove('is-held');
    piece.style.transition = 'translate 260ms var(--ease), rotate 260ms var(--ease), scale 260ms var(--ease)';
    piece.style.removeProperty('scale');
    piece.style.translate = '0px 0px';
    piece.style.rotate = '0deg';
  }

  function returnPiece(piece) {
    if (!piece || piece.disabled || stopped) return;
    goHome(piece);
    if (pieces.every(letter => letter.disabled)) stop(true);
  }

  board.addEventListener('pointerdown', (event) => {
    const piece = event.target.closest('.loose-letter');
    if (!piece || piece.disabled || drag || stopped || !event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    piece.setPointerCapture(event.pointerId);
    // Resolve a mid-drop grab from the current paint, not the destination.
    const [x = 0, y = 0] = getComputedStyle(piece).translate.split(' ').map(parseFloat).filter(Number.isFinite);
    drag = { piece, x, y, origin: piece.style.translate, rotation: piece.style.rotate,
      id: event.pointerId, startX: event.clientX, startY: event.clientY, moved: false };
    piece.classList.add('is-held');
    piece.style.transition = 'rotate 180ms var(--ease)';
    piece.style.translate = `${x}px ${y}px`;
    piece.style.rotate = '0deg';
  });
  const offset = (event) => [event.clientX - drag.startX, event.clientY - drag.startY];
  board.addEventListener('pointermove', (event) => {
    if (event.pointerId !== drag?.id) return;
    const [dx, dy] = offset(event);
    if (Math.hypot(dx, dy) > 6) drag.moved = true;
    drag.piece.style.translate = `${drag.x + dx}px ${drag.y + dy}px`;
  });
  const release = (event) => {
    if (event.pointerId !== drag?.id) return;
    const [dx, dy] = offset(event);
    const { piece, x, y, origin, rotation, moved } = drag;
    drag = null;
    piece.classList.remove('is-held');
    if (event.type !== 'pointerup' || (moved && Math.hypot(x + dx, y + dy) > SNAP_PX)) {
      piece.style.translate = origin;
      piece.style.rotate = rotation;
      return;
    }
    returnPiece(piece);
  };
  board.addEventListener('pointerup', release);
  board.addEventListener('lostpointercapture', release);
  board.addEventListener('pointercancel', release);

  layout(true);
  const observer = new ResizeObserver(() => layout());
  observer.observe(board);
  function stop(won = false) {
    if (stopped) return;
    stopped = true;
    drag = null;
    observer.disconnect();
    pieces.forEach(goHome);
    window.setTimeout(() => {
      board.remove();
      onEnd();
      if (won) onWin();
    }, 280);
  }

  return {
    stop: () => stop(),
    homeNext: () => returnPiece(pieces.find(piece => !piece.disabled && piece !== drag?.piece)),
  };
}
