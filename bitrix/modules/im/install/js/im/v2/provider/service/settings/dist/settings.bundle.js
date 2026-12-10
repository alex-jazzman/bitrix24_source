/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, im_v2_application_core, im_v2_const, im_v2_lib_logger, im_v2_lib_rest, im_v2_lib_uuid) {
	'use strict';

	const SETTLE_DELAY = 300;

	// A setting whose local value the server has not confirmed yet. The confirmed value is the one
	// a refusal rolls back to, and the entry itself tells the pull handler that the echo of this very
	// change must not overwrite what the user is looking at.
	const pendingWrites = new Map();
	const createPendingWrite = confirmedValue => {
		const pending = {
			confirmedValue,
			value: confirmedValue,
			writing: false,
			timer: null
		};
		pending.promise = new Promise((resolve, reject) => {
			pending.resolve = resolve;
			pending.reject = reject;
		});
		// The refusal is reported and rolled back inside, so for a call site that does not await
		// the promise it must not surface as an unhandled rejection.
		pending.promise.catch(() => {});
		return pending;
	};
	class SettingsService {
		static hasUnconfirmedChange(settingName) {
			return pendingWrites.has(settingName);
		}
		changeSetting(settingName, value) {
			const pending = this.#applyLocally(settingName, value);
			void this.#writePendingValue(settingName);
			return pending.promise;
		}

		// A control moved by hand reports every value it passes through: the level follows the hand at
		// once, but the server hears only the value the hand settles on.
		changeSettingWhenSettled(settingName, value) {
			const pending = this.#applyLocally(settingName, value);
			pending.timer = setTimeout(() => {
				void this.#writePendingValue(settingName);
			}, SETTLE_DELAY);
			return pending.promise;
		}
		#applyLocally(settingName, value) {
			im_v2_lib_logger.Logger.warn('SettingsService: changeSetting', settingName, value);
			const store = im_v2_application_core.Core.getStore();
			let pending = pendingWrites.get(settingName);
			if (!pending) {
				pending = createPendingWrite(store.getters['application/settings/get'](settingName));
				pendingWrites.set(settingName, pending);
			}
			clearTimeout(pending.timer);
			pending.timer = null;
			pending.value = value;
			void store.dispatch('application/settings/set', {
				[settingName]: value
			});
			return pending;
		}
		async #writePendingValue(settingName) {
			const pending = pendingWrites.get(settingName);
			// The request in flight picks up whatever the user sets while it is running.
			if (!pending || pending.writing) {
				return;
			}
			pending.writing = true;
			do {
				const value = pending.value;
				const payload = {
					data: {
						userId: im_v2_application_core.Core.getUserId(),
						name: settingName,
						value,
						// The server sends the change back to its author: the mark lets the pull handler
						// of this client tell the echo of its own write from a change of another one.
						actionUuid: im_v2_lib_uuid.UuidManager.getInstance().getActionUuid()
					}
				};
				try {
					// Sequential writing: the answer to one request tells whether the next value is still due.
					// eslint-disable-next-line no-await-in-loop
					await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2SettingsGeneralUpdate, payload);
				} catch (errors) {
					console.error('SettingsService: changeSetting error', errors);
					void im_v2_application_core.Core.getStore().dispatch('application/settings/set', {
						[settingName]: pending.confirmedValue
					});
					this.#finishPendingWrite(settingName);
					pending.reject(errors);
					return;
				}
				pending.confirmedValue = value;
			} while (pending.value !== pending.confirmedValue);
			this.#finishPendingWrite(settingName);
			pending.resolve();
		}
		#finishPendingWrite(settingName) {
			clearTimeout(pendingWrites.get(settingName)?.timer);
			pendingWrites.delete(settingName);
		}
		changeStatus(status) {
			if (!im_v2_const.UserStatus[status]) {
				return;
			}
			im_v2_lib_logger.Logger.warn(`SettingsService: changeStatus to ${status}`);
			void im_v2_application_core.Core.getStore().dispatch('users/setStatus', {
				status
			});
			void im_v2_application_core.Core.getStore().dispatch('application/settings/set', {
				status
			});
			const payload = {
				STATUS: status
			};
			im_v2_application_core.Core.getRestClient().callMethod(im_v2_const.RestMethod.imUserStatusSet, payload).catch(result => {
				console.error('SettingsService: changeStatus error', result.error());
			});
		}
		async switchScheme(newScheme) {
			void im_v2_application_core.Core.getStore().dispatch('application/settings/set', {
				[im_v2_const.Settings.notification.mode]: newScheme
			});
			const newNotificationsSettings = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2SettingsNotifySwitchScheme, {
				data: {
					userId: im_v2_application_core.Core.getUserId(),
					scheme: newScheme
				}
			}).catch(([error]) => {
				console.error('SettingsService: switchScheme error', error);
			});
			void im_v2_application_core.Core.getStore().dispatch('application/settings/set', {
				notifications: newNotificationsSettings
			});
		}
		async changeExpertOption(payload) {
			const {
				moduleId,
				optionName,
				type,
				value
			} = payload;
			void im_v2_application_core.Core.getStore().dispatch('application/settings/setNotificationOption', {
				moduleId,
				optionName,
				type,
				value
			});
			try {
				await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2SettingsNotifyUpdate, {
					data: {
						userId: im_v2_application_core.Core.getUserId(),
						moduleId,
						name: optionName,
						type,
						value
					}
				});
			} catch ([error]) {
				console.error('SettingsService: changeExpertOption error', error);
			}
		}
		async toggleSubscription(notificationSubscriptionOptions) {
			const {
				notifyModule,
				notifyEvent,
				shouldSubscribe,
				lastSubscribedTypes
			} = notificationSubscriptionOptions;
			const notificationSettings = im_v2_application_core.Core.getStore().getters['application/settings/get'](im_v2_const.Settings.notifications);
			const scheme = im_v2_application_core.Core.getStore().getters['application/settings/get'](im_v2_const.Settings.notification.mode);
			if (scheme === im_v2_const.NotificationSettingsMode.simple) {
				await this.switchScheme(im_v2_const.NotificationSettingsMode.expert);
			}
			const notificationSetting = notificationSettings[notifyModule].items[notifyEvent];
			const promises = lastSubscribedTypes.map(type => {
				return this.changeExpertOption({
					moduleId: notifyModule,
					optionName: notifyEvent,
					type,
					oldValue: notificationSetting[type],
					value: shouldSubscribe
				});
			});
			return Promise.all(promises);
		}
		async getDefaultReaction() {
			const settings = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2SettingsGeneralList, {
				data: {
					userId: im_v2_application_core.Core.getUserId()
				}
			});
			if (typeof settings !== 'object' || settings === null || Array.isArray(settings)) {
				throw new Error('SettingsService: invalid settings response');
			}
			const defaultReaction = settings[im_v2_const.Settings.message.defaultReaction];
			if (typeof defaultReaction !== 'string') {
				throw new Error('SettingsService: invalid settings response');
			}
			return defaultReaction;
		}
		async updateDefaultReaction(reaction) {
			await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2SettingsGeneralUpdate, {
				data: {
					userId: im_v2_application_core.Core.getUserId(),
					name: im_v2_const.Settings.message.defaultReaction,
					value: reaction
				}
			});
		}
	}

	exports.SettingsService = SettingsService;

})(this.BX.Messenger.v2.Service = this.BX.Messenger.v2.Service || {}, BX.Messenger.v2.Application, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib);
//# sourceMappingURL=settings.bundle.js.map
