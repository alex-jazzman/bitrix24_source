// Header strip of the rule editor: pick a personal template, save the current rule as a
// new one, delete one. Templates are personal — nothing here ever hints at a portal-wide list.
// Network calls for save/delete/reload live here (component -> feature is allowed by the layering
// matrix); applying a template's rule is the one thing that must go back up, since the rule itself
// lives in `rule-editor`.
import { Tag } from 'main.core';
import { Dialog } from 'ui.system.dialog';
import { Button, type ButtonOptions } from 'ui.buttons';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { BInput, InputDesign } from 'ui.system.input.vue';
import { Alert } from 'ui.system.alert.vue';
import { AlertDesign } from 'ui.system.alert';
import { Outline } from 'ui.icon-set.api.vue';
import { Text2Xs, TextSm } from 'ui.system.typography.vue';
import { defineComponent, markRaw, type PropType } from 'vue';

import {
	applyTemplate,
	deleteTemplate,
	isTemplateSelectable,
	listTemplates,
	saveTemplate,
} from '../../feature/apply-template/apply-template';
import { exceedsConditionLimit } from '../../model/rule/rule';
import type { SearchRule, Template } from '../../types';
import './template-bar.css';

// ui.buttons' Flow annotation marks `collapsedIcon` as required, though button.js only reads it
// when set; going through Partial<ButtonOptions> works around that upstream typing gap. The same
// annotation types onclick's return as `{}` rather than `void`, hence the `return {}` below.
function createDialogButton(options: Partial<ButtonOptions>): Button
{
	return new Button(options as ButtonOptions);
}

type TemplateBarData = {
	isPanelOpen: boolean,
	newTitle: string,
	isSaving: boolean,
	saveErrorMessage: string,
	deletingId: number | null,
	listErrorMessage: string,
	// Held only so that unmounting can take it off the screen: a confirmation whose component is
	// gone answers to nobody, and "Заменить" would call `doApply()` on a dead instance.
	replaceDialog: Dialog | null,
};

export const TemplateBar = defineComponent({
	name: 'CrmDuplicateSearchTemplateBar',

	components: {
		UiButton,
		BInput,
		Alert,
		Text2Xs,
		TextSm,
	},

	props: {
		templates: {
			type: Array as PropType<Template[]>,
			required: true,
		},
		entityTypeId: {
			type: Number,
			required: true,
		},
		hasRule: {
			type: Boolean,
			required: true,
		},
		currentRule: {
			type: Array as PropType<SearchRule>,
			required: true,
		},
	},

	emits: ['apply', 'update:templates', 'restricted', 'fixStrictness'],

	setup()
	{
		return {
			inputDesign: InputDesign.LightGrey,
			panelButtonStyle: AirButtonStyle.OUTLINE_NO_ACCENT,
			saveButtonStyle: AirButtonStyle.FILLED,
			deleteButtonStyle: AirButtonStyle.PLAIN_NO_ACCENT,
			buttonSize: ButtonSize.SMALL,
			alertDesign: AlertDesign.tintedAlert,
			trashIcon: Outline.TRASHCAN,
		};
	},

	data(): TemplateBarData
	{
		return {
			isPanelOpen: false,
			newTitle: '',
			isSaving: false,
			saveErrorMessage: '',
			deletingId: null,
			listErrorMessage: '',
			replaceDialog: null,
		};
	},

	computed: {
		ruleExceedsLimit(): boolean
		{
			return exceedsConditionLimit(this.currentRule);
		},
	},

	beforeUnmount(): void
	{
		this.closeReplaceDialog();
	},

	methods: {
		isSelectable(template: Template): boolean
		{
			return isTemplateSelectable(template);
		},

		togglePanel(): void
		{
			this.isPanelOpen = !this.isPanelOpen;
		},

		handleSelect(template: Template): void
		{
			if (!this.isSelectable(template))
			{
				return;
			}

			if (this.hasRule)
			{
				this.confirmReplace(template);

				return;
			}

			this.doApply(template);
		},

		confirmReplace(template: Template): void
		{
			// `markRaw`, per the Vue-component reference: `Dialog` keeps private `#` fields, and
			// reaching them through Vue's reactive proxy throws.
			const dialog = markRaw(new Dialog({
				title: this.loc('CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_REPLACE_TITLE'),
				content: Tag.render`<div>${this.loc('CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_REPLACE_TEXT')}</div>`,
				hasOverlay: true,
				rightButtons: [
					createDialogButton({
						text: this.loc('CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_REPLACE_CONFIRM'),
						onclick: (): {} => {
							this.closeReplaceDialog();
							this.doApply(template);

							return {};
						},
					}),
					createDialogButton({
						text: this.loc('CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_REPLACE_CANCEL'),
						onclick: (): {} => {
							this.closeReplaceDialog();

							return {};
						},
					}),
				],
			}));

			this.replaceDialog = dialog;
			dialog.show();
		},

		closeReplaceDialog(): void
		{
			this.replaceDialog?.hide();
			this.replaceDialog = null;
		},

		doApply(template: Template): void
		{
			this.$emit('apply', applyTemplate(template));
			this.isPanelOpen = false;
		},

		async handleSave(): Promise<void>
		{
			const title = this.newTitle.trim();
			if (title === '' || !this.hasRule || this.ruleExceedsLimit || this.isSaving)
			{
				return;
			}

			this.isSaving = true;
			this.saveErrorMessage = '';

			const result = await saveTemplate(this.entityTypeId, title, this.currentRule);

			this.isSaving = false;

			if (result.status === 'success')
			{
				this.newTitle = '';
				await this.reload();

				return;
			}

			const { outcome } = result;
			if (outcome.type === 'restricted')
			{
				this.$emit('restricted', outcome.message);

				return;
			}

			if (outcome.type === 'strictnessNotAllowed')
			{
				this.$emit('fixStrictness', { fieldId: outcome.fieldId, allowedStrictness: outcome.allowedStrictness });
			}

			this.saveErrorMessage = outcome.message;
		},

		async handleDelete(template: Template): Promise<void>
		{
			if (this.deletingId !== null)
			{
				return;
			}

			this.deletingId = template.id;

			const result = await deleteTemplate(template.id);

			this.deletingId = null;

			if (result.status === 'success')
			{
				await this.reload();

				return;
			}

			if (result.outcome.type === 'templateNotFound')
			{
				await this.reload();

				return;
			}

			if (result.outcome.type === 'restricted')
			{
				this.$emit('restricted', result.outcome.message);

				return;
			}

			this.listErrorMessage = result.outcome.message;
		},

		async reload(): Promise<void>
		{
			const result = await listTemplates(this.entityTypeId);

			if (result.status === 'success')
			{
				this.$emit('update:templates', result.templates);

				return;
			}

			if (result.outcome.type === 'restricted')
			{
				this.$emit('restricted', result.outcome.message);

				return;
			}

			this.listErrorMessage = result.outcome.message;
		},

		missingFieldsText(template: Template): string
		{
			return template.missingFieldIds.join(', ');
		},
	},

	template: `
		<div class="crm-duplicate-search-template-bar">
			<UiButton
				:dataset="{ testid: 'crm-duplicate-search-rule-template-select' }"
				:text="loc('CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_SELECT')"
				:style="panelButtonStyle"
				:size="buttonSize"
				dropdown
				@click="togglePanel"
			/>

			<div v-if="isPanelOpen" class="crm-duplicate-search-template-bar__panel">
				<Alert v-if="listErrorMessage" :design="alertDesign">
					<TextSm tag="span">{{ listErrorMessage }}</TextSm>
				</Alert>

				<TextSm v-if="templates.length === 0" tag="div" class="crm-duplicate-search-template-bar__empty">
					{{ loc('CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_EMPTY') }}
				</TextSm>

				<div
					v-for="template in templates"
					:key="template.id"
					class="crm-duplicate-search-template-bar__item"
					:class="{ 'crm-duplicate-search-template-bar__item--disabled': !isSelectable(template) }"
				>
					<div class="crm-duplicate-search-template-bar__item-main" @click="handleSelect(template)">
						<TextSm tag="span">{{ template.title }}</TextSm>
						<Text2Xs v-if="!isSelectable(template)" tag="span" class="crm-duplicate-search-template-bar__missing">
							{{ loc('CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_NOT_APPLICABLE', { '#FIELDS#': missingFieldsText(template) }) }}
						</Text2Xs>
					</div>
					<UiButton
						:text="loc('CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_DELETE')"
						:style="deleteButtonStyle"
						:size="buttonSize"
						:left-icon="trashIcon"
						:loading="deletingId === template.id"
						collapsed
						@click="handleDelete(template)"
					/>
				</div>

				<div class="crm-duplicate-search-template-bar__save">
					<BInput
						v-model="newTitle"
						:design="inputDesign"
						:placeholder="loc('CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_TITLE_PLACEHOLDER')"
						stretched
					/>
					<UiButton
						:dataset="{ testid: 'crm-duplicate-search-rule-template-save-btn' }"
						:text="loc('CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_SAVE')"
						:style="saveButtonStyle"
						:size="buttonSize"
						:disabled="!hasRule || ruleExceedsLimit || newTitle.trim() === ''"
						:loading="isSaving"
						@click="handleSave"
					/>
				</div>
				<Alert v-if="saveErrorMessage" :design="alertDesign">
					<TextSm tag="span">{{ saveErrorMessage }}</TextSm>
				</Alert>
			</div>
		</div>
	`,
});
