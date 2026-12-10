/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, main_core) {
	'use strict';

	const DRAGGING_CLASS = '--dragging';
	const INTERACTIVE_SELECTOR = 'button, a, input, select, textarea, [role="button"], [tabindex]:not([tabindex="-1"])';
	function makeDraggable(container, zoneSelector) {
		let dragging = false;
		let startX = 0;
		let startY = 0;
		let grab = {
			right: 0,
			bottom: 0,
			width: 0,
			height: 0
		};
		let placement = null;
		const applyAnchor = anchor => {
			main_core.Dom.style(container, 'right', `${anchor.right}px`);
			main_core.Dom.style(container, 'bottom', `${anchor.bottom}px`);
		};
		const onPointerDown = event => {
			if (dragging || !event.isPrimary || event.button !== 0) {
				return;
			}
			const target = event.target;
			if (target === null) {
				return;
			}
			const zone = target.closest(zoneSelector);
			if (zone === null || startsOnControl(target, zone)) {
				return;
			}
			dragging = true;
			startX = event.clientX;
			startY = event.clientY;
			grab = readGrab(container);
			event.preventDefault();
			main_core.Dom.addClass(container, DRAGGING_CLASS);
			main_core.Event.bind(window, 'pointermove', onPointerMove);
			main_core.Event.bind(window, 'pointerup', stop);
			main_core.Event.bind(window, 'pointercancel', stop);
		};
		const onPointerMove = event => {
			if (event.buttons === 0) {
				stop();
				return;
			}
			placement = {
				right: clamp(grab.right - (event.clientX - startX), window.innerWidth - grab.width),
				bottom: clamp(grab.bottom - (event.clientY - startY), window.innerHeight - grab.height)
			};
			applyAnchor(placement);
		};
		const fit = () => {
			if (placement === null) {
				return;
			}
			const rect = container.getBoundingClientRect();
			applyAnchor({
				right: clamp(placement.right, window.innerWidth - rect.width),
				bottom: clamp(placement.bottom, window.innerHeight - rect.height)
			});
		};
		const stop = () => {
			dragging = false;
			main_core.Dom.removeClass(container, DRAGGING_CLASS);
			main_core.Event.unbind(window, 'pointermove', onPointerMove);
			main_core.Event.unbind(window, 'pointerup', stop);
			main_core.Event.unbind(window, 'pointercancel', stop);
		};
		main_core.Event.bind(container, 'pointerdown', onPointerDown);
		main_core.Event.bind(window, 'resize', fit);
		const sizeObserver = new ResizeObserver(fit);
		sizeObserver.observe(container);
		return () => {
			stop();
			main_core.Event.unbind(container, 'pointerdown', onPointerDown);
			main_core.Event.unbind(window, 'resize', fit);
			sizeObserver.disconnect();
		};
	}
	function startsOnControl(target, zone) {
		const control = target.closest(INTERACTIVE_SELECTOR);
		return control !== null && zone.contains(control);
	}
	function readGrab(container) {
		const rect = container.getBoundingClientRect();
		return {
			right: window.innerWidth - rect.right,
			bottom: window.innerHeight - rect.bottom,
			width: rect.width,
			height: rect.height
		};
	}
	function clamp(value, max) {
		return Math.max(0, Math.min(value, Math.max(0, max)));
	}

	exports.makeDraggable = makeDraggable;

})(this.BX.Disk.DockedUploaderInternal.Lib = this.BX.Disk.DockedUploaderInternal.Lib || {}, BX);
//# sourceMappingURL=drag.bundle.js.map
