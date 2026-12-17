import 'ui.icon-set.outline';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { ReactionTitle } from 'ui.reaction.item';
import { Reaction } from 'ui.reaction.item.vue';
import { hint } from 'ui.vue3.directives.hint';

import '../css/reaction-tile.css';

type TileHintOptions = {
	text: string,
	position: 'top' | 'bottom',
	popupOptions: { targetContainer: HTMLElement },
};

type ReactionTileInstance = {
	reaction: string,
	selected: boolean,
	locked: boolean,
	disabled: boolean,
	hint: string,
	$emit: (event: 'toggle', reaction: string) => void,
};

const REACTION_TITLES: Record<string, string | null | undefined> = ReactionTitle;
const SELECTED_ICON = Outline.CHECK_S;

// @vue/component
export const ReactionTile = {
	name: 'ReactionTile',
	components: { Reaction, BIcon },
	directives: { hint },
	props: {
		reaction: {
			type: String,
			required: true,
		},
		selected: {
			type: Boolean,
			required: true,
		},
		locked: {
			type: Boolean,
			default: false,
		},
		disabled: {
			type: Boolean,
			default: false,
		},
		hint: {
			type: String,
			default: '',
		},
	},
	emits: ['toggle'],
	computed: {
		selectedIcon(): string
		{
			return SELECTED_ICON;
		},
		reactionTitle(this: ReactionTileInstance): string
		{
			return REACTION_TITLES[this.reaction] ?? '';
		},
		hintOptions(this: ReactionTileInstance): TileHintOptions | null
		{
			if (!this.locked || !this.hint)
			{
				return null;
			}

			return {
				text: this.hint,
				position: 'bottom',
				popupOptions: { targetContainer: document.body },
			};
		},
	},
	methods: {
		onClick(this: ReactionTileInstance): void
		{
			if (this.locked || this.disabled)
			{
				return;
			}

			this.$emit('toggle', this.reaction);
		},
	},
	template: `
		<div class="ui-reaction-grid-tile" :class="{ '--selected': selected, '--locked': locked, '--disabled': disabled }">
			<button
				v-hint="hintOptions"
				type="button"
				class="ui-reaction-grid-tile__item"
				role="switch"
				:aria-checked="selected ? 'true' : 'false'"
				:aria-label="reactionTitle"
				:aria-disabled="(locked || disabled) ? 'true' : null"
				:title="locked ? null : reactionTitle"
				@click="onClick"
			>
				<span
					class="ui-reaction-grid-tile__item-icon"
					:class="'--' + reaction"
				>
					<Reaction
						:name="reaction"
						:style="{
							'--ui-reaction-size': 'var(--reaction-item-icon-size)',
						}"
					/>
				</span>
				<span class="ui-reaction-grid-tile__item-title">
					{{ reactionTitle }}
				</span>
			</button>
			<div class="ui-reaction-grid-tile__item-indicator">
				<BIcon
					:name="selectedIcon"
					color="var(--ui-color-base-8)"
					aria-hidden="true"
				/>
			</div>
		</div>
	`,
};
