import { type TypeTitles } from '../type-titles/type-titles';

export type TypeRow = {
	typeId: number,
	title: string,
	checked: boolean,
	// Set when the additional types are known: primary types carry the badge, additional ones do not.
	isPrimary?: boolean,
};

// Строки раздела: по одной на каждый показанный тип. `checked` — это и есть привязка
// (automatedSolution.typeIds или additionalTypeIds), поэтому выключенный тумблер и отсутствие типа в списке привязок —
// одно и то же состояние. Набор строк живёт отдельно, чтобы выключение оставляло строку на экране.
// Тип без названия в карте строку НЕ теряет — заголовок просто пуст: потерять строку хуже, чем
// показать её без имени (то же правило, что у эталона для иконки и описания).
export function buildTypeRows(
	revealedTypeIds: number[],
	boundTypeIds: Array<number | string>,
	titles: TypeTitles,
	additionalTypeIds?: Array<number | string>,
): TypeRow[]
{
	const primary = new Set<number>((boundTypeIds ?? []).map((id) => Number(id)));
	if (additionalTypeIds === undefined)
	{
		return revealedTypeIds.map((typeId) => ({
			typeId,
			title: titles[String(typeId)] ?? '',
			checked: primary.has(typeId),
		}));
	}

	const additional = new Set<number>((additionalTypeIds ?? []).map((id) => Number(id)));

	return revealedTypeIds.map((typeId) => ({
		typeId,
		title: titles[String(typeId)] ?? '',
		checked: primary.has(typeId) || additional.has(typeId),
		isPrimary: primary.has(typeId),
	}));
}
