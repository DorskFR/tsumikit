export interface Source {
	label: string;
	host: string;
	href: string;
}

const SOURCES = /^Sources:\s*(.+)$/m;

function titleOf(url: URL): string {
	const last = url.pathname
		.replace(/\.html?$/, '')
		.split('/')
		.filter(Boolean)
		.pop();
	if (!last) return 'Home page';
	const words = last.replace(/[-_]+/g, ' ').trim();
	return words.charAt(0).toUpperCase() + words.slice(1);
}

export function parseSources(body: string): { body: string; sources: Source[] } {
	const line = SOURCES.exec(body);
	if (!line) return { body, sources: [] };
	const sources = line[1].split(/\s+,\s+/).flatMap((item) => {
		const m = /^(.*?)\s*(https?:\/\/\S+)$/.exec(item.trim());
		if (!m) return [];
		const url = new URL(m[2]);
		return [{ label: m[1] || titleOf(url), host: url.hostname.replace(/^www\./, ''), href: m[2] }];
	});
	return { body: body.replace(line[0], ''), sources };
}
