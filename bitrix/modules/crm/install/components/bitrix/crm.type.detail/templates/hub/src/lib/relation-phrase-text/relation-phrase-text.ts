import { type RelationPhrase } from '../relation-sentence/relation-sentence';

export type RelationPhraseLoc = (code: string) => string | null | undefined;

// Кусок предложения для показа.
export type RelationPhraseChunk = {
	text: string;
	// true — половина, которую меняет сценарий; её и подсвечивают.
	slot: boolean;
};

// Подстановка данных одним проходом: имя процесса, в котором случайно окажется «#TITLE#», второй раз
// не разворачивается, а «$&» и прочие спецпоследовательности replace остаются буквальными.
function fillValues(text: string, values: Record<string, string>): string
{
	return text.replace(/#([A-Z_]+)#/g, (match: string, key: string) => (
		Object.prototype.hasOwnProperty.call(values, key) ? values[key] : match
	));
}

export function resolveRelationPhrase(phrase: RelationPhrase, loc: RelationPhraseLoc): string
{
	return fillValues(loc(phrase.code) ?? '', phrase.values);
}

// Предложение по кускам: подсвечено то, что фраза отметила [b]…[/b], — ровно те половины, которые
// меняет сценарий. Разметка — BB-тег, как велит правило локализации вместо HTML; регистр любой,
// переводчик мог перенести его как [B]. Теги разбирают ДО подстановки данных: имя процесса со
// скобками внутри не должно стать подсветкой. Незакрытый тег остаётся в тексте как есть — это видно
// глазом, вместо того чтобы молча пропасть.
export function splitRelationPhrase(phrase: RelationPhrase, loc: RelationPhraseLoc): RelationPhraseChunk[]
{
	const text = loc(phrase.code) ?? '';
	const chunks: RelationPhraseChunk[] = [];
	const push = (raw: string, slot: boolean): void => {
		if (raw !== '')
		{
			chunks.push({ text: fillValues(raw, phrase.values), slot });
		}
	};

	const markup = /\[b]([\S\s]*?)\[\/b]/gi;
	let from = 0;
	let match = markup.exec(text);
	while (match !== null)
	{
		push(text.slice(from, match.index), false);
		push(match[1], true);
		from = match.index + match[0].length;
		match = markup.exec(text);
	}
	push(text.slice(from), false);

	return chunks;
}
