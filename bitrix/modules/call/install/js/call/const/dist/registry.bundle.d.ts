/* eslint-disable */
type LayersAvailability = {
	f: boolean;
	h: boolean;
	q: boolean;
};

type SubscribedQuality = {
	quality?: 'HIGH' | 'MEDIUM' | 'LOW';
	enabled?: boolean;
};

declare namespace BX.Call.Const {
	const CallTypes: {
		video: {
			id: string;
			locCode: string;
			start: (dialogId: string) => void;
		};
		audio: {
			id: string;
			locCode: string;
			start: (dialogId: string) => void;
		};
	};

	const ParticipantTrackType: {
		readonly AUDIO: 0;
		readonly VIDEO: 1;
		readonly SCREENSHARE: 2;
	};

	/**
	 * Bitrix Messenger
	 * Conference constants
	 *
	 * @package bitrix
	 * @subpackage im
	 * @copyright 2001-2020 Bitrix
	 */
	const ConferenceFieldState: Readonly<{
		view: "view";
		edit: "edit";
		create: "create";
	}>;

	const ConferenceStateType: Readonly<{
		preparation: "preparation";
		call: "call";
	}>;

	const ConferenceErrorCode: Readonly<{
		userLimitReached: "userLimitReached";
		detectIntranetUser: "detectIntranetUser";
		bitrix24only: "bitrix24only";
		kickedFromCall: "kickedFromCall";
		unsupportedBrowser: "unsupportedBrowser";
		missingMicrophone: "missingMicrophone";
		unsafeConnection: "unsafeConnection";
		wrongAlias: "wrongAlias";
		notStarted: "notStarted";
		finished: "finished";
		userLeftCall: "userLeftCall";
		noSignalFromCamera: "noSignalFromCamera";
	}>;

	const ConferenceRightPanelMode: Readonly<{
		hidden: "hidden";
		chat: "chat";
		users: "users";
		split: "split";
	}>;

	const ConferenceUserState: Readonly<{
		Idle: "Idle";
		Busy: "Busy";
		Calling: "Calling";
		Unavailable: "Unavailable";
		Declined: "Declined";
		Ready: "Ready";
		Connecting: "Connecting";
		Connected: "Connected";
		Failed: "Failed";
	}>;

	/**
	 * A guest rename has three outcomes, not two. Folding them into a boolean is what made the callers
	 * roll a name back over what pull had just applied, and leave the tile spinning forever:
	 *
	 *   accepted — the server answered and holds the new name;
	 *   refused  — the server answered and turned the rename down;
	 *   unknown  — no answer in time, or the transport failed. The request is NOT cancelled, so the
	 *              server may hold the new name already; claiming either outcome would be a guess.
	 */
	const RenameOutcome: Readonly<{
		accepted: "accepted";
		refused: "refused";
		unknown: "unknown";
	}>;

	/**
	 * `rest.client` rejects with an `ajaxResult`, and the code is not where it looks: `error` there is a
	 * prototype method, while the code sits under `answer.ex`. Reading `ex.error` off the rejection
	 * itself picked up the method as the code, so every failure — a broken transport included — was
	 * reported as a refusal and `unknown` was unreachable from this path.
	 *
	 * The decoder lives next to the contract it decodes into: both callers kept their own copy, and
	 * both copies carried the same defect. `answer` is read rather than the `error()` accessor because
	 * this extension is built without `main.core`, so `Type` is not available for the callable check.
	 */
	const classifyRenameFailure: (error: any) => string;

	const EventType: {
		callEvents: {
			guestIdentified: string;
			guestInitialChatOpen: string;
		};
	};
}
