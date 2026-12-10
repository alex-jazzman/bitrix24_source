import { readAutomationSegment } from './expression-parser';

export const MAX_FORMULA_PRESENTATION_LENGTH = 2000;

const OPERATORS = new Map([
	['*', '×'],
	['/', '÷'],
	['+', '+'],
	['-', '-'],
	['^', '^'],
	['%', '%'],
	['&', '&'],
	['=', '='],
	['<', '<'],
	['>', '>'],
	['<=', '<='],
	['>=', '>='],
	['<>', '<>'],
]);

const WHITESPACE = /\s/u;

function isWhitespace(char)
{
	return WHITESPACE.test(char);
}

function isDigit(char)
{
	const code = char.codePointAt(0);

	return code >= 48 && code <= 57;
}

function isAsciiLetter(char)
{
	const code = char.codePointAt(0);

	return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function isIdentifierStart(char)
{
	return char === '_' || isAsciiLetter(char);
}

function isIdentifierPart(char)
{
	return char === '_' || isAsciiLetter(char) || isDigit(char);
}

function isReferenceFieldPart(char)
{
	return char === '.' || isIdentifierPart(char);
}

function isFirstModifierPart(char)
{
	return char === ':' || isIdentifierPart(char);
}

function skipWhitespace(source, start)
{
	let at = start;
	while (at < source.length && isWhitespace(source.charAt(at)))
	{
		at++;
	}

	return at;
}

function readWhile(source, start, predicate)
{
	let at = start;
	while (at < source.length && predicate(source.charAt(at)))
	{
		at++;
	}

	return at;
}

function readReference(source, start)
{
	let at = start + 2;
	at = skipWhitespace(source, at);

	const objectStart = at;
	at = readWhile(source, at, isIdentifierPart);
	if (at === objectStart)
	{
		return null;
	}
	const object = source.slice(objectStart, at);

	at = skipWhitespace(source, at);
	if (source.charAt(at) !== ':')
	{
		return null;
	}

	at = skipWhitespace(source, at + 1);
	const fieldStart = at;
	at = readWhile(source, at, isReferenceFieldPart);
	if (at === fieldStart)
	{
		return null;
	}
	const field = source.slice(fieldStart, at);

	at = skipWhitespace(source, at);
	if (source.charAt(at) === '>')
	{
		at = skipWhitespace(source, at + 1);
		const modifierStart = at;
		at = readWhile(source, at, isFirstModifierPart);
		if (at === modifierStart)
		{
			return null;
		}

		at = skipWhitespace(source, at);
		if (source.charAt(at) === ',')
		{
			at = skipWhitespace(source, at + 1);
			const secondModifierStart = at;
			at = readWhile(source, at, isIdentifierPart);
			if (at === secondModifierStart)
			{
				return null;
			}
			at = skipWhitespace(source, at);
		}
	}

	if (source.charAt(at) !== '}')
	{
		return null;
	}

	const end = at + 1;

	return {
		reference: {
			raw: source.slice(start, end),
			object,
			field,
		},
		end,
	};
}

function readString(source, start)
{
	const quote = source.charAt(start);
	let at = start + 1;

	while (at < source.length)
	{
		const char = source.charAt(at);
		if (char === '\\')
		{
			if (at + 1 >= source.length)
			{
				return null;
			}
			at += 2;
			continue;
		}

		if (char === quote)
		{
			if (source.charAt(at + 1) === quote)
			{
				at += 2;
				continue;
			}

			return at + 1;
		}

		at++;
	}

	return null;
}

function readNumber(source, start)
{
	let at = readWhile(source, start, isDigit);
	if (source.charAt(at) === '.' && isDigit(source.charAt(at + 1)))
	{
		at = readWhile(source, at + 1, isDigit);
	}

	return at;
}

function readOperator(source, start)
{
	const pair = source.slice(start, start + 2);
	if (OPERATORS.has(pair))
	{
		return { raw: pair, label: OPERATORS.get(pair) ?? pair };
	}

	const single = source.charAt(start);
	if (OPERATORS.has(single))
	{
		return { raw: single, label: OPERATORS.get(single) ?? single };
	}

	return null;
}

function unwrapFormula(value)
{
	const trimmed = value.trim();
	if (trimmed.startsWith('{{=') && trimmed.endsWith('}}'))
	{
		return trimmed.slice(3, -2);
	}

	return trimmed.startsWith('=') ? trimmed.slice(1) : null;
}

function readReferenceOperand(source, at, options)
{
	const parsed = readReference(source, at);

	return parsed === null ? null : { presentation: options.resolveReference(parsed.reference), end: parsed.end };
}

// A caption naming no known value keeps the notation it is written in, exactly as it does outside a
// formula: the catalogs it is looked up in are incomplete, and an unknown caption is not a broken
// reference.
function readNamedOperand(source, at, options)
{
	const parsed = options.resolveName ? readAutomationSegment(source, at) : null;
	if (parsed === null)
	{
		return null;
	}

	const presentation = options.resolveName(parsed.segment);

	return { presentation, end: parsed.end };
}

function pushPart(scan, text)
{
	const state = scan;
	if (text !== '')
	{
		state.labelParts.push(text);
		state.lastOutputCharacter = text.charAt(text.length - 1);
	}
}

function appendToken(scan, text)
{
	const state = scan;
	if (state.spacePending && state.labelParts.length > 0 && state.lastOutputCharacter !== '(')
	{
		pushPart(scan, ' ');
	}
	pushPart(scan, text);
	state.spacePending = false;
}

function markFrame(scan)
{
	const state = scan;
	const frame = state.frames[state.frames.length - 1];
	if (frame)
	{
		frame.hasToken = true;
	}
}

function consumeReference(scan, options)
{
	const state = scan;
	if (!state.expectOperand)
	{
		return false;
	}

	// Saved references may use either the workflow notation or the automation designer notation.
	const operand = state.source.charAt(state.at + 1) === '='
		? readReferenceOperand(state.source, state.at, options)
		: readNamedOperand(state.source, state.at, options)
	;
	if (operand === null)
	{
		return false;
	}

	appendToken(scan, operand.presentation.label);
	if (state.unresolved === null && operand.presentation.unresolved)
	{
		state.unresolved = operand.presentation.unresolved;
	}

	if (operand.presentation.pending)
	{
		state.pendings.push(operand.presentation.pending);
	}
	markFrame(scan);
	state.expectOperand = false;
	state.at = operand.end;

	return true;
}

function consumeFunction(scan, options)
{
	const state = scan;
	if (!state.expectOperand)
	{
		return false;
	}

	const end = readWhile(state.source, state.at, isIdentifierPart);
	const argumentsAt = skipWhitespace(state.source, end);
	if (state.source.charAt(argumentsAt) !== '(')
	{
		return false;
	}
	const functionLabel = options.resolveFunctionLabel(state.source.slice(state.at, end).toLowerCase());
	if (functionLabel === null || functionLabel === '')
	{
		return false;
	}

	markFrame(scan);
	appendToken(scan, functionLabel);
	state.spacePending = false;
	pushPart(scan, '(');
	state.frames.push({ kind: 'function', hasToken: false });
	state.expectOperand = true;
	state.at = argumentsAt + 1;

	return true;
}

function consumeOperand(scan, options)
{
	const state = scan;
	const char = state.source.charAt(state.at);
	if (char === '\'' || char === '"')
	{
		if (!state.expectOperand)
		{
			return false;
		}
		const end = readString(state.source, state.at);
		if (end === null)
		{
			return false;
		}
		appendToken(scan, state.source.slice(state.at, end));
		markFrame(scan);
		state.expectOperand = false;
		state.at = end;

		return true;
	}

	if (char === '{')
	{
		return consumeReference(scan, options);
	}

	if (isDigit(char))
	{
		if (!state.expectOperand)
		{
			return false;
		}
		const end = readNumber(state.source, state.at);
		appendToken(scan, state.source.slice(state.at, end).replace('.', options.decimalSeparator));
		markFrame(scan);
		state.expectOperand = false;
		state.at = end;

		return true;
	}

	return isIdentifierStart(char) ? consumeFunction(scan, options) : null;
}

function consumeDelimiter(scan)
{
	const state = scan;
	const char = state.source.charAt(state.at);
	if (char === '(')
	{
		if (!state.expectOperand)
		{
			return false;
		}
		markFrame(scan);
		appendToken(scan, char);
		state.frames.push({ kind: 'group', hasToken: false });
		state.expectOperand = true;
		state.at++;

		return true;
	}

	if (char === ')')
	{
		const frame = state.frames.pop();
		if (!frame || (state.expectOperand && (frame.kind === 'group' || frame.hasToken)))
		{
			return false;
		}
		state.spacePending = false;
		pushPart(scan, char);
		state.expectOperand = false;
		state.at++;

		return true;
	}

	if (char === ',' || char === ';')
	{
		const frame = state.frames[state.frames.length - 1];
		if (state.expectOperand || frame?.kind !== 'function')
		{
			return false;
		}
		markFrame(scan);
		state.spacePending = false;
		pushPart(scan, char);
		state.spacePending = true;
		state.expectOperand = true;
		state.at++;

		return true;
	}

	const operator = readOperator(state.source, state.at);
	if (operator === null || (state.expectOperand && operator.raw !== '+' && operator.raw !== '-'))
	{
		return false;
	}
	appendToken(scan, operator.label);
	markFrame(scan);
	state.expectOperand = true;
	state.at += operator.raw.length;

	return true;
}

function scanFormula(source, options, fallback, pendings)
{
	const scan = {
		source,
		at: 0,
		expectOperand: true,
		spacePending: false,
		lastOutputCharacter: '',
		labelParts: [],
		frames: [],
		unresolved: null,
		pendings,
	};
	while (scan.at < source.length)
	{
		if (isWhitespace(source.charAt(scan.at)))
		{
			scan.spacePending = true;
			scan.at++;
			continue;
		}
		const operand = consumeOperand(scan, options);
		if (operand === false)
		{
			return fallback;
		}

		if (operand === true)
		{
			continue;
		}

		if (!consumeDelimiter(scan))
		{
			return fallback;
		}
	}

	if (scan.expectOperand || scan.frames.length > 0)
	{
		return fallback;
	}

	return { label: scan.labelParts.join(''), unresolved: scan.unresolved, pendings };
}

export function presentFormula(value, options)
{
	const pendings = [];
	const fallback = { label: options.fallbackLabel, unresolved: null, pendings };
	if (value.length > MAX_FORMULA_PRESENTATION_LENGTH)
	{
		return fallback;
	}

	const source = unwrapFormula(value);
	if (source === null)
	{
		return fallback;
	}

	return scanFormula(source, options, fallback, pendings);
}
