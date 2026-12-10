import * as BaseField from '../base/controller';
import * as Component from './component';

type OptionsContent = {
	title: string;
	text: ?string;
	url: ?string;
	html: ?string;
};

type Options = {
	id: ?string;
	name: ?string;
	label: ?string;
	required: ?Boolean;
	value: ?string;
	checked: ?Boolean;
	acceptBySubmit: ?Boolean;
	acceptBySubmitAllowed: ?Boolean;
	isPersonalDataAgreement: ?Boolean;
	agreementNoticeAllowed: ?Boolean;
	agreementNoticeEnabled: ?Boolean;
	agreementNoticeText: ?string;
	revision: ?string;
	kind?: 'legalDocument';
	documentId?: number;
	versionId?: number;
	bindingRevision?: number;
	effectiveText?: string;
	notice?: string;
	content: string|OptionsContent;
};

class Controller extends BaseField.Controller
{
	consentRequested: Boolean = false;
	agreementNoticeVisible: Boolean = false;
	agreementNoticeAcknowledged: Boolean = false;
	agreementNoticeTimer: ?number = null;
	agreementNoticePolicy: string = '';

	static type(): string
	{
		return 'agreement';
	}

	static component()
	{
		return Component.FieldAgreement;
	}

	constructor(options: Options)
	{
		if (options.kind === 'legalDocument')
		{
			if (
				!Number.isSafeInteger(options.documentId) || options.documentId <= 0
				|| !Number.isSafeInteger(options.versionId) || options.versionId <= 0
				|| !Number.isSafeInteger(options.bindingRevision) || options.bindingRevision < 0
				|| typeof options.effectiveText !== 'string'
				|| typeof options.notice !== 'string'
			)
			{
				throw new TypeError('Invalid legal document agreement');
			}

			options.acceptBySubmit = false;
			options.isPersonalDataAgreement = false;
			options.agreementNoticeAllowed = options.notice.trim().length > 0;
			options.agreementNoticeEnabled = options.agreementNoticeAllowed;
			options.agreementNoticeText = options.notice;
		}
		else if (options.acceptBySubmit === true)
		{
			options.checked = true;
			options.required = true;
		}

		options.type = 'agreement';
		options.visible = true;
		options.multiple = false;
		options.items = null;
		options.values = null;
		super(options);
	}

	isLink()
	{
		return !this.isLegalDocument() && !!this.options.content.url;
	}

	isLegalDocument(): boolean
	{
		return this.options.kind === 'legalDocument';
	}

	applyConsent()
	{
		this.consentRequested = false;
		this.item().selected = true;
		this.resetAgreementNotice();
	}

	rejectConsent()
	{
		this.consentRequested = false;
		this.item().selected = false;
		this.resetAgreementNotice();
	}

	isAcceptedBySubmit()
	{
		return this.options.acceptBySubmit === true;
	}

	resetAgreementNotice()
	{
		clearTimeout(this.agreementNoticeTimer);
		this.agreementNoticeTimer = null;
		this.agreementNoticeVisible = false;
		this.agreementNoticeAcknowledged = false;
	}

	getAgreementNoticeText(): string
	{
		return String(this.options.agreementNoticeText || '').trim()
			|| this.messages.get('agreementNoticeDefault');
	}

	getAgreementNoticePolicy(): string
	{
		const options = this.options;

		return JSON.stringify([
			options.id, options.revision, options.content,
			options.agreementNoticeAllowed, options.agreementNoticeEnabled, options.agreementNoticeText,
			options.isPersonalDataAgreement, options.acceptBySubmit, this.required,
			options.kind, options.versionId, options.bindingRevision, options.notice,
		]);
	}

	refreshAgreementNoticePolicy()
	{
		const policy = this.getAgreementNoticePolicy();
		if (policy !== this.agreementNoticePolicy)
		{
			this.resetAgreementNotice();
			this.agreementNoticePolicy = policy;
		}
	}

	requestAgreementNotice(): boolean
	{
		this.refreshAgreementNoticePolicy();

		if (
			this.options.agreementNoticeAllowed !== true
			|| this.options.agreementNoticeEnabled !== true
			|| this.options.isPersonalDataAgreement === true
			|| this.required
			|| this.isAcceptedBySubmit()
			|| this.item().selected
			|| this.agreementNoticeAcknowledged
		)
		{
			return false;
		}

		this.agreementNoticeAcknowledged = true;
		this.agreementNoticeVisible = true;
		this.agreementNoticeTimer = setTimeout(() => {
			this.agreementNoticeVisible = false;
			this.agreementNoticeTimer = null;
		}, 3000);

		return true;
	}

	requestConsent()
	{
		if (this.isAcceptedBySubmit())
		{
			return true;
		}

		this.consentRequested = false;
		if (!this.required || this.valid())
		{
			return true;
		}

		if (!this.isLink())
		{
			this.consentRequested = true;
		}

		return false;
	}
}

export {Controller}
export type {Options}
