import { Loc } from 'main.core';

const OrdinalKey = ['FIRST', 'SECOND', 'THIRD', 'FOURTH', 'LAST'];

// Whole nominative "ordinal + weekday" phrase (e.g. "third Wednesday"): gender is
// baked into the phrase, so the caller neither concatenates nor agrees case.
// weekDayNum: 0..4 -> FIRST..LAST, weekDay: 1 (Mon) .. 7 (Sun).
export function getOrdinalWeekDay(weekDayNum: number, weekDay: number): string
{
	return Loc.getMessage(`TASKS_V2_REPLICATION_RULE3_ORD_WD_${OrdinalKey[weekDayNum]}_${weekDay}`);
}
