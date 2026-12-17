/**
 * @module im/messenger/controller/dialog/lib/dictation/src/microphone-access
 */
jn.define('im/messenger/controller/dialog/lib/dictation/src/microphone-access', (require, exports, module) => {
	const { Type } = require('type');
	const { getLogger } = require('im/messenger/lib/logger');

	const logger = getLogger('dialog--dictation');

	const MicrophoneAccess = Object.freeze({
		granted: 'granted',
		denied: 'denied',
		deniedInPrompt: 'deniedInPrompt',
		unsupported: 'unsupported',
	});

	/**
	 * @typedef {{requestMicrophoneAccess: () => Promise<void>}} MicrophoneApi
	 */

	const loadAudioRecorder = () => require('native/media')?.ui?.AudioRecorder;
	const loadCallsMediaDevices = () => {
		if (Application.getPlatform() !== 'ios')
		{
			return null;
		}

		include('Calls');

		return globalThis.MediaDevices;
	};

	/**
	 * @desc Finds the native microphone permission request in the chat context.
	 * 1. The global MediaDevices — the API the call module uses on iOS
	 *    (MediaDevices.requestMicrophoneAccess(), rejected with { justDenied }).
	 * 2. ui.AudioRecorder of native/media (API 45+), the documented request of the recorder element:
	 *    a static request is taken from the class; otherwise a recorder is created once to check
	 *    its instance method and reused for later requests.
	 * 3. On iOS, the Calls native bridge can expose MediaDevices on demand.
	 * Without these APIs the session refuses to start recording.
	 * @param {object} [options]
	 * @param {?object} [options.mediaDevices]
	 * @param {() => ?Function} [options.getAudioRecorder]
	 * @param {() => ?object} [options.loadCalls]
	 * @return {?MicrophoneApi}
	 */
	const findMicrophoneApi = ({
		mediaDevices = globalThis.MediaDevices,
		getAudioRecorder = loadAudioRecorder,
		loadCalls = loadCallsMediaDevices,
	} = {}) => {
		if (Type.isFunction(mediaDevices?.requestMicrophoneAccess))
		{
			return mediaDevices;
		}

		try
		{
			const AudioRecorder = getAudioRecorder();
			if (Type.isFunction(AudioRecorder))
			{
				if (Type.isFunction(AudioRecorder.requestMicrophoneAccess))
				{
					return AudioRecorder;
				}

				const recorder = new AudioRecorder();
				if (Type.isFunction(recorder.requestMicrophoneAccess))
				{
					return recorder;
				}
			}
		}
		catch (error)
		{
			logger.warn('findMicrophoneApi: native/media is not available', error);
		}

		try
		{
			const callsMediaDevices = loadCalls();
			if (Type.isFunction(callsMediaDevices?.requestMicrophoneAccess))
			{
				return callsMediaDevices;
			}
		}
		catch (error)
		{
			logger.warn('findMicrophoneApi: Calls is not available', error);
		}

		return null;
	};

	/**
	 * @param {() => ?MicrophoneApi} [find]
	 * @return {() => ?MicrophoneApi} keeps the API once found; a miss is looked up again on the next call,
	 * since the native side may bring the API later in the life of the context
	 */
	const createMicrophoneApiResolver = (find = findMicrophoneApi) => {
		let api = null;

		return () => {
			api ??= find();

			return api;
		};
	};

	const resolveMicrophoneApi = createMicrophoneApiResolver();

	/**
	 * @desc Asks for the microphone before the dictation mode starts recording: the mode itself
	 * raises no system request.
	 * @param {object} [options]
	 * @param {?MicrophoneApi} [options.nativeApi] null stands for a context without the API
	 * @return {Promise<'granted' | 'denied' | 'deniedInPrompt' | 'unsupported'>}
	 */
	const requestMicrophoneAccess = async ({ nativeApi = resolveMicrophoneApi() } = {}) => {
		if (!Type.isFunction(nativeApi?.requestMicrophoneAccess))
		{
			logger.info('requestMicrophoneAccess: no native API in the chat context');

			return MicrophoneAccess.unsupported;
		}

		try
		{
			await nativeApi.requestMicrophoneAccess();

			return MicrophoneAccess.granted;
		}
		catch (error)
		{
			logger.info('requestMicrophoneAccess: refused', error);

			return error?.justDenied === true ? MicrophoneAccess.deniedInPrompt : MicrophoneAccess.denied;
		}
	};

	module.exports = {
		MicrophoneAccess,
		requestMicrophoneAccess,
		resolveMicrophoneApi,
		findMicrophoneApi,
		createMicrophoneApiResolver,
	};
});
