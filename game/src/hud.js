// The heads-up display, drawn as DOM over the canvas in the same palette as the world:
// health and hunger bars, the day clock, the five-slot inventory, the build menu with its
// costs, a contextual prompt line, toasts, a centre banner for the turning points of the
// day, and the title and death screens.

const ITEM_ICONS = {
  wood: '<svg viewBox="0 0 24 24"><rect x="2.5" y="9" width="15" height="7" rx="3.5" fill="#8a6844"/><circle cx="17.8" cy="12.5" r="3.6" fill="#dcbc85"/><circle cx="17.8" cy="12.5" r="1.7" fill="#bb9257"/></svg>',
  stone: '<svg viewBox="0 0 24 24"><polygon points="4,17 7,8 13,5 20,9 19,17" fill="#9aa1a9"/><polygon points="7,8 13,5 14,12 8,13" fill="#b7bec6"/></svg>',
  berry: '<svg viewBox="0 0 24 24"><path d="M12 6c1-2.4 3.4-3.6 5.4-3.4C17.2 4.8 15 6.4 12.6 6.6z" fill="#5da24e"/><circle cx="9" cy="14" r="4.6" fill="#e14b3c"/><circle cx="15.4" cy="15.4" r="4" fill="#c93a2e"/><circle cx="12" cy="10.4" r="3.6" fill="#ef6152"/></svg>',
  rawmeat: '<svg viewBox="0 0 24 24"><ellipse cx="10.5" cy="13.5" rx="6.4" ry="5" transform="rotate(-24 10.5 13.5)" fill="#c65b54"/><circle cx="17.6" cy="7" r="2.2" fill="#f2e3c8"/><circle cx="19.8" cy="9.2" r="1.9" fill="#f2e3c8"/><rect x="14.6" y="8" width="4.6" height="2.6" transform="rotate(45 16.9 9.3)" fill="#f2e3c8"/></svg>',
  cookedmeat: '<svg viewBox="0 0 24 24"><ellipse cx="10.5" cy="13.5" rx="6.4" ry="5" transform="rotate(-24 10.5 13.5)" fill="#8a4b26"/><ellipse cx="9" cy="12" rx="3.4" ry="2.4" transform="rotate(-24 9 12)" fill="#a55f31"/><circle cx="17.6" cy="7" r="2.2" fill="#f2e3c8"/><circle cx="19.8" cy="9.2" r="1.9" fill="#f2e3c8"/><rect x="14.6" y="8" width="4.6" height="2.6" transform="rotate(45 16.9 9.3)" fill="#f2e3c8"/></svg>',
};

const HEART_ICON = '<svg viewBox="0 0 24 24"><path d="M12 20.6S4 15.4 4 9.9C4 7 6 4.9 8.4 4.9c1.5 0 2.9.8 3.6 2 .7-1.2 2.1-2 3.6-2C18 4.9 20 7 20 9.9c0 5.5-8 10.7-8 10.7z" fill="#e5484d"/></svg>';
const HUNGER_ICON = '<svg viewBox="0 0 24 24"><ellipse cx="10" cy="10" rx="6.2" ry="5.2" transform="rotate(-20 10 10)" fill="#e08a3c"/><circle cx="16.8" cy="15.4" r="2.3" fill="#f2e3c8"/><circle cx="19.4" cy="17.6" r="2" fill="#f2e3c8"/><rect x="14.4" y="13.4" width="5" height="2.8" transform="rotate(38 16.9 14.8)" fill="#f2e3c8"/></svg>';
const AXE_ICON = '<svg viewBox="0 0 24 24"><rect x="10.6" y="7" width="3" height="14" rx="1.4" transform="rotate(24 12 14)" fill="#8a6844"/><path d="M9 3.4 19.4 5.8 17.8 11 8.2 8.4z" fill="#9aa1a9"/></svg>';

const INVENTORY_ITEMS = ['wood', 'stone', 'berry', 'rawmeat', 'cookedmeat'];
const BUILD_KINDS = [
  { kind: 'campfire', key: '1', name: 'Campfire', cost: '5 wood', note: 'Wolves fear its light' },
  { kind: 'wall', key: '2', name: 'Log Wall', cost: '2 wood', note: 'Blocks teeth and claws' },
  { kind: 'axe', key: '3', name: 'Stone Axe', cost: '2 wood · 3 stone', note: 'Fells trees in 2 hits', icon: AXE_ICON },
];

export class Hud {
  constructor() {
    this.el = {};
    for (const id of ['hp-fill', 'hp-num', 'food-fill', 'food-num', 'hp-icon', 'food-icon', 'day-label', 'clock-label', 'phase-label', 'score-label', 'prompt', 'banner', 'toasts', 'inv-slots', 'build-menu', 'title-screen', 'death-screen', 'death-stats', 'axe-badge']) {
      this.el[id] = document.getElementById(id);
    }
    this.slotEls = {};
    for (const item of INVENTORY_ITEMS) {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.innerHTML = `<span class="slot-icon">${ITEM_ICONS[item]}</span><span class="slot-count">0</span>`;
      slot.title = item;
      this.el['inv-slots'].appendChild(slot);
      this.slotEls[item] = slot.querySelector('.slot-count');
      this.slotWrap = this.slotWrap ?? {};
      this.slotWrap[item] = slot;
    }
    this.buildEls = {};
    for (const build of BUILD_KINDS) {
      const card = document.createElement('div');
      card.className = 'build-card';
      card.innerHTML = `${build.icon ? `<span class="build-icon">${build.icon}</span>` : ''}<span class="build-key">${build.key}</span><span class="build-name">${build.name}</span><span class="build-cost">${build.cost}</span><span class="build-note">${build.note}</span>`;
      this.el['build-menu'].appendChild(card);
      this.buildEls[build.kind] = card;
    }
    this.el['hp-icon'].innerHTML = HEART_ICON;
    this.el['food-icon'].innerHTML = HUNGER_ICON;
    this.bannerTimer = null;
  }

  update(game) {
    const player = game.player;
    this.el['hp-fill'].style.width = `${Math.max(0, player.health)}%`;
    this.el['hp-num'].textContent = String(Math.ceil(player.health));
    this.el['food-fill'].style.width = `${Math.max(0, player.hunger)}%`;
    this.el['food-num'].textContent = String(Math.ceil(player.hunger));
    this.el['hp-fill'].classList.toggle('low', player.health < 32);
    this.el['day-label'].textContent = `Day ${game.clock.day}`;
    this.el['clock-label'].textContent = game.clock.label();
    this.el['phase-label'].textContent = game.clock.phaseLabel();
    this.el['score-label'].textContent = `Score ${game.score}`;
    for (const item of INVENTORY_ITEMS) {
      const count = player.inventory[item] ?? 0;
      this.slotEls[item].textContent = String(count);
      this.slotWrap[item].classList.toggle('empty', count <= 0);
    }
    this.el['axe-badge'].classList.toggle('hidden', !player.hasAxe);
    for (const build of BUILD_KINDS) {
      const card = this.buildEls[build.kind];
      card.classList.toggle('selected', game.buildSel === build.kind);
      card.classList.toggle('owned', build.kind === 'axe' && player.hasAxe);
    }
    this.el.prompt.textContent = game.prompt ?? '';
    this.el.prompt.classList.toggle('hidden', !game.prompt);
  }

  toast(text) {
    const div = document.createElement('div');
    div.className = 'toast';
    div.textContent = text;
    this.el.toasts.appendChild(div);
    setTimeout(() => div.classList.add('show'), 20);
    setTimeout(() => {
      div.classList.remove('show');
      setTimeout(() => div.remove(), 400);
    }, 2600);
    while (this.el.toasts.children.length > 4) this.el.toasts.firstChild.remove();
  }

  banner(text, sticky = false) {
    this.el.banner.textContent = text;
    this.el.banner.classList.add('show');
    if (this.bannerTimer !== null) clearTimeout(this.bannerTimer);
    if (!sticky) {
      this.bannerTimer = setTimeout(() => this.el.banner.classList.remove('show'), 3600);
    }
  }

  showTitle() {
    this.el['title-screen'].classList.remove('hidden');
  }

  hideTitle() {
    this.el['title-screen'].classList.add('hidden');
  }

  showDeath(game) {
    const stats = game.stats;
    this.el['death-stats'].innerHTML = [
      `<div><span>Days survived</span><strong>${game.clock.day}</strong></div>`,
      `<div><span>Final score</span><strong>${game.score}</strong></div>`,
      `<div><span>Gathered</span><strong>${stats.gathered}</strong></div>`,
      `<div><span>Built &amp; crafted</span><strong>${stats.built}</strong></div>`,
      `<div><span>Meals cooked</span><strong>${stats.cooked}</strong></div>`,
      `<div><span>Wolves &amp; rabbits felled</span><strong>${stats.kills}</strong></div>`,
    ].join('');
    this.el['death-screen'].classList.remove('hidden');
  }

  hideDeath() {
    this.el['death-screen'].classList.add('hidden');
  }
}
