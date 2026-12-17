import { addCustomEvent } from 'main.core';

import { createDescriptionConfigurator } from './description-option';
import { PhoneNumberInputFieldConfigurator } from './phone-number-input';
import RequisiteAddressFieldConfigurator from './requisite-address';
import SystemFieldConfigurator from './system-field';

const PHONE_NUMBER_FIELDS = new Set(['PHONE', 'CLIENT', 'COMPANY', 'CONTACT', 'MYCOMPANY_ID']);
const REQUISITE_ADDRESS_FIELDS = new Set(['ADDRESS']);

/**
 * Builds the form of the settings of a system field. Loaded on demand by the configuration manager of
 * the card (crm.entity-editor.field-configurator) when the settings of a field are opened.
 *
 * @memberOf BX.Crm
 */
function createSystemFieldConfigurator(options: Object): BX.UI.EntityEditorFieldConfigurator
{
	const { editor, field: child, typeId } = options;
	const fieldConfiguratorOptions = {
		...options,
		// nothing where the item of the hint is not offered: the base class of the module ui
		// validates and saves through this configurator the moment it exists
		tooltipConfigurator: createDescriptionConfigurator(editor, child),
	};

	let configurator = null;

	// override for 'PHONE', 'CLIENT', 'COMPANY', 'CONTACT' fields:
	// add additional option to set up default country phone code
	if (PHONE_NUMBER_FIELDS.has(child.getId()))
	{
		configurator = PhoneNumberInputFieldConfigurator.create('', fieldConfiguratorOptions);
	}
	else if (REQUISITE_ADDRESS_FIELDS.has(child.getId()) && typeId === 'requisite_address')
	{
		configurator = RequisiteAddressFieldConfigurator.create('', fieldConfiguratorOptions);
	}
	else
	{
		configurator = SystemFieldConfigurator.create('', fieldConfiguratorOptions);
	}

	// the address of the field is read here and not in the handler: by the time the handler runs, the
	// configurator is gone, and the item of the description carries the text alone (TPL-20). The
	// dictionary of the entity types is a global of the module and no dependency of this extension,
	// so an address it cannot name is refused by the server rather than taking the form down with it
	const address = {
		entityTypeName: BX.CrmEntityType?.resolveName(editor.getEntityTypeId()) ?? '',
		fieldName: child.getId(),
	};

	// the subscription is registered before the configurator is returned, that is earlier than the one
	// of the section: the handler of the module ui removes the configurator and clears its markup, so
	// every value of the write is taken from the parameters of the event and not from the form
	addCustomEvent(configurator, 'onSave', (sender, saveParams) => {
		SystemFieldConfigurator.saveAvailability(saveParams, child);
		SystemFieldConfigurator.saveDescription(saveParams, address, child);
	});

	return configurator;
}

export {
	createSystemFieldConfigurator,
	SystemFieldConfigurator,
};
