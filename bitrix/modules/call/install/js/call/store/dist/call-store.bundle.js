/* eslint-disable */
this.BX = this.BX || {};
this.BX.Call = this.BX.Call || {};
(function (exports, ui_vue3_pinia, main_core) {
	'use strict';

	const useCallIncomingStore = ui_vue3_pinia.defineStore('call-incoming', {
		state: () => ({
			callType: 'regular',
			callerName: '',
			callerAvatar: '',
			callerType: '',
			callerColor: null,
			video: false,
			hasCamera: false,
			initialMicrophoneState: true,
			initialCameraState: false,
			isDesktop: false
		}),
		actions: {
			initFromParams(params) {
				if (params.callType === 'regular' || params.callType === 'conference') {
					this.callType = params.callType;
				}
				if (main_core.Type.isString(params.callerName)) {
					this.callerName = main_core.Text.decode(params.callerName);
				}
				if (main_core.Type.isString(params.callerAvatar)) {
					this.callerAvatar = params.callerAvatar;
				} else {
					this.callerAvatar = '';
				}
				if (main_core.Type.isString(params.callerType)) {
					this.callerType = params.callerType;
				} else {
					this.callerType = '';
				}
				if (main_core.Type.isStringFilled(params.callerColor)) {
					this.callerColor = params.callerColor;
				}
				this.video = Boolean(params.video);
				this.hasCamera = Boolean(params.hasCamera);
				this.initialMicrophoneState = Boolean(params.microphoneState ?? true);
				this.initialCameraState = Boolean(params.cameraState ?? false);
				this.isDesktop = Boolean(params.isDesktop);
			},
			setHasCamera(value) {
				if (this.callType !== 'regular') {
					return;
				}
				this.hasCamera = Boolean(value);
			}
		}
	});

	exports.useCallIncomingStore = useCallIncomingStore;

})(this.BX.Call.Store = this.BX.Call.Store || {}, BX.Vue3.Pinia, BX);
//# sourceMappingURL=call-store.bundle.js.map
