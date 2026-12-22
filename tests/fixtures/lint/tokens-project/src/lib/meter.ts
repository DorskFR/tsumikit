export function paint(node: HTMLElement, value: number) {
	node.style.setProperty('--meter-value', String(value));
	return getComputedStyle(node).getPropertyValue('--only-read');
}
