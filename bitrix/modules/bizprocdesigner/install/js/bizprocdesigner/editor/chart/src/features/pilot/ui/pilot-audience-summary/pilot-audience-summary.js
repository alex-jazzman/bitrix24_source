import { Event, Loc, Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { Dialog as EntitySelectorDialog, type ItemOptions } from 'ui.entity-selector';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { Avatar } from 'ui.vue3.components.avatar';

import { type PilotAudienceEntry, type PilotAudienceMember } from '../../api/pilot-api';
import { USER_ENTITY_ID, getItemIdByAccessCode } from '../../lib/access-code';

import './pilot-audience-summary.css';

// Capture, as it was: Escape closes the list before anything else gets the key.
const LIST_KEYDOWN_OPTIONS = { capture: true };

const AVATAR_SIZE = 24;
const GROUP_ICON_SIZE = 20;
const MAX_COUNTER_VALUE = 99;
const DEFAULT_MAX_VISIBLE = 3;

const LIST_WIDTH = 306;
const LIST_HEIGHT = 309;

// The type of an element as the server names it: the access codes of an audience come parsed, and the
// only distinction the stack draws is an employee against everything that stands for a group of them.
const USER_ENTITY_TYPE = 'users';

type SummaryItem = {
	accessCode: string,
	entityId: string,
	itemId: string | number,
	title: string,
	isUser: boolean,
	available: boolean,
};

function toMember(entry: PilotAudienceEntry): PilotAudienceMember | null
{
	if (Type.isStringFilled(entry))
	{
		return { accessCode: entry };
	}

	return Type.isStringFilled(entry?.accessCode) ? entry : null;
}

/**
 * The audience of a live pilot, shown and not edited: a stack of employees and the groups they were
 * chosen by, with the rest behind a counter. A click over it opens the full list to read - nothing in
 * the composition is changed from here, the window of the choice is the only place that changes it.
 */
// @vue/component
export const PilotAudienceSummary = {
	name: 'PilotAudienceSummary',
	components: {
		Avatar,
		BIcon,
	},
	props: {
		audience: {
			type: Array,
			default: () => [],
		},
		maxVisible: {
			type: Number,
			default: DEFAULT_MAX_VISIBLE,
		},
	},
	setup(): Object
	{
		return {
			Outline,
			AVATAR_SIZE,
			GROUP_ICON_SIZE,
		};
	},
	computed: {
		items(): Array<SummaryItem>
		{
			return (Type.isArray(this.audience) ? this.audience : [])
				.map((entry: PilotAudienceEntry) => this.describeEntry(entry))
				.filter((item: SummaryItem | null) => item !== null)
			;
		},
		visibleItems(): Array<SummaryItem>
		{
			return this.items.slice(0, Math.max(this.maxVisible, 0));
		},
		restCount(): number
		{
			return Math.max(this.items.length - Math.max(this.maxVisible, 0), 0);
		},
		// A stack of a hundred and a stack of a thousand are the same answer to the eye, and the counter
		// stops growing where it stops being read.
		counterText(): string
		{
			return `+${Math.min(this.restCount, MAX_COUNTER_VALUE)}`;
		},
		expandLabel(): string
		{
			return Loc.getMessage('BIZPROCDESIGNER_EDITOR_PILOT_AUDIENCE_SUMMARY_EXPAND');
		},
	},
	watch: {
		// The list is built from the composition it was opened for: once the composition changes, the
		// list that shows the previous one has nothing to be reopened for.
		items(): void
		{
			this.destroyList();
		},
	},
	created(): void
	{
		// Nothing in the markup depends on the list, so it is kept off the reactive state.
		this.listDialog = null;
	},
	beforeUnmount(): void
	{
		this.stopListeningForEscape();
		this.destroyList();
	},
	methods: {
		describeEntry(entry: PilotAudienceEntry): SummaryItem | null
		{
			const member = toMember(entry);
			if (member === null)
			{
				return null;
			}

			const itemId = getItemIdByAccessCode(member.accessCode);
			if (itemId === null)
			{
				return null;
			}

			const [entityId, id] = itemId;
			// The type comes from the server; a composition held as bare codes has none, and the code
			// itself is then what the element is read from.
			const isUser = Type.isStringFilled(member.entityType)
				? member.entityType === USER_ENTITY_TYPE
				: entityId === USER_ENTITY_ID
			;

			return {
				accessCode: member.accessCode,
				entityId,
				itemId: id,
				title: Type.isStringFilled(member.title) ? member.title : member.accessCode,
				isUser,
				available: member.available !== false,
			};
		},
		handleExpand(): void
		{
			this.getList().show();
			Event.bind(document, 'keydown', this.handleListKeydown, LIST_KEYDOWN_OPTIONS);
		},
		/**
		 * Escape closes the list before anything else. The list is opened from a card of the publish menu,
		 * and the menu closes by Escape as well: without stopping the key here the two would go away at
		 * once, and the reader who only wanted to fold the list back would lose the menu with it.
		 *
		 * Caught on the way down (capture) for the same reason: the key must not reach the menu at all.
		 */
		handleListKeydown(event: KeyboardEvent): void
		{
			if (event.key !== 'Escape' || this.listDialog === null)
			{
				return;
			}

			event.stopPropagation();
			this.listDialog.hide();
		},
		stopListeningForEscape(): void
		{
			Event.unbind(document, 'keydown', this.handleListKeydown, LIST_KEYDOWN_OPTIONS);
		},
		getList(): EntitySelectorDialog
		{
			if (this.listDialog === null)
			{
				this.listDialog = this.createList();
			}

			return this.listDialog;
		},
		createList(): EntitySelectorDialog
		{
			const items: ItemOptions[] = this.items.map((item: SummaryItem) => ({
				id: item.itemId,
				entityId: item.entityId,
				title: item.title,
				tabs: 'recents',
			}));

			const entities = [...new Set(this.items.map((item: SummaryItem) => item.entityId))]
				.map((entityId: string) => ({ id: entityId, dynamicLoad: false }))
			;

			return new EntitySelectorDialog({
				targetNode: this.$refs.stack,
				width: LIST_WIDTH,
				height: LIST_HEIGHT,
				dropdownMode: true,
				showAvatars: true,
				autoHide: true,
				multiple: false,
				hideOnSelect: false,
				focusOnFirst: false,
				showDefaultFooter: false,
				searchTabOptions: { visible: false },
				recentTabOptions: { visible: false },
				entities,
				items,
				// The list is read and never chosen from: the composition of a pilot is changed in the
				// window of the choice alone.
				events: {
					'Item:onBeforeSelect': (event: BaseEvent) => event.preventDefault(),
					// However the list was closed - Escape, a click past it, the platform itself - the key
					// is no longer ours to hold.
					onHide: () => this.stopListeningForEscape(),
				},
			});
		},
		// The dialog stays in a list of the platform that lives as long as the page, and only `destroy()`
		// takes it out of there together with its popup.
		destroyList(): void
		{
			this.listDialog?.destroy();
			this.listDialog = null;
		},
	},
	template: `
		<div
			v-if="items.length > 0"
			class="editor-chart-pilot-audience-summary"
			data-testid="bizprocdesigner-pilot-audience-summary"
		>
			<button
				ref="stack"
				type="button"
				class="editor-chart-pilot-audience-summary__stack"
				data-testid="bizprocdesigner-pilot-audience-summary-stack"
				:aria-label="expandLabel"
				:title="expandLabel"
				aria-haspopup="dialog"
				@click.stop="handleExpand"
			>
				<template v-for="item in visibleItems" :key="item.accessCode">
					<span
						v-if="item.isUser"
						class="editor-chart-pilot-audience-summary__user"
						:class="{ '--unavailable': !item.available }"
						:title="item.title"
						:aria-label="item.title"
						role="img"
						data-testid="bizprocdesigner-pilot-audience-summary-user"
					>
						<Avatar :options="{ size: AVATAR_SIZE, title: item.title }"/>
					</span>
					<span
						v-else
						class="editor-chart-pilot-audience-summary__group"
						:class="{ '--unavailable': !item.available }"
						:title="item.title"
						:aria-label="item.title"
						role="img"
						data-testid="bizprocdesigner-pilot-audience-summary-group"
					>
						<BIcon
							:name="Outline.DEPARTMENT"
							:size="GROUP_ICON_SIZE"
							color="var(--ui-color-base-1)"
							aria-hidden="true"
						/>
					</span>
				</template>
				<span
					v-if="restCount > 0"
					class="editor-chart-pilot-audience-summary__counter"
					data-testid="bizprocdesigner-pilot-audience-summary-counter"
				>
					{{ counterText }}
				</span>
			</button>
		</div>
	`,
};
