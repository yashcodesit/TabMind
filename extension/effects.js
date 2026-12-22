// One clipped, non-interactive layer per action. Never copy page text into it.
const palette = ["#54dfab", "#b298ff", "#ffb04f", "#fb86b4", "#76ccff"];
const moving = () => document.documentElement.classList.contains("moving");

function layer() {
  document.querySelector(".effects")?.remove();
  const node = document.createElement("div");
  node.className = "effects";
  node.setAttribute("aria-hidden", "true");
  document.body.append(node);
  return node;
}

function piece(parent, x, y, color, shape, frames, timing) {
  const node = document.createElement("i");
  node.className = shape;
  Object.assign(node.style, { left:x + "px", top:y + "px", backgroundColor:color });
  parent.append(node);
  const animation = node.animate(frames, { ...timing, fill:"backwards" });
  animation.onfinish = animation.oncancel = () => {
    node.remove();
    if (!parent.childElementCount) parent.remove();
  };
}

export function celebrate(anchor) {
  if (!moving()) return;
  const box = anchor.getBoundingClientRect();
  const overlay = layer();
  for (let i = 0; i < 24; i++) {
    const side = i % 2 ? 1 : -1;
    const x = box.left + box.width * (.5 + side * .27);
    const y = box.top + box.height / 2;
    const vx = (Math.random() - .5) * 210 - side * 22;
    const vy = 120 + Math.random() * 150;
    const frames = Array.from({ length:15 }, (_, j) => {
      const t = j / 14;
      return {
        transform:"translate(" + vx*t + "px," + (315*t*t-vy*t) + "px) rotate(" + side*t*480 + "deg)",
        opacity:Math.min(t*12, 1, (1-t)*3)
      };
    });
    piece(overlay, x, y, palette[i%5], ["ribbon","dot","spark"][i%3], frames,
      { duration:760 + Math.random()*210, delay:i%6*15 });
  }
}

export function dealCards(stack, groups) {
  if (!moving()) return;
  const from = stack.getBoundingClientRect();
  const limit = groups.getBoundingClientRect().bottom;
  const overlay = layer();
  for (const [i, row] of [...groups.children].slice(0,4).entries()) {
    const to = row.getBoundingClientRect();
    if (to.top + 24 > limit) break;
    const dx = from.left + from.width*.5 - to.left - 12;
    const dy = from.top + from.height*.5 - to.top - 24;
    piece(overlay, to.left+6, to.top+18, getComputedStyle(row.querySelector("summary"),"::before").backgroundColor,
      "mini", [
        { transform:"translate("+dx+"px,"+dy+"px) rotate(15deg) scale(1.45)" },
        { transform:"translate("+dx*.28+"px,"+dy*.85+"px) rotate(-24deg)", offset:.46 },
        { transform:"scale(.5)", opacity:0 }
      ], { duration:490, delay:i*80, easing:"cubic-bezier(.33,.05,.17,1)" });
  }
  if (!overlay.childElementCount) overlay.remove();
}
