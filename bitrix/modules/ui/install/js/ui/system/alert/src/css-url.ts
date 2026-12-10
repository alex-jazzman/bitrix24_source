// A quoted CSS string accepts any address once its backslashes, double quotes and line breaks are escaped.
export function toCssUrl(url: string): string
{
	const escaped = url
		.replaceAll('\\', '\\\\')
		.replaceAll('"', '\\"')
		.replaceAll(/\r\n|\r|\n/g, '\\a ');

	return `url("${escaped}")`;
}
