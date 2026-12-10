import * as Type from './types';
import * as Field from '../field/registry';
import * as Pager from './pager';
import * as Messages from './messages';
import * as Design from './design';
import Dependence from './dependence';
import Analytics from './analytics';
import ReCaptcha from './recaptcha';
import YandexCaptcha from './yandexcaptcha';
import { Basket } from './basket';
import * as Components from './components/registry';
import * as Util from '../util/registry';
import { Aria } from '../util/aria';
import Event from '../util/event';
import Uploader from './uploader';

const DefaultOptions: Type.Options = {
	view: 'inline',
};

let legalDocumentInstanceCounter = 0;

class Controller extends Event
{
	#id: string;
	#legalDocumentInstanceId: number = ++legalDocumentInstanceCounter;
	identification: Type.Identification = {};
	view: Type.View = { type: 'inline' };
	provider: Object = {};
	analyticsHandler: Object = {};
	languages: Array = [];
	language: string = 'en';
	messages: Messages.Storage;
	design: Design.Model;
	editMode: boolean;

	#fields: Array<Field.BaseField> = [];
	#legalFieldLabels: ?string = null;
	#legalConfigSignature: ?string = null;
	#dependence: Dependence;
	#properties: Object = {};
	agreements: Array<Field.AgreementField.Controller> = [];
	legalDocumentsService: Object | null = null;
	basket: Basket;
	analytics: Analytics;
	recaptcha: ReCaptcha;
	yandexCaptcha: YandexCaptcha;
	abuse: Type.Abuse;
	uploader: Uploader;

	title: string;
	buttonCaption: string;
	desc: string;
	useSign: boolean = false;

	date: Type.Date = {
		dateFormat: 'DD.MM.YYYY',
		dateTimeFormat: 'DD.MM.YYYY HH:mm:ss',
		sundayFirstly: false,
	};

	currency: Type.Currency = {
		code: 'USD',
		title: '$',
		format: '$#',
	};

	#personalisation = {
		title: '',
		desc: '',
	};

	validated: Boolean = false;
	visible: Boolean = true;
	loading: Boolean = false;
	disabled: Boolean = false;
	sent: Boolean = false;
	error: Boolean | Error = false;

	pager: Pager.Navigation;
	state: Element;
	stateText: String = '';
	stateButton: Object = {
		text: '',
		handler: null,
	};

	node: Element;
	#vue: Object;

	constructor(options: Type.Options = DefaultOptions)
	{
		super(options);

		this.setGlobalEventNamespace('b24:form');
		this.messages = new Messages.Storage();
		this.design = new Design.Model();
		this.#dependence = new Dependence(this);
		this.analytics = new Analytics(this);
		this.recaptcha = new ReCaptcha();
		this.yandexCaptcha = new YandexCaptcha();
		this.abuse = options.abuse;

		this.emit(Type.EventTypes.initBefore, options);

		// eslint-disable-next-line no-param-reassign
		options = this.adjust(options);

		this.uploader = new Uploader(this);

		this.#id = options.id || (
			Math.random().toString().split('.')[1]
			+
			Math.random().toString().split('.')[1]
		);

		this.provider = options.provider || {};
		this.analyticsHandler = options.analyticsHandler || {};

		this.editMode = options.editMode ?? false;

		if (this.provider.form)
		{
			this.loading = true;
			if (this.provider.form)
			{
				if (typeof this.provider.form === 'string')
				{

				}
				else if (typeof this.provider.form === 'function')
				{
					this.provider.form()
						.then(options => {
							this.adjust(options);
							this.load();
						})
						.catch((e) => {
							if (window.console && console.log)
							{
								console.log('b24form get `form` error:', e.message);
							}
						});
				}
			}
		}
		else
		{
			this.load();
			if (this.provider.user)
			{
				if (typeof this.provider.user === 'string')
				{

				}
				else if (this.provider.user instanceof Promise)
				{
					this.provider.user
						.then(user => {
							this.setValues(user);
							return user;
						})
						.catch((e) => {
							if (window.console && console.log)
							{
								console.log('b24form get `user` error:', e.message);
							}
						});
				}
				else if (typeof this.provider.user === 'object')
				{
					this.setValues(this.provider.user);
				}
			}
		}

		this.emit(Type.EventTypes.init);

		this.render();

		// track form views
		Util.ViewObserver.observe(
			document.querySelector('#b24-' + this.getId() + ' .b24-form-wrapper'),
			() => {
				this.emit(Type.EventTypes.view);
			},
		);
	}

	load()
	{
		if (this.visible)
		{
			this.show();
		}
	}

	reset()
	{
		this.agreements.forEach((field) => field.resetAgreementNotice());

		this.#fields.forEach((field) => {
			field.reset();

			if (this.#dependence)
			{
				this.#dependence.trigger(field, 'change');
			}
		});

		this.pager.first();
	}

	show()
	{
		this.visible = true;
		this.emitOnce(Type.EventTypes.showFirst);
		this.emit(Type.EventTypes.show);
	}

	hide()
	{
		this.visible = false;
		this.emit(Type.EventTypes.hide);
	}

	submit(): boolean
	{
		const legalErrorMessages = {
			STALE_PRESENTATION: 'legalPresentationStale',
			POLICY_UNAVAILABLE: 'legalPolicyUnavailable',
			FEATURE_UNAVAILABLE: 'legalFeatureUnavailable',
		};
		if (this.loading && this.legalDocumentsService)
		{
			return false;
		}

		this.error = false;
		this.sent = false;
		if (this.legalDocumentsService && !this.legalDocumentsService.canSubmit())
		{
			this.error = true;
			const errorCode = this.legalDocumentsService.getLoadErrorCode?.();
			const messageKey = legalErrorMessages[errorCode] || 'legalFeatureUnavailable';
			this.stateText = this.messages.get(messageKey) || this.messages.get('stateError');

			return false;
		}
		const legalDocumentsService = this.legalDocumentsService;
		const presentationGeneration = legalDocumentsService?.getPresentationGeneration();
		const requireCurrentPresentation = () => {
			if (
				this.legalDocumentsService !== legalDocumentsService
				|| (legalDocumentsService && !legalDocumentsService.isPresentationCurrent(presentationGeneration))
			)
			{
				const error = new Error('Legal presentation changed');
				error.code = 'STALE_PRESENTATION';
				throw error;
			}
		};

		if (!this.valid())
		{
			this.#sendValidationError();
			const firstInvalidField = this.#fields.find((field) => !field.valid());

			if (firstInvalidField)
			{
				this.#focusFirstInvalidField(firstInvalidField);
			}

			return false;
		}

		Field.Storage.storeFieldValues(this.getFields());

		if (this.recaptcha.canUse() && !this.recaptcha.isVerified())
		{
			this.recaptcha.verify(() => this.submit());

			return false;
		}

		if (this.yandexCaptcha.canUse() && !this.yandexCaptcha.isVerified())
		{
			this.yandexCaptcha.verify(() => this.submit());

			return false;
		}

		const notices = this.agreements.map((field) => field.requestAgreementNotice());
		if (notices.some((shown) => shown))
		{
			return false;
		}

		this.loading = true;
		let promise = Promise.resolve();
		const eventData = {
			promise,
		};
		this.emit(Type.EventTypes.submit, eventData);
		promise = eventData.promise || promise;

		if (!this.provider.submit)
		{
			this.loading = false;

			return true;
		}

		if (this.uploader.hasFilesToSend())
		{
			promise = promise.then(() => {
				requireCurrentPresentation();
				return this.uploader.upload();
			});
		}

		const consents = this.agreements.filter((field) => !field.isLegalDocument()).reduce((acc, field) => {
			acc[field.name] = field.value();

			return acc;
		}, {});

		const formData = new FormData();
		formData.set('properties', JSON.stringify(this.#properties));
		formData.set('consents', JSON.stringify(consents));
		formData.set('recaptcha', this.recaptcha.getResponse());
		formData.set('yandexSmartCaptcha', this.yandexCaptcha.getResponse());
		formData.set('timeZoneOffset', new Date().getTimezoneOffset());

		promise = promise.then(() => {
			formData.set('values', JSON.stringify(this.values()));
		});

		if (typeof this.provider.submit === 'string')
		{
			promise = promise.then(() => {
				requireCurrentPresentation();
				return window.fetch(this.provider.submit, {
					method: 'POST',
					mode: 'cors',
					cache: 'no-cache',
					headers: {
						'Origin': window.location.origin,
					},
					body: formData,
				});
			});
		}
		else if (typeof this.provider.submit === 'function')
		{
			promise = promise.then(() => {
				requireCurrentPresentation();
				formData.set('properties', JSON.stringify(this.#properties));

				return this.provider.submit(this, formData);
			});
		}

		promise.then((data: Type.SubmitResponse) => {
			if (legalDocumentsService)
			{
				requireCurrentPresentation();
				if (!data?.resultId)
				{
					throw new Error('Invalid legal submission response');
				}
				legalDocumentsService.beginNewAttempt();
			}

			this.sent = true;
			this.loading = false;

			this.stateText = data.message || this.messages.get('stateSuccess');

			if (!data.resultId)
			{
				this.error = true;

				return;
			}
			this.emit(Type.EventTypes.sendSuccess, data);

			const redirect = data.redirect || {};
			if (redirect.url)
			{
				const handler = () => {
					try
					{
						top.location = redirect.url;
					}
					catch (e) {}
					window.location = redirect.url;
				};

				if (data.pay)
				{
					this.stateButton.text = this.messages.get('stateButtonPay');
					this.stateButton.handler = handler;
				}

				setTimeout(handler, (redirect.delay || 0) * 1000);
			}
			else if (data.refill?.active)
			{
				this.stateButton.text = data.refill.caption;
				this.stateButton.handler = () => {
					this.sent = false;
					this.reset();
				};
			}
		}).catch(e => {
			if (e?.code === 'STALE_PRESENTATION')
			{
				legalDocumentsService?.invalidate();
			}
			this.error = true;
			this.loading = false;
			this.stateText = this.messages.get(legalErrorMessages[e?.code]) || this.messages.get('stateError');
			this.emit(Type.EventTypes.sendError, e);
		});

		return false;
	}

	#sendValidationError(): void
	{
		try
		{
			const request = this.analyticsHandler(
				'error',
				this.identification.id,
				{ errorType: 'validation' },
			);
			request?.catch?.(() => null);
		}
		catch
		{
			// Telemetry must not block submission.
		}
	}

	setValues(values: {[string]: string})
	{
		if (!values || typeof values !== 'object')
		{
			return;
		}

		if (this.#personalisation.title)
		{
			this.title = Util.Conv.replaceText(this.#personalisation.title, values);
		}
		if (this.#personalisation.desc)
		{
			this.desc = Util.Conv.replaceText(this.#personalisation.desc, values);
		}

		this.#fields.forEach(field => {
			const value = values[field.type] || values[field.name]
			if (typeof value === 'undefined' || !field.item())
			{
				return;
			}

			field.setValues(Array.isArray(value) ? value : [value]);
		});
	}

	adjust(options: Type.Options = DefaultOptions)
	{
		options = Object.assign({}, DefaultOptions, options);
		const nextIdentification = options.identification
			? { ...this.identification, ...options.identification }
			: this.identification;
		const identificationChanged = ['id', 'sec', 'address'].some(
			(key) => nextIdentification[key] !== this.identification[key],
		);
		const fieldLabels = Array.isArray(options.fields)
			? JSON.stringify(options.fields.map((field) => field.label ?? ''))
			: null;
		const fieldsChanged = fieldLabels !== null && fieldLabels !== this.#legalFieldLabels;
		if (fieldLabels !== null) { this.#legalFieldLabels = fieldLabels; }
		const legalConfig = Object.prototype.hasOwnProperty.call(options, 'legalDocuments')
			? JSON.stringify(options.legalDocuments)
			: null;
		const legalConfigChanged = legalConfig !== null && legalConfig !== this.#legalConfigSignature;
		if (legalConfig !== null) { this.#legalConfigSignature = legalConfig; }
		if (this.legalDocumentsService && (identificationChanged || fieldsChanged || legalConfigChanged))
		{
			const legalDocumentsService = this.legalDocumentsService;
			this.replaceLegalDocuments(null);
			if (identificationChanged)
			{
				legalDocumentsService.changeForm(Number(nextIdentification.id), {
					sec: nextIdentification.sec,
					address: nextIdentification.address,
				});
			}
			else
			{
				legalDocumentsService.invalidate();
			}
			const loadingPresentation = legalDocumentsService.load();
			const presentationGeneration = legalDocumentsService.getGeneration();
			void loadingPresentation
				.then((presentation) => {
					if (
						presentation
						&& this.legalDocumentsService === legalDocumentsService
						&& legalDocumentsService.isPresentationCurrent(presentationGeneration)
					)
					{
						this.replaceLegalDocuments(presentation);
					}
				})
				.catch(() => {});
		}

		if (typeof options.identification === 'object')
		{
			this.identification = options.identification;
		}

		// must be applied before setFields(): field components read it while building their own preview
		if (typeof options.editMode === 'boolean')
		{
			this.editMode = options.editMode;
		}

		if (options.messages)
		{
			this.messages.setMessages(options.messages || {});
		}
		if (options.language)
		{
			this.language = options.language;
			this.messages.setLanguage(this.language);
		}
		if (options.languages)
		{
			this.languages = options.languages;
		}
		////////////////////////////////////////

		if (options.handlers && typeof options.handlers === 'object')
		{
			Object.keys(options.handlers).forEach(key => this.subscribe(key, options.handlers[key]));
		}
		if (options.properties && typeof options.properties === 'object')
		{
			Object.keys(options.properties).forEach(key => this.setProperty(key, options.properties[key]));
		}

		if (typeof options.title !== 'undefined')
		{
			this.#personalisation.title = options.title;
			this.title = Util.Conv.replaceText(options.title, {});
		}
		if (typeof options.desc !== 'undefined')
		{
			this.#personalisation.desc = options.desc;
			this.desc = Util.Conv.replaceText(options.desc, {});
		}
		if (typeof options.useSign !== 'undefined')
		{
			this.useSign = !!options.useSign;
		}
		if (typeof options.date === 'object')
		{
			this.setDate(options.date);
		}
		if (typeof options.currency === 'object')
		{
			this.setCurrency(options.currency);
		}

		if (Array.isArray(options.fields))
		{
			this.setFields(options.fields);
		}
		if (Array.isArray(options.agreements))
		{
			const legalDocuments = this.agreements.filter((field) => field.isLegalDocument());
			this.agreements.filter((field) => !field.isLegalDocument())
				.forEach((field) => field.resetAgreementNotice());
			this.agreements = [];
			options.agreements.forEach(fieldOptions => {
				if (this.legalDocumentsService && fieldOptions.kind === 'legalDocument') { return; }
				fieldOptions.messages = this.messages;
				fieldOptions.design = this.design;
				this.agreements.push(new Field.AgreementField.Controller(fieldOptions));
			});
			this.agreements.push(...legalDocuments);
		}

		this.setView(options.view);

		if (typeof options.buttonCaption !== 'undefined')
		{
			this.buttonCaption = options.buttonCaption;
		}

		if (typeof options.visible !== 'undefined')
		{
			this.visible = !!options.visible;
		}

		if (typeof options.design !== 'undefined')
		{
			this.design.adjust({proxy: options.proxy, ...options.design});
		}

		if (typeof options.captcha !== 'undefined'
			&& options.captcha.service === 'google'
			&& typeof options.captcha.recaptcha !== 'undefined'
		)
		{
			this.recaptcha.adjust(options.captcha.recaptcha);
		}

		if (typeof options.captcha !== 'undefined'
			&& options.captcha.service === 'yandex'
			&& typeof options.captcha.yandexCaptcha !== 'undefined'
		)
		{
			this.yandexCaptcha.adjust(options.captcha.yandexCaptcha);
		}

		if (Array.isArray(options.dependencies))
		{
			this.#dependence.setDependencies(options.dependencies);
		}

		if (options.node)
		{
			this.node = options.node;
		}

		if (!this.node)
		{
			this.node = document.createElement('div');
			document.body.appendChild(this.node);
		}

		return options;
	}

	setView(options: string|Type.View)
	{
		let view = (typeof (options || '') === 'string')
			? {type: options}
			: options;

		if (typeof view.type !== 'undefined')
		{
			this.view.type = Type.ViewTypes.includes(view.type)
				? view.type
				: 'inline';
		}

		if (typeof view.position !== 'undefined')
		{
			this.view.position = Type.ViewPositions.includes(view.position)
				? view.position
				: null;
		}
		if (typeof view.vertical !== 'undefined')
		{
			this.view.vertical = Type.ViewVerticals.includes(view.vertical)
				? view.vertical
				: null;
		}
		if (typeof view.title !== 'undefined')
		{
			this.view.title = view.title;
		}
		if (typeof view.delay !== 'undefined')
		{
			this.view.delay = parseInt(view.delay);
			this.view.delay = isNaN(this.view.delay) ? 0 : this.view.delay;
		}
		this.view.hideOnOverlayClick = typeof view.hideOnOverlayClick !== "undefined"
			? Boolean(view.hideOnOverlayClick)
			: true
		;
	}

	setDate(date: Type.Date)
	{
		if (typeof date !== 'object')
		{
			return;
		}

		if (date.dateFormat)
		{
			this.date.dateFormat = date.dateFormat
		}
		if (date.dateTimeFormat)
		{
			this.date.dateTimeFormat = date.dateTimeFormat
		}
		if (typeof date.sundayFirstly !== 'undefined')
		{
			this.date.sundayFirstly = date.sundayFirstly
		}
	}

	setCurrency(currency: Type.Currency)
	{
		if (typeof currency !== 'object')
		{
			return;
		}

		if (currency.code)
		{
			this.currency.code = currency.code
		}
		if (currency.title)
		{
			this.currency.title = currency.title
		}
		if (currency.format)
		{
			this.currency.format = currency.format
		}
	}

	setFields(fieldOptionsList: Array<Field.Options>)
	{
		this.#fields = [];

		let page = new Pager.Page(this.title);
		this.pager = new Pager.Navigation();
		this.pager.add(page);
		fieldOptionsList.forEach(options => {
			switch (options.type)
			{
				case 'page':
					page = new Pager.Page(options.label || this.title);
					this.pager.add(page);
					return;

				case 'date':
				case 'datetime':
				case 'rq':
					options.format = options.type === 'date'
						? this.date.dateFormat
						: this.date.dateTimeFormat;
					options.sundayFirstly = this.date.sundayFirstly;
					break;

				case 'product':
					options.currency = this.currency;
					break;
			}

			if (Array.isArray(options.items) && options.items.length > 0)
			{
				options.items = options.items.filter(item => !item.disabled);
			}

			options.messages = this.messages;
			options.design = this.design;

			let field = Field.Factory.create(options);
			field.subscribeAll((data, obj, type) => {
				this.emit('field:' + type, {data, type, field: obj});
			});
			page.fields.push(field);
			this.#fields.push(field);
		});
		this.pager.removeEmpty();
		this.basket = new Basket(this.#fields, this.currency);

		this.disabled = (!this.pager.current() || this.pager.current().fields.length === 0);
	}

	getId()
	{
		return this.#id;
	}

	setLegalDocumentsService(service: Object): void
	{
		this.legalDocumentsService?.destroy();
		this.replaceLegalDocuments(null);
		this.legalDocumentsService = service;
	}

	replaceLegalDocuments(presentation: Object | null): void
	{
		this.#vue?.$emit('legalDocuments:replace');
		this.agreements
			.filter((field) => field.isLegalDocument())
			.forEach((field) => field.resetAgreementNotice());
		const legacy = this.agreements.filter((field) => !field.isLegalDocument());
		const documents = presentation?.items.map((item) => new Field.AgreementField.Controller({
			id: `legal-${this.#legalDocumentInstanceId}-${item.documentId}-${item.versionId}`,
			name: `LEGAL_DOCUMENT_${item.documentId}_${item.versionId}`,
			kind: 'legalDocument',
			documentId: item.documentId,
			versionId: item.versionId,
			bindingRevision: item.bindingRevision,
			label: item.label,
			value: 'Y',
			checked: item.checked,
			required: item.required,
			acceptBySubmit: false,
			effectiveText: item.text,
			notice: item.notice,
			content: { title: item.label, text: '', html: '', url: '' },
			messages: this.messages,
			design: this.design,
		})) || [];
		this.agreements = [...legacy, ...documents];
		this.#vue?.$emit('legalDocuments:replaced');
	}

	#focusFirstInvalidField(field: Field.BaseField): void
	{
		setTimeout(() => {
			const fieldId = Aria.getFieldId(field);
			const fieldElement = document.getElementById(fieldId);

			const focusableElement = fieldElement?.querySelector('input, textarea, select, [tabindex="0"]') || fieldElement;

			focusableElement?.focus();
		}, 100);
	}

	valid()
	{
		this.validated = true;
		return this.#fields.filter((field) => !field.valid()).length === 0
			&&
			this.agreements.every((field) => field.requestConsent())
		;
	}

	values()
	{
		return this.#fields.filter(field => field.visible).reduce((acc, field) => {
			acc[field.name] = field.values();
			return acc;
		}, {});
	}

	getFields(): Field.BaseField
	{
		return this.#fields;
	}

	setProperty(key: string, value: string)
	{
		if (!key || typeof key !== 'string')
		{
			return;
		}
		if (value && value.toString)
		{
			value = value.toString();
		}
		if (typeof value !== 'string')
		{
			value = '';
		}

		this.#properties[key] = value;
	}

	getProperty(key: string)
	{
		return this.#properties[key];
	}

	getProperties()
	{
		return this.#properties;
	}

	isOnState()
	{
		return this.disabled || this.error || this.sent || this.loading;
	}

	render(): void
	{
		//this.node.innerHTML = '';
		this.#vue = new Vue({
			el: this.node,
			components: Components.Definition,
			data: {
				form: this,
				flags: {
					hideEars: false,
				},
			},
			template: `
				<component v-bind:is="'b24-form-' + form.view.type"
					:key="form.id"
					:form="form"
				>
					<b24-form
						v-bind:key="form.id"
						v-bind:form="form"
					></b24-form>
				</component>			
			`,
		});
	}

	destroy()
	{
		this.agreements.forEach((field) => field.resetAgreementNotice());
		this.legalDocumentsService?.destroy();
		this.emit(Type.EventTypes.destroy);
		this.unsubscribeAll();
		this.#vue.$destroy();
		this.#vue.$el.remove();
		this.#vue = null;
	}
}

type Options = Type.Options;
export {Controller}
export type {Options}
