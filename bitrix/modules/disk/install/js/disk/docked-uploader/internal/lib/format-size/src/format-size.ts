import { Loc, Type } from 'main.core';

const BASE = 1024;
const FALLBACK_UNITS = ['Б', 'КБ', 'МБ', 'ГБ', 'ТБ'];

let unitsCache: string[] | null = null;

function getUnits(): string[]
{
	if (unitsCache !== null)
	{
		return unitsCache;
	}

	const raw = Loc.getMessage('DISK_DOCKED_UPLOADER_SIZE_UNITS');
	unitsCache = Type.isStringFilled(raw) ? raw.split('|') : FALLBACK_UNITS;

	return unitsCache;
}

/** Human-readable byte size (e.g. "48 MB", "1.2 GB"). Units are localized (ru). */
export function formatSize(size: number): string
{
	const units = getUnits();
	let value = Math.max(0, size);
	let index = 0;
	while (value >= BASE && units[index + 1] !== undefined)
	{
		value /= BASE;
		index += 1;
	}

	const isWhole = Type.isInteger(value);
	const formatted = isWhole ? String(value) : value.toFixed(1);

	return `${formatted} ${units[index]}`;
}
