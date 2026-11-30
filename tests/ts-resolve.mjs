import { access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const RELATIVE = /^\.\.?\//;
const HAS_EXT = /\.[a-z]+$/i;

async function exists(url) {
	try {
		await access(fileURLToPath(url));
		return true;
	} catch {
		return false;
	}
}

export async function resolve(specifier, context, next) {
	if (RELATIVE.test(specifier) && !HAS_EXT.test(specifier) && context.parentURL) {
		const candidate = new URL(`${specifier}.ts`, context.parentURL);
		if (await exists(candidate)) return next(candidate.href, context);
	}
	try {
		return await next(specifier, context);
	} catch (error) {
		const missing = error?.code === 'ERR_MODULE_NOT_FOUND' && typeof error.url === 'string' && error.url;
		if (missing?.endsWith('.js')) {
			const candidate = new URL(missing.replace(/\.js$/, '.ts'));
			if (await exists(candidate)) return next(candidate.href, context);
		}
		throw error;
	}
}
