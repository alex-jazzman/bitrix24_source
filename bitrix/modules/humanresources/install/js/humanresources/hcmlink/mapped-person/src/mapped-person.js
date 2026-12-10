import { Api } from 'humanresources.hcmlink.api';
import { HcmlinkCompanyConfig } from 'humanresources.hcmlink.company-config';
import { splitGridSelection } from 'humanresources.hcmlink.exclusions';
import { Type } from 'main.core';
import { Guide } from 'ui.tour';

export class MappedPerson
{
	/**
	 * One button over two sources means two operations: a person row loses its match with 1C, an
	 * exclusion row leaves the exclusion list. A mixed selection goes through both branches.
	 *
	 * The company belongs in the request, not in the screen alone: the identifier space of the grid
	 * rows is shared by all connected companies, and the action answers only for its own.
	 */
	static async deleteLinkMappedPerson(options: { companyId: number })
	{
		const grid = BX.Main.gridManager.getInstanceById('hcmlink_mapped_users');
		if (!grid)
		{
			return;
		}

		const { personIds, excludedUserIds } = splitGridSelection(grid.getRows().getSelectedIds());
		const api = new Api();

		if (personIds.length > 0)
		{
			await api.removeLinkMapped({ companyId: options.companyId, mappingIds: personIds });
		}

		if (excludedUserIds.length > 0)
		{
			await api.removeExclusions({ companyId: options.companyId, userIds: excludedUserIds });
		}

		top.BX.SidePanel.Instance.getSliderByWindow(window)?.reload();
	}

	static showGuide(config)
	{
		const guide = new Guide({
			id: 'hr-guide-hcmlink-mapped-person',
			steps: [{
				target: config.selector,
				title: config.title,
				text: config.text,
				article: '23264608',
				position: 'bottom',
			}],
			autoSave: true,
			onEvents: true,
		});

		if (Type.isNull(config.lastShowGuideDate))
		{
			guide.start();
		}
	}

	static openCompanyConfigSlider(options)
	{
		HcmlinkCompanyConfig.openSlider(options);
	}
}
