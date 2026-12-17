import { type ParseContext } from '../parse/context';
import { type SourceText } from '../../lib/source/source';
import { normalizeReference, scanDestination, scanTitle } from '../inline/reference';

type DefinitionLabel = { label: string, identifier: string, end: number };
type DefinitionTitle = { value: string | null, end: number };

export function readDefinitions(source: SourceText, context: ParseContext): number
{
	const text = source.text;
	let consumed = 0;
	while (consumed < text.length)
	{
		const label = readLabel(text, consumed);
		if (!label)
		{
			break;
		}
		let position = label.end;
		while (position < text.length && /[\t\n ]/.test(text[position]))
		{
			position++;
		}
		const destination = scanDestination(text, position);
		if (!destination)
		{
			break;
		}
		const title = readTitle(text, destination.end);
		if (!title)
		{
			break;
		}
		const definitionStart = consumed;
		const definition = context.factory.definition({
			label: label.label,
			identifier: label.identifier,
			destination: destination.value,
			title: title.value,
			range: source.range(definitionStart, title.end),
		});
		context.definitions.push(definition);
		if (!context.references.has(label.identifier))
		{
			context.references.set(label.identifier, definition);
		}
		consumed = title.end + Number(text[title.end] === '\n');
	}

	return consumed;
}

function readLabel(text: string, start: number): DefinitionLabel | null
{
	let position = skipHorizontalSpace(text, start);
	if (text[position] !== '[')
	{
		return null;
	}
	const labelStart = ++position;
	// the specification counts a link label in characters, and a surrogate pair is one of them
	let length = 0;
	while (position < text.length && length <= 999)
	{
		if (text[position] === '\\' && position + 1 < text.length)
		{
			position += 2;
			length += 2;
			continue;
		}

		if (text[position] === '[' || text[position] === ']')
		{
			break;
		}
		position += (text.codePointAt(position) ?? 0) > 0xFFFF ? 2 : 1;
		length++;
	}

	if (length > 999 || text[position] !== ']' || text[position + 1] !== ':')
	{
		return null;
	}
	const label = text.slice(labelStart, position);
	const identifier = normalizeReference(label);

	return identifier ? { label, identifier, end: position + 2 } : null;
}

function readTitle(text: string, destinationEnd: number): DefinitionTitle | null
{
	let position = skipHorizontalSpace(text, destinationEnd);
	const lineEnd = position === text.length || text[position] === '\n';
	const fallback = lineEnd ? { value: null, end: position } : null;
	if (position === destinationEnd && text[position] !== '\n')
	{
		return fallback;
	}

	if (text[position] === '\n')
	{
		position = skipHorizontalSpace(text, position + 1);
	}
	const candidate = scanTitle(text, position);
	if (!candidate)
	{
		return fallback;
	}
	position = skipHorizontalSpace(text, candidate.end);

	return position === text.length || text[position] === '\n'
		? { value: candidate.value, end: position }
		: fallback;
}

function skipHorizontalSpace(text: string, start: number): number
{
	let position = start;
	while (text[position] === ' ' || text[position] === '\t')
	{
		position++;
	}

	return position;
}
