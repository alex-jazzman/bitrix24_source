import { type BaseSettingsSummaryItem, type ContentBlockItem } from '../../../../shared/types';
import { useLoc } from '../../../../shared/composables';
import { ReadableExpressionText } from '../readable-expression-text/readable-expression-text';
import { UnresolvedFieldHint } from '../unresolved-field-hint/unresolved-field-hint';

import './style.css';

/**
 * Whether a representation gives the summary anything to draw. The rule of what counts as content
 * belongs to the component and is exported only so that a place of use can lay out the row around a
 * summary it cannot measure yet - never to be restated there.
 */
export function hasSummaryContent(items: ?Array<ContentBlockItem | BaseSettingsSummaryItem>, text: ?string): boolean
{
	return (items ?? []).length > 0 || (text ?? '').trim() !== '';
}

const ITEM_STATES = Object.freeze({
	VALUE: 'value',
	UNRESOLVED: 'unresolved',
	RUNTIME: 'runtime',
});

const UNRESOLVED_REASON = 'summaryValue';

/**
 * Read-only summary of what a node is configured to do: the labelled values of its representation,
 * or the joined string of the same representation when there are none.
 *
 * The whole choice of what to draw lives here, so a place of use hands over both halves of the
 * representation and nothing else. The component knows about neither node types nor constructions:
 * it renders what it was given, and renders nothing at all when there is nothing to say. It reads
 * neither store nor API of its own: resolving the references of a value is left to
 * `ReadableExpressionText`, the same way the title of the row does it. That component carries the
 * hint of the text as well, so the tail the ellipsis ate is read the way the text itself reads.
 *
 * An item of the server summary of the base settings may carry no label (it names itself) and a
 * `state`: an `unresolved` value is shown by its resolved part, a placeholder and a warning instead of
 * the raw identifiers, a `runtime` one by a caption. An item without a state is a plain value.
 */
// @vue/component
export const SettingsSummary = {
	name: 'SettingsSummary',
	components: { ReadableExpressionText, UnresolvedFieldHint },
	props:
	{
		/** @type Array<ContentBlockItem | BaseSettingsSummaryItem> */
		items:
		{
			type: Array,
			default: () => [],
		},
		text:
		{
			type: String,
			default: '',
		},
	},
	setup(): { getMessage: () => string }
	{
		const { getMessage } = useLoc();

		return { getMessage };
	},
	computed:
	{
		// An empty list means the same as no list at all, so an activity that resolved no labelled
		// value still falls back to the joined string instead of leaving an empty row behind.
		labelledItems(): Array<ContentBlockItem | BaseSettingsSummaryItem>
		{
			return this.items ?? [];
		},
		// Normalized here rather than by the place of use: the component is meant to be reused, and a
		// string of blanks would otherwise count as content and leave a row with a gap and nothing in it.
		fallbackText(): string
		{
			return (this.text ?? '').trim();
		},
		hasContent(): boolean
		{
			return hasSummaryContent(this.items, this.text);
		},
		unavailableText(): string
		{
			return this.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_SUMMARY_UNAVAILABLE') ?? '';
		},
		runtimeText(): string
		{
			return this.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_SUMMARY_RUNTIME_VALUE') ?? '';
		},
	},
	methods:
	{
		getValueTestId(index: number): string
		{
			return this.$testId('settingsSummaryValue', String(index));
		},
		hasLabel(item: ContentBlockItem | BaseSettingsSummaryItem): boolean
		{
			return (item.label ?? '') !== '';
		},
		isRuntime(item: ContentBlockItem | BaseSettingsSummaryItem): boolean
		{
			return item.state === ITEM_STATES.RUNTIME;
		},
		isUnresolved(item: ContentBlockItem | BaseSettingsSummaryItem): boolean
		{
			return item.state === ITEM_STATES.UNRESOLVED;
		},
		// A lost value keeps only what still resolves: the rest is the placeholder, never the raw ids.
		hasReadableValue(item: ContentBlockItem | BaseSettingsSummaryItem): boolean
		{
			return !this.isUnresolved(item) || (item.value ?? '') !== '';
		},
	},
	unresolvedReason: UNRESOLVED_REASON,
	template: `
		<div
			v-if="hasContent"
			class="editor-chart-settings-summary"
			:data-test-id="$testId('settingsSummary')"
		>
			<template v-if="labelledItems.length > 0">
				<!-- The label names the value and is never cut: the ellipsis eats the value, and the
				full text stays on hover, exactly as in the preview of a complex node. -->
				<div
					v-for="(item, index) in labelledItems"
					:key="index"
					class="editor-chart-settings-summary__item"
				>
					<span
						v-if="hasLabel(item)"
						class="editor-chart-settings-summary__label"
					>{{ item.label }}:</span>
					<span
						v-if="isRuntime(item)"
						class="editor-chart-settings-summary__value"
						:title="runtimeText"
						:data-test-id="getValueTestId(index)"
					>{{ runtimeText }}</span>
					<template v-else>
						<ReadableExpressionText
							v-if="hasReadableValue(item)"
							class="editor-chart-settings-summary__value"
							:value="item.value"
							:data-test-id="getValueTestId(index)"
							:withTitle="true"
						/>
						<!-- The same separator the server puts between the values: without it the placeholder
						reads as a predicate of the value. -->
						<span
							v-if="isUnresolved(item) && hasReadableValue(item)"
							class="editor-chart-settings-summary__separator"
						>,</span>
						<span
							v-if="isUnresolved(item)"
							class="editor-chart-settings-summary__value --not-selected"
							:title="unavailableText"
							:data-test-id="$testId('settingsSummaryUnavailable', String(index))"
						>{{ unavailableText }}</span>
						<!-- Outside the value: the ellipsis of the value would cut the warning away. -->
						<UnresolvedFieldHint
							v-if="isUnresolved(item)"
							:unresolved="$options.unresolvedReason"
							:fieldTitle="item.label"
							:testId="$testId('settingsSummaryUnresolved', String(index))"
						/>
					</template>
				</div>
			</template>
			<ReadableExpressionText
				v-else
				class="editor-chart-settings-summary__value"
				:value="fallbackText"
				:data-test-id="$testId('settingsSummaryText')"
				:withTitle="true"
			/>
		</div>
	`,
};
