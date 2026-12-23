/**
 * Prints the first screen of Machine view like an old terminal: one cursor, one
 * line after another, in plain ASCII. The blocks and borders follow in a single
 * refresh once the whole page is printed.
 *
 * The layout inlines this function with toString(), so it runs before hydration
 * and only on a document load. It must stay self-contained. It draws on a canvas
 * above the page and never edits the page itself.
 */
export function playIntro() {
  const PRINT_MS = 1400;
  const REFRESH_MS = 260;
  // Print in visible bursts, like text arriving over a slow line.
  const BURST_MS = 33;
  // The cursor skips across blank cells instead of typing them.
  const BLANK_COST = 0.12;
  const BLOCKS = "░▒▓█";
  const ASCII = ".:+#";

  const canvas = document.querySelector<HTMLCanvasElement>("[data-intro]");
  const context = canvas?.getContext("2d");
  if (!canvas || !context || getComputedStyle(canvas).display === "none") {
    return;
  }

  type Cell = {
    left: number;
    top: number;
    right: number;
    bottom: number;
    centerX: number;
    centerY: number;
    printed: boolean;
    /** ASCII shown until the refresh. Otherwise the page itself shows through. */
    draft?: string;
    font: string;
    color: string;
    surface: string;
  };

  function readCells(region: HTMLElement, view: DOMRect, scale: number) {
    const box = region.getBoundingClientRect();
    const style = getComputedStyle(region);
    const wordmark = region.dataset.print === "wordmark";
    const framed = region.dataset.print === "framed";
    // A framed control is a line of text between its two borders.
    const height = framed ? box.height / 3 : parseFloat(style.lineHeight);
    const glyphs = new Map<string, string>();
    const drafts = new Map<string, string>();
    let width = 0;

    const text = document.createTreeWalker(region, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (text.nextNode()) {
      const node = text.currentNode;
      range.selectNodeContents(node);
      const bounds = range.getBoundingClientRect();
      if (!bounds.width) continue;
      if (bounds.top > view.bottom) break;
      const value = node.nodeValue ?? "";
      for (let index = 0; index < value.length; index++) {
        if (!value[index].trim()) continue;
        range.setStart(node, index);
        range.setEnd(node, index + 1);
        const rect = range.getBoundingClientRect();
        if (rect.top > view.bottom) break;
        width ||= rect.width;
        const column = Math.floor(
          (rect.left + rect.width / 2 - box.left) / width
        );
        const row = Math.floor((rect.top + rect.height / 2 - box.top) / height);
        const key = `${column},${row}`;
        glyphs.set(key, value[index]);
        if (wordmark) drafts.set(key, ASCII[BLOCKS.indexOf(value[index])]);
      }
    }
    if (!width) return [];

    const frame = framed
      ? box
      : region.querySelector("article")?.getBoundingClientRect();
    let columns = Math.ceil(box.width / width - 0.05);
    if (frame) {
      const first = Math.floor((frame.left - box.left) / width);
      // Text rarely fills whole columns, so end on the one the border starts in.
      const last = Math.floor((frame.right - box.left - 3) / width);
      columns = last + 1;
      const start = Math.floor((frame.top - box.top) / height);
      const end = Math.floor((frame.bottom - box.top - 1) / height);
      const limit = Math.min(end, Math.ceil(view.height / height));
      for (let row = start; row <= limit; row++) {
        const edge = row === start || row === end;
        for (let column = first; column <= last; column++) {
          const side = column === first || column === last;
          const key = `${column},${row}`;
          if (!edge && !side) continue;
          // The caption sits on the border, so it's part of the same line.
          const line = edge && side ? "+" : edge ? "-" : "|";
          const glyph = glyphs.get(key) ?? line;
          glyphs.set(key, glyph);
          drafts.set(key, glyph.toUpperCase());
        }
      }
    }

    let element: Element | null = region;
    let surface = style.backgroundColor;
    while (element?.parentElement && surface === "rgba(0, 0, 0, 0)") {
      element = element.parentElement;
      surface = getComputedStyle(element).backgroundColor;
    }

    const cells: Cell[] = [];
    // Subpixel heights can land just over a whole number of rows.
    const rows = Math.ceil(
      (Math.min(box.bottom, view.bottom) - box.top) / height - 0.05
    );
    // The wordmark's glyphs reach past their line. Other regions sit inside the
    // terminal's hairline.
    const bleed = wordmark ? height / 2 : framed ? 0 : 1;
    const edge = (value: number) => Math.floor(value * scale);
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const key = `${column},${row}`;
        const x = box.left - view.left + column * width;
        const y = box.top - view.top + row * height;
        cells.push({
          left: edge(column ? x : x - bleed),
          top: edge(row ? y : y - bleed),
          right: edge(
            column < columns - 1 ? x + width : box.right - view.left + bleed
          ),
          bottom: edge(
            row < rows - 1 ? y + height : box.bottom - view.top + bleed
          ),
          centerX: (x + width / 2) * scale,
          centerY: (y + height / 2) * scale,
          printed: glyphs.has(key),
          // Blank cells in the wordmark hide the glyphs that reach into them.
          draft: drafts.get(key) ?? (wordmark ? " " : undefined),
          font: `${parseFloat(style.fontSize) * scale}px ${style.fontFamily}`,
          color: style.color,
          surface,
        });
      }
    }
    return cells;
  }

  function start(canvas: HTMLCanvasElement, context: CanvasRenderingContext2D) {
    const cover = getComputedStyle(canvas);
    // The stylesheet lifts the cover if the font takes too long. Don't put it
    // back. A restored or linked position is below what this prints.
    if (cover.visibility === "hidden" || window.scrollY) {
      canvas.style.display = "none";
      return;
    }

    const view = canvas.getBoundingClientRect();
    const scale = window.devicePixelRatio;
    canvas.width = Math.round(view.width * scale);
    canvas.height = Math.round(view.height * scale);

    const cells: Cell[] = [];
    for (const region of document.querySelectorAll<HTMLElement>(
      "[data-print]"
    )) {
      if (region.getBoundingClientRect().top < view.bottom) {
        cells.push(...readCells(region, view, scale));
      }
    }
    context.fillStyle = cover.backgroundColor;
    context.fillRect(0, 0, canvas.width, canvas.height);
    delete canvas.dataset.cover;

    function reveal({ left, top, right, bottom }: Cell) {
      context.clearRect(left, top, right - left, bottom - top);
    }

    function type(cell: Cell, glyph: string) {
      const { left, top, right, bottom } = cell;
      context.fillStyle = cell.surface;
      context.fillRect(left, top, right - left, bottom - top);
      context.save();
      context.beginPath();
      context.rect(left, top, right - left, bottom - top);
      context.clip();
      context.fillStyle = cell.color;
      context.font = cell.font;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(glyph, cell.centerX, cell.centerY);
      context.restore();
    }

    const listeners = new AbortController();
    let request = 0;
    function finish() {
      cancelAnimationFrame(request);
      listeners.abort();
      canvas.style.display = "none";
      canvas.width = canvas.height = 0;
    }
    // Any input skips the intro, and still does what it normally does. Capture
    // it, because React stops events it can't handle until it has hydrated.
    for (const name of ["keydown", "pointerdown", "scroll", "resize"]) {
      window.addEventListener(name, finish, {
        capture: true,
        signal: listeners.signal,
      });
    }

    const cost = (cell: Cell) => (cell.printed ? 1 : BLANK_COST);
    const total = cells.reduce((sum, cell) => sum + cost(cell), 0);
    const drafts = cells.filter((cell) => cell.draft);
    let began = 0;
    let typed = 0;
    let spent = 0;
    let refreshed = 0;
    function printNext() {
      const cell = cells[typed++];
      spent += cost(cell);
      if (cell.draft) type(cell, cell.draft);
      else reveal(cell);
    }

    function draw(now: number) {
      request = requestAnimationFrame(draw);
      began ||= now;
      const elapsed = Math.floor((now - began) / BURST_MS) * BURST_MS;

      const budget = (elapsed / PRINT_MS) * total;
      while (typed < cells.length && spent < budget) printNext();
      if (typed < cells.length) {
        // Rest the cursor on the next character, not on a blank cell.
        while (typed < cells.length - 1 && !cells[typed].printed) printNext();
        const cursor = cells[typed];
        context.fillStyle = cursor.color;
        context.fillRect(
          cursor.left,
          cursor.top,
          cursor.right - cursor.left,
          cursor.bottom - cursor.top
        );
        return;
      }

      const shown = ((elapsed - PRINT_MS) / REFRESH_MS) * drafts.length;
      while (refreshed < drafts.length && refreshed < shown) {
        reveal(drafts[refreshed++]);
      }
      if (refreshed === drafts.length) finish();
    }
    request = requestAnimationFrame(draw);
  }

  // Cover the page while it parses. The stylesheet lifts the cover if the font
  // takes too long, because cell positions depend on it.
  canvas.dataset.cover = "";
  const { fontSize, fontFamily } = getComputedStyle(
    canvas.parentElement ?? canvas
  );
  const parsed = new Promise((resolve) =>
    document.addEventListener("DOMContentLoaded", resolve, { once: true })
  );
  const ready = () => start(canvas, context);
  Promise.all([parsed, document.fonts.load(`${fontSize} ${fontFamily}`)]).then(
    ready,
    ready
  );
}
