// The text of a diagram as mermaid reads it. Before mermaid tells the type and parses, its preprocessDiagram()
// makes every line end \n, takes the front matter off the start, then drops the directives and the comment lines.
// What is checked on any other text (the source as written, or with the directives dropped first) can be hidden
// from the check and still reach the parser. mermaid does not export the function, so its steps and patterns
// are repeated here, and the tests compare the result with the text the engine's parser gets.

const LINE_END = /\r\n?/g;
const TAG = /<(\w+)([^>]*)>/g;
const QUOTED_ATTRIBUTE = /="([^"]*)"/g;
const FRONT_MATTER = /^-{3}\s*[\n\r](.*?)[\n\r]-{3}\s*[\n\r]+/s;
const DIRECTIVE = /%{2}{\s*(?:(\w+)\s*:|(\w+))\s*(?:(\w+)|((?:(?!}%{2}).|\r?\n)*))?\s*(?:}%{2})?/gi;
const COMMENT_LINE = /^\s*%%(?!{)[^\n]+\n?/gm;

export type DiagramText = {
	// What the detectors and the parser get.
	code: string,
	// The YAML mermaid reads the title and the config from, null without a front matter.
	frontMatter: ?string,
};

export function preprocessDiagram(text: string): DiagramText
{
	const cleaned = text
		.replace(LINE_END, '\n')
		.replace(TAG, (tag, name, attributes) => `<${name}${attributes.replace(QUOTED_ATTRIBUTE, "='$1'")}>`);
	const frontMatter = FRONT_MATTER.exec(cleaned);
	const body = frontMatter === null ? cleaned : cleaned.slice(frontMatter[0].length);

	return {
		code: body.replace(DIRECTIVE, '').replace(COMMENT_LINE, '').trimStart(),
		frontMatter: frontMatter === null ? null : frontMatter[1],
	};
}
