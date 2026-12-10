/* eslint-disable */
this.BX = this.BX || {};
this.BX.Humanresources = this.BX.Humanresources || {};
(function (exports, humanresources_hcmlink_api, humanresources_hcmlink_companyConfig, humanresources_hcmlink_exclusions, main_core, ui_tour) {
	'use strict';

	class MappedPerson {
		/**
		 * One button over two sources means two operations: a person row loses its match with 1C, an
		 * exclusion row leaves the exclusion list. A mixed selection goes through both branches.
		 *
		 * The company belongs in the request, not in the screen alone: the identifier space of the grid
		 * rows is shared by all connected companies, and the action answers only for its own.
		 */
		static async deleteLinkMappedPerson(options) {
			const grid = BX.Main.gridManager.getInstanceById('hcmlink_mapped_users');
			if (!grid) {
				return;
			}
			const {
				personIds,
				excludedUserIds
			} = humanresources_hcmlink_exclusions.splitGridSelection(grid.getRows().getSelectedIds());
			const api = new humanresources_hcmlink_api.Api();
			if (personIds.length > 0) {
				await api.removeLinkMapped({
					companyId: options.companyId,
					mappingIds: personIds
				});
			}
			if (excludedUserIds.length > 0) {
				await api.removeExclusions({
					companyId: options.companyId,
					userIds: excludedUserIds
				});
			}
			top.BX.SidePanel.Instance.getSliderByWindow(window)?.reload();
		}
		static showGuide(config) {
			const guide = new ui_tour.Guide({
				id: 'hr-guide-hcmlink-mapped-person',
				steps: [{
					target: config.selector,
					title: config.title,
					text: config.text,
					article: '23264608',
					position: 'bottom'
				}],
				autoSave: true,
				onEvents: true
			});
			if (main_core.Type.isNull(config.lastShowGuideDate)) {
				guide.start();
			}
		}
		static openCompanyConfigSlider(options) {
			humanresources_hcmlink_companyConfig.HcmlinkCompanyConfig.openSlider(options);
		}
	}

	exports.MappedPerson = MappedPerson;

})(this.BX.Humanresources.Hcmlink = this.BX.Humanresources.Hcmlink || {}, BX.Humanresources.Hcmlink, BX.Humanresources.Hcmlink, BX.Humanresources.Hcmlink, BX, BX.UI.Tour);
//# sourceMappingURL=mapped-person.bundle.js.map
