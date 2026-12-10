const VARIATION_SELECTORS = /[\uFE0E\uFE0F]/gu;

export const normalizeEmojiKey = (symbol: string): string => {
	return symbol.normalize('NFC').replaceAll(VARIATION_SELECTORS, '');
};
