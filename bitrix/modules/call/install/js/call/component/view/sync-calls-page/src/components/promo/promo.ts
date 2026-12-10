import { defineComponent, useId } from 'ui.vue3';

import { type LocFunction } from 'call.plugin.loc';

import { type BrandAccentParts, splitBrandAccent, stripBrandAccentMarkers } from './brand-accent';

import '../../css/promo.css';

type PromoFeature = {
	id: string;
	text: string;
};

const FEATURE_PHRASES = {
	simple: 'CALL_SYNC_CALLS_PROMO_FEATURE_SIMPLE',
	secure: 'CALL_SYNC_CALLS_PROMO_FEATURE_SECURE',
	ai: 'CALL_SYNC_CALLS_PROMO_FEATURE_AI',
	team: 'CALL_SYNC_CALLS_PROMO_FEATURE_TEAM',
} as const;

export const Promo = defineComponent({
	name: 'CallSyncCallsPromo',
	inject: {
		loc: {
			default:
				(): LocFunction => (key: string): string => key,
		},
	},
	// The block takes focus as a whole, so it has to name itself. The name is a reference to the title
	// it already draws; the id comes from useId(): a literal would repeat with a second copy of the block.
	setup(): { titleId: string }
	{
		return { titleId: useId() };
	},
	computed: {
		titlePhrase(): string
		{
			return this.getMessage('CALL_SYNC_CALLS_PROMO_TITLE');
		},
		titleParts(): BrandAccentParts | null
		{
			return splitBrandAccent(this.titlePhrase);
		},
		plainTitle(): string
		{
			return stripBrandAccentMarkers(this.titlePhrase);
		},
		features(): PromoFeature[]
		{
			return Object.entries(FEATURE_PHRASES).map(([id, phrase]: [string, string]): PromoFeature => {
				return { id, text: this.getMessage(phrase) };
			});
		},
	},
	methods: {
		getMessage(messageId: string): string
		{
			return (this.loc as LocFunction)(messageId);
		},
	},
	// The parts of the title stand next to each other with no whitespace between them: the template
	// compiler would turn a line break there into a space inside the word.
	//
	// The block scrolls once its content stops fitting, and nothing inside it takes focus, so without
	// a stop of its own the hidden part is out of reach of the keyboard.
	template: /* HTML */ `
		<div
			class="call-sync-calls-promo"
			data-testid="call-sync-calls-promo"
			tabindex="0"
			role="region"
			:aria-labelledby="titleId"
		>
			<div class="call-sync-calls-promo__content">
				<h2 :id="titleId" class="call-sync-calls-promo__title" data-testid="call-sync-calls-promo-title">
					<template v-if="titleParts">{{ titleParts.before }}<span
						class="call-sync-calls-promo__brand"
						data-testid="call-sync-calls-promo-brand"
					>{{ titleParts.accent }}</span>{{ titleParts.after }}</template>
					<template v-else>{{ plainTitle }}</template>
				</h2>
				<div class="call-sync-calls-promo__body">
					<ul class="call-sync-calls-promo__features" data-testid="call-sync-calls-promo-features">
						<li
							v-for="feature in features"
							:key="feature.id"
							class="call-sync-calls-promo-feature"
							:data-testid="'call-sync-calls-promo-feature-' + feature.id"
						>
							<span class="call-sync-calls-promo-feature__icon" :class="'--' + feature.id"></span>
							<span class="call-sync-calls-promo-feature__text">{{ feature.text }}</span>
						</li>
					</ul>
					<div
						class="call-sync-calls-promo__illustration"
						data-testid="call-sync-calls-promo-illustration"
					></div>
				</div>
			</div>
		</div>
	`,
});
