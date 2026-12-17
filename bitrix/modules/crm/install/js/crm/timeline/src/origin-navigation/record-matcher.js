import { ConfigurableItem } from 'crm.timeline.item';
import Scheduled from '../items/scheduled';
import { Item } from '../types';

export function findOriginRecord({ schedule, fixedHistory, history }, activityId)
{
	for (const stream of [schedule, fixedHistory, history])
	{
		const record = stream?.getItems().find((item) => {
			if (item instanceof ConfigurableItem)
			{
				return item.getActivityId() === activityId;
			}
			const isActivityRecord = item instanceof Scheduled
				|| [Item.activity, Item.creation].includes(item.getTypeId());

			return isActivityRecord
				&& item.getAssociatedEntityTypeId() === BX.CrmEntityType.enumeration.activity
				&& item.getAssociatedEntityId() === activityId;
		});
		if (record)
		{
			return record;
		}
	}

	return null;
}
