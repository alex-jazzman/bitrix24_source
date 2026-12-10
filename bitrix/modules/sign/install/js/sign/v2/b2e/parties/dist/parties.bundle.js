/* eslint-disable */
this.BX = this.BX || {};
this.BX.Sign = this.BX.Sign || {};
this.BX.Sign.V2 = this.BX.Sign.V2 || {};
(function (exports, main_core, main_core_events, ui_system_alert, sign_type, sign_v2_api, sign_v2_b2e_companySelector, sign_v2_b2e_documentValidation, sign_v2_b2e_representativeSelector, sign_v2_b2e_responsibleParty, sign_v2_b2e_signingMethodSelector, sign_v2_helper, sign_v2_signSettings) {
	'use strict';

	const blockWarningClass = 'sign-document-b2e-parties__item_content--warning';
	const withoutAuthorityHintClass = '--without-authority-hint';
	const currentUserId = main_core.Extension.getSettings('sign.v2.b2e.parties').get('currentUserId');
	const reviewerSelectorContainerListId = 'reviewer-selector-list-container';
	const HelpdeskCodes = Object.freeze({
		ReviewerRoleDetails: '20801214'
	});
	class Parties extends main_core_events.EventEmitter {
		#api = new sign_v2_api.Api();
		#companySelector = null;
		#representativeSelector = null;
		#signingMethodSelector = null;
		#responsibleParty = null;
		#isProcessingOffered = false;
		#processingMethods = [sign_v2_b2e_signingMethodSelector.ProcessingMethod.sign];
		#initiatedByType = null;
		#documentValidation = null;
		#addReviewerButton = null;
		#stepError = null;
		#representativeError = null;
		#ui = {
			container: null,
			header: null,
			blocks: {
				companyContent: null,
				representativeContent: null,
				validationEditorLayout: null,
				validationReviewerLayout: null
			}
		};
		constructor(blankSelectorConfig, hcmLinkAvailable) {
			super();
			this.setEventNamespace('BX.Sign.V2.B2e.Parties');
			const {
				region,
				documentInitiatedType,
				documentMode
			} = blankSelectorConfig;
			const isTemplate = sign_v2_signSettings.isTemplateMode(documentMode || sign_type.DocumentMode.document);
			this.#initiatedByType = documentInitiatedType ?? null;
			this.#representativeSelector = new sign_v2_b2e_representativeSelector.RepresentativeSelector({
				roleEnabled: isTemplate,
				context: `sign_b2e_representative_selector_assignee_${currentUserId}`,
				onSelect: () => this.#hideRepresentativeError()
			});
			this.#companySelector = new sign_v2_b2e_companySelector.CompanySelector({
				region,
				documentInitiatedType,
				isHcmLinkAvailable: hcmLinkAvailable,
				needOpenCrmSaveAndEditCompanySliders: isTemplate
			});
			this.#signingMethodSelector = new sign_v2_b2e_signingMethodSelector.SigningMethodSelector({
				onChange: () => this.#onProcessingMethodChange()
			});
			this.#responsibleParty = new sign_v2_b2e_responsibleParty.ResponsibleParty({
				context: `sign_b2e_responsible_party_selector_${currentUserId}`
			});
			this.#companySelector.subscribe('onSelect', event => {
				this.#refreshSigningMethodAvailability();
				this.emit('onCompanySelect', event);
			});
			this.#companySelector.subscribe('onProviderSelect', event => {
				this.#refreshSigningMethodAvailability();
				this.emit('onProviderSelect', event);
			});
			this.#documentValidation = new sign_v2_b2e_documentValidation.DocumentValidation(isTemplate, () => this.#checkAddReviewerLimit());
		}
		setEntityId(entityId) {
			this.#companySelector.setOptions({
				entityId
			});
		}
		setInitiatedByType(initiatedByType) {
			this.#companySelector.setInitiatedByType(initiatedByType);
			const isSwitchedToCompany = initiatedByType === sign_type.DocumentInitiated.company && this.#initiatedByType !== sign_type.DocumentInitiated.company;
			this.#initiatedByType = initiatedByType;
			if (isSwitchedToCompany) {
				this.#signingMethodSelector.setSavedProcessingMethod(sign_v2_b2e_signingMethodSelector.ProcessingMethod.sign);
				this.#responsibleParty.reset();
				this.#hideRepresentativeError();
			}
			this.#applyProcessingMethods();
		}
		async reloadCompanyProviders(selectFirst) {
			await this.#companySelector.reloadCompanyProviders(selectFirst);
		}
		setEditorAvailability(isAvailable) {
			if (isAvailable) {
				this.#addEditorLayout();
				return;
			}
			this.#removeEditorLayout();
			this.#documentValidation.editorRepresentativeSelector.onSelectorItemDeselectedHandler();
		}
		setEditorVisibility(isVisible) {
			if (isVisible) {
				this.#addEditorLayout();
				return;
			}
			this.#removeEditorLayout();
		}
		loadCompany(companyUid, entityId) {
			this.#companySelector.load(companyUid, entityId);
		}
		loadFirstCompany() {
			this.#companySelector.loadFirstCompany();
		}
		loadRepresentative(representativeId, entityType = sign_type.EntityType.USER, signingMethod = null) {
			this.#representativeSelector.load(representativeId, entityType);
			this.#signingMethodSelector.setSelectedMethod(signingMethod);
		}

		/**
		 * The server lists the methods available while the feature is on. The review and the automatic
		 * processing are offered only for a template of an employee, and the sender may change on the first step.
		 */
		setProcessingMethods(methods) {
			this.#processingMethods = methods;
			this.#applyProcessingMethods();
		}
		isProcessingOffered() {
			return this.#isProcessingOffered;
		}
		loadProcessingSettings(settings) {
			this.#signingMethodSelector.setSavedProcessingMethod(settings.processingMethod ?? null);
			this.#responsibleParty.load({
				entityType: settings.responsibleEntityType ?? null,
				entityId: settings.responsibleEntityId ?? null,
				taskEnabled: settings.taskEnabled === true,
				taskDeadlineDays: settings.taskDeadlineDays ?? null
			});
			this.#refreshProcessingBlocks();
		}
		loadFirstRepresentative() {
			this.#representativeSelector.loadFistRepresentative();
		}
		loadValidator(members) {
			const reviewers = members.filter(member => member.role === sign_type.MemberRole.reviewer);
			this.#documentValidation.loadReviewers(reviewers);
			const editors = members.filter(member => member.role === sign_type.MemberRole.editor);
			this.#documentValidation.loadEditors(editors);
		}
		getLayout() {
			const previousContainer = this.#ui.container;
			const signingMethodLayout = this.#signingMethodSelector.getLayout();
			const signingMethodBlock = previousContainer?.querySelector('[data-test-id="sign-b2e-signing-method-selector"]');
			if (signingMethodBlock) {
				main_core.Dom.append(signingMethodBlock, signingMethodLayout);
			}
			this.#ui.container = null;
			this.#ui.blocks.companyContent = main_core.Tag.render`
			<div class="sign-b2e-settings__item" data-testid="sign-b2e-parties-company">
				<p class="sign-b2e-settings__item_title">
					<span>${main_core.Loc.getMessage('SIGN_PARTIES_ITEM_COMPANY')}</span>
					<span
						data-hint="${main_core.Loc.getMessage('SIGN_PARTIES_ITEM_COMPANY_HINT')}"
					></span>
				</p>
				${this.#companySelector.getLayout()}
			</div>
		`;
			sign_v2_helper.Hint.create(this.#ui.blocks.companyContent);
			this.#ui.blocks.representativeContent = main_core.Tag.render`
			<div class="sign-b2e-settings__item --representative" data-testid="sign-b2e-parties-representative">
				<p class="sign-b2e-settings__item_title">
					${main_core.Loc.getMessage('SIGN_PARTIES_ITEM_REPRESENTATIVE')}
				</p>
				${this.#representativeSelector.getLayout()}
			</div>
		`;
			this.#refreshSigningMethodAvailability();
			const providerLayout = main_core.Tag.render`
			<div class="sign-b2e-settings__item" data-testid="sign-b2e-parties-provider">
				<p class="sign-b2e-settings__item_title">
					${main_core.Loc.getMessage('SIGN_PARTIES_ITEM_PROVIDER')}
				</p>
				${this.#companySelector.getProviderLayout()}
			</div>
		`;
			this.#ui.blocks.validationReviewerLayout = main_core.Tag.render`
			<div class="sign-b2e-settings__item --reviewer" data-testid="sign-b2e-parties-validation-reviewer">
				<p class="sign-b2e-settings__item_title">
					${main_core.Loc.getMessage('SIGN_PARTIES_ITEM_VALIDATION_REVIEWER')}
				</p>
				<div id="${reviewerSelectorContainerListId}">
					${this.#documentValidation.getReviewerLayoutList()}
				</div>
				${this.#createAddReviewerButton()}
				<p class="sign-wizard__notice">
				${sign_v2_helper.Helpdesk.replaceLink(main_core.Loc.getMessage('SIGN_PARTIES_ADD_REVIEWER_BUTTON_HINT', {
			'#LIMIT#': sign_v2_b2e_documentValidation.maxReviewersCount
		}), HelpdeskCodes.ReviewerRoleDetails)}
				</p>
			</div>
		`;
			this.#ui.blocks.validationEditorLayout = main_core.Tag.render`
			<div class="sign-b2e-settings__item --editor" data-testid="sign-b2e-parties-validation-editor">
				<p class="sign-b2e-settings__item_title">
					${main_core.Loc.getMessage('SIGN_PARTIES_ITEM_VALIDATION_EDITOR')}
				</p>
				${this.#documentValidation.getEditorLayout()}
			</div>
		`;
			this.#ui.header = main_core.Tag.render`
			<h1 class="sign-b2e-settings__header">${main_core.Loc.getMessage('SIGN_PARTIES_HEADER')}</h1>
		`;

			// The blocks follow the order of execution: the representative decides after the reviewers.
			this.#ui.container = main_core.Tag.render`
			<div>
				${this.#ui.header}
				${this.#ui.blocks.companyContent}
				${providerLayout}
				${this.#ui.blocks.validationEditorLayout}
				${this.#ui.blocks.validationReviewerLayout}
				${this.#ui.blocks.representativeContent}
				${signingMethodLayout}
			</div>
		`;
			this.#refreshProcessingBlocks();
			return this.#ui.container;
		}
		#applyProcessingMethods() {
			const methods = this.#initiatedByType === sign_type.DocumentInitiated.employee ? this.#processingMethods : this.#processingMethods.filter(method => method === sign_v2_b2e_signingMethodSelector.ProcessingMethod.sign);
			this.#signingMethodSelector.setProcessingMethods(methods);
			this.#isProcessingOffered = methods.some(method => method !== sign_v2_b2e_signingMethodSelector.ProcessingMethod.sign);
			this.#refreshProcessingBlocks();
		}
		#onProcessingMethodChange() {
			if (this.#signingMethodSelector.getSelectedProcessingMethod() !== sign_v2_b2e_signingMethodSelector.ProcessingMethod.review) {
				this.#hideRepresentativeError();
			}
			this.#refreshProcessingBlocks();
		}
		#isResponsibleOffered() {
			const responsible = this.#responsibleParty.getValue();
			return this.#isProcessingOffered || this.#signingMethodSelector.getSelectedProcessingMethod() !== sign_v2_b2e_signingMethodSelector.ProcessingMethod.sign || main_core.Type.isInteger(responsible.entityId) || responsible.taskEnabled;
		}
		#refreshProcessingBlocks() {
			if (!this.#ui.container) {
				return;
			}

			// The right to act without a power of attorney matters only when the representative signs.
			const isSigning = this.#signingMethodSelector.getSelectedProcessingMethod() === sign_v2_b2e_signingMethodSelector.ProcessingMethod.sign;
			if (isSigning) {
				main_core.Dom.removeClass(this.#ui.blocks.representativeContent, withoutAuthorityHintClass);
			} else {
				main_core.Dom.addClass(this.#ui.blocks.representativeContent, withoutAuthorityHintClass);
			}
			const responsibleLayout = this.#responsibleParty.getLayout();
			if (this.#isResponsibleOffered()) {
				main_core.Dom.append(responsibleLayout, this.#ui.container);
			} else {
				main_core.Dom.remove(responsibleLayout);
			}
			this.#refreshTimeline();
		}

		/**
		 * The server decides whether the method may be offered for this company; the wizard adds the only
		 * thing the server cannot know — which of the company providers the document goes through.
		 */
		#refreshSigningMethodAvailability() {
			const isGoskeyLiteSelected = this.#companySelector.getSelectedCompanyProvider()?.code === sign_type.ProviderCode.goskeyLite;
			this.#signingMethodSelector.setAvailable(isGoskeyLiteSelected && this.#companySelector.isRepresentativeSigningAvailable());
			this.#refreshTimeline();
		}
		#refreshTimeline() {
			if (!this.#ui.container) {
				return;
			}
			const signingMethodLayout = this.#signingMethodSelector.getLayout();
			const signingMethodBlock = [...signingMethodLayout.children].find(child => {
				return main_core.Dom.hasClass(child, 'sign-b2e-settings__item');
			});
			if (signingMethodBlock) {
				main_core.Dom.insertAfter(signingMethodBlock, this.#ui.blocks.representativeContent);
			}
			main_core.Dom.remove(signingMethodLayout);
			const blocks = [...this.#ui.container.children].filter(child => {
				return main_core.Dom.hasClass(child, 'sign-b2e-settings__item');
			});
			blocks.forEach(block => {
				const counter = [...block.children].find(child => {
					return main_core.Dom.hasClass(child, 'sign-b2e-settings__counter');
				});
				if (counter) {
					main_core.Dom.remove(counter);
				}
			});
			const scrollTop = document.documentElement.scrollTop;
			sign_v2_helper.SignSettingsItemCounter.numerate(this.#ui.container);
			document.documentElement.scrollTop = scrollTop;
		}
		#createAddReviewerButton() {
			this.#addReviewerButton = main_core.Tag.render`
			<button type="button" class="sign-b2e-document-setup__add-button">
				<span class="sign-b2e-document-setup__add-button_text">
					${main_core.Loc.getMessage('SIGN_PARTIES_ADD_REVIEWER_BUTTON_TITLE')}
				</span>
				<span class="sign-b2e-document-setup__add-button_disabled_hint" data-hint="${main_core.Loc.getMessage('SIGN_PARTIES_ADD_REVIEWER_BUTTON_DISABLED_HINT', {
			'#LIMIT#': sign_v2_b2e_documentValidation.maxReviewersCount
		})}"></span>
			</button>
		`;
			sign_v2_helper.Hint.create(this.#addReviewerButton);
			main_core.Event.bind(this.#addReviewerButton, 'click', () => {
				const container = document.getElementById(reviewerSelectorContainerListId);
				if (container === null) {
					return;
				}
				const selector = this.#documentValidation.addReviewerRepresentativeSelector();
				main_core.Dom.append(selector, container);
				this.#checkAddReviewerLimit();
			});
			this.#checkAddReviewerLimit();
			return this.#addReviewerButton;
		}
		#checkAddReviewerLimit() {
			if (this.#addReviewerButton === null) {
				return;
			}
			const reviewersCount = this.#documentValidation.getReviewerRepresentativeSelectorCount();
			this.#addReviewerButton.disabled = reviewersCount >= sign_v2_b2e_documentValidation.maxReviewersCount;
		}
		validate() {
			const isCompanyValid = this.#companySelector.validate();
			const isRepresentativeValid = this.#representativeSelector.validate();
			const isReviewWithoutRepresentative = !isRepresentativeValid && this.#signingMethodSelector.getSelectedProcessingMethod() === sign_v2_b2e_signingMethodSelector.ProcessingMethod.review;
			const isResponsibleValid = !this.#isResponsibleOffered() || this.#responsibleParty.validate();
			if (isReviewWithoutRepresentative) {
				this.#showRepresentativeError();
			} else {
				this.#hideRepresentativeError();
			}
			if (isReviewWithoutRepresentative || !isResponsibleValid) {
				this.#showStepError();
			} else {
				this.#hideStepError();
			}
			return isCompanyValid && isRepresentativeValid && isResponsibleValid;
		}
		#showRepresentativeError() {
			if (this.#representativeError) {
				return;
			}
			this.#representativeError = main_core.Tag.render`
			<p class="sign-b2e-parties__field-error" data-testid="sign-b2e-parties-representative-error">
				${main_core.Loc.getMessage('SIGN_PARTIES_REPRESENTATIVE_ERROR_EMPTY_FOR_REVIEW')}
			</p>
		`;
			main_core.Dom.insertAfter(this.#representativeError, this.#representativeSelector.getLayout());
		}
		#hideRepresentativeError() {
			main_core.Dom.remove(this.#representativeError);
			this.#representativeError = null;
		}
		#showStepError() {
			if (this.#stepError || !this.#ui.container) {
				return;
			}
			this.#stepError = new ui_system_alert.Alert({
				design: ui_system_alert.AlertDesign.tintedAlert,
				content: main_core.Loc.getMessage('SIGN_PARTIES_STEP_ERROR')
			});
			const layout = this.#stepError.render();
			// ui.system.alert has no attribute option, so the mark is set on the rendered container
			layout.dataset.testid = 'sign-b2e-parties-step-error';
			main_core.Dom.addClass(layout, 'sign-b2e-parties__step-error');
			main_core.Dom.insertAfter(layout, this.#ui.header);
		}
		#hideStepError() {
			this.#stepError?.destroy();
			this.#stepError = null;
		}
		async save(documentId) {
			this.#removeWarningFromBlocks();
			if (!this.validate()) {
				throw new Error('Validation failed');
			}
			try {
				await this.#companySelector.save(documentId);
			} catch (e) {
				this.#setWarning(this.#ui.blocks.companyContent);
				throw e;
			}
		}

		/**
		 * The method of the head is offered by the capability of the company, while the right to use it
		 * belongs to the person - so the person is checked here, on the step where he is chosen, and his
		 * block carries the refusal. The document must already know its company: the provider is a part of
		 * the answer, and it is stored by `save()`.
		 */
		async validateRepresentativeSigningMethod(documentId) {
			const {
				representative
			} = this.getParties();
			if (representative.signingMethod !== sign_v2_b2e_signingMethodSelector.SigningMethod.goskey) {
				return;
			}
			try {
				await this.#api.checkRepresentativeSigningMethod(documentId, representative.entityId, representative.signingMethod, representative.entityType);
			} catch (e) {
				this.#setWarning(this.#ui.blocks.representativeContent);
				throw e;
			}
		}
		getSelectedProvider() {
			return this.#companySelector.getSelectedCompanyProvider();
		}
		isProviderSelected() {
			return Boolean(this.#companySelector.getSelectedCompanyProvider());
		}
		isRepresentativeSelected() {
			return Boolean(this.#representativeSelector.getRepresentativeId());
		}
		getParties() {
			return {
				representative: {
					entityType: this.#representativeSelector.getRepresentativeItemType(),
					entityId: this.#representativeSelector.getRepresentativeId(),
					signingMethod: this.#signingMethodSelector.getSelectedSigningMethod()
				},
				company: {
					entityType: 'company',
					entityId: this.#companySelector.getCompanyId()
				},
				validation: this.#documentValidation.getValidationData(),
				processingMethod: this.#signingMethodSelector.getSelectedProcessingMethod(),
				responsible: this.#responsibleParty.getValue()
			};
		}
		getSelectedCompanyId() {
			return this.#companySelector.getCompanyId();
		}
		#setWarning(block) {
			if (main_core.Type.isNull(block) || main_core.Type.isUndefined(block)) {
				return;
			}
			main_core.Dom.addClass(block, blockWarningClass);
		}
		#removeWarningFromBlocks() {
			for (const block of Object.values(this.#ui.blocks)) {
				if (main_core.Type.isNull(block)) {
					return;
				}
				main_core.Dom.removeClass(block, blockWarningClass);
			}
		}
		#addEditorLayout() {
			main_core.Dom.insertBefore(this.#ui.blocks.validationEditorLayout, this.#ui.blocks.validationReviewerLayout);
			this.#refreshTimeline();
		}
		#removeEditorLayout() {
			main_core.Dom.remove(this.#ui.blocks.validationEditorLayout);
			this.#refreshTimeline();
		}
	}

	exports.Parties = Parties;

})(this.BX.Sign.V2.B2e = this.BX.Sign.V2.B2e || {}, BX, BX.Event, BX.UI.System.Alert, BX.Sign, BX.Sign.V2, BX.Sign.V2.B2e, BX.Sign.V2.B2e, BX.Sign.V2.B2e, BX.Sign.V2.B2e, BX.Sign.V2.B2e, BX.Sign.V2, BX.Sign.V2);
//# sourceMappingURL=parties.bundle.js.map
