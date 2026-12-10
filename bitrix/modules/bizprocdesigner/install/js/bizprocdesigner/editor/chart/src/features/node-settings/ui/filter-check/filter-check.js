import { Type } from 'main.core';
import { markRaw } from 'ui.vue3';
import { mapActions, mapState } from 'ui.vue3.pinia';

import { useAppStore } from '../../../../entities/app';
import { diagramStore } from '../../../../entities/blocks';
import { filterIdOf, findPreviousFilterId, isChainedFilter } from '../../../../entities/node-filter-check';
import { useNodeSettingsStore } from '../../../../entities/node-settings/stores/node-settings-store';
import {
	ReadableExpressionText,
} from '../../../../entities/node-settings/ui/readable-expression-text/readable-expression-text';
import {
	ApiError,
	editorAPI,
	type NodeFilterCheckResult,
	type NodeFilterConditionSubstitution,
} from '../../../../shared/api';
import { useLoc } from '../../../../shared/composables';
import { CHECK_SOURCE, useNodeDataInspectorStore } from '../../../../shared/stores/node-data-inspector-store';
import { Loader } from '../../../../shared/ui';
import { copySaveInput } from '../../../../shared/utils/node-save-context.ts';
import { FILTER_RETURN_PROPERTIES_MAP } from '../../../../shared/utils/template-data-provider';

import './style.css';

// @vue/component
export const FilterCheck = {
	name: 'FilterCheck',
	components: {
		Loader,
		ReadableExpressionText,
	},
	props: {
		/** @type Construction */
		construction: {
			type: Object,
			required: true,
		},
		/** @type TRuleCard */
		ruleCard: {
			type: Object,
			required: true,
		},
		blockId: {
			type: String,
			required: true,
		},
		definitionId: {
			type: String,
			default: null,
		},
	},
	setup(): Object
	{
		const { getMessage } = useLoc();

		return { getMessage };
	},
	data(): {
		isChecking: boolean,
		requestId: number,
		resultKey: ?string,
		errorMessage: string,
		substitutions: Array<NodeFilterConditionSubstitution>,
		panelCheck: ?{ templateId: number, expression: string, propertyId: string, context: Object },
		}
	{
		return {
			isChecking: false,
			requestId: 0,
			resultKey: null,
			errorMessage: '',
			substitutions: [],
			panelCheck: null,
		};
	},
	computed: {
		...mapState(diagramStore, ['templateId', 'isReadOnlySurface', 'scopeBlocks']),
		...mapState(useNodeDataInspectorStore, ['foundItems']),
		...mapState(useNodeSettingsStore, ['panelGeneration']),
		isChained(): boolean
		{
			return isChainedFilter(this.ruleCard, this.construction);
		},
		isButtonDisabled(): boolean
		{
			return this.isChained || this.isChecking;
		},
		hintId(): string
		{
			return `editor-chart-node-settings-filter-check-hint-${this.construction.id}`;
		},
		checkKey(): string
		{
			return this.definitionId === null || this.definitionId === undefined
				? `check:${this.blockId}:${this.construction.id}`
				: `check:${JSON.stringify([this.definitionId, this.blockId, this.construction.id])}`
			;
		},
		panelPropertyId(): string
		{
			return `${filterIdOf(this.construction)}_all`;
		},
		panelExpression(): string
		{
			return `{=${this.blockId}:${this.panelPropertyId}}`;
		},
		hasResult(): boolean
		{
			return this.resultKey === this.panelExpression
				&& this.foundItems[this.panelExpression]?.source === CHECK_SOURCE
			;
		},
	},
	watch: {
		checkKey: { handler: 'invalidateCheck', flush: 'sync' },
		construction: { handler: 'invalidateCheck', flush: 'sync' },
		ruleCard: { handler: 'invalidateCheck', flush: 'sync' },
		panelGeneration: { handler: 'invalidateCheck', flush: 'sync' },
		templateId: { handler: 'invalidateCheck', flush: 'sync' },
	},
	beforeUnmount(): void
	{
		this.invalidateCheck();
	},
	methods: {
		...mapActions(useNodeDataInspectorStore, [
			'setCheckResult',
			'startFilterCheck',
			'restoreFoundItems',
			'forgetFoundItems',
			'requestFoundItemsFocus',
			'captureContext',
			'isContextCurrent',
		]),
		...mapActions(useAppStore, ['tryShowDataInspectorPanel']),
		invalidateCheck(): void
		{
			this.restorePanelCheck(this.panelCheck);
			this.requestId++;
			this.isChecking = false;
			this.panelCheck = null;
			this.errorMessage = '';
			this.substitutions = [];
			this.resultKey = null;
		},
		restorePanelCheck(panelCheck: ?Object): void
		{
			if (panelCheck === null || !this.isContextCurrent(panelCheck.context))
			{
				return;
			}

			if (this.isSavedFilterProperty(panelCheck.propertyId))
			{
				void this.restoreFoundItems(panelCheck.templateId, panelCheck.expression);
			}
			else
			{
				this.forgetFoundItems(panelCheck.expression);
			}
		},
		isSavedFilterProperty(propertyId: string): boolean
		{
			const block = this.scopeBlocks.find((candidate) => candidate.id === this.blockId);
			const propertiesMap = block?.activity?.Properties?.[FILTER_RETURN_PROPERTIES_MAP];

			return Type.isPlainObject(propertiesMap) && Object.hasOwn(propertiesMap, propertyId);
		},
		getConditionTitle(substitution: NodeFilterConditionSubstitution): string
		{
			return this.getMessage(
				'BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_FILTER_CHECK_CONDITION',
				{ '#NUMBER#': substitution.condition + 1 },
			);
		},
		onCheck(): void
		{
			if (!this.isButtonDisabled)
			{
				void this.check();
			}
		},
		async check(): Promise<void>
		{
			const requestId = ++this.requestId;
			const panelGeneration = this.panelGeneration;
			const checkKey = this.checkKey;
			const construction = this.construction;
			const ruleCard = this.ruleCard;
			const params = {
				templateId: this.templateId,
				blockId: this.blockId,
				constructionId: construction.id,
				activityData: copySaveInput(construction.expression?.activityData ?? null),
				previousFilterId: findPreviousFilterId(ruleCard, construction),
				definitionId: this.definitionId,
			};
			const isCurrent = () => requestId === this.requestId
				&& panelGeneration === this.panelGeneration
				&& checkKey === this.checkKey
				&& construction === this.construction
				&& ruleCard === this.ruleCard
			;
			this.tryShowDataInspectorPanel();
			const expression = this.panelExpression;
			const panelCheck = markRaw({
				templateId: params.templateId,
				expression,
				propertyId: this.panelPropertyId,
				context: this.captureContext(),
			});
			this.panelCheck = panelCheck;
			this.isChecking = true;
			this.errorMessage = '';
			this.startFilterCheck(expression);
			this.requestFoundItemsFocus(expression);

			try
			{
				const result = await editorAPI.checkNodeFilter(params);
				if (isCurrent() && this.isContextCurrent(panelCheck.context))
				{
					this.applyResult(result, expression);
				}
			}
			catch (error)
			{
				if (isCurrent())
				{
					this.applyRefusal(error);
					this.restorePanelCheck(panelCheck);
					this.panelCheck = null;
				}
			}
			finally
			{
				if (isCurrent())
				{
					this.isChecking = false;
				}
			}
		},
		applyResult(result: NodeFilterCheckResult, expression: string): void
		{
			this.substitutions = result.substitutions;
			this.setCheckResult(expression, result);
			this.resultKey = expression;
		},
		applyRefusal(error: Error): void
		{
			if (!(error instanceof ApiError))
			{
				console.error('Node filter check failed', error);
				this.errorMessage = this.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_FILTER_CHECK_ERROR') ?? '';

				return;
			}

			const serverMessage = error.errors[0]?.message;
			this.errorMessage = Type.isStringFilled(serverMessage)
				? serverMessage
				: (this.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_FILTER_CHECK_ERROR') ?? '')
			;
		},
	},
	template: `
		<div
			v-if="!isReadOnlySurface"
			class="editor-chart-node-settings-filter-check"
			:data-test-id="$testId('filterCheck')"
		>
			<div class="editor-chart-node-settings-filter-check__actions">
				<button
					type="button"
					class="ui-btn ui-btn-xs --air --style-outline-no-accent ui-btn-no-caps"
					:disabled="isButtonDisabled"
					:aria-describedby="isChained ? hintId : null"
					:data-test-id="$testId('filterCheckButton')"
					@click="onCheck"
				>{{ getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_FILTER_CHECK_BUTTON') }}</button>
				<Loader v-if="isChecking" class="editor-chart-node-settings-filter-check__loader"/>
			</div>
			<p
				v-if="isChained"
				:id="hintId"
				class="editor-chart-node-settings-filter-check__hint"
				:data-test-id="$testId('filterCheckChainedHint')"
			>{{ getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_FILTER_CHECK_CHAINED_HINT') }}</p>
			<p
				v-if="errorMessage"
				class="editor-chart-node-settings-filter-check__error"
				role="alert"
				:data-test-id="$testId('filterCheckError')"
			>{{ errorMessage }}</p>
			<div
				v-else-if="hasResult && substitutions.length > 0"
				class="editor-chart-node-settings-filter-check__substitutions"
				:data-test-id="$testId('filterCheckSubstitutions')"
			>
				<div class="editor-chart-node-settings-filter-check__label">
					{{ getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_FILTER_CHECK_SUBSTITUTIONS') }}
				</div>
				<ul class="editor-chart-node-settings-filter-check__conditions">
					<li
						v-for="substitution in substitutions"
						:key="substitution.condition"
						class="editor-chart-node-settings-filter-check__condition"
						:data-test-id="$testId('filterCheckCondition', substitution.condition)"
					>
						<div class="editor-chart-node-settings-filter-check__condition-title">
							{{ getConditionTitle(substitution) }}
						</div>
						<ul class="editor-chart-node-settings-filter-check__expressions">
							<li
								v-for="(expression, index) in substitution.expressions"
								:key="index"
								class="editor-chart-node-settings-filter-check__expression"
							>
								<ReadableExpressionText :value="expression.expression"/>
								<span class="editor-chart-node-settings-filter-check__arrow" aria-hidden="true">→</span>
								<span
									v-if="expression.evaluated"
									class="editor-chart-node-settings-filter-check__value"
								>{{ expression.value }}</span>
								<span
									v-else
									class="editor-chart-node-settings-filter-check__mark"
									:data-test-id="$testId('filterCheckNotEvaluated')"
								>{{ getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_FILTER_CHECK_NOT_EVALUATED') }}</span>
							</li>
						</ul>
						<div class="editor-chart-node-settings-filter-check__condition-value">
							{{ getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_FILTER_CHECK_CONDITION_VALUE') }}
							<span class="editor-chart-node-settings-filter-check__value">{{ substitution.value }}</span>
						</div>
						<div
							v-if="substitution.empty"
							class="editor-chart-node-settings-filter-check__mark --warning"
							:data-test-id="$testId('filterCheckEmptyCondition')"
						>{{ getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_FILTER_CHECK_EMPTY_CONDITION') }}</div>
					</li>
				</ul>
			</div>
		</div>
	`,
};
