import { ItemIdentifier } from 'crm.data-structures';
import { ajax, Type } from 'main.core';
import { Receiver } from '../receiver';

export type Communications = {
	receivers: Receiver[],
	header: {[multifieldTypeId: string]: Object},
};

const ACTION = 'crm.api.clienttab.communications.get';

export function loadCommunications(item: ItemIdentifier): Promise<Communications>
{
	return ajax.runAction(ACTION, {
		data: {
			ownerEntityTypeId: item.entityTypeId,
			ownerEntityId: item.entityId,
		},
	}).then((response) => {
		const data = response?.data;
		if (!Type.isPlainObject(data) || !Type.isArray(data.receivers))
		{
			throw new TypeError(`Unexpected response of ${ACTION}`);
		}

		const receivers: Receiver[] = [];
		for (const receiverJSON of data.receivers)
		{
			const receiver = Receiver.fromJSON(receiverJSON);
			if (!Type.isNil(receiver))
			{
				receivers.push(receiver);
			}
		}

		return {
			receivers,
			header: Type.isPlainObject(data.header) ? data.header : {},
		};
	});
}
