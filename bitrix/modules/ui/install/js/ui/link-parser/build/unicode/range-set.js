/**
 * A set of code points packed by `generate-char-class-tables.mjs`: comma separated base36 numbers, two per range,
 * the gap since the end of the previous range and the length of the range minus one.
 *
 * The mobile build of ui.link-parser inlines this text instead of Unicode property escapes, which J2V8 and old
 * JavaScriptCore cannot run. The table is unpacked on the first test.
 */
export function createRangeSet(packed)
{
	let firsts = null;
	let lasts = null;

	function unpack()
	{
		const numbers = packed === '' ? [] : packed.split(',');
		if (numbers.length % 2 !== 0)
		{
			throw new Error('createRangeSet: the packed table has an odd count of numbers');
		}

		const count = numbers.length / 2;
		const starts = new Array(count);
		const ends = new Array(count);
		let previousLast = -1;
		for (let index = 0; index < count; index++)
		{
			const gap = parseInt(numbers[index * 2], 36);
			const length = parseInt(numbers[index * 2 + 1], 36);
			if (Number.isNaN(gap) || Number.isNaN(length))
			{
				throw new Error('createRangeSet: the packed table has a number that is not base36');
			}

			starts[index] = previousLast + 1 + gap;
			ends[index] = starts[index] + length;
			previousLast = ends[index];
		}

		firsts = starts;
		lasts = ends;
	}

	return {
		/**
		 * Whether the first code point of `input` is in the set; a lone surrogate is a code point of its own.
		 */
		test(input)
		{
			if (firsts === null)
			{
				unpack();
			}

			const codePoint = String(input).codePointAt(0);
			if (codePoint === undefined)
			{
				return false;
			}

			let low = 0;
			let high = firsts.length - 1;
			while (low <= high)
			{
				const middle = (low + high) >> 1;
				if (codePoint < firsts[middle])
				{
					high = middle - 1;
				}
				else if (codePoint > lasts[middle])
				{
					low = middle + 1;
				}
				else
				{
					return true;
				}
			}

			return false;
		},
	};
}
