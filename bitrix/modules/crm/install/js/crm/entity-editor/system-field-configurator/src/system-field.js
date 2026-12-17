/* eslint-disable no-underscore-dangle */

import { ajax, Dom, Event, Loc, Text, Type } from 'main.core';
import { Alert, AlertColor, AlertIcon, AlertSize } from 'ui.alerts';
import { UI } from 'ui.notification';
import 'ui.entity-editor';

import { DescriptionOption, DESCRIPTION_OPTION_ID } from './description-option';

const AVAILABILITY_OPTION_ID = 'crmSystemFieldAvailability';
const AVAILABILITY_SAVE_ACTION = 'crm.v2.SystemFieldAvailability.saveConfiguration';
const DESCRIPTION_SAVE_ACTION = 'crm.v2.SystemFieldDescription.save';

const MARK_NEVER_CONFIGURABLE = 'neverConfigurable';

const SCOPE_LEVEL_ALL = 'all';
const SCOPE_LEVEL_CATEGORY = 'category';

const NOTE_CLASS = 'crm-entity-new-field-availability-note';

type SystemFieldOption = {
	id: string,
	isApplicable: (configurator: SystemFieldConfigurator) => boolean,
	render: (configurator: SystemFieldConfigurator) => void,
	collectSaveParams: (configurator: SystemFieldConfigurator, params: Object) => void,
};

const registeredOptions: SystemFieldOption[] = [];

/**
 * The refusal of the write is told where every other refusal of the editor is told. The item keeps the
 * value the administrator left in it: one press of "save" starts several independent writes, and the
 * form has no common success of its own to roll back to.
 */
function notifySaveError(response: Object): void
{
	const errors = Type.isPlainObject(response) ? response.errors : null;
	const error = Type.isArrayFilled(errors) ? errors[0] : null;
	const message = Type.isStringFilled(error?.message)
		? error.message
		: Loc.getMessage('UI_ENTITY_EDITOR_SAVE_ERROR_CONTENT')
	;

	UI.Notification.Center.notify({
		content: Text.encode(message),
		position: 'top-center',
		autoHideDelay: 10000,
	});
}

/**
 * The descriptor reaches the page through CUtil::PhpToJSObject, which writes every number as a text. A missing
 * value is sent as no category, and the server writes the setting of such a type in category 0. A value that
 * arrived and is no category is sent as it came, so the server refuses it instead of writing the setting of
 * the ordinary items in place of the ones of the card.
 */
function toCategoryId(value: mixed): ?number | string
{
	if (Type.isNil(value) || value === '')
	{
		return null;
	}

	if (Type.isInteger(value))
	{
		return value;
	}

	const text = String(value);

	return /^\d+$/.test(text) ? Number(text) : text;
}

/**
 * The common ancestor of the configurator of a system field (TPL-05).
 *
 * It owns the item "restrict the visibility of the field" and the registry every neighbouring block
 * adds its own item to: an item reaches the markup through {@see SystemFieldConfigurator.registerOption}
 * and nowhere else, so a block needs neither a file nor a method of its own here.
 *
 * @memberOf BX.Crm
 */
export default class SystemFieldConfigurator extends BX.UI.EntityEditorFieldConfigurator
{
	#visibilityConfigurator = null;
	#categoryScopeConfigurator = null;
	#availabilityMark: string = '';
	#availabilityWarning: string = '';
	#availabilityScope: Object = {};
	#exceptionsWarning: ?HTMLElement = null;
	#descriptionOption: ?DescriptionOption = null;

	/**
	 * Registers one item of the form. The order of the items is the order of the registrations, and an
	 * id already registered is replaced instead of being added twice: the same bundle may be evaluated
	 * again, and a doubled item would draw itself twice.
	 */
	static registerOption(descriptor: SystemFieldOption): void
	{
		if (!Type.isPlainObject(descriptor) || !Type.isStringFilled(descriptor.id))
		{
			throw new TypeError('SystemFieldConfigurator: an option must be an object with a filled "id".');
		}

		const index = registeredOptions.findIndex((option) => option.id === descriptor.id);
		if (index === -1)
		{
			registeredOptions.push(descriptor);

			return;
		}

		registeredOptions[index] = descriptor;
	}

	static getOptions(): SystemFieldOption[]
	{
		return [...registeredOptions];
	}

	/**
	 * The write of the availability (API-11) by what the form collected. Every value comes from the
	 * parameters of the event: by the time the handler runs, the section of the module ui has already
	 * removed the configurator and cleared its markup.
	 *
	 * The field is the one of the card the form was opened from. The next opening of the form is built from
	 * its data, so a successful write is put back there the way the card of a user field does it: without
	 * that, the form opened again without a reload shows the setting the page was loaded with.
	 */
	static saveAvailability(params: Object, field: ?Object = null): void
	{
		const request = Type.isPlainObject(params) ? params[AVAILABILITY_OPTION_ID] : null;
		if (!Type.isPlainObject(request))
		{
			return;
		}

		const data = {
			entityTypeId: request.entityTypeId,
			fieldName: request.fieldName,
			// an empty set is a reset, and the spelling of "nothing" is the one the editor already sends
			accessCodes: Type.isArrayFilled(request.accessCodes) ? request.accessCodes : false,
			scopeLevel: request.scopeLevel,
		};

		if (Type.isNumber(request.categoryId) || Type.isStringFilled(request.categoryId))
		{
			data.categoryId = request.categoryId;
		}

		ajax.runAction(AVAILABILITY_SAVE_ACTION, { data })
			.then((response) => SystemFieldConfigurator.applyAvailability(field, request.scopeLevel, response?.data))
			.catch(notifySaveError)
		;
	}

	/**
	 * Puts the answer of a successful write into the data of the field of the card: the addressees under
	 * `visibilityConfigs` and the pipeline the record in force belongs to under `availabilityScope`, the keys
	 * the server fills when it builds the card (`SurfaceAvailability::settingsProjections()`).
	 *
	 * The server answers with the addressees in force for the pipeline it wrote. The level of every pipeline
	 * is the whole setting of the field: its write takes off the records every pipeline held, so the card
	 * follows the level, and no other pipeline keeps a setting of its own any more.
	 */
	static applyAvailability(field: ?Object, scopeLevel: string, answer: ?Object): void
	{
		const element = field?.getSchemeElement?.() ?? null;
		if (!element || !Type.isPlainObject(answer) || !Type.isPlainObject(answer.visibilityConfigs))
		{
			return;
		}

		const scope = BX.prop.getObject(element.getData(), 'availabilityScope', {});
		const cardCategoryId = toCategoryId(scope.categoryId);
		const hasPipelines = scope.hasLevelAll !== false && Type.isNumber(cardCategoryId);
		const addressees = BX.prop.getObject(answer.visibilityConfigs, 'accessCodes', {});
		const hasAddressees = Object.keys(addressees).length > 0;

		if (!hasPipelines)
		{
			element.setDataParam('visibilityConfigs', answer.visibilityConfigs);

			return;
		}

		const isLevel = scopeLevel !== SCOPE_LEVEL_CATEGORY;
		const hasOwnRecord = !isLevel && answer.isReset !== true;

		element.setDataParam('visibilityConfigs', answer.visibilityConfigs);
		element.setDataParam('availabilityScope', {
			...scope,
			level: hasOwnRecord ? SCOPE_LEVEL_CATEGORY : SCOPE_LEVEL_ALL,
			inheritedFromAll: !hasOwnRecord && hasAddressees,
			hasOtherCategoryExceptions: isLevel ? false : scope.hasOtherCategoryExceptions === true,
		});
	}

	/**
	 * The write of the description (API-21) by what the form collected. The address of the field arrives
	 * with the call rather than inside the parameters: the keys of the item are the ones of TPL-20 and
	 * carry the text alone, while the manager of the configurators holds the editor and the field at the
	 * moment it subscribes - that is, while both are still there.
	 *
	 * A refusal of this write is told on its own. One press of "save" starts several independent writes,
	 * and the success of a neighbouring one says nothing about this text.
	 *
	 * The reset of the panel is a write of its own for the same reason it is a flag rather than a set of
	 * emptied texts: it removes the hint of the field in every language of the field, and no client holds
	 * the languages of a portal to name them one by one.
	 *
	 * The field is the one of the card the form was opened from: the answer of the last write is put back
	 * into it ({@see SystemFieldConfigurator.applyDescription}).
	 */
	static saveDescription(params: Object, address: Object, field: ?Object = null): void
	{
		const request = Type.isPlainObject(params) ? params[DESCRIPTION_OPTION_ID] : null;
		if (!Type.isPlainObject(request))
		{
			return;
		}

		const changedLanguages = Type.isPlainObject(request.changedLanguages) ? request.changedLanguages : {};
		const isReset = request.isReset === true;
		const hasSomethingToWrite = Object.keys(changedLanguages).length > 0
			|| Type.isString(request.helpArticleCode)
		;

		// a form nobody touched writes nothing: the code of the article is `null` while its input was left
		// as it was, and an empty set of languages means the text was not edited either
		if (!isReset && !hasSomethingToWrite)
		{
			return;
		}

		const data = {
			entityTypeName: address.entityTypeName,
			fieldName: address.fieldName,
			changedLanguages,
			isEnabled: request.isEnabled,
		};

		// the spelling of "leave the article as it is" is an absent parameter: a `null` of its own would
		// reach the server as the text `null` and be refused as an article code
		if (Type.isString(request.helpArticleCode))
		{
			data.helpArticleCode = request.helpArticleCode;
		}

		const apply = (response) => SystemFieldConfigurator.applyDescription(field, response?.data);

		if (!isReset)
		{
			ajax.runAction(DESCRIPTION_SAVE_ACTION, { data }).then(apply).catch(notifySaveError);

			return;
		}

		// the reset takes the hint of the field away in every language of it, including the ones no client
		// can name - the server does the removal by this flag alone (API-21), so the request carries no
		// text at all. A description typed after the reset is a write of its own and follows it: sent
		// together, it would be dropped by the very removal it was meant to replace
		const reset = ajax.runAction(DESCRIPTION_SAVE_ACTION, {
			data: {
				entityTypeName: address.entityTypeName,
				fieldName: address.fieldName,
				isEnabled: request.isEnabled,
				isReset: true,
			},
		});

		const write = hasSomethingToWrite
			? reset.then(() => ajax.runAction(DESCRIPTION_SAVE_ACTION, { data }))
			: reset
		;

		write.then(apply).catch(notifySaveError);
	}

	/**
	 * Puts the state of the field the write answered with into the scheme element of the card: the hint the
	 * header of the field is drawn with and the configurator of the hint opens the form with, and the
	 * projection of the setting the item of the description reads (DTO-01). The shapes are the ones the
	 * card is built with, so the form opened again without a reload shows what a reload would.
	 *
	 * The element has no setter of the hint, so it is rebuilt from its settings with the new ones merged in -
	 * the way the card of a user field puts the answer of its write into the element
	 * (`BX.UI.EntityEditorUserFieldManager.updateSchemeElement`).
	 */
	static applyDescription(field: ?Object, answer: ?Object): void
	{
		const element = field?.getSchemeElement?.() ?? null;
		const state = Type.isPlainObject(answer) ? answer.field : null;
		if (!Type.isFunction(element?.mergeSettings) || !Type.isPlainObject(state) || !Type.isString(state.hint))
		{
			return;
		}

		element.mergeSettings(
			Type.isPlainObject(state.data)
				? { hint: state.hint, data: state.data }
				: { hint: state.hint },
		);

		if (Type.isFunction(field.refreshTitleLayout))
		{
			field.refreshTitleLayout();
		}
	}

	static create(id, settings): SystemFieldConfigurator
	{
		const self = new this();
		self.initialize(id, settings);

		return self;
	}

	// region overridden methods from BX.UI.EntityEditorFieldConfigurator ----------------------------------------------
	/**
	 * @override
	 */
	doInitialize(): void
	{
		super.doInitialize();

		this.#visibilityConfigurator = this._settings?.visibilityConfigurator ?? null;

		const data = this._field ? this._field.getData() : null;
		this.#availabilityMark = BX.prop.getString(data, 'availabilityMark', '');
		this.#availabilityWarning = BX.prop.getString(data, 'availabilityWarning', '');
		this.#availabilityScope = BX.prop.getObject(data, 'availabilityScope', {});

		this.#categoryScopeConfigurator = BX.Crm.EntityFieldCategoryScopeConfigurator.create(
			'',
			{
				scope: this.#availabilityScope,
				onLevelChange: () => this.#adjustExceptionsWarning(),
			},
		);

		// the configurator of the hint is handed over by the manager of the form, which created it only
		// where the item is offered at all; the base class has just taken it out of the same settings
		this.#descriptionOption = this.tooltipConfigurator
			? new DescriptionOption(this.tooltipConfigurator, this._field)
			: null
		;
	}

	/**
	 * @override
	 */
	getOptionContainer(): HTMLElement
	{
		const container = super.getOptionContainer();

		SystemFieldConfigurator.getOptions().forEach((option) => {
			if (option.isApplicable(this))
			{
				option.render(this);
			}
		});

		return container;
	}

	/**
	 * @override
	 */
	prepareSaveParams(...args): Object
	{
		const params = super.prepareSaveParams(...args);

		SystemFieldConfigurator.getOptions().forEach((option) => {
			if (option.isApplicable(this))
			{
				option.collectSaveParams(this, params);
			}
		});

		return params;
	}
	// endregion -------------------------------------------------------------------------------------------------------

	/**
	 * The item of the description is offered exactly where the configurator of the hint was created
	 * ({@see createDescriptionConfigurator}): the base class validates the length through it and puts
	 * `HELP_MESSAGE` into the parameters the moment it exists, so the two answers may not diverge.
	 */
	isDescriptionConfigurable(): boolean
	{
		return this.#descriptionOption !== null;
	}

	renderDescriptionOption(): void
	{
		// the order is the one of the item of a user field and is obligatory: the input is handed over
		// with the item, and the switch is given its state afterwards
		const checkBox = this.createOption({
			caption: this.tooltipConfigurator.getCaption(),
			elements: [this.#descriptionOption.prepareLayout()],
		});

		this.tooltipConfigurator.getInput().adjustVisibility();
		this.tooltipConfigurator.setCheckBox(checkBox);
	}

	collectDescriptionSaveParams(params: Object): void
	{
		// the object of the save is what an item writes its own keys into (TPL-20); the text of the
		// language of the administrator is put next to it as `HELP_MESSAGE` by the base class
		// eslint-disable-next-line no-param-reassign
		params[DESCRIPTION_OPTION_ID] = this.#descriptionOption.prepareSaveParams();
	}

	/**
	 * The three states of the item by the mark of the registry: a field the product never lets an
	 * administrator configure, and a field the answer of the server says nothing about, have no item at
	 * all rather than a switched off one.
	 */
	isAvailabilityConfigurable(): boolean
	{
		return this.#visibilityConfigurator !== null
			&& this._field !== null
			&& Type.isStringFilled(this.#availabilityMark)
			&& this.#availabilityMark !== MARK_NEVER_CONFIGURABLE
		;
	}

	renderAvailabilityOption(): void
	{
		const visibility = this.#visibilityConfigurator;
		const scope = this.#categoryScopeConfigurator;

		// the choice of the scope stands on a line of its own under the switch, above the block of the
		// addressees: the form is too narrow for both values next to the caption
		const elements = this.#hasScopeChoice()
			? [...scope.prepareLayout(), ...visibility.getButton().prepareLayout()]
			: visibility.getButton().prepareLayout()
		;

		// the order is the one of the item of a user field and is obligatory: the switch of the widget is
		// handed over before its state, and the markup of the addressees is adjusted last
		const checkBox = this.createOption({
			caption: visibility.getTitle(),
			containerSettings: { style: { alignItems: 'center' } },
			elements,
		});
		checkBox.checked = visibility.isCustomized();

		visibility.setSwitchCheckBox(checkBox);
		visibility.setEnabled(checkBox.checked);
		visibility.adjust();

		this.#bindScopeToSwitch(checkBox);
		this.#layoutAvailabilityNotes();
	}

	/**
	 * The choice follows the switch of the item: an item switched off leaves the scope dimmed and disabled.
	 * The widget of the addressees keeps its own subscription on the same checkbox, and neither of the two
	 * replaces the other.
	 */
	#bindScopeToSwitch(checkBox: HTMLInputElement): void
	{
		const scope = this.#categoryScopeConfigurator;
		if (!this.#hasScopeChoice())
		{
			return;
		}

		const follow = () => {
			scope.setEnabled(checkBox.checked);
			scope.adjust();
		};

		follow();
		Event.bind(checkBox, 'click', follow);
	}

	collectAvailabilitySaveParams(params: Object): void
	{
		const visibility = this.#visibilityConfigurator;
		const scope = this.#categoryScopeConfigurator;
		const hasLevelAll = this.#hasLevelAll();

		// the scope is a value of the item of its own: moving the setting from every pipeline to this one is
		// a change to write even when the addressees were left as they were
		if (!visibility.isChanged() && !(hasLevelAll && scope.isChanged()))
		{
			return;
		}

		const accessCodes = visibility.isEnabled()
			? visibility.getItems().map((item) => item.ID)
			: []
		;

		// a type without the level of every category (a contact, a company) is always written in the category
		// of the card; elsewhere an entity type without pipelines is written for every pipeline, and where the
		// choice is gone because a phrase has not arrived, the level saved for the field is the one written back
		let scopeLevel = SCOPE_LEVEL_CATEGORY;
		let categoryId = toCategoryId(this.#availabilityScope.categoryId);
		if (hasLevelAll)
		{
			scopeLevel = scope.getLevel();
			categoryId = scopeLevel === SCOPE_LEVEL_CATEGORY ? scope.getCategoryId() : null;
		}

		// the object of the save is what an item writes its own keys into: TPL-05 has no answer of its own
		// eslint-disable-next-line no-param-reassign
		params[AVAILABILITY_OPTION_ID] = {
			entityTypeId: this.getEditor().getEntityTypeId(),
			fieldName: this._field.getId(),
			accessCodes,
			scopeLevel,
			categoryId,
		};
	}

	/**
	 * Only an explicit `false` takes the level away: a server that sends no flag keeps the choice it had.
	 */
	#hasLevelAll(): boolean
	{
		return this.#availabilityScope.hasLevelAll !== false;
	}

	#hasScopeChoice(): boolean
	{
		return this.#hasLevelAll() && this.#categoryScopeConfigurator.isApplicable();
	}

	/**
	 * The warning of the mark and the warning about the settings of other pipelines. A setting inherited
	 * from every pipeline gets no note: the choice of the scope already shows it. A text that did not
	 * arrive - an untranslated phrase, a mark carrying no warning - leaves the item working without it.
	 */
	#layoutAvailabilityNotes(): void
	{
		this.#appendNote(this.#availabilityWarning, AlertColor.WARNING, AlertIcon.WARNING);

		if (this.#availabilityScope.hasOtherCategoryExceptions === true)
		{
			this.#exceptionsWarning = this.#appendNote(
				Loc.getMessage('CRM_SYSTEM_FIELD_CONFIGURATOR_SCOPE_EXCEPTIONS_REPLACED'),
				AlertColor.WARNING,
				AlertIcon.WARNING,
			);
			this.#adjustExceptionsWarning();
		}
	}

	/**
	 * The records of the other pipelines are replaced by a write of the level only, so the warning stands
	 * while "every pipeline" is chosen and follows the choice without a reload.
	 */
	#adjustExceptionsWarning(): void
	{
		if (this.#exceptionsWarning === null)
		{
			return;
		}

		const isLevel = this.#categoryScopeConfigurator.getLevel() !== SCOPE_LEVEL_CATEGORY;
		Dom.style(this.#exceptionsWarning, 'display', isLevel ? null : 'none');
	}

	#appendNote(text: ?string, color: string, icon: string): ?HTMLElement
	{
		if (!Type.isStringFilled(text))
		{
			return null;
		}

		const note = new Alert({
			text,
			color,
			icon,
			size: AlertSize.XS,
			customClass: NOTE_CLASS,
		});

		Dom.append(note.getContainer(), this._optionWrapper);

		return note.getContainer();
	}
}

// registered before the availability: the item of the hint stands right under "show always", the way
// the mockup of the form and the order of the items of the product have it
SystemFieldConfigurator.registerOption({
	id: DESCRIPTION_OPTION_ID,
	isApplicable: (configurator: SystemFieldConfigurator): boolean => configurator.isDescriptionConfigurable(),
	render: (configurator: SystemFieldConfigurator): void => configurator.renderDescriptionOption(),
	collectSaveParams: (configurator: SystemFieldConfigurator, params: Object): void => {
		configurator.collectDescriptionSaveParams(params);
	},
});

SystemFieldConfigurator.registerOption({
	id: AVAILABILITY_OPTION_ID,
	isApplicable: (configurator: SystemFieldConfigurator): boolean => configurator.isAvailabilityConfigurable(),
	render: (configurator: SystemFieldConfigurator): void => configurator.renderAvailabilityOption(),
	collectSaveParams: (configurator: SystemFieldConfigurator, params: Object): void => {
		configurator.collectAvailabilitySaveParams(params);
	},
});
