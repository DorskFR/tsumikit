export interface MenuItemGlyphs {
	leading: 'icon' | 'blank' | 'none';
	trailingCheck: boolean;
}

export interface MenuItemShape {
	icon?: string;
	pressed?: boolean;
	keepOpen?: boolean;
	content?: unknown;
}

/** A menu where any row draws an icon has a column for icons. */
export function menuHasIcons(items: MenuItemShape[]): boolean {
	return items.some((item) => item.icon && !item.content);
}

export function menuItemGlyphs(item: MenuItemShape, iconColumn = false): MenuItemGlyphs {
	const blank = iconColumn ? 'blank' : 'none';
	return { leading: item.icon ? 'icon' : blank, trailingCheck: item.pressed !== undefined };
}

export function menuItemCloses(item: MenuItemShape, closeOnSelect: boolean): boolean {
	return item.keepOpen === undefined ? closeOnSelect : !item.keepOpen;
}
