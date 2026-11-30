import assert from 'node:assert/strict';
import test from 'node:test';
import { parseFragment } from 'parse5';
import { escapeHtml, renderMarkdown } from '../src/lib/markdown.ts';

const FENCE = '```';
const PAYLOAD = "onmouseover=document.title='PWNED'//";

const CASES = {
	'link + fence (TSU-360)': `[x](https://a.com/${FENCE}onmouseover=alert(document.domain)//\ny${FENCE})`,
	'bare URL + fence (TSU-360)': `https://a.com/${FENCE}onmouseover=alert(document.domain)//\ny${FENCE}`,
	'bare URL + [x](url) (TSU-358)': `https://a.com/[x](https://b.com/${PAYLOAD})`,
	'bare URL + [x](url) with location (TSU-358)': "https://a.com/[x](https://b.com/onmouseover=location='javascript:alert%281%29'//)",
	'bare URL + fence in a paragraph': `see https://a.com/${FENCE}x" onclick="1\ny${FENCE} after`,
	'link + fence in a list item': `- [x](https://a.com/${FENCE}onclick=1//\ny${FENCE})`,
	'link + fence in a quote': `> [x](https://a.com/${FENCE}onfocus=1//\n> y${FENCE})`,
	'bare URL + fence in a table cell': `| a |\n| - |\n| https://a.com/${FENCE}onclick=1// y${FENCE} |`,
	'link text holding a bare URL': '[https://a.com/x](https://b.com/y)',
	'bare URL + inline code': 'https://a.com/`x" onclick="1`',
};

/** @param {any} node @param {any[]} out */
function walk(node, out = []) {
	if (node.tagName) out.push(node);
	for (const child of node.childNodes ?? []) walk(child, out);
	if (node.content) walk(node.content, out);
	return out;
}

/** @param {string} html */
function audit(html) {
	const elements = walk(parseFragment(html));
	for (const el of elements) {
		for (const attr of el.attrs) {
			assert.doesNotMatch(attr.name, /^on/i, `<${el.tagName}> carries ${attr.name} in ${html}`);
			assert.notEqual(attr.name, 'style', `<${el.tagName}> carries style in ${html}`);
		}
		if (el.tagName === 'a') {
			const names = el.attrs.map((/** @type {{ name: string, value: string }} */ a) => a.name);
			for (const name of names) assert.ok(['href', 'target', 'rel'].includes(name), `<a ${name}> in ${html}`);
			const href = el.attrs.find((/** @type {{ name: string, value: string }} */ a) => a.name === 'href')?.value ?? '';
			assert.doesNotMatch(href, /[<>"\x00-\x1F]/, `href ${JSON.stringify(href)} in ${html}`);
			assert.ok(!walk(el).some((d) => d !== el && d.tagName === 'a'), `nested <a> in ${html}`);
		}
	}
	return elements;
}

for (const [name, src] of Object.entries(CASES)) {
	for (const autolink of [true, false]) {
		test(`${name}: no attribute injection (autolink ${autolink})`, () => {
			const html = renderMarkdown(src, { autolink });
			assert.doesNotMatch(html, /[\x0E-\x11]/);
			audit(html);
		});
	}
}

test('TSU-358 reproduction yields two separate anchors, payload kept as href text', () => {
	const html = renderMarkdown(CASES['bare URL + [x](url) (TSU-358)']);
	const anchors = audit(html).filter((el) => el.tagName === 'a');
	assert.deepEqual(
		anchors.map((a) => a.attrs.find((/** @type {{ name: string, value: string }} */ x) => x.name === 'href')?.value),
		['https://a.com/', "https://b.com/onmouseover=document.title='PWNED'//"],
	);
});

test('TSU-360 reproduction never builds a link around the fence; fence source stays as text', () => {
	for (const autolink of [true, false]) {
		const html = renderMarkdown(CASES['link + fence (TSU-360)'], { autolink });
		const elements = audit(html);
		assert.ok(!elements.some((el) => el.tagName === 'pre'), html);
		assert.match(html, /```onmouseover=alert\(document\.domain\)\/\/\ny```/);
		const hrefs = elements.filter((el) => el.tagName === 'a').map((a) => a.attrs[0].value);
		assert.deepEqual(hrefs, autolink ? ['https://a.com/'] : []);
	}
});

test('whole-line fences still render as blocks, including inside quotes and next to tables', () => {
	assert.equal(renderMarkdown('a\n```js\nx\n```\nb'), '<p>a</p><pre data-lang="js"><code>x</code></pre><p>b</p>');
	assert.equal(renderMarkdown('> ```\n> q\n> ```'), '<blockquote><pre><code>&gt; q\n&gt; </code></pre></blockquote>');
});

test('escapeHtml escapes single quotes; data-lang cannot break out', () => {
	assert.equal(escapeHtml(`a'b"c`), 'a&#39;b&quot;c');
	const html = renderMarkdown("```x'onmouseover='1\ny\n```");
	audit(html);
	assert.match(html, /data-lang="x&#39;onmouseover=&#39;1"/);
});
