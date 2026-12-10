import { type RelationScenario } from '../relation-rows/relation-rows';
import {
	RELATION_CONSEQUENCE,
	RELATION_CONSEQUENCE_BOTH,
	RELATION_SCENARIO_LABEL,
	RELATION_SCENARIO_LABEL_BOTH,
	RELATION_SENTENCE,
	type RelationPhraseSet,
} from '../../const/relations-layout';

// Фразы, которыми связь объясняет себя в своей строке (D-61, спека 2026-09-17).
//
// Каждая — целое предложение под пару «сценарий × тип сущности» (D-82): из кусков их больше не
// собирают, потому что фраза внутри фразы не переводится. Подставляются только данные — имена
// процессов, которые ввёл человек. Фразу здесь никто не резолвит: библиотека остаётся чистой и
// отдаёт коды — loc() зовёт компонент.

export type RelationPhrase = {
	code: string;
	// Подстановки по имени без решёток: { PROCESS: …, TITLE: … }. Только данные, не фразы.
	values: Record<string, string>;
};

// Фраза своего типа; тип, которого в наборе нет, — другой смарт-процесс, и он получает фразу через
// «элемент „#TITLE#“» со своим именем.
function pickPhrase(
	set: RelationPhraseSet,
	entityTypeId: number,
	rowTitle: string,
	values: Record<string, string>,
): RelationPhrase
{
	const code = set.byEntity[entityTypeId];

	return code ? { code, values } : { code: set.named, values: { ...values, TITLE: rowTitle } };
}

// Само предложение: «У одной сделки может быть несколько элементов „Заявки на закупку 24“».
//
// Кто встал в «одного», тот и главный — иерархия и кардинальность сказаны одной фразой, и оба
// вопроса созвона (26:29 «сколько к скольким», 26:36 «кто кому главный») закрываются ею разом.
// У двусторонней связи головой стоит сущность CRM, а вторая сторона договаривается хвостом «и
// наоборот»: пересказывать подпись выбранной кнопки значит сказать одно и то же дважды (PM, 17.09).
export function buildRelationSentence(
	scenario: RelationScenario,
	entityTypeId: number,
	rowTitle: string,
	processTitle: string,
): RelationPhrase
{
	return pickPhrase(RELATION_SENTENCE[scenario], entityTypeId, rowTitle, { PROCESS: processTitle });
}

// «Это позволит…» — то же состояние, пересказанное пользой. Предложение выше говорит, КАК устроена
// связь; эта фраза — ЗАЧЕМ она, и именно её заказал PM вместо заголовка «CRM → Процесс».
export function buildRelationConsequence(
	scenario: RelationScenario,
	entityTypeId: number,
	rowTitle: string,
	processTitle: string,
): RelationPhrase
{
	if (scenario === 'both')
	{
		return { code: RELATION_CONSEQUENCE_BOTH, values: {} };
	}

	return pickPhrase(RELATION_CONSEQUENCE[scenario], entityTypeId, rowTitle, { PROCESS: processTitle });
}

// Подпись кнопки сценария — где появится список (PM, 25.09): «Смарт-процесс в сделке» — вкладка с
// элементами процесса в сделке, «Сделки в смарт-процессе» — вкладка со сделками в процессе.
export function buildScenarioLabel(
	scenario: RelationScenario,
	entityTypeId: number,
	rowTitle: string,
): RelationPhrase
{
	if (scenario === 'both')
	{
		return { code: RELATION_SCENARIO_LABEL_BOTH, values: {} };
	}

	return pickPhrase(RELATION_SCENARIO_LABEL[scenario], entityTypeId, rowTitle, {});
}
