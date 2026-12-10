export const styleNames = new Set(['b', 'i', 's', 'u']);

export const styleFlags: Record<string, number> = { b: 1, i: 2, s: 4, u: 8 };

export const supportedNames = new Set([
	'#root', '#fragment', '#text', '#linebreak', '#tab', 'b', 'i', 's', 'u', 'url', 'img', 'video',
	'icode', 'user', 'project', 'department',
]);

export const mentionNames = new Set(['user', 'project', 'department']);

export const tableCellNames = new Set([
	'#text', '#tab', 'b', 'i', 's', 'u', 'url', 'img', 'icode', 'user', 'project', 'department',
]);
