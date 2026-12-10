import { Loc, Type } from 'main.core';
import { defineComponent } from 'ui.vue3';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { TextSm, TextMd, TextXs, Text2Xs } from 'ui.system.typography.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { diagramStore } from '../../../../entities/blocks';
import { DataTypeLabelMap } from '../../../../entities/node-data-inspector';
import { useTemplateBlocksStore } from '../../../../entities/template-blocks/stores/template-blocks.ts';
import { useLoc } from '../../../../shared/composables';
import { useContractWindowStore } from '../../model/contract-window-store.ts';

import '../../../../shared/styles/template-block-visual.css';
import './scope-bar.css';

// @vue/component
export const ScopeBar = defineComponent({
	name: 'TemplateBlockScopeBar',
	components: { UiButton, TextSm, TextMd, TextXs, Text2Xs, BIcon },
	setup()
	{
		const { getMessage } = useLoc();

		return {
			getMessage,
			diagram: diagramStore(),
			definitions: useTemplateBlocksStore(),
			contractWindow: useContractWindowStore(),
			AirButtonStyle,
			ButtonSize,
			Outline,
			DataTypeLabelMap,
		};
	},
	computed: {
		definition()
		{
			return this.definitions.getDefinition(this.diagram.templateBlockScope?.definitionId);
		},
		usageCount()
		{
			return this.definition ? this.definitions.usageCount(this.definition.id, this.diagram.blocks) : 0;
		},
		sharedEditWarning()
		{
			const lang = Type.isFunction(Loc.getCurrentLang) ? Loc.getCurrentLang() : Loc.getMessage('LANGUAGE_ID');
			const locale = ['ru', 'en', 'de', 'kz'].includes(lang) ? (lang === 'kz' ? 'kk-KZ' : lang) : undefined;
			const count = new Intl.NumberFormat(locale, { useGrouping: this.usageCount >= 10000 })
				.format(this.usageCount);

			return this.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_SCOPE_WARNING', {
				'#COUNT#': count,
			});
		},
	},
	methods: {
		openContractWindow()
		{
			this.contractWindow.open({
				definitionId: this.definition.id,
				usageId: this.diagram.templateBlockScope?.usageId ?? null,
				selection: { direction: 'input', portId: null },
			});
		},
		/**
		 * UiButton builds its native button imperatively, so attributes bound in the template never reach it.
		 *
		 * @param {?{button: ?{setProps: function(Object): void}}} button
		 */
		markOpensDialog(button)
		{
			button?.button?.setProps({ 'aria-haspopup': 'dialog' });
		},
	},
	template: `
		<div
			v-if="definition"
			data-testid="bizprocdesigner-template-block-scope-bar"
			class="bizprocdesigner-template-block-scope-bar bizprocdesigner-template-block-visual"
		>
			<nav class="bizprocdesigner-template-block-scope-bar__crumbs"
				:aria-label="getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_SCOPE_ROOT')">
				<a href="#" class="bizprocdesigner-template-block-scope-bar__root"
					data-testid="bizprocdesigner-template-block-scope-root"
					:title="diagram.template.NAME"
					@click.prevent="diagram.exitTemplateBlockScope()">
					<TextSm wrap="truncate" className="bizprocdesigner-template-block-scope-bar__root-text">
						{{ diagram.template.NAME ||
						getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_SCOPE_ROOT') }}</TextSm>
				</a>
				<BIcon :name="Outline.CHEVRON_RIGHT_S" :size="14"
					color="var(--ui-color-base-4)" aria-hidden="true"/>
				<div class="bizprocdesigner-template-block-scope-bar__current" aria-current="page"
					:title="definition.title">
					<BIcon :name="Outline.BOX" :size="18"
						color="var(--bizprocdesigner-template-block-accent)" aria-hidden="true"/>
					<TextMd wrap="truncate" className="bizprocdesigner-template-block-scope-bar__current-title">
						{{ definition.title }}</TextMd>
				</div>
				<div v-if="usageCount > 1" class="bizprocdesigner-template-block-scope-bar__warning"
					data-testid="bizprocdesigner-template-block-usage-warning" role="status">
					<BIcon :name="Outline.INFO_CIRCLE" :size="14"
						color="var(--ui-color-accent-soft-element-orange)" aria-hidden="true"/>
					<TextXs wrap="truncate">{{ sharedEditWarning }}</TextXs>
				</div>
				<UiButton
					:text="getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_SCOPE_ROOT')"
					:style="AirButtonStyle.OUTLINE"
					:size="ButtonSize.SMALL"
					@click="diagram.exitTemplateBlockScope()"
				/>
				<UiButton :text="getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_WINDOW_OPEN')"
					:style="AirButtonStyle.OUTLINE" :size="ButtonSize.SMALL"
					:dataset="{ testid: 'bizprocdesigner-template-block-contract-tab' }"
					:ref="markOpensDialog" @click="openContractWindow"/>
			</nav>
			<div class="bizprocdesigner-template-block-scope-bar__data"
				data-testid="bizprocdesigner-template-block-scope-data">
				<div v-for="direction in ['Inputs', 'Outputs']" :key="direction"
					class="bizprocdesigner-template-block-scope-bar__data-group">
					<Text2Xs className="bizprocdesigner-template-block-scope-bar__data-label">
						{{ getMessage(direction === 'Inputs'
							? 'BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_SCOPE_INPUTS'
							: 'BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_SCOPE_OUTPUTS') }}:
					</Text2Xs>
					<span v-for="(field, id) in definition.contract[direction]" :key="id"
						:class="{ '--input': direction === 'Inputs' }"
						class="bizprocdesigner-template-block-scope-bar__chip" :title="field.Name + ' · ' + field.Type">
						<BIcon :name="direction === 'Inputs' ? Outline.LOG_IN : Outline.BOX"
							:size="16" color="var(--bizprocdesigner-template-block-accent)" aria-hidden="true"/>
						<TextXs wrap="truncate">{{ field.Name || id }}</TextXs>
						<Text2Xs className="bizprocdesigner-template-block-scope-bar__type">
							{{ DataTypeLabelMap[field.Type] || field.Type }}</Text2Xs>
					</span>
					<TextXs v-if="Object.keys(definition.contract[direction] || {}).length === 0">—</TextXs>
				</div>
			</div>
		</div>
	`,
});
