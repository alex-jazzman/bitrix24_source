const CLOSING_TO_OPENING: Map<number, number> = new Map([
	[0x29, 0x28], // ) → (
	[0x5D, 0x5B], // ] → [
	[0x7D, 0x7B], // } → {
	[0xFF09, 0xFF08], // ） → （
	[0xFF3D, 0xFF3B], // ］ → ［
	[0xFF5D, 0xFF5B], // ｝ → ｛
	[0x3009, 0x3008], // 〉 → 〈
	[0x300B, 0x300A], // 》 → 《
	[0x300D, 0x300C], // 」 → 「
	[0x300F, 0x300E], // 』 → 『
	[0x3011, 0x3010], // 】 → 【
	[0x3015, 0x3014], // 〕 → 〔
	[0x3017, 0x3016], // 〗 → 〖
	[0x3019, 0x3018], // 〙 → 〘
	[0x301B, 0x301A], // 〛 → 〚
]);
const OPENING: Set<number> = new Set(CLOSING_TO_OPENING.values());

export class BracketBalance
{
	#opened: Map<number, number> = new Map();

	static isOpening(ch?: number): boolean
	{
		return OPENING.has(ch as number);
	}

	static isClosing(ch?: number): boolean
	{
		return CLOSING_TO_OPENING.has(ch as number);
	}

	reset(): void
	{
		this.#opened.clear();
	}

	open(ch: number): void
	{
		if (OPENING.has(ch))
		{
			this.#opened.set(ch, (this.#opened.get(ch) ?? 0) + 1);
		}
	}

	/**
	 * Whether a bracket of the same kind was opened earlier and is not closed yet.
	 */
	canClose(ch: number): boolean
	{
		const opening = CLOSING_TO_OPENING.get(ch);

		return opening !== undefined && (this.#opened.get(opening) ?? 0) > 0;
	}

	/**
	 * Closes a bracket of the same kind opened earlier; false when there is none.
	 */
	tryClose(ch: number): boolean
	{
		const opening = CLOSING_TO_OPENING.get(ch);
		const count = opening === undefined ? 0 : (this.#opened.get(opening) ?? 0);
		if (count === 0)
		{
			return false;
		}

		this.#opened.set(opening as number, count - 1);

		return true;
	}
}
