/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
(function (exports, main_core, main_core_events, tasks_v2_const, tasks_v2_lib_apiClient, tasks_v2_lib_idUtils) {
	'use strict';

	const ExtensionName = 'tasks.v2.lib.interaction-signal';
	const DefaultThresholdSeconds = 15;
	const MinThresholdSeconds = 1;
	const MaxThresholdSeconds = 3600;
	function getEngagementThreshold() {
		const configured = Number(main_core.Extension.getSettings(ExtensionName).get('engagementThreshold'));
		if (!Number.isFinite(configured)) {
			return DefaultThresholdSeconds * 1000;
		}
		return Math.min(Math.max(configured, MinThresholdSeconds), MaxThresholdSeconds) * 1000;
	}
	function isRankingEnabled() {
		return main_core.Extension.getSettings(ExtensionName).get('rankingEnabled', false) === true;
	}
	class InteractionSignal {
		#timers = new Map();
		#signaled = new Set();
		constructor() {
			main_core_events.EventEmitter.subscribe(tasks_v2_const.EventName.FullCardClosed, this.#handleClose);
			main_core_events.EventEmitter.subscribe(tasks_v2_const.EventName.CardClosed, this.#handleClose);
			document.addEventListener('visibilitychange', this.#handleActivityChange);
			window.addEventListener('focus', this.#handleActivityChange);
			window.addEventListener('blur', this.#handleActivityChange);
		}
		start(taskId) {
			if (!isRankingEnabled()) {
				return;
			}
			if (tasks_v2_lib_idUtils.idUtils.isTemplate(taskId) || !tasks_v2_lib_idUtils.idUtils.isReal(taskId)) {
				return;
			}
			if (this.#signaled.has(taskId) || this.#timers.has(taskId)) {
				return;
			}
			this.#timers.set(taskId, {
				timerId: null,
				remaining: getEngagementThreshold(),
				startedAt: 0
			});
			if (this.#isActive()) {
				this.#resume(taskId);
			}
		}
		stop(taskId) {
			const state = this.#timers.get(taskId);
			if (state && state.timerId !== null) {
				clearTimeout(state.timerId);
			}
			this.#timers.delete(taskId);
			this.#signaled.delete(taskId);
		}
		#isActive() {
			return document.visibilityState === 'visible' && document.hasFocus();
		}
		#resume(taskId) {
			const state = this.#timers.get(taskId);
			if (!state || state.timerId !== null) {
				return;
			}
			if (state.remaining <= 0) {
				this.#send(taskId);
				return;
			}
			state.startedAt = Date.now();
			state.timerId = setTimeout(() => this.#send(taskId), state.remaining);
		}
		#pause(taskId) {
			const state = this.#timers.get(taskId);
			if (!state || state.timerId === null) {
				return;
			}
			clearTimeout(state.timerId);
			state.timerId = null;
			state.remaining -= Date.now() - state.startedAt;
		}
		#send(taskId) {
			const state = this.#timers.get(taskId);
			if (!state) {
				return;
			}
			if (!this.#isActive()) {
				state.timerId = null;
				state.remaining = 0;
				return;
			}
			this.#timers.delete(taskId);
			this.#signaled.add(taskId);
			void tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskInteractionOpen, {
				taskId
			}).catch(() => {});
		}
		#handleActivityChange = () => {
			const active = this.#isActive();
			for (const taskId of this.#timers.keys()) {
				if (active) {
					this.#resume(taskId);
				} else {
					this.#pause(taskId);
				}
			}
		};
		#handleClose = event => {
			const taskId = event.getData()?.taskId;
			if (taskId !== undefined) {
				this.stop(taskId);
			}
		};
	}
	const interactionSignal = new InteractionSignal();

	exports.interactionSignal = interactionSignal;

})(this.BX.Tasks.V2.Lib = this.BX.Tasks.V2.Lib || {}, BX, BX.Event, BX.Tasks.V2.Const, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib);
//# sourceMappingURL=interaction-signal.bundle.js.map
