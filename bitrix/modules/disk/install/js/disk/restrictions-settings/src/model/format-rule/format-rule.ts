import { type FormatPolicySnapshot } from '../format-policy/types';

import {
	type Addressee,
	type CanSaveResult,
	type FormatRuleBreakdown,
	type FormatRuleData,
	type FormatRuleDraft,
	type FormatRuleMode,
} from './types';

/**
 * A private rule of the format policy: whom it is written for, whether it adds to the global rule or
 * takes its place, and what it bans. A new rule has no id and no addressee yet.
 *
 * Fields are plain on purpose - the editor holds the instance in the data of its Vue component,
 * and a native private field is unreadable once Vue wraps the instance in a reactive proxy.
 */
export class FormatRule
{
	id: number | null = null;
	addressee: Addressee | null = null;
	mode: FormatRuleMode = 'append';
	includeNested: boolean = false;
	extensions: string[] = [];
	presets: string[] = [];
	blockNoExtension: boolean = false;
	savedAt: number = 0;

	// The rule as it was stored, the ground the unsaved changes are told from.
	stored: FormatRuleData | null = null;

	static fromData(data: FormatRuleData): FormatRule
	{
		const rule = new FormatRule();
		rule.id = data.id;
		rule.addressee = data.addressee === null ? null : { ...data.addressee };
		rule.mode = data.mode;
		rule.includeNested = data.includeNested;
		rule.extensions = [...data.extensions];
		rule.presets = [...data.presets];
		rule.blockNoExtension = data.blockNoExtension;
		rule.savedAt = data.savedAt;
		rule.stored = rule.toData();

		return rule;
	}

	setAddressee(addressee: Addressee | null): void
	{
		this.addressee = addressee;
	}

	setMode(mode: FormatRuleMode): void
	{
		this.mode = mode;
	}

	setIncludeNested(value: boolean): void
	{
		this.includeNested = value;
	}

	setBlockNoExtension(value: boolean): void
	{
		this.blockNoExtension = value;
	}

	// Presets only mark how the list was collected: a rule restricts by its list and its flag alone.
	isEmpty(): boolean
	{
		return this.extensions.length === 0 && !this.blockNoExtension;
	}

	// An empty replacing rule lifts every restriction from its addressee, so its save is confirmed.
	isEmptyReplace(): boolean
	{
		return this.mode === 'replace' && this.isEmpty();
	}

	canSave(): CanSaveResult
	{
		if (this.addressee === null)
		{
			return { ok: false, reason: 'no-addressee' };
		}

		if (this.mode === 'append' && this.isEmpty())
		{
			return { ok: false, reason: 'empty-append' };
		}

		return { ok: true };
	}

	/**
	 * What the addressee is banned from writing and where each part comes from. A replacing rule
	 * takes the place of the global one, so nothing of the global rule reaches the addressee.
	 */
	breakdown(global: FormatPolicySnapshot): FormatRuleBreakdown
	{
		const usesGlobal = this.mode === 'append';
		const fromGlobal = usesGlobal ? [...global.extensions] : [];
		const own = [...this.extensions];
		const noExtensionFromGlobal = usesGlobal && global.blockNoExtension;

		return {
			fromGlobal,
			own,
			total: [...new Set([...fromGlobal, ...own])],
			noExtension: {
				fromGlobal: noExtensionFromGlobal,
				own: this.blockNoExtension,
				total: noExtensionFromGlobal || this.blockNoExtension,
			},
		};
	}

	isDirty(): boolean
	{
		const current = this.toData();

		if (this.stored === null)
		{
			return current.addressee !== null
				|| current.mode !== 'append'
				|| current.includeNested
				|| current.presets.length > 0
				|| !this.isEmpty();
		}

		return current.mode !== this.stored.mode
			|| current.includeNested !== this.stored.includeNested
			|| current.blockNoExtension !== this.stored.blockNoExtension
			|| !holdsSameItems(current.extensions, this.stored.extensions)
			|| !holdsSameItems(current.presets, this.stored.presets);
	}

	/**
	 * The editor sends the rule only with an addressee chosen, which canSave() tells beforehand.
	 */
	toDraft(confirmEmptyReplace: boolean = false): FormatRuleDraft
	{
		if (this.addressee === null)
		{
			throw new Error('A rule without an addressee cannot be saved');
		}

		return {
			id: this.id,
			addressee: { type: this.addressee.type, id: this.addressee.id },
			includeNested: this.includeNested,
			mode: this.mode,
			extensions: [...this.extensions],
			presets: [...this.presets],
			blockNoExtension: this.blockNoExtension,
			confirmEmptyReplace,
		};
	}

	toData(): FormatRuleData
	{
		return {
			id: this.id,
			addressee: this.addressee === null ? null : { ...this.addressee },
			mode: this.mode,
			includeNested: this.includeNested,
			extensions: [...this.extensions],
			presets: [...this.presets],
			blockNoExtension: this.blockNoExtension,
			savedAt: this.savedAt,
		};
	}
}

// The lists are sets: the order the items were typed in carries no meaning and leaves nothing unsaved.
function holdsSameItems(left: string[], right: string[]): boolean
{
	if (left.length !== right.length)
	{
		return false;
	}

	const known = new Set(right);

	return left.every((item) => known.has(item));
}
