import { type FormatRule } from '../format-rule/format-rule';
import { type AddresseeType } from '../format-rule/types';

/**
 * Private rules of one page of the list and how many the portal has and may have.
 *
 * Fields are plain on purpose - the section holds the instance in the data of its Vue component,
 * and a native private field is unreadable once Vue wraps the instance in a reactive proxy.
 */
export class FormatRuleList
{
	items: FormatRule[] = [];
	total: number = 0;
	limit: number = 0;

	applyPage(page: { items: FormatRule[], total: number }): void
	{
		this.items = [...page.items];
		this.total = page.total;
	}

	setLimit(limit: number): void
	{
		this.limit = limit;
	}

	// A portal whose server tells no limit knows no private rules and offers none to add.
	isLimitReached(): boolean
	{
		return this.total >= this.limit;
	}

	findByAddressee(type: AddresseeType, id: number): FormatRule | null
	{
		return this.items.find((rule) => rule.addressee?.type === type && rule.addressee?.id === id) ?? null;
	}

	// A saved rule takes the place of the one the page holds; a rule the page does not hold is left to the next read.
	replace(rule: FormatRule): void
	{
		const index = this.items.findIndex((item) => item.id === rule.id);
		if (index === -1)
		{
			return;
		}

		this.items = this.items.map((item, position) => (position === index ? rule : item));
	}

	remove(id: number): void
	{
		const items = this.items.filter((rule) => rule.id !== id);
		if (items.length === this.items.length)
		{
			return;
		}

		this.items = items;
		this.total = Math.max(0, this.total - 1);
	}
}
