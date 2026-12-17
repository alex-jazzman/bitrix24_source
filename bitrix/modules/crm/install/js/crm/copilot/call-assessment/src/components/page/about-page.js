import { NameService } from 'crm.ai.name-service';
import { Loc, Text, Type } from 'main.core';
import { BBCodeParser } from 'ui.bbcode.parser';
import { TextEditor, TextEditorComponent } from 'ui.text-editor';
import { TextEditorWrapperComponent } from '../common/text-editor-wrapper-component';
import { LENGTH_RANGE, PromptLength as PromptLengthValidator } from './../../validator/prompt-length';
import { BasePage } from './base-page';

export const AboutPage = {
	extends: BasePage,

	components: {
		TextEditorComponent,
		TextEditorWrapperComponent,
	},

	props: {
		textEditor: TextEditor,
	},

	parser: null,
	promptLengthValidator: null,
	data(): Object
	{
		return {
			id: 'about',
			promptLengthError: null,
			promptLength: 0,
		};
	},

	created(): void
	{
		this.parser = new BBCodeParser();
		this.promptLengthValidator = new PromptLengthValidator();
		this.updatePromptLength();
	},

	mounted(): void
	{
		this.updatePromptLengthAfterRender();
	},

	watch: {
		isActive(isActive: boolean): void
		{
			if (isActive)
			{
				this.updatePromptLengthAfterRender();
			}
		},
	},

	methods: {
		getData(): Object
		{
			return {
				prompt: this.textEditor.getText(),
			};
		},
		isReadyToMoveOn(): boolean
		{
			return Type.isStringFilled(this.textEditor.getText());
		},
		validate(): boolean
		{
			return this.promptLengthValidator.validate(this.getPlainPromptText());
		},
		onValidationFailed(): void
		{
			this.promptLengthError = this.promptLengthValidator.getError();
		},
		onChange(): void
		{
			this.promptLengthError = null;
			this.updatePromptLength();
			BasePage.methods.onChange.call(this);
		},
		updatePromptLength(): void
		{
			this.promptLength = this.getPlainPromptText().length;
		},
		updatePromptLengthAfterRender(): void
		{
			// the editor applies its initial content asynchronously when it is rendered
			void this.$nextTick(() => this.updatePromptLength());
		},
		getPlainPromptText(): number
		{
			return this.parser.parse(this.textEditor.getText()).toPlainText().trim();
		},
	},

	computed: {
		isPromptLengthOverflow(): boolean
		{
			return this.promptLength > LENGTH_RANGE.MAX;
		},

		promptLengthCounter(): string
		{
			return Loc.getMessage('CRM_COPILOT_CALL_ASSESSMENT_PAGE_ABOUT_PROMPT_LENGTH_COUNTER', {
				'[count]': '<span class="crm-copilot__call-assessment_prompt-counter-value">',
				'#COUNT#': Text.toInteger(this.promptLength),
				'[/count]': '</span>',
				'#MAX#': LENGTH_RANGE.MAX,
			});
		},

		pageTitle(): string
		{
			return Loc.getMessage('CRM_COPILOT_CALL_ASSESSMENT_PAGE_ABOUT_TITLE');
		},

		pageDescription(): string
		{
			return Loc.getMessage('CRM_COPILOT_CALL_ASSESSMENT_PAGE_ABOUT_DESCRIPTION', NameService.copilotNameReplacement());
		},
	},

	// language=Vue
	template: `
		<div v-if="isActive">
			<div class="crm-copilot__call-assessment_page-section">
				<Breadcrumbs :active-tab-id="id" />
				<header class="crm-copilot__call-assessment_page-section-header">
					<div class="crm-copilot__call-assessment_page-section-header-title">
						{{ pageTitle }}
					</div>
					<div class="crm-copilot__call-assessment_page-section-header-description">
						{{ pageDescription }}
					</div>
				</header>
				<div class="crm-copilot__call-assessment_page-section-body">
					<AiDisabledInSettings v-if="!isEnabled" />
					<div :class="this.getBodyFieldClassList()">
						<TextEditorWrapperComponent
							:textEditor="textEditor"
							@change="onChange"
						/>
						<div class="crm-copilot__call-assessment_prompt-length">
							<div
								class="crm-copilot__call-assessment_prompt-counter"
								:class="{ '--overflow': isPromptLengthOverflow }"
								v-html="promptLengthCounter"
							></div>
						</div>
						<div v-if="promptLengthError" class="crm-copilot__call-assessment_page-section-body-field-error">
							{{ promptLengthError }}
						</div>
					</div>
				</div>
			</div>
		</div>
	`,
};
