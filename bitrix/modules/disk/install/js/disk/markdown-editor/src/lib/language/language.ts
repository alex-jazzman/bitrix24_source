import { markdown, markdownLanguage as commonMarkdownLanguage } from '@codemirror/lang-markdown';
import { htmlLanguage } from '@codemirror/lang-html';
import { javascriptLanguage, typescriptLanguage } from '@codemirror/lang-javascript';
import { php } from '@codemirror/lang-php';
import { jsonLanguage } from '@codemirror/lang-json';
import { StreamLanguage, type Language } from '@codemirror/language';
import { shell } from '@codemirror/legacy-modes/mode/shell';
import { type Extension } from '@codemirror/state';

let fenceLanguages: Map<string, Language> | null = null;

function getFenceLanguages(): Map<string, Language>
{
	if (fenceLanguages === null)
	{
		const shellLanguage = StreamLanguage.define(shell);
		// Fenced PHP snippets usually omit the opening tag.
		const phpLanguage = php({ plain: true }).language;

		fenceLanguages = new Map([
			['js', javascriptLanguage],
			['javascript', javascriptLanguage],
			['ts', typescriptLanguage],
			['php', phpLanguage],
			['json', jsonLanguage],
			['bash', shellLanguage],
			['sh', shellLanguage],
			['shell', shellLanguage],
			['html', htmlLanguage],
		]);
	}

	return fenceLanguages;
}

export function resolveFenceLanguage(info: string): Language | null
{
	const name = info.trim().split(/\s/)[0].toLowerCase();

	return getFenceLanguages().get(name) ?? null;
}

export function markdownLanguage(): Extension
{
	return markdown({
		base: commonMarkdownLanguage,
		codeLanguages: resolveFenceLanguage,
	});
}
