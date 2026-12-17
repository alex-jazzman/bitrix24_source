import { type JsonObject, Loc, Text, Type } from 'main.core';
import { type MenuItemOptions } from 'main.popup';
import { type BaseButton } from 'ui.buttons';
import { CommunicationButton } from './communication-button';

export class EmailButton extends CommunicationButton
{
	getAddAddressSourceMessage(entityTypeName: string): string
	{
		const dynamicKey = `CRM_TOOLBAR_COMPONENT_ADD_CLIENT_FOR_EMAIL_SEND_${entityTypeName}`;

		return Loc.hasMessage(dynamicKey)
			? Loc.getMessage(dynamicKey)
			: Loc.getMessage('CRM_TOOLBAR_COMPONENT_ADD_CLIENT_FOR_EMAIL_SEND');
	}

	onButtonClick(button: BaseButton, event: PointerEvent): void
	{
		if (!this.isEnabled())
		{
			return;
		}

		if (!this.useClientSelector)
		{
			BX.CrmActivityEditor.addEmail(this.getOwnerInfo());

			return;
		}

		const keys = Object.keys(this.data);
		if (keys.length === 1)
		{
			const firstKey = keys[0];
			const items = this.data[firstKey];
			if (items.length === 1)
			{
				// the form itself knows the addresses of the clients only, so the single address is passed explicitly
				const [entityTypeId, entityId] = firstKey.split('_').map((part) => Text.toInteger(part));
				this.#addEmailTo(entityTypeId, entityId, items[0]?.VALUE, items[0]?.VALUE_TYPE);

				return;
			}
		}

		this.openMenu();
	}

	prepareMenuItem(key: string, value: JsonObject): MenuItemOptions
	{
		if (!Type.isPlainObject(value) || !this.useClientSelector)
		{
			return {};
		}

		return {
			id: value.ID,
			title: value.OWNER ? value.OWNER.TITLE : value.VALUE_FORMATTED,
			subtitle: value.OWNER ? `${value.VALUE_FORMATTED}, ${value.COMPLEX_NAME}` : value.COMPLEX_NAME,
			avatar: null,
			customData: {
				entityId: value.OWNER ? value.OWNER.ID : null,
				entityTypeId: value.OWNER ? value.OWNER.TYPE_ID : null,
				value: value.VALUE ?? null,
				valueType: value.VALUE_TYPE ?? null,
			},
		};
	}

	onClientSelectorSelect({ data: { item } }): void
	{
		const { customData } = item;

		this.#addEmailTo(
			customData.get('entityTypeId'),
			customData.get('entityId'),
			customData.get('value'),
			customData.get('valueType'),
		);
	}

	#addEmailTo(entityTypeId: ?number, entityId: ?number, value: ?string, valueType: ?string): void
	{
		const data = this.getOwnerInfo();

		data.mailDefaultCommunications = [
			{
				ENTITY_ID: entityId,
				ENTITY_TYPE_ID: entityTypeId,
				ENTITY_TYPE_NAME: BX.CrmEntityType.resolveName(entityTypeId),
				TYPE: this.getMultifieldTypeName(),
				VALUE: value ?? null,
				VALUE_TYPE: valueType ?? null,
			},
		];

		BX.CrmActivityEditor.addEmail(data);
	}

	getMultifieldTypeName(): string
	{
		return 'EMAIL';
	}
}
