import { Type } from 'main.core';

import { CellType } from '../../const/const';
import {
	type CellValue,
	type DeadlineValue,
	type EditValue,
	type EnumOption,
	type GridColumn,
	type LinkValue,
	type MoneyPart,
	type MoneyValue,
	type SwitchValue,
} from '../../model/grid/types';
import { getDeadlineState } from '../date-format/date-format';

/**
 * A sum as the culture of the page writes it, in pieces: the sign of the currency, with the space
 * between it and the amount, apart from the amount and its own sign.
 */
export function formatMoney(amount: number, currency: string, locale?: string, fractionDigits?: number): MoneyValue
{
	let pieces: Intl.NumberFormatPart[] = [];
	const options: Intl.NumberFormatOptions = { style: 'currency', currency };
	if (fractionDigits !== undefined)
	{
		options.minimumFractionDigits = fractionDigits;
		options.maximumFractionDigits = fractionDigits;
	}

	try
	{
		pieces = new Intl.NumberFormat(locale ?? (document.documentElement.lang || undefined), options)
			.formatToParts(amount);
	}
	catch
	{
		return { amount, currency, text: `${amount} ${currency}` };
	}

	const parts: MoneyPart[] = [];
	pieces.forEach((piece: Intl.NumberFormatPart, index: number): void => {
		const isCurrency = piece.type === 'currency'
			|| (piece.type === 'literal' && (pieces[index - 1]?.type === 'currency' || pieces[index + 1]?.type === 'currency'));
		const last = parts[parts.length - 1];
		if (last && Boolean(last.currency) === isCurrency)
		{
			last.text += piece.value;
		}
		else
		{
			parts.push(isCurrency ? { text: piece.value, currency: true } : { text: piece.value });
		}
	});

	return { amount, currency, text: parts.map((part: MoneyPart): string => part.text).join(''), parts };
}

/**
 * A deadline moved to a new date. Its state follows the date; the text and the colour a source gave
 * named the old one and are left to the answer of the source, but a done item stays done.
 */
export function toDeadlineValue(seconds: number, withTime: boolean, previous: CellValue): DeadlineValue
{
	const deadline = (Type.isPlainObject(previous) ? previous : {}) as Partial<DeadlineValue>;
	const isDone = deadline.state === 'done';
	const result: DeadlineValue = { value: seconds, state: isDone ? 'done' : getDeadlineState(seconds, withTime) };
	if (withTime)
	{
		result.withTime = true;
	}

	if (Type.isStringFilled(deadline.size))
	{
		result.size = deadline.size;
	}

	if (isDone && deadline.style)
	{
		result.style = deadline.style;
	}

	return result;
}

/**
 * The value a cell shows for a raw value of its editor: an option with its label for a list,
 * an amount with its text for money, a date with how close it is for a deadline. A source kept
 * on the page stores this, as a server source answers with it.
 */
export function toCellValue(column: GridColumn, value: EditValue, previous: CellValue): CellValue
{
	if (value === null)
	{
		return null;
	}

	switch (column.type)
	{
		case CellType.Enum:
		{
			const option = column.options?.find((item: EnumOption): boolean => item.id === String(value));

			return option ? { id: option.id, text: option.text, style: option.style } : null;
		}
		case CellType.Stage:
			return { id: String(value) };
		case CellType.Money:
		{
			const { amount, currency } = value as { amount: number, currency: string };

			return formatMoney(amount, currency);
		}

		case CellType.Deadline:
		{
			const withTime = (previous as DeadlineValue | null)?.withTime ?? column.view === 'datetime';

			return toDeadlineValue(Number(value), withTime, previous);
		}
		case CellType.Title:
		case CellType.Link:
			return Type.isPlainObject(previous) ? { ...(previous as LinkValue), text: String(value) } : String(value);
		// A switch with a label and a caption keeps them, only its state changes.
		case CellType.Switch:
			return Type.isPlainObject(previous) ? { ...(previous as SwitchValue), on: value === true } : value === true;
		default:
			return value as CellValue;
	}
}
