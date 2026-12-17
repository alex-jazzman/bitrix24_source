/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
this.BX.UI.Reaction = this.BX.UI.Reaction || {};
(function (exports, ui_designTokens_air, main_core, ui_switcher, ui_vue3_components_switcher, ui_iconSet_outline, ui_iconSet_api_vue, ui_reaction_item, ui_reaction_item_vue, ui_vue3_directives_hint) {
	'use strict';

	const REACTION_TITLES = ui_reaction_item.ReactionTitle;
	const SELECTED_ICON = ui_iconSet_api_vue.Outline.CHECK_S;
	const ReactionTile = {
		name: 'ReactionTile',
		components: {
			Reaction: ui_reaction_item_vue.Reaction,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		props: {
			reaction: {
				type: String,
				required: true
			},
			selected: {
				type: Boolean,
				required: true
			},
			locked: {
				type: Boolean,
				default: false
			},
			disabled: {
				type: Boolean,
				default: false
			},
			hint: {
				type: String,
				default: ''
			}
		},
		emits: ['toggle'],
		computed: {
			selectedIcon() {
				return SELECTED_ICON;
			},
			reactionTitle() {
				return REACTION_TITLES[this.reaction] ?? '';
			},
			hintOptions() {
				if (!this.locked || !this.hint) {
					return null;
				}
				return {
					text: this.hint,
					position: 'bottom',
					popupOptions: {
						targetContainer: document.body
					}
				};
			}
		},
		methods: {
			onClick() {
				if (this.locked || this.disabled) {
					return;
				}
				this.$emit('toggle', this.reaction);
			}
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
	`
	};

	const WAVE_STEP_DURATION = 20;
	const REACTION_TRANSITION_DURATION = 150;
	const ReactionGrid = {
		name: 'ReactionGrid',
		components: {
			ReactionTile,
			Switcher: ui_vue3_components_switcher.Switcher
		},
		props: {
			reactions: {
				type: Array,
				required: true
			},
			selected: {
				type: Array,
				required: true
			},
			locked: {
				type: Array,
				default: () => []
			},
			disabled: {
				type: Boolean,
				default: false
			},
			lockedHint: {
				type: String,
				default: ''
			},
			allReactionsLabel: {
				type: String,
				default: ''
			}
		},
		emits: ['update:selected'],
		data() {
			return {
				waveDirection: null,
				waveTimer: null
			};
		},
		computed: {
			lockedSet() {
				return new Set(this.locked);
			},
			selectedSet() {
				const selected = new Set(this.selected);
				return new Set(this.reactions.filter(reaction => {
					return this.lockedSet.has(reaction) || selected.has(reaction);
				}));
			},
			areAllSelected() {
				return this.reactions.every(reaction => this.selectedSet.has(reaction));
			},
			waveDuration() {
				return (this.reactions.length - 1) * WAVE_STEP_DURATION + REACTION_TRANSITION_DURATION;
			},
			waveStyle() {
				return {
					'--reaction-wave-step-duration': `${WAVE_STEP_DURATION}ms`,
					'--reaction-transition-duration': `${REACTION_TRANSITION_DURATION}ms`
				};
			},
			toggleAllLabel() {
				return this.allReactionsLabel || (main_core.Loc.getMessage('UI_REACTION_GRID_ALL') ?? '');
			},
			switcherOptions() {
				return {
					size: ui_switcher.SwitcherSize.large,
					style: ui_switcher.AirSwitcherStyle.SOLID,
					showStateTitle: false,
					useAirDesign: true,
					accessible: true,
					ariaLabel: this.toggleAllLabel
				};
			}
		},
		watch: {
			disabled(isDisabled) {
				if (isDisabled) {
					this.stopWave();
				}
			}
		},
		beforeUnmount() {
			this.stopWave();
		},
		methods: {
			emitSelected(reactions) {
				if (this.disabled) {
					return;
				}
				const nextSelected = this.reactions.filter(reaction => {
					return this.lockedSet.has(reaction) || reactions.has(reaction);
				});
				this.$emit('update:selected', nextSelected);
			},
			onReactionToggle(reaction) {
				if (this.disabled || this.lockedSet.has(reaction)) {
					return;
				}
				this.stopWave();
				const nextSelected = new Set(this.selectedSet);
				if (nextSelected.has(reaction)) {
					nextSelected.delete(reaction);
				} else {
					nextSelected.add(reaction);
				}
				this.emitSelected(nextSelected);
			},
			onToggleAllReactions() {
				if (this.disabled) {
					return;
				}
				const isTurningOff = this.areAllSelected;
				this.startWave(isTurningOff ? 'disable' : 'enable');
				this.emitSelected(isTurningOff ? new Set() : new Set(this.reactions));
			},
			startWave(direction) {
				this.stopWave();
				this.waveDirection = direction;
				this.waveTimer = setTimeout(() => {
					this.waveDirection = null;
					this.waveTimer = null;
				}, this.waveDuration);
			},
			stopWave() {
				if (!main_core.Type.isNull(this.waveTimer)) {
					clearTimeout(this.waveTimer);
				}
				this.waveDirection = null;
				this.waveTimer = null;
			}
		},
		template: `
		<div class="ui-reaction-grid">
			<div class="ui-reaction-grid__toggle-row">
				<Switcher
					class="ui-reaction-grid__switcher"
					:isDisabled="disabled"
					:isChecked="areAllSelected"
					:options="switcherOptions"
					@check="onToggleAllReactions"
					@uncheck="onToggleAllReactions"
				/>
				<span class="ui-reaction-grid__toggle-title">{{ toggleAllLabel }}</span>
			</div>
			<slot name="description"/>
			<div
				class="ui-reaction-grid__list"
				:class="{
					'--wave-disable': waveDirection === 'disable',
					'--wave-enable': waveDirection === 'enable',
				}"
				:style="waveStyle"
			>
				<ReactionTile
					v-for="(reaction, index) in reactions"
					:key="reaction"
					:reaction="reaction"
					:selected="selectedSet.has(reaction)"
					:locked="lockedSet.has(reaction)"
					:disabled="disabled"
					:hint="lockedHint"
					:style="{
						'--reaction-index': index,
						'--reaction-reverse-index': reactions.length - index - 1,
					}"
					@toggle="onReactionToggle"
				/>
			</div>
		</div>
	`
	};

	exports.ReactionGrid = ReactionGrid;

})(this.BX.UI.Reaction.Grid = this.BX.UI.Reaction.Grid || {}, window, BX, BX.UI, BX.UI.Vue3.Components, window, BX.UI.IconSet, BX.UI.Reaction.Item, BX.UI.Reaction.Item.Vue, BX.Vue3.Directives);
//# sourceMappingURL=grid.bundle.js.map
