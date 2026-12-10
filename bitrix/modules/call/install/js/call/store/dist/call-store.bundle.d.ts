/* eslint-disable */
type CallIncomingStoreState = {
	callType: IncomingCallType;
	callerName: string;
	callerAvatar: string;
	callerType: string;
	callerColor: string | null;
	video: boolean;
	hasCamera: boolean;
	initialMicrophoneState: boolean;
	initialCameraState: boolean;
	isDesktop: boolean;
};

type IncomingCallType = 'regular' | 'conference';

type IncomingCallParams = {
	callType?: string;
	callerName?: string;
	callerAvatar?: string;
	callerType?: string;
	callerColor?: string;
	video?: boolean;
	hasCamera?: boolean;
	microphoneState?: boolean;
	cameraState?: boolean;
	isDesktop?: boolean;
};

type CallIncomingStoreInstance = ReturnType<typeof BX.Call.Store.useCallIncomingStore>;

declare namespace BX.Call.Store {
	const useCallIncomingStore: import("ui.vue3.pinia").StoreDefinition<"call-incoming", CallIncomingStoreState, {}, {
		initFromParams(params: IncomingCallParams): void;
		setHasCamera(value: boolean): void;
	}>;
}
