// Diagnostic codes shared by text format converters: a code names the event, the node name tells what was lost.

/**
 * The conversion produced a result, and something of the source did not reach it.
 */
export type ConversionLossCode =
	| 'formatting-dropped'
	| 'metadata-dropped'
	| 'structure-simplified'
	| 'literal-fallback'
	| 'unsafe-url';

/**
 * A budget was exceeded, and the conversion produced nothing. Both ends of a conversion are bounded:
 * what it reads (`source-length`, `node-count`, `depth`) and what it writes (`output-nodes`,
 * `output-length`), so a caller tells "too much came in" from "too much came out".
 */
export type ConversionLimitCode =
	| 'source-length'
	| 'node-count'
	| 'depth'
	| 'output-nodes'
	| 'output-length';

export type ConversionDiagnosticCode = ConversionLossCode | ConversionLimitCode | 'invalid-source';

const lossCodes: Set<string> = new Set([
	'formatting-dropped',
	'metadata-dropped',
	'structure-simplified',
	'literal-fallback',
	'unsafe-url',
]);

/**
 * The code stands for a loss inside a result rather than for a refusal to produce one.
 */
export function isConversionLossCode(code: string): boolean
{
	return lossCodes.has(code);
}
