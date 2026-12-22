import { hasAttribute, staticAttribute, walkMarkup } from '../context.mjs';

/** @type {Partial<Record<string, string>>} */
const CONTROLS = {
	button: 'Button',
	input: 'Input',
	select: 'Select',
	textarea: 'Textarea'
};

/** @type {Partial<Record<string, string>>} */
const INPUTS = {
	checkbox: 'Checkbox or Switch',
	radio: 'RadioGroup',
	range: 'Slider',
	file: 'FileButton or Dropzone',
	button: 'Button',
	submit: 'Button',
	reset: 'Button'
};

/** @param {import('../context.mjs').ElementLike} node */
function inputComponent(node) {
	const type = staticAttribute(node, 'type')?.toLowerCase();
	const component = type != null ? (INPUTS[type] ?? 'Input') : hasAttribute(node, 'type') ? 'Input, Checkbox, Switch, RadioGroup, Slider or FileButton' : 'Input';
	return `${component} component`;
}

export default /** @type {import('../context.mjs').LintRule} */ ({
	id: 'no-raw-control',
	description: 'raw <button>/<input>/<select>/<textarea> instead of the atoms',
	check(ctx) {
		walkMarkup(ctx, (node) => {
			if (node.type !== 'RegularElement') return;
			const atom = CONTROLS[node.name];
			if (!atom) return;
			if (node.name === 'input' && staticAttribute(node, 'type') === 'hidden') return;
			const use = node.name === 'input' ? inputComponent(node) : `${atom} atom`;
			ctx.report('no-raw-control', node.start, `raw <${node.name}>; use the ${use}`);
		});
	}
});
