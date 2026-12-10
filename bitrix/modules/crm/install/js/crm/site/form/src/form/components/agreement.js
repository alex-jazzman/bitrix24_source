import {Factory} from "../../field/factory";
import * as Window from "../../window/registry";

const AgreementBlock = {
	mixins: [],
	props: ['messages', 'view', 'fields', 'visible', 'title', 'html', 'field', 'formId'],
	components: Object.assign(
		Window.Components.Definition,
		{
			'field': Factory.getComponent(),
		}
	),
	data: function () {
		return {
			field: null,
			visible: false,
			title: '',
			html: '',
			focusAfterLegalDocumentsReplace: false,
			maxWidth: 600,
		}
	},
	template: `
		<div data-testid="crm-agreements-root">
			<component v-bind:is="'field'"
				v-for="field in fields"
				v-bind:key="field.id"
				v-bind:field="field"
			></component>

			<b24-popup
				:mountId="formId"
				:messages="messages"
				:show="visible" 
				:title="title" 
				:maxWidth="maxWidth" 
				:zIndex="199999"
				:isOnTop="true"
				:scrollDown="true"
				:scrollDownText="messages.get('consentReadAll')"
				@hide="onHide"
			>
				<div data-testid="crm-agreement-popup" style="padding: 0 12px 12px;">
					<div data-testid="crm-agreement-popup-text">
						<div v-if="field && field.isLegalDocument()"
							data-testid="crm-legal-form-document-text"
							style="white-space: pre-line;"
						>{{ field.options.effectiveText }}</div>
						<div v-else v-html="html"></div>
					</div>
					
					<div v-if="!isReadOnly()" class="b24-form-btn-container" style="padding: 12px 0 0;">
						<div class="b24-form-btn-block"
							@click.prevent="apply"						
						>
							<button data-testid="crm-agreement-popup-accept-btn" type="button" class="b24-form-btn">
								{{ messages.get('consentAccept') }}
							</button>
						</div>
						<div class="b24-form-btn-block"
							@click.prevent="reject"						
						>
							<button data-testid="crm-agreement-popup-reject-btn" type="button" class="b24-form-btn b24-form-btn-white b24-form-btn-border">
								{{ messages.get('consentReject') }}
							</button>
						</div>
					</div>
				</div>
			</b24-popup>
		</div>
	`,
	mounted() {
		this.$root.$on('consent:request', this.showPopup);
		this.$root.$on('legalDocuments:replace', this.onLegalDocumentsReplace);
		this.$root.$on('legalDocuments:replaced', this.onLegalDocumentsReplaced);
	},
	beforeDestroy() {
		this.$root.$off('consent:request', this.showPopup);
		this.$root.$off('legalDocuments:replace', this.onLegalDocumentsReplace);
		this.$root.$off('legalDocuments:replaced', this.onLegalDocumentsReplaced);
	},
	computed: {
		position()
		{
			return this.view.position;
		}
	},
	methods: {
		isReadOnly()
		{
			return this.field && (this.field.isLegalDocument() || this.field.isAcceptedBySubmit());
		},
		onHide()
		{
			if (!this.field)
			{
				this.hidePopup();

				return;
			}

			if (this.isReadOnly())
			{
				this.field = null;
				this.hidePopup();

				return;
			}

			this.reject();
		},
		apply()
		{
			this.field.applyConsent();
			this.field  = null;
			this.hidePopup();
		},
		reject()
		{
			this.field.rejectConsent();
			this.field  = null;
			this.hidePopup();
		},
		hidePopup()
		{
			this.visible = false;
		},
		onLegalDocumentsReplace()
		{
			if (!this.field?.isLegalDocument())
			{
				return;
			}

			this.field = null;
			this.hidePopup();
			this.focusAfterLegalDocumentsReplace = true;
		},
		onLegalDocumentsReplaced()
		{
			if (!this.focusAfterLegalDocumentsReplace)
			{
				return;
			}

			this.focusAfterLegalDocumentsReplace = false;
			this.$nextTick(() => {
				const root = document.getElementById(`b24-${this.formId}`);
				const focusable = root?.querySelector('[data-testid^="crm-agreement-checkbox-legal-"]')
					|| root?.querySelector('button[type="submit"]');
				focusable?.focus();
			});
		},
		showPopup(field)
		{
			const isLegalDocument = field.isLegalDocument();
			let text = isLegalDocument ? field.options.effectiveText : field.options.content.text || '';
			let div =  document.createElement('div');
			div.textContent = text;
			text = div.innerHTML.replace(/[\n]/g, '<br>');

			this.field = field;
			this.title = field.options.content.title;
			this.html = isLegalDocument ? text : text || field.options.content.html;

			this.visible = true;

			setTimeout(() => {
				this.$root.$emit('resize');
			}, 0);
		},
	}
};

export {
	AgreementBlock,
}
