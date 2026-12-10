/**
 * @module tab-presets/assignment-notification
 */
jn.define('tab-presets/assignment-notification', (require, exports, module) => {
	const { AssignmentNotification } = require('tab-presets/assignment-notification/src/controller');
	const { RunActionExecutor } = require('rest/run-action-executor');
	const { Loc } = require('loc');
	const { showToast, Position } = require('toast/base');
	const { checkFeatureFlag, FeatureFlagType } = require('feature-flag');
	const { Type } = require('type');

	let notification = null;
	let initializing = false;

	async function initAssignmentNotification()
	{
		if (notification || initializing)
		{
			return;
		}

		initializing = true;

		const enabled = await checkFeatureFlag(FeatureFlagType.MANAGED_TAB_PRESETS);
		if (!enabled)
		{
			initializing = false;

			return;
		}

		notification = new AssignmentNotification({
			load: () => new RunActionExecutor('mobile.managedtabpresets.getAssignmentNotification').call(false),
			acknowledge: (token) => new RunActionExecutor('mobile.managedtabpresets.acknowledgeAssignment', { token })
				.call(false),
			onAcknowledged: (token) => BX.postComponentEvent('onManagedPresetAssignmentAcknowledged', [{
				siteId: String(env.siteId),
				token,
			}]),
			show: ({ onTap, onClose }) => {
				const message = Loc.getMessage('TAB_PRESETS_MANAGED_ASSIGNMENT_TOAST');
				if (!Type.isStringFilled(message) || Application.isBackground())
				{
					return null;
				}

				const toast = showToast({
					message,
					position: Position.BOTTOM,
					code: 'managed-tab-preset-assignment',
					time: 6,
					onTap,
				});
				toast?.on('close', (data, senderId) => {
					onClose(Application.isBackground() ? 'background' : senderId);
				});

				return toast;
			},
		});

		BX.addCustomEvent('onManagedPresetSelectionStarted', () => notification.invalidate());
		BX.addCustomEvent('onAppActive', () => notification.setActive(true));
		BX.addCustomEvent('onAppPaused', () => notification.setActive(false));
		BX.addCustomEvent('onPullEvent-mobile', (command) => {
			if (command === 'managedTabPresetChanged')
			{
				BX.postComponentEvent('MoreMenu::Reload', []);
				void notification.refresh();
			}
		});
		notification.setActive(!Application.isBackground());
	}

	module.exports = { initAssignmentNotification };
});
