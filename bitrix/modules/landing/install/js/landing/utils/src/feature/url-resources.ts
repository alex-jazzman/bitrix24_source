type LegacyBX = {
	Landing: { Backend: { getInstance(): { action(name: string, data: { url: unknown }): unknown } } };
	type: { isString(value: unknown): boolean };
	util: { getExtension(path: string): string };
	ajax: { xhr(): XMLHttpRequest };
};

function currentBX(): LegacyBX
{
	return (window as unknown as { BX: LegacyBX }).BX;
}

export function getURLPreview(url: unknown): unknown
{
	return currentBX().Landing.Backend.getInstance().action('Utils::getUrlPreview', { url });
}

// Preserve primitive-only string checks and the original parsing loop.
/* eslint-disable @bitrix24/bitrix24-rules/no-typeof, unicorn/no-for-loop */
export function getQueryParams(url: unknown): Record<string, string | string[]>
{
	const result: Record<string, string | string[]> = {};
	if (typeof url === 'string')
	{
		const queryString = url.split('?')[1];
		if (queryString)
		{
			const vars = queryString.split('&');
			for (let i = 0; i < vars.length; i++)
			{
				const pair = vars[i].split('=');
				if (typeof result[pair[0]] === 'undefined')
				{
					result[pair[0]] = decodeURIComponent(pair[1]);
				}
				else if (typeof result[pair[0]] === 'string')
				{
					result[pair[0]] = [result[pair[0]] as string, decodeURIComponent(pair[1])];
				}
				else
				{
					(result[pair[0]] as string[]).push(decodeURIComponent(pair[1]));
				}
			}
		}
	}

	return result;
}
/* eslint-enable @bitrix24/bitrix24-rules/no-typeof, unicorn/no-for-loop */

export function getFileExtension(filename: unknown): string
{
	const name = 'fm';
	// Keep the legacy regular expression construction.
	// eslint-disable-next-line prefer-template
	const regex = new RegExp('[?&]' + name + '(=([^&#]*)|&|#|$)');
	const results = regex.exec(filename as string);
	if (!results || !results[2])
	{
		return '';
	}

	// Preserve replacement semantics for the legacy encoding contract.
	// eslint-disable-next-line unicorn/prefer-string-replace-all
	return decodeURIComponent(results[2].replace(/\+/g, ' '));
}

export function changeExtension(path: unknown, newExtension: unknown): unknown
{
	// Preserve legacy truthiness, string coercion and regular expression behavior.
	/* eslint-disable-next-line
		unicorn/no-negated-condition, no-implicit-coercion, no-extra-boolean-cast,
		unicorn/better-regex, no-useless-escape, prefer-template
	*/
	return !!path ? (path as string).replace(/\.[^\.]+$/, '.' + newExtension) : path;
}

export function rename2x(path: string): string
{
	// Preserve the original normalization sequence.
	// eslint-disable-next-line no-param-reassign
	path = path.replace(/@2x/, '');
	let extension = currentBX().util.getExtension(path);
	if (extension.length > 4)
	{
		extension = extension.split('_').pop()!;
	}

	// Preserve legacy truthiness, string coercion and regular expression behavior.
	/* eslint-disable-next-line
		unicorn/no-negated-condition, no-implicit-coercion, no-extra-boolean-cast,
		unicorn/better-regex, no-useless-escape, prefer-template
	*/
	return !!path ? path.replace(/\.[^\.]+$/, '@2x.' + extension) : path;
}

export function urlToBlob<T>(url: T): Promise<T | Blob>
{
	if (!currentBX().type.isString(url))
	{
		return Promise.resolve(url);
	}

	// Keep the legacy executor form while preserving rejection values.
	// eslint-disable-next-line prefer-arrow-callback
	return new Promise(function(resolve, reject) {
		try
		{
			const xhr = currentBX().ajax.xhr();
			xhr.open('GET', url as unknown as string);
			xhr.responseType = 'blob';
			xhr.onerror = function()
			{
				// Legacy callers receive a string rejection.
				// eslint-disable-next-line prefer-promise-reject-errors
				reject('Network error.');
			};

			xhr.onload = function()
			{
				if (xhr.status === 200)
				{
					resolve(xhr.response);
				}
				else
				{
					// Preserve the legacy rejection string and coercion.
					// eslint-disable-next-line prefer-promise-reject-errors, prefer-template
					reject('Loading error:' + xhr.statusText);
				}
			};
			xhr.send();
		}
		catch (error)
		{
			reject((error as Error).message);
		}
	});
}

export function getFileName(path: string): string
{
	return path.split('\\').pop()!.split('/').pop()!;
}
