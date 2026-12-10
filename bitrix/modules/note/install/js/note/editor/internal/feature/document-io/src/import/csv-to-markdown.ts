import { ImportMdError, ImportMdErrorCode } from './import-md-error.ts';
import { escapeMarkdownText } from './text-to-markdown.ts';

// Counts the header: a longer table makes the editor sluggish.
export const CSV_MAX_ROWS = 500;
// Short rows are padded to the widest one: a wide header over many rows makes a table of that many cells.
export const CSV_MAX_CELLS = 25000;

const DELIMITERS = [',', ';', '\t'];
const SAMPLE_RECORDS = 10;

// RFC 4180.
class CsvParser
{
	#text: string;
	#delimiter: string;
	#records: string[][] = [];
	#record: string[] = [];
	#field = '';
	#quoted = false;
	strayQuotes = 0;

	constructor(text: string, delimiter: string)
	{
		this.#text = text;
		this.#delimiter = delimiter;
	}

	parse(limit: number): string[][]
	{
		let index = 0;
		while (index < this.#text.length && this.#records.length < limit)
		{
			index = this.#quoted ? this.#readQuoted(index) : this.#readPlain(index);
		}

		if (this.#records.length < limit && (this.#field !== '' || this.#record.length > 0))
		{
			this.#endRecord();
		}

		return this.#records;
	}

	// A record of one empty field is a blank line and is skipped.
	#endRecord(): void
	{
		this.#record.push(this.#field);
		if (this.#record.length > 1 || this.#record[0] !== '')
		{
			this.#records.push(this.#record);
		}

		this.#record = [];
		this.#field = '';
	}

	#readQuoted(index: number): number
	{
		const char = this.#text[index];
		if (char !== '"')
		{
			this.#field += char;

			return index + 1;
		}

		if (this.#text[index + 1] === '"')
		{
			this.#field += '"';

			return index + 2;
		}

		this.#quoted = false;

		return index + 1;
	}

	#readQuote(): void
	{
		if (this.#field === '')
		{
			this.#quoted = true;

			return;
		}

		// A quote inside a field: with this delimiter a quoted field did not open where it should.
		this.strayQuotes++;
		this.#field += '"';
	}

	#readPlain(index: number): number
	{
		const char = this.#text[index];
		switch (char)
		{
			case '"':
				this.#readQuote();
				break;
			case this.#delimiter:
				this.#record.push(this.#field);
				this.#field = '';
				break;
			case '\n':
				this.#endRecord();
				break;
			default:
				this.#field += char;
		}

		return index + 1;
	}
}

function parseCsv(text: string, delimiter: string, limit: number = Infinity): string[][]
{
	return new CsvParser(text, delimiter).parse(limit);
}

type Sample = { delimiter: string, counts: number[], strayQuotes: number };

function sample(text: string, delimiter: string): Sample
{
	const parser = new CsvParser(text, delimiter);
	const counts = parser.parse(SAMPLE_RECORDS).map((record: string[]) => record.length - 1);

	return { delimiter, counts, strayQuotes: parser.strayQuotes };
}

function sum(values: number[]): number
{
	return values.reduce((total: number, value: number) => total + value, 0);
}

// A delimiter that breaks quoted fields apart leaves quotes inside fields and loses to one that does not.
// Then the delimiter splits each of the first records into the same number of fields; the most fields win, then
// the order. When none does, as with short rows, the delimiter met most often in those records is taken.
function guessDelimiter(text: string): string
{
	const samples = DELIMITERS.map((delimiter: string) => sample(text, delimiter));
	const clean = samples.filter((item: Sample) => item.strayQuotes === 0);
	let consistent = { delimiter: '', count: 0 };
	let frequent = { delimiter: DELIMITERS[0], count: 0 };
	for (const { delimiter, counts } of (clean.length > 0 ? clean : samples))
	{
		const isConsistent = counts.every((count: number) => count === counts[0]);
		if (isConsistent && counts[0] > consistent.count)
		{
			consistent = { delimiter, count: counts[0] };
		}

		if (sum(counts) > frequent.count)
		{
			frequent = { delimiter, count: sum(counts) };
		}
	}

	return consistent.delimiter || frequent.delimiter;
}

// The editor reads `<br>` in a cell as the boundary of two blocks and skips a tag behind a backslash.
const BREAK_TAG_START = /<(?=br\s*\/?>)/gi;

// A newline of a cell becomes the editor's `<br>`; a `<br>` written in the cell stays text.
function cellToMarkdown(cell: string): string
{
	return cell
		.split('\n')
		.map((line: string): string => escapeMarkdownText(line.trim()).replaceAll(BREAK_TAG_START, '\\<'))
		.join('<br>')
	;
}

function rowToMarkdown(cells: string[]): string
{
	return `| ${cells.join(' | ')} |`;
}

function resultTooLarge(maxBytes: number): ImportMdError
{
	return new ImportMdError(ImportMdErrorCode.RESULT_TOO_LARGE, { limitBytes: maxBytes });
}

// The result is checked while it is built: padding a wide header row over every row multiplies the cells.
export function csvToMarkdown(text: string, { maxBytes = Infinity }: { maxBytes?: number } = {}): string
{
	const normalized = text.replaceAll(/\r\n?/g, '\n');
	const records = parseCsv(normalized, guessDelimiter(normalized));
	if (records.length > CSV_MAX_ROWS)
	{
		throw new ImportMdError(ImportMdErrorCode.TOO_MANY_ROWS, { limitRows: CSV_MAX_ROWS });
	}

	if (records.length === 0)
	{
		return '';
	}

	const width = records.reduce((widest: number, record: string[]) => Math.max(widest, record.length), 0);
	if (records.length * width > CSV_MAX_CELLS)
	{
		throw new ImportMdError(ImportMdErrorCode.TOO_MANY_CELLS, { limitCells: CSV_MAX_CELLS });
	}

	// An empty row of `width` cells is `| ` + `width - 1` times ` | ` + ` |`, and each row ends with a newline.
	if ((records.length + 1) * (3 * width + 2) - 1 > maxBytes)
	{
		throw resultTooLarge(maxBytes);
	}

	// A string is never longer than its UTF-8 bytes, so the length is enough to stop early.
	let length = 0;
	const lines = records.map((record: string[]): string => {
		const cells = Array.from({ length: width }, (item: undefined, column: number) => cellToMarkdown(record[column] ?? ''));
		const line = rowToMarkdown(cells);
		length += line.length + 1;
		if (length > maxBytes)
		{
			throw resultTooLarge(maxBytes);
		}

		return line;
	});
	lines.splice(1, 0, rowToMarkdown(Array.from({ length: width }, () => '---')));

	return lines.join('\n');
}
