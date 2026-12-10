// Every html-formatter tag to-bbcode can plan, so no node falls back for want of a tag.
export const renderTags: readonly string[] = [
	'p', 'b', 'i', 's', 'u', 'url', 'img', 'quote', 'code', 'icode', 'spoiler', 'list', '*',
	'table', 'tr', 'th', 'td', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr',
];
