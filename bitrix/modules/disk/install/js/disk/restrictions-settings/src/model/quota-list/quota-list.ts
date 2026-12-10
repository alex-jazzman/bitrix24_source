import { type QuotaRow } from './types';

/**
 * The rows of the page of the grid and the size of what was found behind them, as the grid carries
 * them. The grid itself draws the rows and the states of the list; this copy serves the actions of
 * the section.
 *
 * Fields are plain on purpose - the section holds the instance in the data of its Vue component,
 * and a native private field is unreadable once Vue wraps the instance in a reactive proxy.
 */
export class QuotaList
{
	items: QuotaRow[] = [];
	total: number = 0;

	applyGridPage(items: QuotaRow[], total: number): void
	{
		this.items = [...items];
		this.total = total;
	}

	/**
	 * How many rows of the page are still having their size counted - the very rows saying so in
	 * the cell of the size taken. A size that never arrived is counted among them: the two say the
	 * same thing, and the row of the list draws them the same way.
	 */
	calculatingCount(): number
	{
		return this.items.filter(
			(item: QuotaRow): boolean => item.usageStatus === 'calculating' || item.usedSize === null,
		).length;
	}
}
