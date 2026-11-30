export const POPOVER_OPEN = 'data-popover-open';

/**
 * jsdom never matches `:popover-open`, so every `[popover]` stays `display: none`
 * and, since jsdom 30.1.2, unfocusable; an open one is forced visible here.
 * @param {import('jsdom').DOMWindow} win
 * @param {{ invokers?: boolean }} [options]
 */
export function installPopover(win, { invokers = false } = {}) {
	const doc = win.document;
	const style = doc.createElement('style');
	style.textContent = `[popover][${POPOVER_OPEN}] { display: block !important; }`;
	doc.head.append(style);

	/** @param {HTMLElement} el @param {'open' | 'closed'} newState */
	const toggle = (el, newState) => {
		const e = new win.Event('toggle');
		Object.assign(e, { oldState: newState === 'open' ? 'closed' : 'open', newState });
		el.dispatchEvent(e);
	};
	const proto = win.HTMLElement.prototype;
	proto.showPopover = function () {
		if (this.hasAttribute(POPOVER_OPEN)) return;
		this.setAttribute(POPOVER_OPEN, '');
		toggle(this, 'open');
	};
	proto.hidePopover = function () {
		if (!this.hasAttribute(POPOVER_OPEN)) return;
		this.removeAttribute(POPOVER_OPEN);
		toggle(this, 'closed');
	};
	proto.togglePopover = function (/** @type {boolean | undefined} */ force) {
		const open = force ?? !this.hasAttribute(POPOVER_OPEN);
		if (open) this.showPopover();
		else this.hidePopover();
		return open;
	};
	if (!invokers) return;
	doc.addEventListener('click', (e) => {
		const btn = /** @type {HTMLButtonElement | null} */ (/** @type {Element} */ (e.target).closest?.('[popovertarget]'));
		if (!btn || btn.disabled) return;
		const panel = doc.getElementById(btn.getAttribute('popovertarget') ?? '');
		if (!panel) return;
		const action = btn.getAttribute('popovertargetaction') ?? 'toggle';
		if (action === 'show') panel.showPopover();
		else if (action === 'hide') panel.hidePopover();
		else panel.togglePopover();
	});
}
