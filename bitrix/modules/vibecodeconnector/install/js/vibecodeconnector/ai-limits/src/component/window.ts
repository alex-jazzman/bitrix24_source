import { Loc, Type } from 'main.core';
import { defineComponent, markRaw, type PropType } from 'ui.vue3';
import { ProgressRound, ProgressRoundColor, ProgressRoundStatus } from 'ui.progressround';
import { TextSm, TextXs, Text2Xs, HeadlineSm } from 'ui.system.typography.vue';

import { LimitsLoader } from './limits-loader';
import { type LimitsView } from '../const/types';
import { formatUsedPercent, formatPersonalWindowName } from '../lib/format-limit';
import { formatResetDate, formatResetDuration, formatTileResetDuration, resetTimestamp } from '../lib/window-time';
import './window.css';

export const Window = defineComponent({
	name: 'VibecodeconnectorAiLimitsWindow',
	components: { LimitsLoader, TextSm, TextXs, Text2Xs, HeadlineSm },
	props: {
		scope: { type: String, default: 'personal' },
		window: { type: Object as PropType<LimitsView['windows'][number]>, required: true },
		loading: { type: Boolean, default: false },
		compact: { type: Boolean, default: false },
		historical: { type: Boolean, default: false },
		tile: { type: Boolean, default: false },
		tileSize: { type: Number, default: 60 },
	},
	setup()
	{
		return {
			lifecycle: markRaw({
				ring: null as ProgressRound | null,
				timer: undefined as ReturnType<typeof setTimeout> | undefined,
			}),
		};
	},
	data()
	{
		return { now: Date.now() };
	},
	computed: {
		linear(): boolean
		{
			return this.scope === 'company' && !this.compact;
		},
		displayName(): string
		{
			if (this.scope === 'personal')
			{
				return formatPersonalWindowName(this.window);
			}

			return this.message(`RESET_WINDOW_${this.window.id.toUpperCase()}`) || this.window.name || this.window.id;
		},
		percent(): number | null
		{
			return Type.isNumber(this.window.usedPercent) && Number.isFinite(this.window.usedPercent)
				? this.window.usedPercent : null;
		},
		visualPercent(): number | null
		{
			return Type.isNull(this.percent) ? null : Math.max(0, Math.min(100, this.percent));
		},
		level(): 'normal' | 'warning' | 'exhausted' | 'unavailable'
		{
			if (Type.isNull(this.percent))
			{
				return 'unavailable';
			}

			if (this.historical) { return 'normal'; }

			return this.window.status;
		},
		ringColor(): string
		{
			return {
				normal: ProgressRoundColor.PRIMARY,
				unavailable: ProgressRoundColor.PRIMARY,
				warning: ProgressRoundColor.WARNING,
				exhausted: ProgressRoundColor.DANGER,
			}[this.level] ?? ProgressRoundColor.PRIMARY;
		},
		status(): string
		{
			if (this.historical) { return ''; }
			const key = {
				normal: 'NORMAL',
				warning: 'WARNING',
				unavailable: 'UNAVAILABLE',
				exhausted: this.window.isBlocking ? 'EXHAUSTED' : 'EXHAUSTED_CONTINUES',
			}[this.level];

			return this.message(key);
		},
		accessibleName(): string
		{
			return this.message(
				this.scope === 'company' ? 'COMPANY_WINDOW_ARIA' : 'WINDOW_ARIA',
				{ '#WINDOW_NAME#': this.displayName },
			);
		},
		accessibleValue(): string
		{
			if (this.historical) { return this.percentText; }
			const key = {
				normal: 'STATUS_ARIA',
				unavailable: 'UNAVAILABLE',
				warning: 'STATUS_WARNING_ARIA',
				exhausted: this.window.isBlocking ? 'STATUS_EXHAUSTED_ARIA' : 'STATUS_CONTINUES_ARIA',
			}[this.level];

			return this.message(key ?? 'STATUS_ARIA', {
				'#WINDOW_NAME#': this.displayName, '#PERCENT#': this.formattedPercent,
			});
		},
		formattedPercent(): string
		{
			return formatUsedPercent(this.percent);
		},
		percentText(): string
		{
			return this.message(this.compact || this.tile ? 'WINDOW_PERCENT' : 'PERCENT', {
				'#PERCENT#': this.formattedPercent,
			});
		},
		resetTime(): number | null
		{
			return this.historical ? null : resetTimestamp(this.window.resetAt);
		},
		absoluteReset(): string | null
		{
			return Type.isNull(this.resetTime) ? null
				: this.message('RESET_AT', { '#DATE#': formatResetDate(this.resetTime) });
		},
		tileReset(): string | null
		{
			return Type.isNull(this.resetTime) ? null : this.message('WINDOW_RESET_IN', {
				'#DURATION#': formatTileResetDuration(this.resetTime, this.now),
			});
		},
		relativeReset(): string | null
		{
			if (Type.isNull(this.resetTime) || this.resetTime <= this.now)
			{
				return null;
			}

			const key = !this.linear && this.level === 'exhausted' && this.window.isBlocking
				? 'AVAILABLE_IN' : 'RESET_IN';
			const formatDuration = this.scope === 'company' ? formatTileResetDuration : formatResetDuration;

			return this.message(key, { '#DURATION#': formatDuration(this.resetTime, this.now) });
		},
	},
	watch: {
		linear(): void { void this.$nextTick(() => this.renderRing()); },
		visualPercent(): void { this.renderRing(); },
		ringColor(): void { this.renderRing(); },
		resetTime(): void { this.scheduleClock(); },
		compact(): void { this.renderRing(); this.scheduleClock(); },
		tile(): void { this.renderRing(); },
		tileSize(): void { this.renderRing(); },
	},
	mounted(): void
	{
		this.renderRing();
		this.scheduleClock();
	},
	beforeUnmount(): void
	{
		this.lifecycle.ring?.destroy();
		this.lifecycle.ring = null;
		clearTimeout(this.lifecycle.timer);
	},
	methods: {
		message(key: string, replacements: Record<string, string> = {}): string
		{
			return Loc.getMessage(`VIBECODECONNECTOR_AI_LIMITS_${key}`, replacements) ?? '';
		},
		renderRing(): void
		{
			this.lifecycle.ring?.destroy();
			this.lifecycle.ring = null;
			if (this.linear || Type.isNull(this.visualPercent))
			{
				return;
			}

			// Construct finished arcs directly: update(100) queues an uncancellable callback in ProgressRound.
			this.lifecycle.ring = new ProgressRound({
				value: this.visualPercent,
				maxValue: 100,
				width: this.compact ? 52 : (this.tile ? this.tileSize : 84),
				lineSize: this.compact ? 4 : (this.tile ? 5 : 8),
				color: this.ringColor,
				statusType: ProgressRoundStatus.NONE,
				useAirDesign: true,
				textBefore: '',
				textAfter: '',
				colorTrack: '',
				colorBar: '',
				fill: false,
				finished: false,
				rotation: false,
			});
			this.lifecycle.ring.renderTo(this.$refs.ring as HTMLElement);
		},
		scheduleClock(): void
		{
			clearTimeout(this.lifecycle.timer);
			this.lifecycle.timer = undefined;
			this.now = Date.now();
			if (!this.compact && !Type.isNull(this.resetTime) && this.resetTime > this.now)
			{
				this.lifecycle.timer = setTimeout(() => this.scheduleClock(), Math.min(60000, this.resetTime - this.now));
			}
		},
	},
	template: `
		<div class="vibecodeconnector-ai-limits-window"
			:class="['--' + level, { '--compact': compact, '--linear': linear, '--tile': tile }]" :aria-busy="loading">
			<template v-if="linear">
				<div class="vibecodeconnector-ai-limits-window__heading">
					<TextSm tag="div" accent>{{ displayName }}</TextSm>
					<TextSm v-if="visualPercent !== null" tag="div">{{ percentText }}</TextSm>
				</div>
				<div class="vibecodeconnector-ai-limits-window__track"
					:role="visualPercent === null ? null : 'progressbar'" :aria-label="accessibleName"
					:aria-valuemin="visualPercent === null ? null : 0" :aria-valuemax="visualPercent === null ? null : 100"
					:aria-valuenow="visualPercent" :aria-valuetext="visualPercent === null ? null : accessibleValue">
					<div v-if="visualPercent !== null" class="vibecodeconnector-ai-limits-window__bar"
						:style="{ width: visualPercent + '%' }"/>
				</div>
			</template>
			<TextSm v-if="!compact && !linear && !tile" tag="div">{{ displayName }}</TextSm>
			<div v-if="!linear" class="vibecodeconnector-ai-limits-window__indicator"
				:style="tile ? { '--vibecodeconnector-ai-limits-tile-size': tileSize + 'px' } : null">
				<div ref="ring" aria-hidden="true"/>
				<div v-if="visualPercent !== null" role="progressbar" :aria-label="accessibleName"
					aria-valuemin="0" aria-valuemax="100" :aria-valuenow="visualPercent"
					:aria-valuetext="accessibleValue">
					<TextXs v-if="compact">{{ percentText }}</TextXs>
					<TextSm v-else-if="tile" accent>{{ percentText }}</TextSm>
					<HeadlineSm v-else>{{ percentText }}</HeadlineSm>
				</div>
			</div>
			<TextXs v-if="compact" tag="span">{{ displayName }}</TextXs>
			<TextSm v-if="tile" tag="div">{{ displayName }}</TextSm>
			<TextXs v-if="compact && visualPercent === null" tag="span">{{ status }}</TextXs>
			<LimitsLoader v-if="!compact && loading && visualPercent === null" :size="24"/>
			<div v-if="linear && (relativeReset || visualPercent === null || (level === 'exhausted' && !window.isBlocking))"
				class="vibecodeconnector-ai-limits-window__footer">
				<TextXs v-if="!loading && (visualPercent === null || (level === 'exhausted' && !window.isBlocking))"
					tag="div" class="vibecodeconnector-ai-limits-window__status">{{ status }}</TextXs>
				<Text2Xs v-if="relativeReset" tag="time" :datetime="window.resetAt" :title="absoluteReset"
					class="vibecodeconnector-ai-limits-window__countdown">{{ relativeReset }}</Text2Xs>
			</div>
			<TextSm v-if="!compact && !linear && (!tile || visualPercent === null || level === 'exhausted')
				&& (!loading || visualPercent !== null)" tag="div"
				class="vibecodeconnector-ai-limits-window__status">{{ status }}</TextSm>
			<TextXs v-if="!compact && !linear && !tile && relativeReset" tag="div"
				class="vibecodeconnector-ai-limits-window__countdown">{{ relativeReset }}</TextXs>
			<Text2Xs v-if="!compact && !linear && tile && tileReset" tag="time"
				class="vibecodeconnector-ai-limits-window__tile-reset"
				:datetime="window.resetAt" :title="absoluteReset">{{ tileReset }}</Text2Xs>
			<TextXs v-if="!compact && !linear && !tile && absoluteReset" tag="time"
				:datetime="window.resetAt" :title="absoluteReset">{{ absoluteReset }}</TextXs>
		</div>
	`,
});
