import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { Loc, Type } from 'main.core';
import { UI } from 'ui.notification';
import { hint } from 'ui.vue3.directives.hint';

import { InspectorValueCell } from '../../../inspector-value-cell/inspector-value-cell';
import { OutputSelectionCheckbox } from '../../../output-selection-checkbox/output-selection-checkbox.ts';

import './style.css';

// A leaf without an expression is no source of one: no drag handle and no copy button. The reason
// travels with the item, the leaf itself does not know why its expression is missing.
// @vue/component
export const InspectorSchemeDataItemView = {
	name: 'InspectorSchemeDataItemView',
	components: {
		BIcon,
		InspectorValueCell,
		OutputSelectionCheckbox,
	},
	directives: {
		hint,
	},
	inject: { inspectorFieldActions: { default: null } },
	props: {
		item: {
			/** @type InspectorViewItemData */
			type: Object,
			required: true,
		},
	},
	computed: {
		itemTitle(): string
		{
			return this.item.text;
		},
		dataType(): string
		{
			return this.item.dataType ?? '';
		},
		hasExpression(): boolean
		{
			return Type.isStringFilled(this.item.value);
		},
		isClipboardCopyAvailable(): boolean
		{
			if (!this.hasExpression)
			{
				return false;
			}

			return BX.clipboard?.isCopySupported() ?? false;
		},
		noExpressionHintParams(): ?Object
		{
			const text = this.item.noExpressionHint ?? '';
			if (this.hasExpression || text === '')
			{
				return null;
			}

			return {
				text,
				// hoverable popup: the pointer can reach it and it is not dismissed at once (WCAG 1.4.13)
				interactivity: true,
				popupOptions: { closeByEsc: true, role: 'tooltip' },
			};
		},
		Outline: (): typeof Outline => Outline,
	},
	methods: {
		onCopyClick(): void
		{
			BX.clipboard?.copy(this.item.value ?? '');
			UI.Notification.Center.notify({
				content: Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_DATA_INSPECTOR_COPY_NOTIFICATION'),
				autoHideDelay: 2000,
			});
		},
	},
	template: `
		<div class="inspector-scheme-view__data-item-row">
			<div class="inspector-scheme-view__data-item-title-container">
				<div
					class="inspector-scheme-view__data-item-hoverable"
					:class="{ 'inspector-scheme-view__data-item-drag-source': hasExpression }"
					:data-test-id="hasExpression ? $testId('nodeDataInspectorSchemeDragSource') : null"
					:data-drag-value="hasExpression ? item.value : null"
				>
					<div class="inspector-scheme-view__data-item-title"
						 :title="hasExpression ? itemTitle : null"
						 v-hint="noExpressionHintParams"
					>
						<BIcon
							:class="['inspector-scheme-view__data-item-drag-icon', { '--inactive': !hasExpression }]"
							:name="Outline.DRAG_L"
							:size="16"
						/>
						<span
							class="inspector-scheme-view__data-item-title-text"
							data-testid="bizprocdesigner-node-data-inspector-scheme-item-title"
						>{{ itemTitle }}</span>
					</div>
				</div>
				<component
					v-if="inspectorFieldActions?.props(item)"
					:is="inspectorFieldActions.component"
					v-bind="inspectorFieldActions.props(item)"
				/>
				<div v-if="isClipboardCopyAvailable"
					 class="inspector-scheme-view__data-item-copy-button"
					 @click="onCopyClick"
				>
					<BIcon :name="Outline.COPY" :size="16"/>
				</div>
			</div>
			<span
				class="inspector-scheme-view__data-item-example-value"
				:data-test-id="$testId('nodeDataInspectorSchemeValueCell')"
			>
				<InspectorValueCell
					:data-test-id="$testId('nodeDataInspectorSchemeValueText')"
					:item="item"
				/>
			</span>
			<span 
				class="inspector-scheme-view__data-item-type"
				:title="dataType"
			>
				{{ dataType }}
			</span>
			<OutputSelectionCheckbox
				v-if="item.outputSelection"
				:selection="item.outputSelection"
				:label="itemTitle"
			/>
		</div>
	`,
};
