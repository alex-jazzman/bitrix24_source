import { Core } from 'im.v2.application.core';
import { RestMethod, UserStatus, NotificationSettingsMode, Settings } from 'im.v2.const';
import { Logger } from 'im.v2.lib.logger';
import { runAction } from 'im.v2.lib.rest';
import { UuidManager } from 'im.v2.lib.uuid';

export type NotificationSubscriptionOptions = {
	notifyModule: string;
	notifyEvent: string;
	shouldSubscribe: boolean;
	lastSubscribedTypes: Array<string>;
};

type PendingWrite = {
	confirmedValue: any,
	value: any,
	writing: boolean,
	timer: ?number,
	promise: Promise<void>,
	resolve: () => void,
	reject: (errors: any) => void,
};

const SETTLE_DELAY = 300;

// A setting whose local value the server has not confirmed yet. The confirmed value is the one
// a refusal rolls back to, and the entry itself tells the pull handler that the echo of this very
// change must not overwrite what the user is looking at.
const pendingWrites: Map<string, PendingWrite> = new Map();

const createPendingWrite = (confirmedValue: any): PendingWrite => {
	const pending: PendingWrite = {
		confirmedValue,
		value: confirmedValue,
		writing: false,
		timer: null,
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

export class SettingsService
{
	static hasUnconfirmedChange(settingName: string): boolean
	{
		return pendingWrites.has(settingName);
	}

	changeSetting(settingName: string, value: any): Promise<void>
	{
		const pending = this.#applyLocally(settingName, value);
		void this.#writePendingValue(settingName);

		return pending.promise;
	}

	// A control moved by hand reports every value it passes through: the level follows the hand at
	// once, but the server hears only the value the hand settles on.
	changeSettingWhenSettled(settingName: string, value: any): Promise<void>
	{
		const pending = this.#applyLocally(settingName, value);
		pending.timer = setTimeout(() => {
			void this.#writePendingValue(settingName);
		}, SETTLE_DELAY);

		return pending.promise;
	}

	#applyLocally(settingName: string, value: any): PendingWrite
	{
		Logger.warn('SettingsService: changeSetting', settingName, value);

		const store = Core.getStore();
		let pending = pendingWrites.get(settingName);
		if (!pending)
		{
			pending = createPendingWrite(store.getters['application/settings/get'](settingName));
			pendingWrites.set(settingName, pending);
		}

		clearTimeout(pending.timer);
		pending.timer = null;
		pending.value = value;
		void store.dispatch('application/settings/set', {
			[settingName]: value,
		});

		return pending;
	}

	async #writePendingValue(settingName: string): Promise<void>
	{
		const pending = pendingWrites.get(settingName);
		// The request in flight picks up whatever the user sets while it is running.
		if (!pending || pending.writing)
		{
			return;
		}

		pending.writing = true;
		do
		{
			const value = pending.value;
			const payload = {
				data: {
					userId: Core.getUserId(),
					name: settingName,
					value,
					// The server sends the change back to its author: the mark lets the pull handler
					// of this client tell the echo of its own write from a change of another one.
					actionUuid: UuidManager.getInstance().getActionUuid(),
				},
			};

			try
			{
				// Sequential writing: the answer to one request tells whether the next value is still due.
				// eslint-disable-next-line no-await-in-loop
				await runAction(RestMethod.imV2SettingsGeneralUpdate, payload);
			}
			catch (errors)
			{
				console.error('SettingsService: changeSetting error', errors);
				void Core.getStore().dispatch('application/settings/set', {
					[settingName]: pending.confirmedValue,
				});
				this.#finishPendingWrite(settingName);
				pending.reject(errors);

				return;
			}

			pending.confirmedValue = value;
		}
		while (pending.value !== pending.confirmedValue);

		this.#finishPendingWrite(settingName);
		pending.resolve();
	}

	#finishPendingWrite(settingName: string): void
	{
		clearTimeout(pendingWrites.get(settingName)?.timer);
		pendingWrites.delete(settingName);
	}

	changeStatus(status: string): void
	{
		if (!UserStatus[status])
		{
			return;
		}

		Logger.warn(`SettingsService: changeStatus to ${status}`);
		void Core.getStore().dispatch('users/setStatus', { status });
		void Core.getStore().dispatch('application/settings/set', { status });

		const payload = { STATUS: status };
		Core.getRestClient().callMethod(RestMethod.imUserStatusSet, payload)
			.catch((result: RestResult) => {
				console.error('SettingsService: changeStatus error', result.error());
			});
	}

	async switchScheme(newScheme: $Keys<typeof NotificationSettingsMode>): void
	{
		void Core.getStore().dispatch('application/settings/set', {
			[Settings.notification.mode]: newScheme,
		});

		const newNotificationsSettings = await runAction(RestMethod.imV2SettingsNotifySwitchScheme, {
			data: {
				userId: Core.getUserId(),
				scheme: newScheme,
			},
		}).catch(([error]) => {
			console.error('SettingsService: switchScheme error', error);
		});

		void Core.getStore().dispatch('application/settings/set', {
			notifications: newNotificationsSettings,
		});
	}

	async changeExpertOption(payload: {
		moduleId: string,
		optionName: string,
		type: string,
		value: boolean
	}): Promise<void>
	{
		const { moduleId, optionName, type, value } = payload;
		void Core.getStore().dispatch('application/settings/setNotificationOption', {
			moduleId,
			optionName,
			type,
			value,
		});

		try
		{
			await runAction(RestMethod.imV2SettingsNotifyUpdate, {
				data: {
					userId: Core.getUserId(),
					moduleId,
					name: optionName,
					type,
					value,
				},
			});
		}
		catch ([error])
		{
			console.error('SettingsService: changeExpertOption error', error);
		}
	}

	async toggleSubscription(notificationSubscriptionOptions: NotificationSubscriptionOptions): Promise<void>
	{
		const { notifyModule, notifyEvent, shouldSubscribe, lastSubscribedTypes } = notificationSubscriptionOptions;
		const notificationSettings = Core.getStore().getters['application/settings/get'](Settings.notifications);
		const scheme = Core.getStore().getters['application/settings/get'](Settings.notification.mode);
		if (scheme === NotificationSettingsMode.simple)
		{
			await this.switchScheme(NotificationSettingsMode.expert);
		}

		const notificationSetting = notificationSettings[notifyModule].items[notifyEvent];
		const promises = lastSubscribedTypes.map((type) => {
			return this.changeExpertOption({
				moduleId: notifyModule,
				optionName: notifyEvent,
				type,
				oldValue: notificationSetting[type],
				value: shouldSubscribe,
			});
		});

		return Promise.all(promises);
	}

	async getDefaultReaction(): Promise<string>
	{
		const settings: any = await runAction(
			RestMethod.imV2SettingsGeneralList,
			{
				data: {
					userId: Core.getUserId(),
				},
			},
		);

		if (typeof settings !== 'object' || settings === null || Array.isArray(settings))
		{
			throw new Error('SettingsService: invalid settings response');
		}

		const defaultReaction = settings[Settings.message.defaultReaction];
		if (typeof defaultReaction !== 'string')
		{
			throw new Error('SettingsService: invalid settings response');
		}

		return defaultReaction;
	}

	async updateDefaultReaction(reaction: string): Promise<void>
	{
		await runAction(RestMethod.imV2SettingsGeneralUpdate, {
			data: {
				userId: Core.getUserId(),
				name: Settings.message.defaultReaction,
				value: reaction,
			},
		});
	}
}
