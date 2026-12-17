import 'ui.design-tokens.air';

import { Loc, Type } from 'main.core';
import { AirSwitcherStyle, SwitcherSize, type SwitcherOptions } from 'ui.switcher';
import { type PropType } from 'ui.vue3';
import { Switcher } from 'ui.vue3.components.switcher';

import { ReactionTile } from './components/reaction-tile';

import './css/grid.css';

const WAVE_STEP_DURATION = 20;
const REACTION_TRANSITION_DURATION = 150;

type WaveDirection = 'enable' | 'disable';

type ReactionGridData = {
	waveDirection: WaveDirection | null,
	waveTimer: ReturnType<typeof setTimeout> | null,
};

type ReactionGridInstance = ReactionGridData & {
	reactions: string[],
	selected: string[],
	locked: string[],
	disabled: boolean,
	lockedHint: string,
	allReactionsLabel: string,
	lockedSet: Set<string>,
	selectedSet: Set<string>,
	areAllSelected: boolean,
	waveDuration: number,
	toggleAllLabel: string,
	emitSelected(reactions: Set<string>): void,
	startWave(direction: WaveDirection): void,
	stopWave(): void,
	$emit: (event: 'update:selected', selected: string[]) => void,
};

// @vue/component
export const ReactionGrid = {
	name: 'ReactionGrid',
	components: {
		ReactionTile,
		Switcher,
	},
	props: {
		reactions: {
			type: Array as PropType<string[]>,
			required: true,
		},
		selected: {
			type: Array as PropType<string[]>,
			required: true,
		},
		locked: {
			type: Array as PropType<string[]>,
			default: (): string[] => [],
		},
		disabled: {
			type: Boolean,
			default: false,
		},
		lockedHint: {
			type: String,
			default: '',
		},
		allReactionsLabel: {
			type: String,
			default: '',
		},
	},
	emits: ['update:selected'],
	data(): ReactionGridData
	{
		return {
			waveDirection: null,
			waveTimer: null,
		};
	},
	computed: {
		lockedSet(this: ReactionGridInstance): Set<string>
		{
			return new Set(this.locked);
		},
		selectedSet(this: ReactionGridInstance): Set<string>
		{
			const selected = new Set(this.selected);

			return new Set(this.reactions.filter((reaction) => {
				return this.lockedSet.has(reaction) || selected.has(reaction);
			}));
		},
		areAllSelected(this: ReactionGridInstance): boolean
		{
			return this.reactions.every((reaction) => this.selectedSet.has(reaction));
		},
		waveDuration(this: ReactionGridInstance): number
		{
			return (this.reactions.length - 1) * WAVE_STEP_DURATION + REACTION_TRANSITION_DURATION;
		},
		waveStyle(): Record<string, string>
		{
			return {
				'--reaction-wave-step-duration': `${WAVE_STEP_DURATION}ms`,
				'--reaction-transition-duration': `${REACTION_TRANSITION_DURATION}ms`,
			};
		},
		toggleAllLabel(this: ReactionGridInstance): string
		{
			return this.allReactionsLabel || (Loc.getMessage('UI_REACTION_GRID_ALL') ?? '');
		},
		switcherOptions(this: ReactionGridInstance): SwitcherOptions
		{
			return {
				size: SwitcherSize.large,
				style: AirSwitcherStyle.SOLID,
				showStateTitle: false,
				useAirDesign: true,
				accessible: true,
				ariaLabel: this.toggleAllLabel,
			};
		},
	},
	watch: {
		disabled(this: ReactionGridInstance, isDisabled: boolean): void
		{
			if (isDisabled)
			{
				this.stopWave();
			}
		},
	},
	beforeUnmount(this: ReactionGridInstance): void
	{
		this.stopWave();
	},
	methods: {
		emitSelected(this: ReactionGridInstance, reactions: Set<string>): void
		{
			if (this.disabled)
			{
				return;
			}

			const nextSelected = this.reactions.filter((reaction) => {
				return this.lockedSet.has(reaction) || reactions.has(reaction);
			});

			this.$emit('update:selected', nextSelected);
		},
		onReactionToggle(this: ReactionGridInstance, reaction: string): void
		{
			if (this.disabled || this.lockedSet.has(reaction))
			{
				return;
			}

			this.stopWave();

			const nextSelected = new Set(this.selectedSet);
			if (nextSelected.has(reaction))
			{
				nextSelected.delete(reaction);
			}
			else
			{
				nextSelected.add(reaction);
			}

			this.emitSelected(nextSelected);
		},
		onToggleAllReactions(this: ReactionGridInstance): void
		{
			if (this.disabled)
			{
				return;
			}

			const isTurningOff = this.areAllSelected;

			this.startWave(isTurningOff ? 'disable' : 'enable');
			this.emitSelected(isTurningOff ? new Set() : new Set(this.reactions));
		},
		startWave(this: ReactionGridInstance, direction: WaveDirection): void
		{
			this.stopWave();

			this.waveDirection = direction;
			this.waveTimer = setTimeout(() => {
				this.waveDirection = null;
				this.waveTimer = null;
			}, this.waveDuration);
		},
		stopWave(this: ReactionGridInstance): void
		{
			if (!Type.isNull(this.waveTimer))
			{
				clearTimeout(this.waveTimer);
			}

			this.waveDirection = null;
			this.waveTimer = null;
		},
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
	`,
};
