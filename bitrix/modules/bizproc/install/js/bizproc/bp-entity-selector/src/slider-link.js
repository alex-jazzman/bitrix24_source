import { Type } from 'main.core';
import { SidePanel } from 'main.sidepanel';

export type SavedEntity = {
	id: string | number,
	title: string,
};

export function openEntitySlider(
	url: string,
	onSaved: (data: SavedEntity) => void,
	options: { requestMethod?: string } = {},
): void
{
	SidePanel.Instance.open(url, {
		cacheable: false,
		...options,
		width: 1000,
		events: {
			onCloseComplete: (event) => {
				const data = event.getSlider()?.getData().get('data');
				if (!Type.isPlainObject(data))
				{
					return;
				}

				const id = data.storageId || data.id;
				if (!id)
				{
					return;
				}

				onSaved({
					id,
					title: data.storageTitle || data.title || '',
				});
			},
		},
	});
}
