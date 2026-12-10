/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
(function (exports, main_core, main_core_events) {
	'use strict';

	const eventName = 'Disk.Sharing:onPrivateChanged';
	const sidePanelEventName = 'SidePanel.Slider:onMessage';
	const retainedEventLimit = 256;
	const handlers = new Set();
	const seenEvents = new Set();
	let listening = false;
	function isChange(value) {
		return main_core.Type.isPlainObject(value) && main_core.Type.isInteger(value.objectId) && value.objectId > 0 && main_core.Type.isStringFilled(value.eventId);
	}
	function onLocalChange(event) {
		const change = event.getData();
		if (!isChange(change) || seenEvents.has(change.eventId)) {
			return;
		}
		seenEvents.add(change.eventId);
		if (seenEvents.size > retainedEventLimit) {
			const oldestEventId = seenEvents.values().next().value;
			if (oldestEventId) {
				seenEvents.delete(oldestEventId);
			}
		}
		for (const handler of handlers) {
			handler({
				objectId: change.objectId,
				eventId: change.eventId
			});
		}
	}
	function onSidePanelMessage(event) {
		const [message] = event.getData() ?? [];
		if (message?.getEventId() === eventName && isChange(message.getData())) {
			main_core_events.EventEmitter.emit(eventName, new main_core_events.BaseEvent({
				data: message.getData()
			}));
		}
	}
	function onNativeMessage(event) {
		if (event.origin !== location.origin || event.source === window || !event.source) {
			return;
		}
		try {
			if (event.source.opener !== window) {
				return;
			}
		} catch {
			return;
		}
		if (main_core.Type.isPlainObject(event.data) && event.data.type === eventName && isChange(event.data)) {
			main_core_events.EventEmitter.emit(eventName, new main_core_events.BaseEvent({
				data: event.data
			}));
		}
	}
	function stopListening() {
		if (!listening) {
			return;
		}
		main_core_events.EventEmitter.unsubscribe(eventName, onLocalChange);
		main_core_events.EventEmitter.unsubscribe(sidePanelEventName, onSidePanelMessage);
		main_core.Event.unbind(window, 'message', onNativeMessage);
		main_core.Event.unbind(window, 'pagehide', onPageHide);
		seenEvents.clear();
		listening = false;
	}
	function onPageHide(event) {
		if (event.persisted) {
			return;
		}
		handlers.clear();
		stopListening();
	}
	function subscribePrivateSharingChanged(handler) {
		handlers.add(handler);
		if (!listening) {
			main_core_events.EventEmitter.subscribe(eventName, onLocalChange);
			main_core_events.EventEmitter.subscribe(sidePanelEventName, onSidePanelMessage);
			main_core.Event.bind(window, 'message', onNativeMessage);
			main_core.Event.bind(window, 'pagehide', onPageHide);
			listening = true;
		}
		return () => {
			handlers.delete(handler);
			if (handlers.size === 0) {
				stopListening();
			}
		};
	}
	function emitPrivateSharingChanged(objectId) {
		if (!main_core.Type.isInteger(objectId) || objectId <= 0) {
			throw new TypeError('Object ID must be a positive integer');
		}
		const change = {
			objectId,
			eventId: main_core.Text.getRandom(32)
		};
		main_core_events.EventEmitter.emit(eventName, new main_core_events.BaseEvent({
			data: change
		}));
		try {
			const rootWindow = main_core.Page.getRootWindow();
			const manager = rootWindow.BX?.SidePanel?.Instance;
			if (main_core.Type.isFunction(manager?.getSliderByWindow) && main_core.Type.isFunction(manager?.postMessage)) {
				const slider = manager.getSliderByWindow(window);
				if (slider) {
					manager.postMessage(slider, eventName, change);
				}
			}
		} catch {
		}
		try {
			const opener = window.opener;
			if (opener && !opener.closed && opener.location.origin === location.origin) {
				opener.postMessage({
					type: eventName,
					...change
				}, location.origin);
			}
		} catch {
		}
		return change;
	}

	exports.emitPrivateSharingChanged = emitPrivateSharingChanged;
	exports.subscribePrivateSharingChanged = subscribePrivateSharingChanged;

})(this.BX.Disk.SharingEvents = this.BX.Disk.SharingEvents || {}, BX, BX.Event);
//# sourceMappingURL=sharing-events.bundle.js.map
