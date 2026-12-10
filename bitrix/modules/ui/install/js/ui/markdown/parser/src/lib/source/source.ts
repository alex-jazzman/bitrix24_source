import { type MarkdownSourceRange, type SourceSegment } from '../../const/source-types';

type IndexedSegment = SourceSegment & { offset: number };

export class SourceText
{
	readonly text: string;
	#segments: readonly IndexedSegment[];
	#emptyOffset: number;
	#continuousWithinLines: boolean;

	constructor(segments: readonly SourceSegment[], emptyOffset: number = 0)
	{
		const indexed: IndexedSegment[] = [];
		const parts: string[] = [];
		let offset = 0;
		let continuous = true;
		for (const segment of segments)
		{
			if (segment.text.length === 0)
			{
				continue;
			}
			const previous = indexed[indexed.length - 1];
			if (continuous && previous !== undefined && !previous.text.endsWith('\n') && !segment.text.startsWith('\n'))
			{
				continuous = (previous.end ?? previous.start + previous.text.length) === segment.start;
			}
			indexed.push({ ...segment, offset });
			parts.push(segment.text);
			offset += segment.text.length;
		}
		this.#emptyOffset = segments[0]?.start ?? emptyOffset;
		this.#segments = indexed;
		this.text = parts.join('');
		this.#continuousWithinLines = continuous;
	}

	get segments(): readonly SourceSegment[]
	{
		return this.#segments;
	}

	// false when the source skips characters in the middle of a line, as an escaped pipe does in a table cell:
	// text around such a seam keeps its own ranges instead of reading as one continuous run
	get continuousWithinLines(): boolean
	{
		return this.#continuousWithinLines;
	}

	#find(offset: number, end: boolean): number
	{
		let left = 0;
		let right = this.#segments.length - 1;
		while (left < right)
		{
			const middle = Math.ceil((left + right) / 2);
			const before = this.#segments[middle].offset;
			if (before < offset || (!end && before === offset))
			{
				left = middle;
			}
			else
			{
				right = middle - 1;
			}
		}

		return left;
	}

	#position(offset: number, end: boolean): number
	{
		if (this.#segments.length === 0)
		{
			return this.#emptyOffset;
		}
		const segment = this.#segments[this.#find(offset, end)];
		const local = Math.min(Math.max(offset - segment.offset, 0), segment.text.length);
		if (local === segment.text.length)
		{
			return segment.end ?? segment.start + local;
		}
		const originalLength = (segment.end ?? segment.start + segment.text.length) - segment.start;

		return segment.start + Math.min(local, originalLength);
	}

	range(start: number, end: number): MarkdownSourceRange
	{
		const sourceStart = this.#position(start, false);

		return { start: sourceStart, end: start === end ? sourceStart : this.#position(end, true) };
	}

	rangeStart(start: number): number
	{
		return this.#position(start, false);
	}

	rangeEnd(start: number, end: number): number
	{
		return start === end ? this.#position(start, false) : this.#position(end, true);
	}

	slice(start: number, end: number = this.text.length): SourceText
	{
		if (start <= 0 && end >= this.text.length)
		{
			return this;
		}
		const result: SourceSegment[] = [];
		if (start < end && this.#segments.length > 0)
		{
			for (let i = this.#find(start, false); i < this.#segments.length; i++)
			{
				const segment = this.#segments[i];
				if (segment.offset >= end)
				{
					break;
				}
				const from = Math.max(start, segment.offset);
				const to = Math.min(end, segment.offset + segment.text.length);
				result.push({
					text: segment.text.slice(from - segment.offset, to - segment.offset),
					start: this.#position(from, false),
					end: this.#position(to, true),
				});
			}
		}

		return new SourceText(result, this.#position(start, false));
	}
}
