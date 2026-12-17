import { type Item } from 'ui.entity-selector';

import { type ResponsibleModel } from '../../model/implementation-section/types';

export const mapSelectedResponsible = (item: Item): ResponsibleModel => ({
	id: Number(item.getId()),
	name: item.getTitle(),
	avatar: item.getAvatar(),
	position: item.getCustomData().get('position') ?? '',
	status: item.getEntityType() || 'user',
});
