import { Type } from 'main.core';
import { EventEmitter } from 'main.core.events';

import { CameraBlockCause, writeCameraBlockState } from '../utils/camera-refusal-log';

// A call without `announce` must reach the view port exactly as it did before the cause was added.
function viewPortOptions({ announce })
{
	return Type.isUndefined(announce) ? undefined : { announce };
}

/**
 * Manages call toolbar button states: active/blocked/counter updates for all call buttons.
 *
 * Every block and release of the camera button goes through this service, so the journal of the call
 * names what held the button even when the click never reached any handler.
 */
export class ButtonStateService extends EventEmitter
{
	/**
	 * @param {object} config
	 * @param {*} config.viewPort
	 * @param {?string} [config.logSource] - a `CameraRefusalSource` value; without it nothing is written
	 * @param {?Function} [config.log] - duplicates a record into the engine journal
	 */
	constructor({ viewPort, logSource = null, log = null })
	{
		super();
		this.setEventNamespace('BX.Call.ButtonStateService');

		this.viewPort = viewPort;
		this.logSource = logSource;
		this.log = log;
	}

	/**
	 * Blocks all buttons that legacy mobile clients do not support.
	 * Called when a connected user is identified as a legacy mobile client.
	 */
	blockForLegacyMobile()
	{
		this.viewPort.blockAddUser();
		this.blockCameraButton({ cause: CameraBlockCause.LegacyMobile });
		this.viewPort.blockScreenSharing();
		this.viewPort.disableMediaSelection();
		this.viewPort.updateButtons();
	}

	/**
	 * Unblocks buttons when a participant connects, the local one included.
	 * Determines which buttons to unblock based on call capabilities and user state.
	 *
	 * @param {object} options
	 * @param {boolean} options.isLegacyMobile - Whether the connected user is a legacy mobile client
	 * @param {boolean} options.isNeedUnblockCameraButton - Whether the camera button should be unblocked
	 * @param {boolean} options.isCopilotFeaturesEnabled - Whether Copilot features are available for this call
	 * @param {boolean} options.isCommonRecordStateInactive - Whether common recording is currently inactive
	 */
	unblockOnUserConnected({
		isLegacyMobile,
		isNeedUnblockCameraButton,
		isCopilotFeaturesEnabled,
		isCommonRecordStateInactive,
	})
	{
		const unblockButtonsList = [];

		if (!isLegacyMobile)
		{
			unblockButtonsList.push('floorRequest', 'screen');
		}

		if (!isLegacyMobile && isCopilotFeaturesEnabled)
		{
			unblockButtonsList.push('copilot');
		}

		if (!isLegacyMobile && isNeedUnblockCameraButton)
		{
			unblockButtonsList.push('camera');
		}

		if (unblockButtonsList.length > 0)
		{
			this.viewPort.unblockButtons(unblockButtonsList);

			if (unblockButtonsList.includes('camera') && this.#isCameraButtonFree())
			{
				this.#writeCameraBlockState(false, CameraBlockCause.ParticipantConnected);
			}
		}

		// todo: add the 'record' button to unblockButtonsList to call unblockButtons 1 time

		if (isCommonRecordStateInactive)
		{
			this.viewPort.unblockButtons(['record']);
		}
	}

	/**
	 * A removed flag is not a free button: the view keeps the camera blocked while the right to
	 * broadcast is gone or the local user is still connecting. An unanswered port leaves no record -
	 * a line claiming a release nobody got is worse than no line at all.
	 */
	#isCameraButtonFree()
	{
		return this.viewPort?.isButtonBlocked?.('camera') === false;
	}

	/**
	 * Updates button availability after a fullscreen mode change.
	 * Blocks promo-tier and document buttons in fullscreen to reduce UI clutter,
	 * and restores them when exiting fullscreen.
	 *
	 * @param {boolean} isFullScreen - Whether fullscreen mode was entered
	 * @param {object} callState
	 * @param {string} callState.provider - Current call provider
	 * @param {boolean} callState.isCopilotFeaturesEnabled - Whether Copilot features are enabled
	 * @param {boolean} callState.isCloudRecordFeaturesEnabled - Whether cloud record is blocked by tariff
	 * @param {boolean} callState.hasDocumentButton - Whether the document button is present
	 */
	updateForFullScreenChange(
		isFullScreen,
		{ isCopilotFeaturesEnabled, isCloudRecordFeaturesEnabled, hasDocumentButton },
	)
	{
		const buttons = [];

		if (isCloudRecordFeaturesEnabled)
		{
			buttons.push('record');
		}

		if (hasDocumentButton)
		{
			buttons.push('document');
		}

		if (isCopilotFeaturesEnabled)
		{
			buttons.push('copilot');
		}

		buttons.push('feedback');

		if (buttons.length === 0)
		{
			return;
		}

		if (isFullScreen)
		{
			this.viewPort.blockButtons(buttons);
		}
		else
		{
			this.viewPort.unblockButtons(buttons);
		}
	}

	/**
	 * Updates the chat button badge with an unread message counter.
	 * Ignores negative counter values.
	 *
	 * @param {number} counter - The number of unread messages (must be >= 0)
	 */
	setChatCounter(counter)
	{
		if (counter < 0)
		{
			return;
		}

		this.viewPort.setButtonCounter('chat', counter);
	}

	/**
	 * Sets the record button active or inactive state.
	 *
	 * @param {boolean} active - True to activate, false to deactivate
	 */
	activateRecordButton(active)
	{
		this.viewPort.setButtonActive('record', active);
	}

	/**
	 * Disables the record button entirely (e.g. while a cloud record operation is pending).
	 */
	blockRecordButton()
	{
		this.viewPort.blockButtons(['record']);
	}

	/**
	 * Re-enables the record button (e.g. after a record operation completes or a user connects).
	 */
	unblockRecordButton()
	{
		this.viewPort.unblockButtons(['record']);
	}

	/**
	 * Re-enables the floor-request and screen-share buttons when the local user joins the call.
	 */
	unblockFloorRequestAndScreenButtons()
	{
		this.viewPort.unblockButtons(['floorRequest', 'screen']);
	}

	/**
	 * Sets the document button active or inactive state.
	 *
	 * @param {boolean} active - True to activate, false to deactivate
	 */
	activateDocumentButton(active)
	{
		this.viewPort.setButtonActive('document', active);
	}

	/**
	 * Blocks the camera switch button (e.g. camera permission denied) and names the cause in the journal.
	 *
	 * @param {object} [options]
	 * @param {?string} [options.cause] - a `CameraBlockCause` value
	 * @param {boolean} [options.announce] - passed through to the view port as it stands
	 */
	blockCameraButton(options = {})
	{
		this.viewPort?.blockSwitchCamera(viewPortOptions(options));
		this.#writeCameraBlockState(true, options.cause);
	}

	/**
	 * Unblocks the camera switch button (e.g. camera permission granted) and writes the paired record
	 * once the button has actually come free.
	 *
	 * @param {object} [options]
	 * @param {?string} [options.cause] - a `CameraBlockCause` value
	 * @param {boolean} [options.announce] - passed through to the view port as it stands
	 */
	unblockCameraButton(options = {})
	{
		this.viewPort?.unblockSwitchCamera(viewPortOptions(options));

		if (this.#isCameraButtonFree())
		{
			this.#writeCameraBlockState(false, options.cause);
		}
	}

	#writeCameraBlockState(blocked, cause)
	{
		if (!this.logSource)
		{
			return;
		}

		writeCameraBlockState({ blocked, cause, source: this.logSource, log: this.log });
	}

	/**
	 * Blocks the microphone switch button (e.g. mic permission denied).
	 */
	blockMicrophoneButton()
	{
		this.viewPort?.blockSwitchMicrophone();
	}

	/**
	 * Unblocks the microphone switch button (e.g. mic permission granted).
	 */
	unblockMicrophoneButton()
	{
		this.viewPort?.unblockSwitchMicrophone();
	}

	/**
	 * Blocks or unblocks a device button while the stream is being published.
	 *
	 * @param {'camera'|'microphone'} device
	 * @param {boolean} isPublishing
	 * @param {object} [options]
	 * @param {boolean} [options.announce] - passed through to the view port for the camera button
	 */
	updatePublishingState(device, isPublishing, options = {})
	{
		if (device === 'camera')
		{
			const { announce } = options;

			if (isPublishing)
			{
				this.blockCameraButton({ cause: CameraBlockCause.PublishingHold, announce });
			}
			else
			{
				this.unblockCameraButton({ cause: CameraBlockCause.PublishingFinished, announce });
			}
		}
		else if (device === 'microphone')
		{
			if (isPublishing)
			{
				this.blockMicrophoneButton();
			}
			else
			{
				this.unblockMicrophoneButton();
			}
		}
	}

	/**
	 * Updates camera and microphone button blocked state based on broadcast permissions.
	 *
	 * @param {boolean} canBroadcastCam
	 * @param {boolean} canBroadcastMic
	 */
	updatePermissionButtons(canBroadcastCam, canBroadcastMic)
	{
		if (canBroadcastCam)
		{
			this.unblockCameraButton({ cause: CameraBlockCause.PermissionGranted });
		}
		else
		{
			this.blockCameraButton({ cause: CameraBlockCause.NoBroadcastPermission });
		}

		if (canBroadcastMic)
		{
			this.unblockMicrophoneButton();
		}
		else
		{
			this.blockMicrophoneButton();
		}
	}

	/**
	 * Sets the active state of a button by name.
	 *
	 * @param {string} name - Button name
	 * @param {boolean} active - Active state
	 */
	setButtonActive(name, active)
	{
		this.viewPort.setButtonActive(name, active);
	}

	/**
	 * Blocks a list of buttons.
	 *
	 * @param {string[]} names - Button names to block
	 */
	blockButtons(names)
	{
		this.viewPort.blockButtons(names);
	}

	/**
	 * Unblocks a list of buttons.
	 *
	 * @param {string[]} names - Button names to unblock
	 */
	unblockButtons(names)
	{
		this.viewPort.unblockButtons(names);
	}

	/**
	 * Sets a counter badge on a button.
	 *
	 * @param {string} name - Button name
	 * @param {number} counter - Counter value
	 */
	setButtonCounter(name, counter)
	{
		this.viewPort.setButtonCounter(name, counter);
	}

	/**
	 * Releases all resources and event listeners held by this service.
	 */
	destroy()
	{
		this.viewPort = null;
		this.log = null;
	}
}
