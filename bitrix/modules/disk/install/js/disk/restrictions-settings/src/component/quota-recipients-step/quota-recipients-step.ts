import { Dom, Loc, Type } from 'main.core';
import { defineComponent, type PropType } from 'ui.vue3';
import { LiveAnnouncer } from 'ui.a11y';
import { Text2Xs, TextSm } from 'ui.system.typography.vue';

import { resolveQuotaRecipients } from '../../feature/resolve-quota-recipients/resolve-quota-recipients';
import {
	QUOTA_SNAPSHOT_ENTITY,
	type QuotaAddressee,
	quotaSelectorEntities,
	type SelectorEntity,
	type SelectorItem,
	toQuotaAddressee,
	toQuotaPreselected,
} from '../../lib/addressee-entity/addressee-entity';
import { getRootRuntime } from '../../lib/root-runtime/root-runtime';
import {
	QuotaRecipientSelection,
	toRecipientKey,
} from '../../model/quota-recipient-selection/quota-recipient-selection';
import { type RecipientChip, type RecipientEntity } from '../../model/quota-list/types';
import { formatInteger } from '../../lib/format-number/format-number';

import './quota-recipients-step.css';

// The picker weighs about as much as the whole section, so it is fetched when the step is shown.
const SELECTOR_EXTENSION = 'ui.entity-selector';

// The picker keeps its instances in a registry of its own by this id.
const SELECTOR_ID = 'disk-restrictions-quota-recipients-selector';

const SELECTOR_CONTEXT = 'DISK_RESTRICTIONS_QUOTA';

const INPUT_ID = 'disk-restrictions-quota-recipients-input';
const COUNT_ID = 'disk-restrictions-quota-recipients-count';
const NOTICE_ID = 'disk-restrictions-quota-recipients-notice';
const OVERLAP_ID = 'disk-restrictions-quota-recipients-overlap';

type PickerItem = SelectorItem & {
	deselect: () => void,
};

type PickerEvent = {
	getData: () => { item: PickerItem },
};

// An item put into the field as it is: a chip the step already holds, the snapshot among them.
type PickerItemSeed = {
	id: number | string,
	entityId: string,
	title: string,
	customData: Record<string, unknown>,
};

// The picker as the step asks for it, written out so that it is not named among the dependencies.
type PickerDialogOptions = {
	id: string,
	context: string,
	entities: (SelectorEntity | Record<string, unknown>)[],
	selectedItems: PickerItemSeed[],
	multiple: boolean,
	dropdownMode: boolean,
	hideOnSelect: boolean,
	enableSearch: boolean,
	showAvatars: boolean,
	events: {
		'Item:onSelect': (event: PickerEvent) => void,
		'Item:onDeselect': (event: PickerEvent) => void,
		onHide: () => void,
	},
};

type PickerDialog = {
	show: () => void,
	destroy: () => void,
};

type PickerTagSelector = {
	getDialog: () => PickerDialog,
	renderTo: (node: HTMLElement) => void,
	getTextBox: () => HTMLInputElement,
	getOuterContainer: () => HTMLElement,
	setLocked: (locked: boolean) => void,
	unsubscribeAll: () => void,
};

type PickerExtension = {
	TagSelector: new (options: {
		multiple: boolean,
		showTextBox: boolean,
		showAddButton: boolean,
		textBoxAutoHide: boolean,
		placeholder: string,
		dialogOptions: PickerDialogOptions,
		events: {
			onContainerClick: () => void,
			onEnter: () => void,
		},
	}) => PickerTagSelector,
};

/**
 * The first section of the wizard: employees and departments the limit goes to.
 *
 * A chip is resolved into employees the moment it is added and keeps them: a department that gains
 * somebody afterwards does not widen the selection (AC-030). A chip the portal can no longer resolve
 * is taken out of the field with a word about it. The number of unique employees stands under the
 * field and is said out loud whenever it changes. While a chip is being resolved the section says
 * so to the wizard, and nothing is sent until it is done.
 */
export const QuotaRecipientsStep = defineComponent({
	name: 'DiskRestrictionsSettingsQuotaRecipientsStep',
	components: {
		Text2Xs,
		TextSm,
	},
	props: {
		selection: {
			type: Object as PropType<QuotaRecipientSelection>,
			required: true,
		},
		departmentsAvailable: {
			type: Boolean,
			required: true,
		},
		// The assignment is being sent: the employees it goes to are not changed under it.
		locked: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['pending'],
	// The picker reads through private fields of its own and stays out of the reactive state.
	setup(): {
		inputId: string,
		countId: string,
		overlapId: string,
		noticeId: string,
		tagSelector: PickerTagSelector | null,
		dialog: PickerDialog | null,
	}
	{
		return {
			inputId: INPUT_ID,
			countId: COUNT_ID,
			overlapId: OVERLAP_ID,
			noticeId: NOTICE_ID,
			tagSelector: null,
			dialog: null,
		};
	},
	data(): {
		pendingKeys: string[],
		notice: string | null,
		isSelectorReady: boolean,
		isUnmounted: boolean,
	}
	{
		return {
			pendingKeys: [],
			notice: null,
			isSelectorReady: false,
			isUnmounted: false,
		};
	},
	computed: {
		count(): number
		{
			return this.selection.count;
		},
		countText(): string
		{
			if (this.count === 0)
			{
				return phrase('DISK_RESTRICTIONS_SETTINGS_QUOTA_RECIPIENTS_EMPTY');
			}

			return Loc.getMessagePlural('DISK_RESTRICTIONS_SETTINGS_QUOTA_RECIPIENTS_COUNT', this.count, {
				'#COUNT#': formatInteger(this.count),
			}) ?? '';
		},
		isResolving(): boolean
		{
			return this.pendingKeys.length > 0;
		},
	},
	watch: {
		count(count: number): void
		{
			LiveAnnouncer.announce(Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_RECIPIENTS_COUNT_ARIA', {
				'#COUNT#': formatInteger(count),
			}) ?? '');
		},
		isResolving(isResolving: boolean): void
		{
			this.$emit('pending', isResolving);
		},
		locked(locked: boolean): void
		{
			this.tagSelector?.setLocked(locked);
		},
	},
	mounted(): void
	{
		void this.buildSelector();
	},
	updated(): void
	{
		this.nameTextBox();
	},
	beforeUnmount(): void
	{
		this.isUnmounted = true;
		this.tagSelector?.unsubscribeAll();
		if (this.tagSelector !== null)
		{
			Dom.remove(this.tagSelector.getOuterContainer());
		}
		this.dialog?.destroy();
		this.tagSelector = null;
		this.dialog = null;
	},
	methods: {
		async buildSelector(): Promise<void>
		{
			try
			{
				const { TagSelector } = await (
					getRootRuntime().loadExtension(SELECTOR_EXTENSION) as unknown as Promise<PickerExtension>
				);
				const container = this.$refs.tagSelectorContainer;
				if (this.isUnmounted || !Type.isElementNode(container))
				{
					return;
				}

				const showDialog = (): void => {
					this.dialog?.show();
				};

				this.tagSelector = new TagSelector({
					multiple: true,
					showTextBox: true,
					showAddButton: false,
					textBoxAutoHide: false,
					placeholder: phrase(this.departmentsAvailable
						? 'DISK_RESTRICTIONS_SETTINGS_QUOTA_RECIPIENTS_PLACEHOLDER'
						: 'DISK_RESTRICTIONS_SETTINGS_QUOTA_RECIPIENTS_PLACEHOLDER_USERS'),
					dialogOptions: this.dialogOptions(),
					events: {
						onContainerClick: showDialog,
						onEnter: showDialog,
					},
				});
				this.dialog = this.tagSelector.getDialog();
				this.tagSelector.renderTo(container);
				this.tagSelector.setLocked(this.locked);
				this.isSelectorReady = true;
				this.nameTextBox();
			}
			catch
			{
				this.notice = phrase('DISK_RESTRICTIONS_SETTINGS_LOAD_ERROR');
			}
		},
		dialogOptions(): PickerDialogOptions
		{
			return {
				id: SELECTOR_ID,
				context: SELECTOR_CONTEXT,
				entities: [
					...quotaSelectorEntities(this.departmentsAvailable),
					// Departments drawn out of rows marked in the list: put into the field as they are
					// and never searched for or loaded.
					{
						id: QUOTA_SNAPSHOT_ENTITY,
						options: {},
						dynamicLoad: false,
						dynamicSearch: false,
						searchable: false,
						fillRecentItems: false,
					},
				],
				selectedItems: this.selection.chips.map((chip: RecipientChip): PickerItemSeed => toSeed(chip)),
				multiple: true,
				dropdownMode: false,
				hideOnSelect: false,
				enableSearch: true,
				showAvatars: true,
				events: {
					'Item:onSelect': (event: PickerEvent): void => {
						void this.handleSelect(event.getData().item);
					},
					'Item:onDeselect': (event: PickerEvent): void => {
						this.handleDeselect(event.getData().item);
					},
					onHide: (): void => {
						this.focus();
					},
				},
			};
		},
		/**
		 * Resolves the chip that was added into the employees it stands for right now and keeps them
		 * with the chip. A chip taken away while it was being resolved is not added afterwards.
		 */
		async handleSelect(item: PickerItem): Promise<void>
		{
			const addressee = toQuotaAddressee(item);
			if (addressee === null || addressee.type === 'department-snapshot')
			{
				return;
			}

			const entity: RecipientEntity = {
				entityType: addressee.type === 'user' ? 'user' : 'department',
				entityId: addressee.id,
				includeNested: addressee.includeNested,
			};
			const key = toRecipientKey(entity);
			this.notice = null;
			this.pendingKeys = [...this.pendingKeys, key];

			try
			{
				const resolution = await resolveQuotaRecipients([entity]);
				if (!this.isPending(key))
				{
					return;
				}

				const group = resolution.groups.find((candidate): boolean => candidate.key === key);
				if (resolution.unavailable.includes(key) || group === undefined)
				{
					this.refuse(item, 'DISK_RESTRICTIONS_SETTINGS_QUOTA_RECIPIENTS_UNAVAILABLE');

					return;
				}

				this.selection.addChip(
					{
						key,
						kind: entity.entityType,
						title: addressee.title,
						includeNested: entity.includeNested,
					},
					group.userIds,
				);
			}
			catch
			{
				if (this.isPending(key))
				{
					this.refuse(item, 'DISK_RESTRICTIONS_SETTINGS_QUOTA_RECIPIENTS_RESOLVE_ERROR');
				}
			}
			finally
			{
				this.pendingKeys = this.pendingKeys.filter((pending: string): boolean => pending !== key);
			}
		},
		handleDeselect(item: PickerItem): void
		{
			const addressee = toQuotaAddressee(item);
			if (addressee === null)
			{
				return;
			}

			const key = toAddresseeKey(addressee);
			this.pendingKeys = this.pendingKeys.filter((pending: string): boolean => pending !== key);
			this.selection.removeChip(key);
		},
		isPending(key: string): boolean
		{
			return !this.isUnmounted && this.pendingKeys.includes(key);
		},
		// Takes the chip out of the field and says why; the chip was never added to the selection.
		refuse(item: PickerItem, code: string): void
		{
			item.deselect();
			this.notice = Loc.getMessage(code, { '#TITLE#': item.getTitle() }) ?? '';
		},
		focus(): void
		{
			this.tagSelector?.getTextBox()?.focus();
		},
		// The visible label points at the text box the picker draws, and the box at what stands under it.
		nameTextBox(): void
		{
			const textBox = this.tagSelector?.getTextBox() ?? null;
			Dom.attr(textBox, 'id', INPUT_ID);
			Dom.attr(textBox, 'aria-haspopup', 'dialog');
			const described = [
				this.notice === null ? null : NOTICE_ID,
				COUNT_ID,
				this.selection.hasOverlap ? OVERLAP_ID : null,
			].filter((id: string | null): boolean => id !== null);
			Dom.attr(textBox, 'aria-describedby', described.join(' '));
		},
	},
	template: `
		<div class="disk-restrictions-settings-quota-recipients-step" data-testid="disk-restrictions-quota-recipients-step">
			<div class="disk-restrictions-settings-quota-recipients-step__field">
				<TextSm tag="label" class="disk-restrictions-settings-quota-recipients-step__label" :for="inputId">
					{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_RECIPIENTS_LABEL') }}
				</TextSm>
				<div ref="tagSelectorContainer" data-testid="disk-restrictions-quota-recipients-field"/>
				<Text2Xs
					v-if="notice !== null"
					:id="noticeId"
					class="disk-restrictions-settings-quota-recipients-step__notice"
					role="alert"
					data-testid="disk-restrictions-quota-recipients-notice"
				>
					{{ notice }}
				</Text2Xs>
				<Text2Xs
					:id="countId"
					class="disk-restrictions-settings-quota-recipients-step__count"
					data-testid="disk-restrictions-quota-recipients-count"
				>
					{{ countText }}
				</Text2Xs>
				<!-- A repeated choice is a remark on the count, not a warning of its own. -->
				<Text2Xs
					v-if="selection.hasOverlap"
					:id="overlapId"
					class="disk-restrictions-settings-quota-recipients-step__count"
					data-testid="disk-restrictions-quota-recipients-overlap"
				>
					{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_RECIPIENTS_OVERLAP') }}
				</Text2Xs>
			</div>
		</div>
	`,
});

// The key the selection knows the chip of an item by.
function toAddresseeKey(addressee: QuotaAddressee | null): string
{
	if (addressee === null)
	{
		return '';
	}

	if (addressee.type === 'department-snapshot')
	{
		return addressee.id;
	}

	return toRecipientKey({
		entityType: addressee.type === 'user' ? 'user' : 'department',
		entityId: addressee.id,
		includeNested: addressee.includeNested,
	});
}

/**
 * The item a chip of the selection is put back into the field as. A snapshot is named by its key,
 * so taking it out of the field names the chip to take away.
 */
function toSeed(chip: RecipientChip): PickerItemSeed
{
	if (chip.kind === 'department-snapshot')
	{
		return {
			id: chip.key,
			entityId: QUOTA_SNAPSHOT_ENTITY,
			title: chip.title,
			customData: { includeNested: chip.includeNested },
		};
	}

	const entityId = Number(chip.key.split(':')[1]);
	const [selectorEntity, itemId] = toQuotaPreselected({
		type: chip.kind,
		id: entityId,
		includeNested: chip.includeNested,
		title: chip.title,
		avatar: null,
		isAvailable: true,
	});

	return { id: itemId, entityId: selectorEntity, title: chip.title, customData: {} };
}

function phrase(code: string): string
{
	return Loc.getMessage(code) ?? '';
}
