import { Type } from 'main.core';
import { computed } from 'ui.vue3';
import { mapState } from 'ui.vue3.pinia';

import { type ActivityData, type ActivityProperty, type Block } from '../../../../shared/types';
import { diagramStore } from '../../../blocks/stores/diagram';
import { getActivitySourceTitle } from '../../utils/activity-source-title';
import {
	type ExpressionRefToken,
	type ExpressionToken,
	buildExpressionTokens,
	expressionTokenLabel,
	expressionTokenUnresolvedHint,
	getActivityReturnProperties,
	tokenSectionClass,
} from '../../utils/readable-expressions';

import './style.css';

type ActivityExpressionSource = {
	name: string,
	title: ?string,
	returnProperties: Array<ActivityProperty>,
	children: Array<?ActivityExpressionSource>,
};

type BlockExpressionSource = {
	id: string,
	nodeTitle: ?string,
	activity: ?ActivityExpressionSource,
};

function getActivityExpressionSource(activity: ?ActivityData): ?ActivityExpressionSource
{
	if (!activity)
	{
		return null;
	}

	return {
		name: activity.Name,
		title: getActivitySourceTitle(activity),
		returnProperties: getActivityReturnProperties(activity),
		children: (activity.Children ?? []).map((child) => getActivityExpressionSource(child)),
	};
}

function getExpressionSources(blocks: Array<Block>): Array<BlockExpressionSource>
{
	return blocks.map((block: Block) => ({
		id: block.id,
		nodeTitle: block.node?.title,
		activity: getActivityExpressionSource(block.activity),
	}));
}

/**
 * A preview is created per construction, and they read the same arrays of blocks: the blocks of the
 * diagram for every one of them, one context for every construction of a card. The snapshot of an array
 * is therefore built once for all its readers - a `computed` keeps it until something it read changes,
 * exactly as the computed of a component would, and the WeakMap lets it go together with the array.
 */
const sourcesByBlocks: WeakMap<Array<Block>, Object> = new WeakMap();

function getSharedExpressionSources(blocks: ?Array<Block>): Array<BlockExpressionSource>
{
	if (!Type.isArrayFilled(blocks))
	{
		return [];
	}

	let sources = sourcesByBlocks.get(blocks);
	if (!sources)
	{
		sources = computed(() => getExpressionSources(blocks));
		sourcesByBlocks.set(blocks, sources);
	}

	return sources.value;
}

/**
 * Read-only rendering of a value with references. Tokens carry no handlers and no focus of their
 * own: a click on them reaches the preview card, exactly as a click on the plain text does.
 */
// @vue/component
export const ReadableExpressionText = {
	name: 'ReadableExpressionText',
	props:
	{
		value:
		{
			type: String,
			default: '',
		},
		/** @type Array<Block> */
		contextBlocks:
		{
			type: Array,
			default: null,
		},
		/**
		 * @type Array<string>
		 * Document the `Document` object of this very value addresses, when the place of use reads one of
		 * its own: the value of a condition is read against the document that condition is decided on.
		 * Left out, the references resolve against the document the node itself addresses.
		 */
		documentType:
		{
			type: Array,
			default: null,
		},
		// Whether the whole text goes into a `title` hint of its own. Asked for by a place of use that
		// cuts the text with an ellipsis, where the hint is the only way to read the tail.
		withTitle:
		{
			type: Boolean,
			default: false,
		},
	},
	data(): { tokens: Array<ExpressionToken>, isUnmounted: boolean }
	{
		return {
			tokens: [],
			isUnmounted: false,
		};
	},
	computed:
	{
		...mapState(diagramStore, ['blocks', 'template']),
		// Titles of the sources alone: a deep watcher over every block of the diagram would be walked
		// on each of its changes for nothing.
		expressionSources(): Array<BlockExpressionSource>
		{
			return [
				...getSharedExpressionSources(this.contextBlocks),
				...getSharedExpressionSources(this.blocks),
			];
		},
		tokensInputSignature(): string
		{
			const { VARIABLES, CONSTANTS, PARAMETERS } = this.template;

			return JSON.stringify([
				this.value,
				this.documentType,
				this.expressionSources,
				VARIABLES,
				CONSTANTS,
				PARAMETERS,
			]);
		},
		// Built out of the rendered tokens: a hint must never fall back to the raw notation of a reference.
		titleText(): string | null
		{
			if (!this.withTitle)
			{
				return null;
			}

			const text = this.tokens
				.map((token: ExpressionToken) => (token.kind === 'ref' ? expressionTokenLabel(token) : token.text))
				.join('')
			;

			return text === '' ? null : text;
		},
	},
	watch:
	{
		tokensInputSignature:
		{
			immediate: true,
			handler: 'rebuildTokens',
		},
	},
	beforeUnmount(): void
	{
		this.isUnmounted = true;
	},
	methods:
	{
		rebuildTokens(): void
		{
			const { value, contextBlocks, documentType } = this;
			const { tokens, pending } = buildExpressionTokens(value, contextBlocks, documentType);

			this.tokens = tokens;
			pending?.then(() => this.applyResolvedTokens(value));
		},
		// Fields of a document arrive after a request: a value replaced meanwhile and a component
		// already gone leave the state alone. The second pass is taken as is — waiting for its own
		// promise would loop over a request that came back without the fields.
		applyResolvedTokens(value: string): void
		{
			if (this.isUnmounted || this.value !== value)
			{
				return;
			}

			this.tokens = buildExpressionTokens(value, this.contextBlocks, this.documentType).tokens;
		},
		getTokenLabel(token: ExpressionRefToken): string
		{
			return expressionTokenLabel(token);
		},
		getTokenClass(token: ExpressionRefToken): Array<string>
		{
			return [tokenSectionClass(token), token.unresolved === null ? '' : 'bxr-unknown'];
		},
		getTokenTitle(token: ExpressionRefToken): string | null
		{
			return expressionTokenUnresolvedHint(token);
		},
	},
	template: `
		<span
			class="editor-chart-readable-expression-text"
			:title="titleText"
			data-testid="bizprocdesigner-readable-expression-text"
		>
			<template v-for="(token, index) in tokens" :key="index">
				<span
					v-if="token.kind === 'ref'"
					class="bxr-tok"
					:class="getTokenClass(token)"
					:title="getTokenTitle(token)"
					data-testid="bizprocdesigner-readable-expression-token"
				>{{ getTokenLabel(token) }}</span>
				<template v-else>{{ token.text }}</template>
			</template>
		</span>
	`,
};
