import http, { type IncomingHttpHeaders, type RequestOptions } from 'node:http';
import https from 'node:https';
import { readFileSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import process from 'node:process';

import { config as loadEnv } from 'dotenv';

import rootConfig from '../../../../../../../playwright.config';

loadEnv({ path: `${process.cwd()}/.env.test`, quiet: true });

const baseUrl = process.env.BASE_URL;
if (!baseUrl)
{
	throw new TypeError('BASE_URL is required to start the Scrum unit-test proxy.');
}

const upstream = new URL(baseUrl);
const langRoot = resolve(import.meta.dirname, 'lang');
const wrapperExtensions = [
	'ui.a11y',
	'ui.dialogs.messagebox',
	'ui.entity-selector',
	'ui.hint',
	'ui.navigationpanel',
];

function createHeaders(headers: IncomingHttpHeaders, target: URL): IncomingHttpHeaders
{
	return {
		...headers,
		host: target.host,
	};
}

function resolveProxyTarget(requestUrl: string): URL | null
{
	let target: URL;
	try
	{
		target = new URL(requestUrl, upstream);
	}
	catch
	{
		return null;
	}

	if (requestUrl.startsWith('//') || target.origin !== upstream.origin)
	{
		return null;
	}

	return target;
}

const server = http.createServer((request, response) => {
	const target = resolveProxyTarget(request.url ?? '/');
	if (target === null)
	{
		response.writeHead(403);
		response.end();

		return;
	}

	if (target.pathname === '/__tasks-scrum-test-lang')
	{
		const lang = target.searchParams.get('lang') ?? '';
		const file = target.searchParams.get('file') ?? '';
		const filePath = resolve(langRoot, lang, file);
		const relativePath = relative(langRoot, filePath);
		if (
			relativePath.startsWith('..')
			|| isAbsolute(relativePath)
			|| !/^[a-z]{2}$/.test(lang)
			|| !/^[a-z0-9_.-]+$/i.test(file)
		)
		{
			response.writeHead(403);
			response.end();

			return;
		}

		try
		{
			response.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
			response.end(readFileSync(filePath));
		}
		catch
		{
			response.writeHead(404);
			response.end();
		}

		return;
	}

	if (target.pathname === '/dev/ui/cli/mocha-wrapper.php')
	{
		target.searchParams.set('extension', wrapperExtensions.join(','));
	}

	const options: RequestOptions = {
		headers: createHeaders(request.headers, target),
		method: request.method,
	};
	const proxyRequest = target.protocol === 'https:'
		? https.request(target, options)
		: http.request(target, options)
	;

	proxyRequest.on('response', (proxyResponse) => {
		response.writeHead(proxyResponse.statusCode ?? 502, proxyResponse.headers);
		proxyResponse.pipe(response);
	});
	proxyRequest.on('error', (error) => {
		response.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' });
		response.end(error.message);
	});
	request.pipe(proxyRequest);
});

await new Promise<void>((resolve, reject) => {
	server.once('error', reject);
	server.listen(0, '127.0.0.1', () => {
		server.off('error', reject);
		resolve();
	});
});
server.unref();

const address = server.address();
if (address === null || typeof address === 'string')
{
	throw new TypeError('Unable to resolve the local unit-test proxy address.');
}

// Read only by the chef unit strategy: it takes use.baseURL to reach mocha-wrapper.php through this proxy.
export default {
	...rootConfig,
	use: {
		...rootConfig.use,
		baseURL: `http://127.0.0.1:${address.port}`,
	},
};
