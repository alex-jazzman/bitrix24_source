import { Dom, Event, Loc, Tag, Type, Extension } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { Alert, AlertDesign } from 'ui.system.alert';

import {
	DocumentInitiated,
	DocumentMode,
	MemberRole,
	EntityType,
	ProviderCode,
	type DocumentInitiatedType,
	type MemberRoleType,
	type DocumentModeType,
} from 'sign.type';
import { Api, type Provider, type SetupMember } from 'sign.v2.api';
import { CompanySelector, type ProviderSelectedEvent, type CompanySelectedEvent } from 'sign.v2.b2e.company-selector';
import { DocumentValidation, maxReviewersCount } from 'sign.v2.b2e.document-validation';
import { RepresentativeSelector } from 'sign.v2.b2e.representative-selector';
import { ResponsibleParty, type ResponsiblePartyValue } from 'sign.v2.b2e.responsible-party';
import {
	ProcessingMethod,
	SigningMethod,
	SigningMethodSelector,
	type ProcessingMethodType,
} from 'sign.v2.b2e.signing-method-selector';
import { type BlankSelectorConfig } from 'sign.v2.blank-selector';
import { Helpdesk, Hint, SignSettingsItemCounter } from 'sign.v2.helper';
import { isTemplateMode } from 'sign.v2.sign-settings';

import './style.css';

const blockWarningClass = 'sign-document-b2e-parties__item_content--warning';
const withoutAuthorityHintClass = '--without-authority-hint';

export type PartiesData = {
	entityType: string,
	entityId: ?number,
	role?: MemberRoleType,
	signingMethod?: ?string,
};
export type PartiesDetails = {
	representative: PartiesData,
	company: PartiesData,
	validation: Array<PartiesData>,
	processingMethod: ProcessingMethodType,
	responsible: ResponsiblePartyValue,
};
export type ProcessingSettings = {
	processingMethod: ?string,
	responsibleEntityType?: ?string,
	responsibleEntityId?: ?number,
	taskEnabled?: boolean,
	taskDeadlineDays?: ?number,
};
type Options = BlankSelectorConfig & { documentInitiatedType?: DocumentInitiatedType, documentMode?: DocumentModeType };

const currentUserId = Extension.getSettings('sign.v2.b2e.parties').get('currentUserId');
const reviewerSelectorContainerListId = 'reviewer-selector-list-container';

const HelpdeskCodes = Object.freeze({
	ReviewerRoleDetails: '20801214',
});

export class Parties extends EventEmitter
{
	#api: Api = new Api();
	#companySelector: CompanySelector = null;
	#representativeSelector: RepresentativeSelector = null;
	#signingMethodSelector: SigningMethodSelector = null;
	#responsibleParty: ResponsibleParty = null;
	#isProcessingOffered: boolean = false;
	#processingMethods: Array<string> = [ProcessingMethod.sign];
	#initiatedByType: ?DocumentInitiatedType = null;
	#documentValidation: DocumentValidation = null;
	#addReviewerButton: ?HTMLElement = null;
	#stepError: ?Alert = null;
	#representativeError: ?HTMLElement = null;
	#ui = {
		container: null,
		header: null,
		blocks: {
			companyContent: null,
			representativeContent: null,
			validationEditorLayout: null,
			validationReviewerLayout: null,
		},
	};

	constructor(blankSelectorConfig: Options, hcmLinkAvailable: boolean)
	{
		super();
		this.setEventNamespace('BX.Sign.V2.B2e.Parties');

		const { region, documentInitiatedType, documentMode } = blankSelectorConfig;
		const isTemplate = isTemplateMode(documentMode || DocumentMode.document);
		this.#initiatedByType = documentInitiatedType ?? null;

		this.#representativeSelector = new RepresentativeSelector({
			roleEnabled: isTemplate,
			context: `sign_b2e_representative_selector_assignee_${currentUserId}`,
			onSelect: () => this.#hideRepresentativeError(),
		});
		this.#companySelector = new CompanySelector({
			region,
			documentInitiatedType,
			isHcmLinkAvailable: hcmLinkAvailable,
			needOpenCrmSaveAndEditCompanySliders: isTemplate,
		});

		this.#signingMethodSelector = new SigningMethodSelector({
			onChange: () => this.#onProcessingMethodChange(),
		});
		this.#responsibleParty = new ResponsibleParty({
			context: `sign_b2e_responsible_party_selector_${currentUserId}`,
		});

		this.#companySelector.subscribe('onSelect', (event: CompanySelectedEvent) => {
			this.#refreshSigningMethodAvailability();
			this.emit('onCompanySelect', event);
		});

		this.#companySelector.subscribe('onProviderSelect', (event: ProviderSelectedEvent) => {
			this.#refreshSigningMethodAvailability();
			this.emit('onProviderSelect', event);
		});

		this.#documentValidation = new DocumentValidation(
			isTemplate,
			() => this.#checkAddReviewerLimit(),
		);
	}

	setEntityId(entityId: number): void
	{
		this.#companySelector.setOptions({ entityId });
	}

	setInitiatedByType(initiatedByType: string): void
	{
		this.#companySelector.setInitiatedByType(initiatedByType);

		const isSwitchedToCompany = initiatedByType === DocumentInitiated.company
			&& this.#initiatedByType !== DocumentInitiated.company
		;
		this.#initiatedByType = initiatedByType;
		if (isSwitchedToCompany)
		{
			this.#signingMethodSelector.setSavedProcessingMethod(ProcessingMethod.sign);
			this.#responsibleParty.reset();
			this.#hideRepresentativeError();
		}

		this.#applyProcessingMethods();
	}

	async reloadCompanyProviders(selectFirst: boolean): void
	{
		await this.#companySelector.reloadCompanyProviders(selectFirst);
	}

	setEditorAvailability(isAvailable: boolean): void
	{
		if (isAvailable)
		{
			this.#addEditorLayout();

			return;
		}

		this.#removeEditorLayout();
		this.#documentValidation.editorRepresentativeSelector.onSelectorItemDeselectedHandler();
	}

	setEditorVisibility(isVisible: boolean): void
	{
		if (isVisible)
		{
			this.#addEditorLayout();

			return;
		}

		this.#removeEditorLayout();
	}

	loadCompany(companyUid: string, entityId: number | null): void
	{
		this.#companySelector.load(companyUid, entityId);
	}

	loadFirstCompany(): void
	{
		this.#companySelector.loadFirstCompany();
	}

	loadRepresentative(
		representativeId: number,
		entityType: string = EntityType.USER,
		signingMethod: ?string = null,
	): void
	{
		this.#representativeSelector.load(representativeId, entityType);
		this.#signingMethodSelector.setSelectedMethod(signingMethod);
	}

	/**
	 * The server lists the methods available while the feature is on. The review and the automatic
	 * processing are offered only for a template of an employee, and the sender may change on the first step.
	 */
	setProcessingMethods(methods: Array<string>): void
	{
		this.#processingMethods = methods;
		this.#applyProcessingMethods();
	}

	isProcessingOffered(): boolean
	{
		return this.#isProcessingOffered;
	}

	loadProcessingSettings(settings: ProcessingSettings): void
	{
		this.#signingMethodSelector.setSavedProcessingMethod(settings.processingMethod ?? null);
		this.#responsibleParty.load({
			entityType: settings.responsibleEntityType ?? null,
			entityId: settings.responsibleEntityId ?? null,
			taskEnabled: settings.taskEnabled === true,
			taskDeadlineDays: settings.taskDeadlineDays ?? null,
		});
		this.#refreshProcessingBlocks();
	}

	loadFirstRepresentative(): void
	{
		this.#representativeSelector.loadFistRepresentative();
	}

	loadValidator(members: Array<SetupMember>): void
	{
		const reviewers = members.filter(
			(member: SetupMember): boolean => member.role === MemberRole.reviewer,
		);
		this.#documentValidation.loadReviewers(reviewers);

		const editors = members.filter(
			(member: SetupMember): boolean => member.role === MemberRole.editor,
		);
		this.#documentValidation.loadEditors(editors);
	}

	getLayout(): HTMLElement
	{
		const previousContainer = this.#ui.container;
		const signingMethodLayout = this.#signingMethodSelector.getLayout();
		const signingMethodBlock = previousContainer?.querySelector(
			'[data-test-id="sign-b2e-signing-method-selector"]',
		);
		if (signingMethodBlock)
		{
			Dom.append(signingMethodBlock, signingMethodLayout);
		}
		this.#ui.container = null;

		this.#ui.blocks.companyContent = Tag.render`
			<div class="sign-b2e-settings__item" data-testid="sign-b2e-parties-company">
				<p class="sign-b2e-settings__item_title">
					<span>${Loc.getMessage('SIGN_PARTIES_ITEM_COMPANY')}</span>
					<span
						data-hint="${Loc.getMessage('SIGN_PARTIES_ITEM_COMPANY_HINT')}"
					></span>
				</p>
				${this.#companySelector.getLayout()}
			</div>
		`;
		Hint.create(this.#ui.blocks.companyContent);
		this.#ui.blocks.representativeContent = Tag.render`
			<div class="sign-b2e-settings__item --representative" data-testid="sign-b2e-parties-representative">
				<p class="sign-b2e-settings__item_title">
					${Loc.getMessage('SIGN_PARTIES_ITEM_REPRESENTATIVE')}
				</p>
				${this.#representativeSelector.getLayout()}
			</div>
		`;
		this.#refreshSigningMethodAvailability();
		const providerLayout = Tag.render`
			<div class="sign-b2e-settings__item" data-testid="sign-b2e-parties-provider">
				<p class="sign-b2e-settings__item_title">
					${Loc.getMessage('SIGN_PARTIES_ITEM_PROVIDER')}
				</p>
				${this.#companySelector.getProviderLayout()}
			</div>
		`;

		this.#ui.blocks.validationReviewerLayout = Tag.render`
			<div class="sign-b2e-settings__item --reviewer" data-testid="sign-b2e-parties-validation-reviewer">
				<p class="sign-b2e-settings__item_title">
					${Loc.getMessage('SIGN_PARTIES_ITEM_VALIDATION_REVIEWER')}
				</p>
				<div id="${reviewerSelectorContainerListId}">
					${this.#documentValidation.getReviewerLayoutList()}
				</div>
				${this.#createAddReviewerButton()}
				<p class="sign-wizard__notice">
				${Helpdesk.replaceLink(
					Loc.getMessage('SIGN_PARTIES_ADD_REVIEWER_BUTTON_HINT', { '#LIMIT#': maxReviewersCount }),
					HelpdeskCodes.ReviewerRoleDetails,
				)}
				</p>
			</div>
		`;

		this.#ui.blocks.validationEditorLayout = Tag.render`
			<div class="sign-b2e-settings__item --editor" data-testid="sign-b2e-parties-validation-editor">
				<p class="sign-b2e-settings__item_title">
					${Loc.getMessage('SIGN_PARTIES_ITEM_VALIDATION_EDITOR')}
				</p>
				${this.#documentValidation.getEditorLayout()}
			</div>
		`;

		this.#ui.header = Tag.render`
			<h1 class="sign-b2e-settings__header">${Loc.getMessage('SIGN_PARTIES_HEADER')}</h1>
		`;

		// The blocks follow the order of execution: the representative decides after the reviewers.
		this.#ui.container = Tag.render`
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

	#applyProcessingMethods(): void
	{
		const methods = this.#initiatedByType === DocumentInitiated.employee
			? this.#processingMethods
			: this.#processingMethods.filter((method: string): boolean => method === ProcessingMethod.sign)
		;
		this.#signingMethodSelector.setProcessingMethods(methods);
		this.#isProcessingOffered = methods.some((method: string): boolean => method !== ProcessingMethod.sign);
		this.#refreshProcessingBlocks();
	}

	#onProcessingMethodChange(): void
	{
		if (this.#signingMethodSelector.getSelectedProcessingMethod() !== ProcessingMethod.review)
		{
			this.#hideRepresentativeError();
		}

		this.#refreshProcessingBlocks();
	}

	#isResponsibleOffered(): boolean
	{
		const responsible = this.#responsibleParty.getValue();

		return this.#isProcessingOffered
			|| this.#signingMethodSelector.getSelectedProcessingMethod() !== ProcessingMethod.sign
			|| Type.isInteger(responsible.entityId)
			|| responsible.taskEnabled
		;
	}

	#refreshProcessingBlocks(): void
	{
		if (!this.#ui.container)
		{
			return;
		}

		// The right to act without a power of attorney matters only when the representative signs.
		const isSigning = this.#signingMethodSelector.getSelectedProcessingMethod() === ProcessingMethod.sign;
		if (isSigning)
		{
			Dom.removeClass(this.#ui.blocks.representativeContent, withoutAuthorityHintClass);
		}
		else
		{
			Dom.addClass(this.#ui.blocks.representativeContent, withoutAuthorityHintClass);
		}

		const responsibleLayout = this.#responsibleParty.getLayout();
		if (this.#isResponsibleOffered())
		{
			Dom.append(responsibleLayout, this.#ui.container);
		}
		else
		{
			Dom.remove(responsibleLayout);
		}

		this.#refreshTimeline();
	}

	/**
	 * The server decides whether the method may be offered for this company; the wizard adds the only
	 * thing the server cannot know — which of the company providers the document goes through.
	 */
	#refreshSigningMethodAvailability(): void
	{
		const isGoskeyLiteSelected = this.#companySelector.getSelectedCompanyProvider()?.code === ProviderCode.goskeyLite;

		this.#signingMethodSelector.setAvailable(
			isGoskeyLiteSelected && this.#companySelector.isRepresentativeSigningAvailable(),
		);
		this.#refreshTimeline();
	}

	#refreshTimeline(): void
	{
		if (!this.#ui.container)
		{
			return;
		}

		const signingMethodLayout = this.#signingMethodSelector.getLayout();
		const signingMethodBlock = [...signingMethodLayout.children].find((child) => {
			return Dom.hasClass(child, 'sign-b2e-settings__item');
		});
		if (signingMethodBlock)
		{
			Dom.insertAfter(signingMethodBlock, this.#ui.blocks.representativeContent);
		}
		Dom.remove(signingMethodLayout);

		const blocks = [...this.#ui.container.children].filter((child) => {
			return Dom.hasClass(child, 'sign-b2e-settings__item');
		});
		blocks.forEach((block) => {
			const counter = [...block.children].find((child) => {
				return Dom.hasClass(child, 'sign-b2e-settings__counter');
			});
			if (counter)
			{
				Dom.remove(counter);
			}
		});

		const scrollTop = document.documentElement.scrollTop;
		SignSettingsItemCounter.numerate(this.#ui.container);
		document.documentElement.scrollTop = scrollTop;
	}

	#createAddReviewerButton(): HTMLElement
	{
		this.#addReviewerButton = Tag.render`
			<button type="button" class="sign-b2e-document-setup__add-button">
				<span class="sign-b2e-document-setup__add-button_text">
					${Loc.getMessage('SIGN_PARTIES_ADD_REVIEWER_BUTTON_TITLE')}
				</span>
				<span class="sign-b2e-document-setup__add-button_disabled_hint" data-hint="${Loc.getMessage('SIGN_PARTIES_ADD_REVIEWER_BUTTON_DISABLED_HINT', { '#LIMIT#': maxReviewersCount })}"></span>
			</button>
		`;
		Hint.create(this.#addReviewerButton);

		Event.bind(this.#addReviewerButton, 'click', (): void => {
			const container = document.getElementById(reviewerSelectorContainerListId);
			if (container === null)
			{
				return;
			}

			const selector = this.#documentValidation.addReviewerRepresentativeSelector();
			Dom.append(selector, container);

			this.#checkAddReviewerLimit();
		});

		this.#checkAddReviewerLimit();

		return this.#addReviewerButton;
	}

	#checkAddReviewerLimit(): void
	{
		if (this.#addReviewerButton === null)
		{
			return;
		}

		const reviewersCount = this.#documentValidation.getReviewerRepresentativeSelectorCount();
		this.#addReviewerButton.disabled = reviewersCount >= maxReviewersCount;
	}

	validate(): boolean
	{
		const isCompanyValid = this.#companySelector.validate();
		const isRepresentativeValid = this.#representativeSelector.validate();
		const isReviewWithoutRepresentative = !isRepresentativeValid
			&& this.#signingMethodSelector.getSelectedProcessingMethod() === ProcessingMethod.review
		;
		const isResponsibleValid = !this.#isResponsibleOffered() || this.#responsibleParty.validate();

		if (isReviewWithoutRepresentative)
		{
			this.#showRepresentativeError();
		}
		else
		{
			this.#hideRepresentativeError();
		}

		if (isReviewWithoutRepresentative || !isResponsibleValid)
		{
			this.#showStepError();
		}
		else
		{
			this.#hideStepError();
		}

		return isCompanyValid && isRepresentativeValid && isResponsibleValid;
	}

	#showRepresentativeError(): void
	{
		if (this.#representativeError)
		{
			return;
		}

		this.#representativeError = Tag.render`
			<p class="sign-b2e-parties__field-error" data-testid="sign-b2e-parties-representative-error">
				${Loc.getMessage('SIGN_PARTIES_REPRESENTATIVE_ERROR_EMPTY_FOR_REVIEW')}
			</p>
		`;
		Dom.insertAfter(this.#representativeError, this.#representativeSelector.getLayout());
	}

	#hideRepresentativeError(): void
	{
		Dom.remove(this.#representativeError);
		this.#representativeError = null;
	}

	#showStepError(): void
	{
		if (this.#stepError || !this.#ui.container)
		{
			return;
		}

		this.#stepError = new Alert({
			design: AlertDesign.tintedAlert,
			content: Loc.getMessage('SIGN_PARTIES_STEP_ERROR'),
		});
		const layout = this.#stepError.render();
		// ui.system.alert has no attribute option, so the mark is set on the rendered container
		layout.dataset.testid = 'sign-b2e-parties-step-error';
		Dom.addClass(layout, 'sign-b2e-parties__step-error');
		Dom.insertAfter(layout, this.#ui.header);
	}

	#hideStepError(): void
	{
		this.#stepError?.destroy();
		this.#stepError = null;
	}

	async save(documentId: string)
	{
		this.#removeWarningFromBlocks();
		if (!this.validate())
		{
			throw new Error('Validation failed');
		}

		try
		{
			await this.#companySelector.save(documentId);
		}
		catch (e)
		{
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
	async validateRepresentativeSigningMethod(documentId: string): Promise<void>
	{
		const { representative } = this.getParties();
		if (representative.signingMethod !== SigningMethod.goskey)
		{
			return;
		}

		try
		{
			await this.#api.checkRepresentativeSigningMethod(
				documentId,
				representative.entityId,
				representative.signingMethod,
				representative.entityType,
			);
		}
		catch (e)
		{
			this.#setWarning(this.#ui.blocks.representativeContent);
			throw e;
		}
	}

	getSelectedProvider(): Provider | null
	{
		return this.#companySelector.getSelectedCompanyProvider();
	}

	isProviderSelected(): boolean
	{
		return Boolean(this.#companySelector.getSelectedCompanyProvider());
	}

	isRepresentativeSelected(): boolean
	{
		return Boolean(this.#representativeSelector.getRepresentativeId());
	}

	getParties(): PartiesDetails
	{
		return {
			representative: {
				entityType: this.#representativeSelector.getRepresentativeItemType(),
				entityId: this.#representativeSelector.getRepresentativeId(),
				signingMethod: this.#signingMethodSelector.getSelectedSigningMethod(),
			},
			company: {
				entityType: 'company',
				entityId: this.#companySelector.getCompanyId(),
			},
			validation: this.#documentValidation.getValidationData(),
			processingMethod: this.#signingMethodSelector.getSelectedProcessingMethod(),
			responsible: this.#responsibleParty.getValue(),
		};
	}

	getSelectedCompanyId(): number
	{
		return this.#companySelector.getCompanyId();
	}

	#setWarning(block: HTMLDivElement): void
	{
		if (Type.isNull(block) || Type.isUndefined(block))
		{
			return;
		}

		Dom.addClass(block, blockWarningClass);
	}

	#removeWarningFromBlocks(): void
	{
		for (const block of Object.values(this.#ui.blocks))
		{
			if (Type.isNull(block))
			{
				return;
			}

			Dom.removeClass(block, blockWarningClass);
		}
	}

	#addEditorLayout(): void
	{
		Dom.insertBefore(this.#ui.blocks.validationEditorLayout, this.#ui.blocks.validationReviewerLayout);
		this.#refreshTimeline();
	}

	#removeEditorLayout(): void
	{
		Dom.remove(this.#ui.blocks.validationEditorLayout);
		this.#refreshTimeline();
	}
}
