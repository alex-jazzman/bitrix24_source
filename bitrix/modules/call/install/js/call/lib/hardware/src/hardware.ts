import { Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { MediaKind, MediaLog, MediaLogEvent, MediaLogLevel } from 'call.lib.media-log';

const lsKey = {
	defaultMicrophone: 'bx-im-settings-default-microphone',
	defaultCamera: 'bx-im-settings-default-camera',
	defaultSpeaker: 'bx-im-settings-default-speaker',
};

export const HardwareEvents = {
	initialized: 'initialized',
	deviceChanged: 'deviceChange',
};

type CodedError = Error & { code: string };

type CurrentDevices = { microphoneId: string; speakerId: string; cameraId: string };

/**
 * Permission state of the microphone, or null when it cannot be told.
 * Firefox does not know the 'microphone' descriptor and rejects the query: the state stays unknown,
 * just like in a browser without the Permissions API, and the caller goes on. An actual denial is
 * still reported by getUserMedia.
 */
const queryMicrophonePermissionState = async (): Promise<PermissionState | null> => {
	try
	{
		const permission = await navigator.permissions.query({ name: 'microphone' });

		return permission.state;
	}
	catch
	{
		return null;
	}
};

/**
 * Device ids a caller can actually switch to.
 * Until the user grants access, enumerateDevices() reports placeholders with an empty deviceId
 * (an empty label is normal at that point and stays allowed). Such a placeholder is not a device,
 * so it must never be resolved as the default one. A stored choice is matched against these ids
 * rather than against the label, which is empty for every device until access is granted.
 */
const getSelectableDeviceIds = (deviceMap: Record<string, string>): string[] => {
	return Object.keys(deviceMap).filter((deviceId) => deviceId !== '');
};

export class HardwareManager extends EventEmitter
{
	Events = HardwareEvents;

	initialized = false;
	updating = false;
	initPromise: Promise<void> | null = null;

	#currentDeviceList: MediaDeviceInfo[] = [];
	#rereadRequested = false;

	constructor()
	{
		super();

		this.setEventNamespace('BX.Call.HardwareManager');
	}

	init()
	{
		if (this.initialized)
		{
			return Promise.resolve();
		}

		if (this.initPromise)
		{
			return this.initPromise;
		}

		void this.checkPermissions();

		this.initPromise = new Promise((resolve, reject) => {
			this.enumerateDevices()
				.then((deviceList) => {
					this.#currentDeviceList = this.filterDeviceList(deviceList);

					// TODO: to think
					// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding
					navigator.mediaDevices.addEventListener(
						'devicechange',
						// @ts-expect-error [call-ts] wait BX.debounce to ts
						// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx
						BX.debounce(this.onNavigatorDeviceChanged.bind(this), 500),
					);
					this.initialized = true;
					this.initPromise = null;
					this.emit(HardwareEvents.initialized, {});
					resolve();
				})
				.catch((e) => {
					this.initPromise = null;
					reject(e);
				});
		});

		return this.initPromise;
	}

	async checkPermissions(): Promise<{
		cameraPermission: PermissionStatus | null,
		microphonePermission: PermissionStatus | null,
	}>
	{
		const [cameraPermission, microphonePermission] = await Promise.all([
			this.#followPermission('camera'),
			this.#followPermission('microphone'),
		]);

		return { cameraPermission, microphonePermission };
	}

	// A browser may refuse to report one of the permissions; the other one is still followed.
	async #followPermission(name: 'camera' | 'microphone'): Promise<PermissionStatus | null>
	{
		const permission = await navigator.permissions.query({ name: name as PermissionName }).catch(() => null);
		if (permission)
		{
			permission.onchange = () => {
				this.getCurrentDeviceList();
			};
		}

		return permission;
	}

	async getUserMedia(constraints: MediaStreamConstraints): Promise<MediaStream>
	{
		if (!navigator.mediaDevices?.getUserMedia)
		{
			const error = new Error('NO_WEBRTC') as CodedError;
			error.code = 'NO_WEBRTC';
			throw error;
		}

		const attemptGetUserMedia = async (mediaConstraints: MediaStreamConstraints): Promise<MediaStream> => {
			const stream = await navigator.mediaDevices.getUserMedia(mediaConstraints);
			if (this.initialized)
			{
				void this.updateDeviceList();
			}

			return stream;
		};

		try
		{
			return await attemptGetUserMedia(constraints);
		}
		catch (err)
		{
			if (err instanceof Error && err.name === 'OverconstrainedError')
			{
				const relaxed = this.#relaxExactToIdeal(constraints, (err as any).constraint);
				if (relaxed !== constraints)
				{
					this.#logOverconstrainedRelaxed(constraints, relaxed, err);

					return attemptGetUserMedia(relaxed);
				}
			}
			throw err;
		}
	}

	#logOverconstrainedRelaxed(
		constraints: MediaStreamConstraints,
		relaxed: MediaStreamConstraints,
		error: Error,
	): void
	{
		const relaxedKinds = [
			{
				changed: relaxed.audio !== constraints.audio,
				kind: MediaKind.Microphone,
				event: MediaLogEvent.MicGumOverconstrainedRelaxed,
			},
			{
				changed: relaxed.video !== constraints.video,
				kind: MediaKind.Camera,
				event: MediaLogEvent.CameraGumOverconstrainedRelaxed,
			},
		];

		relaxedKinds.filter(({ changed }) => changed).forEach(({ kind, event }) => {
			MediaLog.write({
				event,
				level: MediaLogLevel.Warning,
				kind,
				error: MediaLog.describeError(error),
				message: 'OverconstrainedError, retrying with ideal',
			});
		});
	}

	#relaxExactToIdeal(constraints: MediaStreamConstraints, constraintName: string)
	{
		let changed = false;

		const relax = (trackConstraints: MediaTrackConstraints | boolean | undefined) => {
			if (!trackConstraints || !Type.isObject(trackConstraints))
			{
				return trackConstraints;
			}

			const prop = (trackConstraints as Record<string, unknown>)[constraintName];
			if (prop && Type.isObject(prop) && 'exact' in prop)
			{
				changed = true;
				const { exact, ...rest } = prop;

				return { ...trackConstraints, [constraintName]: { ...rest, ideal: exact } };
			}

			return trackConstraints;
		};

		const result = {
			...constraints,
			audio: relax(constraints.audio),
			video: relax(constraints.video),
		};

		return changed ? result : constraints;
	}

	async enumerateDevices()
	{
		if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices)
		{
			const error = new Error('NO_WEBRTC') as CodedError;
			error.code = 'NO_WEBRTC';
			throw error;
		}

		return navigator.mediaDevices.enumerateDevices();
	}

	get cameraList()
	{
		return this.#getDeviceMap('videoinput');
	}

	get microphoneList()
	{
		return this.#getDeviceMap('audioinput');
	}

	get audioOutputList()
	{
		return this.#getDeviceMap('audiooutput');
	}

	get defaultMicrophone()
	{
		let microphoneId = localStorage?.getItem(lsKey.defaultMicrophone) ?? '';
		const selectableIds = getSelectableDeviceIds(this.microphoneList);

		if (!selectableIds.includes(microphoneId) && selectableIds.length > 0)
		{
			// previous solution with ternary operator
			// has been replaced with two separate conditions
			// because some systems / browsers don't create a duplicate for the default audio device
			if (selectableIds.includes('default'))
			{
				microphoneId = this.getDefaultDeviceIdByGroupId(
					this.getDeviceGroupIdByDeviceId('default', 'audioinput'),
					'audioinput',
				) ?? '';
			}

			if (!microphoneId)
			{
				microphoneId = selectableIds[0];
			}

			return microphoneId;
		}

		return selectableIds.includes(microphoneId) ? microphoneId : '';
	}

	set defaultMicrophone(microphoneId)
	{
		if (localStorage)
		{
			localStorage.setItem(lsKey.defaultMicrophone, microphoneId);
		}
	}

	get defaultCamera()
	{
		const cameraId = localStorage?.getItem(lsKey.defaultCamera) ?? '';
		const selectableIds = getSelectableDeviceIds(this.cameraList);

		if (!selectableIds.includes(cameraId) && selectableIds.length > 0)
		{
			return selectableIds[0];
		}

		return selectableIds.includes(cameraId) ? cameraId : '';
	}

	set defaultCamera(cameraId)
	{
		if (localStorage)
		{
			localStorage.setItem(lsKey.defaultCamera, cameraId);
		}
	}

	get defaultSpeaker()
	{
		let speakerId = localStorage?.getItem(lsKey.defaultSpeaker) ?? '';

		const outputDeviceIds = getSelectableDeviceIds(this.audioOutputList);

		if (!outputDeviceIds.includes(speakerId) && outputDeviceIds.length > 0)
		{
			if (outputDeviceIds.includes('default'))
			{
				const groupId = this.getDeviceGroupIdByDeviceId('default', 'audiooutput');
				speakerId = this.getDefaultDeviceIdByGroupId(groupId, 'audiooutput') ?? '';
			}
			else
			{
				speakerId = outputDeviceIds[0];
			}

			return speakerId;
		}

		return outputDeviceIds.includes(speakerId) ? speakerId : '';
	}

	set defaultSpeaker(speakerId: string)
	{
		if (localStorage)
		{
			localStorage.setItem(lsKey.defaultSpeaker, speakerId);
		}
	}

	// The choice as stored, without the substitute defaultSpeaker offers for a device missing from the list
	get savedSpeaker(): string
	{
		return localStorage?.getItem(lsKey.defaultSpeaker) ?? '';
	}

	hasCamera()
	{
		if (!this.initialized)
		{
			throw new Error('HardwareManager is not initialized yet');
		}

		return Object.keys(this.cameraList).length > 0;
	}

	hasMicrophone()
	{
		if (!this.initialized)
		{
			throw new Error('HardwareManager is not initialized yet');
		}

		return Object.keys(this.microphoneList).length > 0;
	}

	getMicrophoneList()
	{
		if (!this.initialized)
		{
			throw new Error('HardwareManager is not initialized yet');
		}

		return Object.values(this.#currentDeviceList).filter(
			(deviceInfo) => deviceInfo.kind === 'audioinput' && deviceInfo.deviceId !== 'default',
		);
	}

	getCameraList()
	{
		if (!this.initialized)
		{
			throw new Error('HardwareManager is not initialized yet');
		}

		return Object.values(this.#currentDeviceList).filter((deviceInfo) => deviceInfo.kind === 'videoinput');
	}

	getSpeakerList()
	{
		if (!this.initialized)
		{
			throw new Error('HardwareManager is not initialized yet');
		}

		return Object.values(this.#currentDeviceList).filter(
			(deviceInfo) => deviceInfo.kind === 'audiooutput' && deviceInfo.deviceId !== 'default',
		);
	}

	canSelectSpeaker()
	{
		return 'setSinkId' in HTMLMediaElement.prototype;
	}

	async updateDeviceList(): Promise<void>
	{
		// devicechange during a read may describe a list the read has already missed
		if (this.updating)
		{
			this.#rereadRequested = true;

			return;
		}
		this.updating = true;

		try
		{
			await this.#readDeviceListUntilSettled();
		}
		finally
		{
			this.updating = false;
		}
	}

	async #readDeviceListUntilSettled(): Promise<void>
	{
		this.#rereadRequested = false;
		await this.#readDeviceList();

		if (this.#rereadRequested)
		{
			await this.#readDeviceListUntilSettled();
		}
	}

	async #readDeviceList(): Promise<void>
	{
		const previousDevices = [...this.#currentDeviceList];
		const shouldSkipDeviceChangedEvent = previousDevices.every(
			(deviceInfo) => deviceInfo.deviceId === '' && deviceInfo.label === '',
		);

		const devices = this.filterDeviceList(await this.enumerateDevices());
		const isSameDevice = (a: MediaDeviceInfo, b: MediaDeviceInfo): boolean => {
			return a.kind === b.kind && a.deviceId === b.deviceId;
		};

		// a device that stays in the list under a new groupId is reported as added only
		const addedDevices = devices.filter((deviceInfo) => !previousDevices.some(
			(dev) => isSameDevice(dev, deviceInfo) && dev.groupId === deviceInfo.groupId,
		));
		const removedDevices = previousDevices.filter((dev) => !devices.some(
			(deviceInfo) => isSameDevice(dev, deviceInfo),
		));

		this.#currentDeviceList = devices;

		if (!shouldSkipDeviceChangedEvent)
		{
			this.emit(HardwareEvents.deviceChanged, {
				added: addedDevices,
				removed: removedDevices,
			});
		}
	}

	filterDeviceList(browserDeviceList: MediaDeviceInfo[])
	{
		return browserDeviceList.filter((device) => {
			switch (device.kind)
			{
				case 'audioinput':
					return device.deviceId !== 'communications' && !this.isDeviceInBlackList(device);
				case 'audiooutput':
					return device.deviceId !== 'communications' && !this.isDeviceInBlackList(device);
				default:
					return true;
			}
		});
	}

	isDeviceInBlackList(device: MediaDeviceInfo): boolean
	{
		const deviceBlackList = ['(virtual)', 'zoomaudiodevice', 'microsoft teams audio', 'bitrixaudio'];

		return deviceBlackList.some((item) => device.label.toLowerCase().includes(item));
	}

	onNavigatorDeviceChanged()
	{
		if (!this.initialized)
		{
			return;
		}

		void this.updateDeviceList();
	}

	#getDeviceMap(deviceKind: string)
	{
		const result: Record<string, string> = {};

		if (!this.initialized)
		{
			throw new Error('HardwareManager is not initialized yet');
		}

		for (let i = 0; i < this.#currentDeviceList.length; i++)
		{
			if (this.#currentDeviceList[i].kind === deviceKind)
			{
				result[this.#currentDeviceList[i].deviceId] = this.#currentDeviceList[i].label;
			}
		}

		return result;
	}

	getDefaultDeviceIdByGroupId(groupId: string | undefined, deviceKind: string): string | undefined
	{
		return this.#currentDeviceList.find(
			(device) => device.groupId === groupId && device.deviceId !== 'default' && device.kind === deviceKind,
		)?.deviceId;
	}

	getDeviceGroupIdByDeviceId(deviceId: string, deviceKind: string): string | undefined
	{
		return this.#currentDeviceList.find(
			(device) => device.deviceId === deviceId && device.kind === deviceKind,
		)?.groupId;
	}

	async getCurrentDeviceList()
	{
		const deviceList = await this.enumerateDevices();
		this.#currentDeviceList = this.filterDeviceList(deviceList);

		return this.#currentDeviceList;
	}

	getRemovedUsedDevices(devices: MediaDeviceInfo[], currentDevices: CurrentDevices)
	{
		return devices.filter((device) => {
			switch (device.kind)
			{
				case 'audioinput':
					return device.deviceId === currentDevices.microphoneId;
				case 'audiooutput':
					return device.deviceId === currentDevices.speakerId;
				case 'videoinput':
					return device.deviceId === currentDevices.cameraId;
				default:
					return false;
			}
		});
	}

	async checkMicrophonePermission()
	{
		if (!navigator.permissions)
		{
			return;
		}

		const state = await queryMicrophonePermissionState();
		if (state === 'denied')
		{
			const error = new Error('Permission denied') as CodedError;
			error.code = 'NotAllowedError';
			throw error;
		}
	}
}
