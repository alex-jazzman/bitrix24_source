import { Type } from 'main.core';
import { BIcon } from 'ui.icon-set.api.vue';
import { mapState } from 'ui.vue3.pinia';

import { FeatureCode } from 'bizprocdesigner.feature';

import { useFeature, useLoc } from '../../../../shared/composables';
import { isPortRulesAllowedBlockType } from '../../../../shared/constants';
import {
	type BaseSettingsSummaryItem,
	type Block,
	type ContentBlock,
	type ContentBlockItem,
} from '../../../../shared/types';
import { NODE_BLOCK_TYPES } from '../../block-registry/types';
// Direct paths, not the barrels of those layers: a barrel re-exports the UI of its layer along with
// the stores, and the neighbour of this row (readable-expression-text) reads the diagram the same way.
import { diagramStore } from '../../../blocks/stores/diagram';
import { isContentBlockPlaceholder } from '../../../blocks/utils/content-block-scope';
import { useCatalogStore } from '../../../catalog/stores/catalog';
import { CONSTRUCTION_TYPES, CONSTRUCTION_LABELS } from '../../constants';
// Direct path, not the barrel of the layer: the barrel has already caught a cycle here.
import {
	CONDITION_CONSTRUCTION_TYPES,
	resolveRuleCollection,
	useNodeSettingsStore,
} from '../../stores/node-settings-store';
import {
	type ConstructionLabels,
	type Construction,
	type NodeSettings,
	type Rule,
	type TRuleCard,
} from '../../types';
import {
	conditionDocumentReadContext,
	evaluateConditionExpressionFieldTitle,
	getConditionFieldFailoverTitle,
	getConditionFieldTitleSignature,
	getConnectedBlocksForConstruction,
	getFilterEntityTitle,
	getVisibleConditionFieldUnresolvedReason,
} from '../../utils';
import { normalizeActionCode } from '../../utils/action-catalog';
// Direct paths, not the barrel of the layer: the barrel has already caught a cycle here.
import { ReadableExpressionText } from '../readable-expression-text/readable-expression-text';
import { SettingsSummary, hasSummaryContent } from '../settings-summary/settings-summary';
import { UnresolvedFieldHint } from '../unresolved-field-hint/unresolved-field-hint';

import './style.css';

function isFieldConstruction({ expression, type }: Construction): boolean
{
	return CONDITION_CONSTRUCTION_TYPES.has(type) && Boolean(expression?.field);
}

// Values typed into the form and not saved yet: the summary of the server describes the last save, so
// it would show what the form no longer holds until the answer of saveRule replaces the construction.
function hasUnsavedFormValues(construction: Construction): boolean
{
	const rawActivityData = construction?.expression?.rawActivityData;

	return Type.isPlainObject(rawActivityData) && Object.keys(rawActivityData).length > 0;
}

/**
 * What the row of an action says about the activity nested in it: the representation the activity
 * declares about itself, and an empty string when it declares none worth showing.
 *
 * The rule asks nothing about the type of the activity - a declaration is drawn whoever made it - and
 * nothing about the substitutions inside the value, which the provider of the declaration has already
 * cleaned. Exported as a function of its own rather than kept in the component: the choice of what the
 * row shows is what the tests of the row are about, while mounting it drags in the whole panel.
 *
 * An empty answer means no element at all rather than an empty one, so a blank declaration - a
 * placeholder of the canvas among them - leaves the row exactly as it is today.
 */
export function getActionContentBlockText(
	construction: Construction,
	contentBlockScope: Object,
	contentBlockProducers: Map<string, Object>,
	contentBlockConsumers: Map<string, Object>,
): string
{
	const activity = construction?.expression?.activityData;
	if (!activity)
	{
		return '';
	}

	if (isContentBlockPlaceholder({ activity }, contentBlockScope, contentBlockProducers, contentBlockConsumers))
	{
		return '';
	}

	// Brought to a string as the other readers of the same key do: the value arrives in the payload,
	// and a number reaching a string method would throw inside the render of the panel.
	return String(activity.ContentBlock?.text ?? '').trim();
}

/**
 * What the row calls the action a construction is bound to. The action the node declares for its
 * relations answers first: a relation input speaks for that one, and the dictionary of the node may
 * well hold another action under the same key. An action the node hands out nothing about is named
 * nothing at all - a resolve of its own must not start inside a render.
 * The key is compared normalized: a construction may store `setfieldactivity` while the dictionary is
 * keyed by the class `CBPSetFieldActivity`. An exact key of the dictionary still answers first.
 * A plain function rather than a method: the answer is decided by the dictionaries of the node alone,
 * and every kind of construction bound to an action reads it the same way.
 */
function resolveActionTitle(nodeSettings: ?NodeSettings, actionId: ?string): string
{
	if (!Type.isStringFilled(actionId))
	{
		return '';
	}

	const normalizedId = normalizeActionCode(actionId);
	const relationAction = nodeSettings?.relationAction;
	if (relationAction && normalizeActionCode(relationAction.id) === normalizedId)
	{
		return relationAction.title;
	}

	const actions = nodeSettings?.actions;
	if (!actions)
	{
		return '';
	}

	if (actions.has(actionId))
	{
		return actions.get(actionId)?.title ?? '';
	}

	for (const [key, action] of actions)
	{
		if (normalizeActionCode(key) === normalizedId)
		{
			return action?.title ?? '';
		}
	}

	return '';
}

// @vue/component
export const NodeSettingsPreview = {
	name: 'NodeSettingsPreview',
	components: { BIcon, ReadableExpressionText, SettingsSummary, UnresolvedFieldHint },
	props:
	{
		/** @type Port */
		port:
		{
			type: Object,
			required: true,
		},
		/** @type Block */
		block:
		{
			type: Object,
			required: true,
		},
		/** @type NodeSettings */
		nodeSettings:
		{
			type: Object,
			required: true,
		},
		/** @type Array<Block> */
		connectedBlocks:
		{
			type: Array,
			required: true,
		},
		// The port set of a node translated to the unified panel is fixed: no delete, no reorder.
		fixedPort:
		{
			type: Boolean,
			default: false,
		},
	},
	emits: ['showConstructions', 'deletePreview'],
	setup(): { getMessage: () => string, isFeatureAvailable: (code: string) => boolean, store: Object }
	{
		const { getMessage } = useLoc();
		const { isFeatureAvailable } = useFeature();

		// The store itself and not a mapped getter: the verdict over the base settings is asked per
		// construction, and a mapped getter of that shape reads no better here than the store does.
		return { getMessage, isFeatureAvailable, store: useNodeSettingsStore() };
	},
	data(): Object
	{
		return {
			expressionFields: {},
			isUnmounted: false,
		};
	},
	computed:
	{
		// The document the conditions of this node are read against: the captions of their fields and the
		// references inside their values alike. The store answers it, not the settings passed in as a
		// prop: the panel keeps a context of its own, updated without the node being saved.
		...mapState(useNodeSettingsStore, ['conditionDocumentType']),
		// Read here rather than handed over by a place of use: the row has two of them, and a value the
		// other one does not pass would take the resolve of a placeholder down with it.
		...mapState(diagramStore, ['contentBlockScope', 'isViewMode']),
		// The row can be neither dragged nor removed where the set of rules is fixed, and in the view of a
		// system template nothing is changed at all.
		isRowFixed(): boolean
		{
			return this.fixedPort || this.isViewMode;
		},
		...mapState(useCatalogStore, ['contentBlockProducers', 'contentBlockConsumers']),
		// The collection the row takes its item from, resolved by the port through the one reading of it
		// there is (resolveRuleCollection): the settings of a relation for a relation port, the rules of
		// the node for everything else - an input port and the reserved rules container of a node without
		// input ports alike, which the transport keeps inside that very collection. Kept as a computed of
		// its own: the context of a construction is built against the same collection, so both read one
		// source.
		settingsItems(): ?Map<string, Rule>
		{
			return resolveRuleCollection(this.nodeSettings, this.port);
		},
		previewItem(): string
		{
			return this.settingsItems?.get(this.port.id);
		},
		/**
		 * True while the rule holds at least one block. Counted off the cards themselves and not off
		 * Rule.isFilled: that flag is a snapshot taken when the payload is loaded and when a save is
		 * merged back, so a node whose settings have never been saved reads as empty and the row of
		 * a node with base settings would show nothing at all.
		 */
		hasContent(): boolean
		{
			return (this.previewItem?.ruleCards ?? []).some(
				(card: TRuleCard) => (card.constructions ?? []).length > 0,
			);
		},
		/**
		 * A node with base settings is named by them and not by the port it keeps them on: the row
		 * shows "General settings" the way it shows a condition or an action, and the caption of the
		 * input would say nothing next to it.
		 */
		hasBaseSettingsBlock(): boolean
		{
			return this.nodeSettings?.availableBlocks?.[NODE_BLOCK_TYPES.BASE_SETTINGS]?.available === true;
		},
		/**
		 * Whether the row names an input and lists what its rule holds. Only a node whose settings the
		 * row stands for as a whole gives that up for the state of its base settings - there the caption
		 * of the input says nothing next to them. A universal node keeps the caption: its rows are its
		 * inputs, and its base settings are one construction inside one of those rules, listed as any
		 * other construction is.
		 */
		namesInput(): boolean
		{
			return this.managesInputs || !this.hasBaseSettingsBlock;
		},
		/**
		 * True while the node declares base settings that have not been added to the rule yet - and only
		 * where the row stands for the settings of the node. A universal node declares them once and
		 * keeps them in one of its rules, so the rows of its other inputs are not missing anything.
		 */
		isBaseSettingsMissing(): boolean
		{
			if (!this.hasBaseSettingsBlock || this.managesInputs)
			{
				return false;
			}

			return !this.cards.some((card: TRuleCard) => (card.constructions ?? []).some(
				(construction: Construction) => construction.type === CONSTRUCTION_TYPES.BASE_SETTINGS,
			));
		},
		/**
		 * Whether the inputs of the node are a list the user works with: only there is the row of a rule
		 * about an input, everywhere else it is about the settings of the node itself.
		 */
		managesInputs(): boolean
		{
			return isPortRulesAllowedBlockType(this.block?.type);
		},
		/**
		 * What a row with nothing in it says. A node the row stands for as a whole has no settings at
		 * all - it declares no base-settings block, so there is nothing to fill in, and "not filled in"
		 * would promise a form that does not exist. An input of a universal node says the very phrase
		 * the full form says of it.
		 */
		emptyRowText(): string
		{
			return this.managesInputs
				? this.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_RULE_ROW_NO_RULES')
				: this.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_PREVIEW_NO_SETTINGS')
			;
		},
		baseSettingsLabel(): string
		{
			return this.getMessage(CONSTRUCTION_LABELS[CONSTRUCTION_TYPES.BASE_SETTINGS]);
		},
		isSummaryAvailable(): boolean
		{
			return this.isFeatureAvailable(FeatureCode.rulesSummary);
		},
		/**
		 * The representation the node declares about itself, as the panel reads it off the block. A
		 * placeholder tells nothing about the settings, so it is not handed to the summary at all: the
		 * row then keeps the verdict it says today.
		 */
		summaryContentBlock(): ?ContentBlock
		{
			const isPlaceholder = isContentBlockPlaceholder(
				this.block,
				this.contentBlockScope,
				this.contentBlockProducers,
				this.contentBlockConsumers,
			);

			return isPlaceholder ? null : this.block?.activity?.ContentBlock;
		},
		summaryItems(): Array<ContentBlockItem>
		{
			return this.summaryContentBlock?.items ?? [];
		},
		summaryText(): string
		{
			return this.summaryContentBlock?.text ?? '';
		},
		/**
		 * Whether the row of the base settings says what the node does instead of whether it is filled in.
		 * The verdict answers "is there anything in this form"; a summary next to it would repeat itself,
		 * so it replaces the verdict rather than joins it. With nothing to say the row stays as it is.
		 */
		isBaseSettingsSummaryShown(): boolean
		{
			return this.isSummaryAvailable && hasSummaryContent(this.summaryItems, this.summaryText);
		},
		constructionLabels(): ConstructionLabels
		{
			return CONSTRUCTION_LABELS;
		},
		groupedConstructionTypes(): { [key: string]: string }
		{
			const { CONDITION, ...rest } = CONSTRUCTION_TYPES;
			const conditionTypes = new Set(Object.values(CONDITION));
			const restTypes = Object.values(rest);

			return [...conditionTypes, ...restTypes].reduce((acc, currentType) => {
				if (conditionTypes.has(currentType))
				{
					return {
						...acc,
						[currentType]: 'condition',
					};
				}

				return {
					...acc,
					[currentType]: currentType,
				};
			}, {});
		},
		ifLabel(): string
		{
			return this.getMessage(CONSTRUCTION_LABELS['condition:if']);
		},
		cards(): Array<TRuleCard>
		{
			return this.previewItem.ruleCards;
		},
		// The caption of every action of the port, read once for a row instead of twice: the markup asks
		// for it to decide the element and then to fill it. Keyed by construction, as the sources of a
		// construction below.
		actionValues(): { [string]: string }
		{
			return Object.fromEntries(
				(this.previewItem?.ruleCards ?? [])
					.flatMap((card: TRuleCard) => card.constructions ?? [])
					.filter(({ type }: Construction) => type === CONSTRUCTION_TYPES.ACTION)
					.map((construction: Construction) => [construction.id, this.getActionValue(construction)]),
			);
		},
		// Each construction together with the card that holds it: the sources of a field are collected per
		// construction, and the card is what the neighbours and the filters are taken from. Read through
		// previewItem rather than through cards(): the watcher below evaluates this on every port,
		// including one without a rule of its own — the port that renders the empty state.
		fieldConstructions(): Array<{ card: TRuleCard, construction: Construction }>
		{
			return (this.previewItem?.ruleCards ?? []).flatMap((card: TRuleCard) => {
				return (card.constructions ?? [])
					.filter((construction: Construction) => isFieldConstruction(construction))
					.map((construction: Construction) => ({ card, construction }));
			});
		},
		/**
		 * The sources of a construction as its own editor sees them — the results of the filters of the card
		 * and the constructions standing before it, not the ancestors of the port alone; otherwise a
		 * reference to a filter result stays technical code on the card while the editor of the same
		 * condition reads it out. Built inside a computed, so the walk over the ancestors is cached until a
		 * dependency changes: the diagram, the cards of the port or the action of a neighbour. A value being
		 * typed in a condition is none of them — the walk reads no `expression.value`.
		 */
		constructionBlocks(): { [string]: Array<Block> }
		{
			return Object.fromEntries(
				this.fieldConstructions.map(({ card, construction }) => [
					construction.id,
					getConnectedBlocksForConstruction(
						this.block,
						this.port.id,
						card,
						construction,
						this.settingsItems,
						// The ancestors of the port are walked once for the whole card: the walk is transitive and
						// reads nothing of a construction, so repeating it per construction only costs the panel.
						this.connectedBlocks,
					),
				]),
			);
		},
		/**
		 * The sources as the editor of the condition reads them: it is rendered without a card of its own, so
		 * it excludes the filters of no card and resolves references this card cannot. A reason that depends
		 * on the set of blocks is decided against this reading, so a source missing here as well is missing
		 * for good.
		 *
		 * One reading for the whole port rather than one per construction: with no card to exclude, neither
		 * the neighbours nor the own package of the node are read — the latter belongs to an action, and only
		 * conditions are signed here — so a construction changes nothing in the answer.
		 */
		widerContextBlocks(): Array<Block>
		{
			return getConnectedBlocksForConstruction(
				this.block,
				this.port.id,
				null,
				null,
				this.settingsItems,
				this.connectedBlocks,
			);
		},
		// The captions depend on the picked fields and on what their sources are named, and on nothing
		// else of a construction, so the rebuild is watched by a signature of exactly that: a deep
		// watcher would fire on every keystroke in a value, and the array of the blocks alone changes
		// its identity on every edit of the diagram. The signature is built here, inside a computed, so
		// that the records of the template data it reads are tracked as dependencies. Each construction is
		// signed against its own sources: the same field reads a different context on a different card.
		// The wider reading is signed as well — the warning is decided by it, and a filter of this very card
		// changing is invisible to the narrower one, so the captions would keep a stale warning behind the
		// `KeepAlive` of the tabs.
		fieldConstructionsSignature(): string
		{
			// The document of the condition opens the signature: the captions are read against it, and it
			// follows the settings form of the node while the panel stays open.
			const constructionSignatures = this.fieldConstructions
				.map(({ construction }) => [
					construction.id,
					getConditionFieldTitleSignature(
						this.constructionBlocks[construction.id],
						[construction.expression.field],
					),
					getConditionFieldTitleSignature(
						this.widerContextBlocks,
						[construction.expression.field],
					),
				].join('|'))
			;

			return [(this.conditionDocumentType ?? []).join(','), ...constructionSignatures].join(';');
		},
	},
	watch:
	{
		fieldConstructionsSignature:
		{
			immediate: true,
			handler: 'rebuildExpressionFields',
		},
	},
	beforeUnmount(): void
	{
		this.isUnmounted = true;
	},
	methods:
	{
		rebuildExpressionFields(): void
		{
			const { fields, pending } = this.evaluateExpressionFields();
			const signature = this.fieldConstructionsSignature;

			this.expressionFields = fields;
			pending?.then(() => this.applyResolvedExpressionFields(signature));
		},
		// Fields of a document arrive after a request: a card changed meanwhile and a component already
		// gone leave the state alone. The signature tells the first apart, exactly as the editor of the
		// condition does: a newer one has already rebuilt the captions and started a pending of its own.
		// The second pass is taken as is — waiting for its own promise would loop over a request that
		// came back without the fields.
		applyResolvedExpressionFields(signature: string): void
		{
			if (this.isUnmounted || this.fieldConstructionsSignature !== signature)
			{
				return;
			}

			this.expressionFields = this.evaluateExpressionFields().fields;
		},
		evaluateExpressionFields(): { fields: Object, pending: Promise<mixed> | null }
		{
			const fields = {};
			const pendings = [];
			for (const { construction } of this.fieldConstructions)
			{
				const { title, pending, unresolved } = evaluateConditionExpressionFieldTitle(
					this.constructionBlocks[construction.id],
					construction.expression.field,
					this.conditionDocumentType,
				);

				fields[construction.id] = {
					title,
					unresolved: getVisibleConditionFieldUnresolvedReason(unresolved, {
						field: construction.expression.field,
						nodeSettings: this.nodeSettings,
						...conditionDocumentReadContext(this.conditionDocumentType),
						widerContextBlocks: this.widerContextBlocks,
					}),
				};
				if (pending)
				{
					pendings.push(pending);
				}
			}

			return {
				fields,
				pending: pendings.length > 0 ? Promise.all(pendings) : null,
			};
		},
		onPreviewClick(): void
		{
			this.$emit('showConstructions');
		},
		onPreviewKeydown(event: KeyboardEvent): void
		{
			if (!this.isViewMode || event.defaultPrevented || event.target !== event.currentTarget)
			{
				return;
			}

			if (event.key === 'Enter' || event.key === ' ')
			{
				event.preventDefault();
				this.onPreviewClick();
			}
		},
		onDeletePreview(): void
		{
			this.$emit('deletePreview');
		},
		getExpressionTitle(construction: Construction): string
		{
			const { expression, id, type } = construction;
			if (type === CONSTRUCTION_TYPES.FILTER)
			{
				// The entity the filter selects, not the word "Object" the label already says. It is read
				// off the committed data of the filter, so nothing is asked of the server for it; a filter
				// with nothing picked yet names nothing and the row says so.
				return getFilterEntityTitle(construction);
			}

			// Base settings bound to an action are described by that action, exactly as a row of an
			// action is: their form is the editor of that action (node-settings-rules.js #base-settings),
			// so the verdict of the form of the node has no source to answer from there. Unbound ones
			// name no action and keep the verdict (isUnboundBaseSettingsConstruction).
			if (type === CONSTRUCTION_TYPES.ACTION || type === CONSTRUCTION_TYPES.BASE_SETTINGS)
			{
				return resolveActionTitle(this.nodeSettings, expression.actionId);
			}

			// The line of a loop is built by the server on save («3 times, every 2 minutes»): the limit and
			// the interval read together, and a loop not saved yet has none and reads as not filled in.
			if (type === CONSTRUCTION_TYPES.LOOP)
			{
				return this.getActionValue(construction);
			}

			if (type === CONSTRUCTION_TYPES.OUTPUT || !expression.field)
			{
				return '';
			}

			// Belt for a construction the map has not caught up with: the raw reference, never a resolve
			// of its own — a request for the fields of a document must not start inside a render.
			return this.expressionFields[id]?.title ?? getConditionFieldFailoverTitle(expression.field);
		},
		getExpressionFieldTitle(construction: Construction): string
		{
			return this.expressionFields[construction.id]?.title ?? '';
		},
		getExpressionUnresolved(construction: Construction): string | null
		{
			return this.expressionFields[construction.id]?.unresolved ?? null;
		},
		/**
		 * Document the references inside the value of a construction are read against. Only a condition is
		 * read against the document of the condition: a filter and an output name the document of the node
		 * itself, as they always did.
		 */
		getExpressionDocumentType(construction: Construction): Array<string> | null
		{
			return CONDITION_CONSTRUCTION_TYPES.has(construction.type) ? this.conditionDocumentType : null;
		},
		/**
		 * A base-settings block with no action of its own - the form of the node itself, host-merged
		 * into it. Only such a block is described by a verdict below: a bound one is rendered by the
		 * editor of its action, which fills no verdict registry, so the row of every relation input
		 * would read "not filled in" for good. The binding is read off the expression, the very way
		 * the slot of the form chooses its editor (node-settings-rules.js #base-settings).
		 */
		isUnboundBaseSettingsConstruction({ expression, type }: Construction): boolean
		{
			return type === CONSTRUCTION_TYPES.BASE_SETTINGS && !Type.isStringFilled(expression?.actionId);
		},
		/**
		 * What the row says about the base settings of the node: whether anything is filled in, and
		 * not what. The values of that form are known to the form alone - it is rendered against the
		 * controls the server hands it, and the short form neither mounts it nor may pay for a request
		 * of its own - so the row answers the one question it can answer from the data.
		 */
		baseSettingsSummary(construction: Construction): string
		{
			// A node with nothing to fill in is neither filled nor unfilled, and the row says so: the
			// phrase answers instead of both.
			if (!this.store.hasBaseSettingsFillableFields(construction, this.block))
			{
				return this.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_BASE_SETTINGS_PREVIEW_NO_FIELDS');
			}

			return this.isBaseSettingsFilled(construction)
				? this.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_BASE_SETTINGS_PREVIEW_FILLED')
				: this.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_RULE_EMPTY');
		},
		isBaseSettingsFilled(construction: Construction): boolean
		{
			return this.store.isBaseSettingsFilled(construction, this.block);
		},
		/**
		 * What the summary of the unbound base settings lists, by the order of its sources: the
		 * representation the node declares about itself, then the summary the server put on the
		 * construction. Nothing at all with `rulesSummary` off - the row keeps its verdict and never reads
		 * the server summary.
		 */
		getBaseSettingsSummaryItems(construction: Construction): Array<ContentBlockItem | BaseSettingsSummaryItem>
		{
			if (!this.isSummaryAvailable)
			{
				return [];
			}

			if (this.isBaseSettingsSummaryShown)
			{
				return this.summaryItems;
			}

			if (hasUnsavedFormValues(construction))
			{
				return [];
			}

			return construction.expression?.summary ?? [];
		},
		isBaseSettingsSummaryShownFor(construction: Construction): boolean
		{
			return this.isBaseSettingsSummaryShown || this.getBaseSettingsSummaryItems(construction).length > 0;
		},
		// The verdict is cut by the width of the card and read whole in the hint, as the caption of an
		// expression or an action is; only with `rulesSummary`, otherwise the row keeps its markup.
		getBaseSettingsVerdictTitle(construction: Construction): ?string
		{
			if (!this.isSummaryAvailable || this.isBaseSettingsSummaryShownFor(construction))
			{
				return null;
			}

			return this.baseSettingsSummary(construction);
		},
		/**
		 * True for a construction that names nothing yet: the label of its type is on the row, and
		 * without this the row would end right after it and read as a glitch rather than as work left
		 * to do.
		 */
		isExpressionEmpty(construction: Construction): boolean
		{
			return !Type.isStringFilled(this.getExpressionTitle(construction))
				&& !Type.isStringFilled(construction.expression?.operator)
				&& !Type.isStringFilled(this.getExpressionValue(construction))
			;
		},
		getExpressionValue({ expression: { value, title }, type }: Construction): string
		{
			if (type === CONSTRUCTION_TYPES.OUTPUT)
			{
				return title;
			}

			if (type === CONSTRUCTION_TYPES.FILTER)
			{
				return '';
			}

			return value;
		},
		/** A condition and an output read their value as an expression; an action and a loop have none. */
		hasReadableValue({ type }: Construction): boolean
		{
			return type !== CONSTRUCTION_TYPES.ACTION && type !== CONSTRUCTION_TYPES.LOOP;
		},
		getActionValue(construction: Construction): string
		{
			return getActionContentBlockText(
				construction,
				this.contentBlockScope,
				this.contentBlockProducers,
				this.contentBlockConsumers,
			);
		},
	},
	template: `
		<div
			class="editor-chart-node-settings-preview"
			:data-test-id="$testId('complexNodeSettingsPreview', port.id)"
			:role="isViewMode ? 'button' : null"
			:tabindex="isViewMode ? 0 : null"
			@click="onPreviewClick"
			@keydown="onPreviewKeydown"
		>
			<BIcon
				v-if="!isRowFixed"
				class="editor-chart-node-settings-preview__dnd-icon"
				:data-test-id="$testId('complexNodeSettingsPreview', port.id, 'drag')"
				:size="20"
				name="drag-m"
				color="#828b95"
			/>
			<span
				v-if="namesInput"
				class="editor-chart-node-settings-preview__title"
			>
				<slot />
			</span>
			<!-- Declared but never added: the row still names the block, so the node reads as one with
			base settings left to fill in rather than as one with nothing at all -->
			<div
				v-if="isBaseSettingsMissing"
				class="editor-chart-node-settings-preview__construction --base-settings"
				:data-test-id="$testId('complexNodeSettingsPreview', port.id, 'base-settings')"
			>
				<span class="editor-chart-node-settings-preview__construction_type">
					{{ baseSettingsLabel }}
				</span>
				<span class="editor-chart-node-settings-preview__expression-part --not-selected">
					{{ getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_RULE_EMPTY') }}
				</span>
			</div>
			<div
				v-else-if="hasContent"
				class="editor-chart-node-settings-preview__card-container"
			>
				<div
					v-for="card in cards"
					:key="card.id"
					class="editor-chart-node-settings-preview__card"
				>
					<div
						v-for="construction in card.constructions"
						:key="construction.id"
						class="editor-chart-node-settings-preview__construction"
						:class="['--' + groupedConstructionTypes[construction.type]]"
						:data-if-indent="ifLabel"
					>
						<span class="editor-chart-node-settings-preview__construction_type">
							{{ getMessage(constructionLabels[construction.type]) }}
						</span>
						<!-- The caption is cut by the width of the card, and the source is what the ellipsis eats
						first: the full text stays available on hover, exactly as in the select of the editor. -->
						<!-- Base settings of the node itself name no expression of their own: the row tells
						what the form holds - the representation the node declares, else the summary the
						server put on the construction (getBaseSettingsSummaryItems) - and otherwise
						whether it is filled in at all (baseSettingsSummary). Bound to an action, they
						name that action and go the way of every other caption below. -->
						<span
							v-if="isUnboundBaseSettingsConstruction(construction)"
							class="editor-chart-node-settings-preview__expression-part"
							:class="{
								'--not-selected': !isBaseSettingsFilled(construction),
								'--ellipsis': Boolean(getBaseSettingsVerdictTitle(construction)),
							}"
							:title="getBaseSettingsVerdictTitle(construction)"
							:data-test-id="$testId('complexNodeSettingsPreview', port.id, construction.id, 'base-settings')"
						>
							<SettingsSummary
								v-if="isBaseSettingsSummaryShownFor(construction)"
								:items="getBaseSettingsSummaryItems(construction)"
								:text="isBaseSettingsSummaryShown ? summaryText : ''"
							/>
							<template v-else>{{ baseSettingsSummary(construction) }}</template>
						</span>
						<span
							v-else-if="isExpressionEmpty(construction)"
							class="editor-chart-node-settings-preview__expression-part --not-selected"
							:data-test-id="$testId('complexNodeSettingsPreview', port.id, construction.id, 'empty')"
						>
							{{ getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_PREVIEW_NOT_SELECTED') }}
						</span>
						<span
							v-else
							class="editor-chart-node-settings-preview__expression-part"
							:title="getExpressionTitle(construction)"
							:data-test-id="$testId('complexNodeSettingsPreview', port.id, construction.id, 'title')"
						>
							{{ getExpressionTitle(construction) }}
						</span>
						<!-- Outside the caption: the ellipsis of the caption would cut the warning away. -->
						<UnresolvedFieldHint
							:unresolved="getExpressionUnresolved(construction)"
							:fieldTitle="getExpressionFieldTitle(construction)"
							:testId="$testId('complexNodeSettingsPreview', port.id, construction.id, 'unresolved')"
						/>
						<span
							v-if="construction.expression.operator"
							class="editor-chart-node-settings-preview__expression-part"
						>
							{{ construction.expression.operator }}
						</span>
						<span
							v-if="hasReadableValue(construction)"
							class="editor-chart-node-settings-preview__expression-part"
						>
							<ReadableExpressionText
								:value="getExpressionValue(construction)"
								:contextBlocks="constructionBlocks[construction.id] ?? connectedBlocks"
								:documentType="getExpressionDocumentType(construction)"
							/>
						</span>
						<!-- The other half of the row of an action: the caption the nested activity gives itself.
						Plain markup rather than the readable text of an expression - the value of a declaration
						carries no substitutions by the contract of its provider. Cut by the width of the card
						exactly as the caption above, so the tail the ellipsis ate is read in the hint. -->
						<span
							v-else-if="actionValues[construction.id]"
							class="editor-chart-node-settings-preview__expression-part"
							:title="actionValues[construction.id]"
							:data-test-id="$testId('complexNodeSettingsPreview', port.id, construction.id, 'value')"
						>
							{{ actionValues[construction.id] }}
						</span>
					</div>
				</div>
			</div>
			<span
				class="editor-chart-node-settings-preview__construction --empty"
				v-else-if="namesInput"
			>
				{{ emptyRowText }}
			</span>
			<div v-if="!isViewMode" class="editor-chart-node-settings-preview__actions">
				<button
					type="button"
					class="editor-chart-node-settings-preview__edit-btn"
					:data-test-id="$testId('complexNodeSettingsPreview', port.id, 'edit')"
					:aria-label="getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_PREVIEW_EDIT_ARIA_LABEL')"
					@click.stop="onPreviewClick"
				>
					<BIcon
						:size="20"
						name="edit-m"
						color="currentColor"
						aria-hidden="true"
					/>
				</button>
				<button
					v-if="!isRowFixed"
					type="button"
					class="editor-chart-node-settings-preview__delete-btn"
					:aria-label="getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_PREVIEW_DELETE_ARIA_LABEL')"
					:data-test-id="$testId('complexNodeSettingsPreview', port.id, 'delete')"
					@click.stop="onDeletePreview"
				>
					<BIcon
						class="editor-chart-node-settings-preview__close-icon"
						name="cross-m"
						:size="20"
						color="currentColor"
						aria-hidden="true"
					/>
				</button>
			</div>
		</div>
	`,
};
