export const RULES = [
	{
		id: 'overflow-x',
		description: 'the page scrolls sideways',
		hint: 'let the content shrink or wrap inside its container; never widen the page'
	},
	{
		id: 'action-rows',
		description: 'more than two rows made only of buttons stacked on each other',
		hint: 'keep one primary action and at most one row of secondary ones; move the rest into a menu'
	},
	{
		id: 'control-mix',
		description: 'icon buttons in one group mix boxed and bare styles',
		hint: 'use one IconButton variant for the whole group'
	},
	{
		id: 'row-height',
		description: 'boxed controls on one row have different heights',
		hint: 'give sibling controls the same size prop'
	},
	{
		id: 'duplicate-title',
		description: 'the same title is shown twice on one screen',
		hint: 'show the title once: drop it from the top bar or from the page header'
	},
	{
		id: 'clipped-text',
		description: 'text is cut off by its box without an ellipsis',
		hint: 'let it wrap, or truncate with an ellipsis and a way to read the rest'
	},
	{
		id: 'broken-image',
		description: 'an image failed to load',
		hint: 'fix the source or render the placeholder'
	},
	{
		id: 'stretched-image',
		description: 'an image is drawn larger than its pixels',
		hint: 'request a size that covers the rendered box'
	},
	{
		id: 'stuck-busy',
		description: 'a spinner or skeleton is still shown after the page settled',
		hint: 'clear the busy state when the work ends, or time out with an error'
	},
	{
		id: 'overlap',
		description: 'a control is covered by another element',
		hint: 'give each its own space in the layout; no absolute positioning over controls'
	},
	{
		id: 'covered',
		description: 'content starts under a top bar, or stays under a bottom bar at the end of the page',
		hint: 'pad the scroll container by the height of the fixed bar'
	},
	{
		id: 'small-target',
		description: 'a touch target is under 24px and crowded, or under 16px',
		hint: 'use the kit control, or enlarge the hit box'
	},
	{
		id: 'unnamed-control',
		description: 'a button has no accessible name',
		hint: 'add a label or aria-label'
	},
	{
		id: 'page-error',
		description: 'the page threw an error or logged one to the console',
		hint: 'fix the error'
	},
	{
		id: 'request-failed',
		description: 'a same-origin request or an image answered 4xx/5xx',
		hint: 'fix the request or stop making it'
	}
];

/**
 * Runs inside the page: it is serialised by `page.evaluate`, so it cannot reference anything
 * outside its own body.
 * @param {{ pass?: 'rest' | 'end', maxActionRows?: number, minTarget?: number, ignore?: string[] }} [options]
 */
export function auditFloor(options) {
	const o = {
		pass: options?.pass ?? 'rest',
		maxActionRows: options?.maxActionRows ?? 2,
		minTarget: options?.minTarget ?? 24,
		ignore: options?.ignore ?? []
	};
	const W = document.documentElement.clientWidth;
	const H = window.innerHeight;
	const phone = W <= 480;
	/** @type {{ rule: string, key: string, message: string, rect: { x: number, y: number, w: number, h: number } }[]} */
	const findings = [];

	const BUTTONISH =
		'button, [role="button"], a.btn, [data-tsu="Button"], [data-tsu="IconButton"], input[type="button"], input[type="submit"]';
	const INTERACTIVE = `${BUTTONISH}, a[href], input:not([type="hidden"]), select, textarea, summary, [role="link"], [role="checkbox"], [role="radio"], [role="switch"], [role="slider"], [role="tab"], [role="menuitem"], [role="option"]`;
	const MEDIA = 'img, picture, video, canvas, svg';
	const BUSY =
		'[aria-busy="true"], [role="progressbar"]:not([aria-valuenow]), [data-tsu="Spinner"], [data-tsu="Skeleton"], .spinner, .skeleton';
	const REPEATED = 'li, tr, [role="listitem"], [role="row"], [role="option"], [role="tab"], nav';

	const modals = [...document.querySelectorAll('dialog[open], [aria-modal="true"]')].filter(
		(el) => el.matches(':modal, [aria-modal="true"]') && el.checkVisibility()
	);
	const scope = modals[modals.length - 1] ?? document.body;

	/** @param {Element} el */
	const ignored = (el) => o.ignore.some((sel) => el.closest(sel));
	/** @param {Element} el */
	const visible = (el) => {
		if (el.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
		if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
		const r = el.getBoundingClientRect();
		return r.width > 1 && r.height > 1;
	};
	/** @param {Element} el */
	const docRect = (el) => {
		const r = el.getBoundingClientRect();
		return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height };
	};
	/** @param {Element} el */
	const viewRect = (el) => {
		const r = el.getBoundingClientRect();
		return { x: r.left, y: r.top, w: r.width, h: r.height };
	};
	/** @param {string} colour */
	const alpha = (colour) => {
		if (!colour || colour === 'transparent') return 0;
		const m = colour.match(/[\d.]+%?/g);
		if (!m || m.length < 4) return 1;
		const a = m[3];
		return a.endsWith('%') ? Number.parseFloat(a) / 100 : Number.parseFloat(a);
	};
	/** @param {Element} el */
	const boxed = (el) => {
		const s = getComputedStyle(el);
		if (alpha(s.backgroundColor) > 0.05 || s.backgroundImage !== 'none') return true;
		for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
			const style = s.getPropertyValue(`border-${side.toLowerCase()}-style`);
			const width = Number.parseFloat(s.getPropertyValue(`border-${side.toLowerCase()}-width`));
			const colour = s.getPropertyValue(`border-${side.toLowerCase()}-color`);
			if (style !== 'none' && style !== 'hidden' && width > 0 && alpha(colour) > 0.05) return true;
		}
		return false;
	};
	/** @param {Element} el */
	const ownText = (el) => {
		let out = '';
		for (const node of el.childNodes) if (node.nodeType === 3) out += node.textContent ?? '';
		return out.replace(/\s+/g, ' ').trim();
	};
	/** @param {Element} el */
	const visibleText = (el) => {
		let out = '';
		const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			const parent = node.parentElement;
			if (!parent || parent.closest('[aria-hidden="true"], .sr-only, .visually-hidden')) continue;
			if (!parent.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
			const r = parent.getBoundingClientRect();
			if (r.width <= 1 || r.height <= 1) continue;
			out += ` ${node.textContent ?? ''}`;
		}
		return out.replace(/\s+/g, ' ').trim();
	};
	/** @param {Element} el */
	const name = (el) => {
		const label = el.getAttribute('aria-label')?.trim();
		if (label) return label;
		const by = el.getAttribute('aria-labelledby');
		if (by) {
			const text = by
				.split(/\s+/)
				.map((id) => document.getElementById(id)?.textContent?.trim() ?? '')
				.join(' ')
				.trim();
			if (text) return text;
		}
		const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
		if (text) return text;
		for (const child of el.querySelectorAll('img[alt], svg title, [aria-label]')) {
			const alt = child.getAttribute('alt') ?? child.getAttribute('aria-label') ?? child.textContent;
			if (alt?.trim()) return alt.trim();
		}
		if (el instanceof HTMLInputElement && el.value) return el.value;
		return el.getAttribute('title')?.trim() ?? '';
	};
	/** @param {Element} el */
	const describe = (el) => {
		const kind = el.getAttribute('data-tsu') ?? el.tagName.toLowerCase();
		const hook = el.getAttribute('data-journey') ?? el.getAttribute('data-testid') ?? el.id;
		const label = (name(el) || ownText(el)).slice(0, 40);
		const cls = hook || label ? '' : (el.classList[0] ?? '');
		return `${kind}${hook ? `#${hook}` : ''}${cls ? `.${cls}` : ''}${label ? ` "${label}"` : ''}`;
	};
	/**
	 * @param {string} rule
	 * @param {Element} el
	 * @param {string} message
	 * @param {string} [keyExtra]
	 */
	const add = (rule, el, message, keyExtra = '') => {
		if (ignored(el)) return;
		findings.push({
			rule,
			key: `${rule}|${describe(el)}${keyExtra ? `|${keyExtra}` : ''}`,
			message,
			rect: viewRect(el)
		});
	};
	/** @param {Element} el */
	const fixedLayer = (el) => {
		for (let node = /** @type {Element | null} */ (el); node && node !== scope; node = node.parentElement) {
			const pos = getComputedStyle(node).position;
			if (pos === 'fixed' || pos === 'sticky') return node;
		}
		return null;
	};
	/** @param {Element} layer */
	const edge = (layer) => {
		const r = layer.getBoundingClientRect();
		if (r.top <= 1 && r.bottom < H / 2) return 'top';
		if (r.bottom >= H - 1 && r.top > H / 2) return 'bottom';
		return null;
	};
	/** @param {Element} el */
	const inkRect = (el) => {
		if (el.matches(INTERACTIVE)) return el.getBoundingClientRect();
		const range = document.createRange();
		for (const node of el.childNodes) {
			if (node.nodeType !== 3 || !node.textContent?.trim()) continue;
			range.selectNodeContents(node);
			return range.getBoundingClientRect();
		}
		return el.getBoundingClientRect();
	};
	/** @param {Element} el */
	const occluder = (el) => {
		const r = inkRect(el);
		const cx = r.left + r.width / 2;
		const cy = r.top + r.height / 2;
		if (cx < 0 || cy < 0 || cx >= W || cy >= H) return null;
		const top = document.elementFromPoint(cx, cy);
		if (!top || top === el || el.contains(top) || top.contains(el)) return null;
		const label = el.closest('label') ?? (el.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`) : null);
		if (label?.contains(top)) return null;
		return top;
	};

	/** @param {Element} el */
	const isButton = (el) => el.matches(BUTTONISH) && !el.matches('[role]:not([role="button"])');

	const all = [...scope.querySelectorAll('*')];
	const controls = all.filter(
		(el) => el.matches(INTERACTIVE) && visible(el) && getComputedStyle(el).pointerEvents !== 'none'
	);

	if (o.pass === 'end') {
		const atoms = all.filter(
			(el) =>
				visible(el) &&
				!fixedLayer(el) &&
				(el.matches(INTERACTIVE) || (ownText(el).length > 0 && !el.closest(INTERACTIVE)))
		);
		for (const el of atoms) {
			const top = occluder(el);
			const layer = top ? fixedLayer(top) : null;
			if (!top || !layer || layer.contains(el) || edge(layer) !== 'bottom') continue;
			add('covered', el, `${describe(el)} stays under ${describe(layer)} at the end of the page`);
		}
		return findings;
	}

	for (const el of all) {
		if (!visible(el) || fixedLayer(el)) continue;
		if (!el.matches(INTERACTIVE) && (ownText(el).length === 0 || el.closest(INTERACTIVE))) continue;
		const top = occluder(el);
		const layer = top ? fixedLayer(top) : null;
		if (!top || !layer || layer.contains(el) || edge(layer) !== 'top') continue;
		add('covered', el, `${describe(el)} starts under ${describe(layer)} at the top of the page`);
	}

	if (document.documentElement.scrollWidth > W + 1) {
		const culprits = all
			.filter((el) => {
				if (!visible(el) || fixedLayer(el)) return false;
				const r = el.getBoundingClientRect();
				if (r.right <= W + 1) return false;
				for (let node = el.parentElement; node; node = node.parentElement) {
					const ox = getComputedStyle(node).overflowX;
					if (ox === 'auto' || ox === 'scroll' || ox === 'hidden' || ox === 'clip') return false;
				}
				return true;
			})
			.filter((el, _, list) => !list.some((other) => other !== el && el.contains(other)))
			.slice(0, 3);
		const by = Math.round(document.documentElement.scrollWidth - W);
		if (culprits.length === 0)
			add('overflow-x', document.body, `the page is ${by}px wider than the ${W}px viewport`);
		for (const el of culprits)
			add('overflow-x', el, `${describe(el)} pushes the page ${by}px wider than the ${W}px viewport`);
	}

	const buttons = controls.filter(
		(el) => isButton(el) && !fixedLayer(el) && !el.closest('nav, [role="navigation"], [role="menu"], [role="tablist"]')
	);
	const other = all.filter(
		(el) =>
			visible(el) &&
			!fixedLayer(el) &&
			!el.closest(INTERACTIVE) &&
			(ownText(el).length > 0 || (el.matches(MEDIA) && !el.parentElement?.closest('svg')))
	);
	/** @type {{ top: number, bottom: number, items: Element[] }[]} */
	const rows = [];
	for (const el of buttons
		.map((b) => ({ b, r: docRect(b) }))
		.sort((a, b) => a.r.y - b.r.y)
		.map((x) => x.b)) {
		const r = docRect(el);
		const mid = r.y + r.h / 2;
		const row = rows.find((candidate) => mid > candidate.top && mid < candidate.bottom);
		if (row) {
			row.items.push(el);
			row.top = Math.min(row.top, r.y);
			row.bottom = Math.max(row.bottom, r.y + r.h);
		} else rows.push({ top: r.y, bottom: r.y + r.h, items: [el] });
	}
	rows.sort((a, b) => a.top - b.top);
	const mids = other.map((el) => {
		const r = docRect(el);
		return r.y + r.h / 2;
	});
	/** @param {number} from @param {number} to */
	const contentBetween = (from, to) => mids.some((m) => m > from && m < to);
	/** @type {(typeof rows)[]} */
	const stacks = [];
	/** @type {typeof rows} */
	let stack = [];
	for (const row of rows) {
		const pure = !contentBetween(row.top, row.bottom);
		const last = stack[stack.length - 1];
		if (pure && last && !contentBetween(last.bottom, row.top)) stack.push(row);
		else {
			if (stack.length) stacks.push(stack);
			stack = pure ? [row] : [];
		}
	}
	if (stack.length) stacks.push(stack);

	/** @param {Element} el */
	const iconOnly = (el) => visibleText(el).length === 0 && !!el.querySelector('svg, img, [data-tsu="Icon"]');
	let stackNumber = 0;
	for (const group of stacks) {
		if (group.length > o.maxActionRows) {
			stackNumber++;
			const labels = group
				.map((row) => row.items.map((el) => name(el).slice(0, 20) || '?').join(', '))
				.join(' | ');
			const el = group[o.maxActionRows].items[0];
			if (!ignored(el))
				findings.push({
					rule: 'action-rows',
					key: `action-rows|stack ${stackNumber}`,
					message: `${group.length} stacked rows of buttons (max ${o.maxActionRows}): ${labels}`,
					rect: viewRect(el)
				});
		}
	}
	const groups = [...stacks.map((g) => g.flatMap((row) => row.items)), ...rows.map((r) => r.items)];
	/** @type {Set<Element>} */
	const mixed = new Set();
	for (const items of groups) {
		const icons = items.filter(iconOnly);
		const withBox = icons.filter(boxed);
		if (withBox.length === 0 || withBox.length === icons.length) continue;
		if (withBox.length === 1 && icons.length >= 3) continue;
		const minority = withBox.length * 2 <= icons.length ? withBox : icons.filter((el) => !boxed(el));
		for (const el of minority) {
			if (mixed.has(el)) continue;
			mixed.add(el);
			add(
				'control-mix',
				el,
				`${describe(el)} is ${boxed(el) ? 'boxed' : 'bare'} while other icon buttons in its group are ${boxed(el) ? 'bare' : 'boxed'}`
			);
		}
	}
	for (const row of rows) {
		const heights = row.items.filter(boxed).map((el) => ({ el, h: el.getBoundingClientRect().height }));
		if (heights.length < 2) continue;
		const tallest = heights.reduce((a, b) => (b.h > a.h ? b : a));
		for (const { el, h } of heights) {
			if (tallest.h - h <= 2) continue;
			add(
				'row-height',
				el,
				`${describe(el)} is ${Math.round(h)}px tall next to ${describe(tallest.el)} at ${Math.round(tallest.h)}px`
			);
		}
	}

	/** @type {Map<string, Element[]>} */
	const titles = new Map();
	for (const el of all) {
		if (!visible(el) || el.closest(REPEATED) || el.closest(INTERACTIVE)) continue;
		const text = ownText(el);
		if (text.length < 3) continue;
		const heading = el.matches('h1, h2, [role="heading"]');
		if (!heading && Number.parseFloat(getComputedStyle(el).fontSize) < 18) continue;
		const key = text.toLowerCase();
		titles.set(key, [...(titles.get(key) ?? []), el]);
	}
	for (const [text, list] of titles) {
		const distinct = list.filter((el) => !list.some((x) => x !== el && x.contains(el)));
		if (distinct.length < 2) continue;
		add('duplicate-title', distinct[1], `"${text.slice(0, 60)}" is shown ${distinct.length} times as a title`);
	}

	for (const el of all) {
		if (!visible(el) || ownText(el).length === 0) continue;
		const ink = inkRect(el);
		if (ink.width === 0) continue;
		let node = /** @type {Element | null} */ (el);
		for (let depth = 0; node && node !== scope && depth < 4; depth++, node = node.parentElement) {
			const s = getComputedStyle(node);
			if (s.textOverflow === 'ellipsis' || (s.getPropertyValue('-webkit-line-clamp') || 'none') !== 'none') break;
			const box = node.getBoundingClientRect();
			if (box.width <= 2 || box.height <= 2) break;
			const clipsX = s.overflowX === 'hidden' || s.overflowX === 'clip';
			const clipsY = s.overflowY === 'hidden' || s.overflowY === 'clip';
			if (clipsX && (ink.right > box.right + 1 || ink.left < box.left - 1)) {
				add('clipped-text', el, `${describe(el)} is cut off sideways without an ellipsis`);
				break;
			}
			if (clipsY && ink.bottom > box.bottom + 2) {
				add('clipped-text', el, `${describe(el)} is cut off at the bottom of its box`);
				break;
			}
			if (/auto|scroll/.test(s.overflowX + s.overflowY)) break;
		}
	}

	for (const img of scope.querySelectorAll('img')) {
		if (!visible(img)) continue;
		const src = (img.currentSrc || img.src || '').split('?')[0].split('/').slice(-2).join('/');
		if (img.complete && img.naturalWidth === 0) {
			add('broken-image', img, `image failed to load (${src || 'no src'})`);
			continue;
		}
		const r = img.getBoundingClientRect();
		const vector = /\.svg$|^data:image\/svg/.test(img.currentSrc || img.src);
		if (!vector && img.naturalWidth > 0 && r.width >= 64 && img.naturalWidth < r.width * 0.9)
			add(
				'stretched-image',
				img,
				`${img.naturalWidth}px-wide image drawn at ${Math.round(r.width)}px (${src})`
			);
	}

	for (const el of scope.querySelectorAll(BUSY)) {
		if (!visible(el) || [...el.querySelectorAll(BUSY)].some(visible)) continue;
		add('stuck-busy', el, `${describe(el)} is still shown after the page settled`);
	}

	for (const el of controls) {
		const top = occluder(el);
		if (!top || fixedLayer(top) || fixedLayer(el)) continue;
		if (el.matches('input') && top.closest('label, [data-tsu]')?.contains(el)) continue;
		add('overlap', el, `${describe(el)} is covered by ${describe(top)}`);
	}

	if (phone) {
		for (const el of controls) {
			if (el.matches('[tabindex="-1"], :disabled, [aria-disabled="true"]')) continue;
			const s = getComputedStyle(el);
			if (el.matches('a[href]') && s.display === 'inline') continue;
			const label = el.closest('label');
			const box = (label ?? el).getBoundingClientRect();
			if (box.width >= o.minTarget && box.height >= o.minTarget) continue;
			const slab = ['::before', '::after'].some((pseudo) => {
				const p = getComputedStyle(el, pseudo);
				return p.position === 'absolute' && p.content !== 'none' && p.content !== 'normal';
			});
			if (slab) continue;
			const cx = box.left + box.width / 2;
			const cy = box.top + box.height / 2;
			const half = o.minTarget / 2;
			const crowded = controls.some((otherEl) => {
				if (otherEl === el || otherEl.contains(el) || el.contains(otherEl)) return false;
				const r = otherEl.getBoundingClientRect();
				return r.left < cx + half && r.right > cx - half && r.top < cy + half && r.bottom > cy - half;
			});
			if (!crowded && box.width >= 16 && box.height >= 16) continue;
			add(
				'small-target',
				el,
				`${describe(el)} is ${Math.round(box.width)}x${Math.round(box.height)}px, under ${o.minTarget}px`
			);
		}
	}

	for (const el of controls) {
		if (!isButton(el) || name(el)) continue;
		add('unnamed-control', el, `${describe(el)} has no accessible name`);
	}

	return findings;
}
