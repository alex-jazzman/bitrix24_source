/* eslint-disable */
this.BX = this.BX || {};
this.BX.Bizproc = this.BX.Bizproc || {};
(function (exports, main_core, main_core_events) {
	'use strict';

	const SLIDER_WIDTH = 650;
	const READ_EVENT = 'OnUCCommentWasRead';
	// the address of the history the invitation in the chat of a process leads to, built by the module itself
	const LEGACY_COMMENT_PATH = '/bitrix/services/main/ajax.php';
	const LEGACY_COMMENT_ACTION = 'bizproc.Workflow.LegacyComment.get';

	/**
	 * The comments a process accumulated in the forum before the discussion moved to the chat: a slider that
	 * only shows them, without a form to answer in.
	 *
	 * The address of the action is the one the card of the task published, and it is taken as it came: the name
	 * of the action carries the case of its controller class, and a name put together here would resolve to
	 * nothing. The action answers with a page of a slider, and the slider opens it in a frame of its own: the
	 * forum comments live by their styles and scripts, which belong to that page and not to the one the slider
	 * stands over - the card of a task is a slider itself.
	 */
	function openLegacyComments(workflowId, url) {
		if (!main_core.Type.isStringFilled(url)) {
			return Promise.resolve();
		}
		BX.SidePanel.Instance.open(url, {
			width: SLIDER_WIDTH,
			cacheable: false,
			allowChangeHistory: false,
			events: {
				onLoad: event => passReadingOn(event.getSlider().getFrameWindow())
			}
		});
		return Promise.resolve();
	}

	/**
	 * The forum announces a comment read in the window of its own page, while the one who writes the reading
	 * down is the card this was called from - so the announcement is passed on to it.
	 */
	function passReadingOn(frameWindow) {
		frameWindow?.BX?.addCustomEvent(READ_EVENT, (...args) => {
			main_core_events.EventEmitter.emit(READ_EVENT, args);
		});
	}

	/**
	 * The invitation in the chat of a process leads to the history by a plain link that opens a new tab. Inside
	 * the card the history belongs in a slider over it, so a click on that link is caught on the container of
	 * the chat and opens the slider instead; every other link of the chat goes its own way.
	 *
	 * The rule of anchors of `BX.SidePanel` is not used for it: in the frame of the card that manager is the one
	 * of the top window, and a rule put there outlives the card with no way to take it off. A listener on the
	 * container lives and dies with the chat. What is returned takes the listener off.
	 */
	function interceptLegacyCommentLinks(container) {
		const onClick = event => {
			// a link opened in a new tab on purpose is left to the browser
			if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey) {
				return;
			}
			const link = event.target?.closest?.('a[href]');
			if (!link || !container.contains(link)) {
				return;
			}

			// im stores the address of a keyboard button encoded; its button decodes it, a link drawn elsewhere may not
			const href = link.getAttribute('href').replaceAll('&amp;', '&');
			const workflowId = readLegacyCommentWorkflowId(href);
			if (!workflowId) {
				return;
			}
			event.preventDefault();
			void openLegacyComments(workflowId, href);
		};
		main_core.Event.bind(container, 'click', onClick);
		return () => main_core.Event.unbind(container, 'click', onClick);
	}
	function readLegacyCommentWorkflowId(href) {
		let url = null;
		try {
			url = new URL(href, window.location.href);
		} catch {
			return null;
		}
		if (url.origin !== window.location.origin || url.pathname !== LEGACY_COMMENT_PATH || url.searchParams.get('action') !== LEGACY_COMMENT_ACTION) {
			return null;
		}
		const workflowId = url.searchParams.get('workflowId');
		return main_core.Type.isStringFilled(workflowId) ? workflowId : null;
	}

	exports.interceptLegacyCommentLinks = interceptLegacyCommentLinks;
	exports.openLegacyComments = openLegacyComments;

})(this.BX.Bizproc.Workflow = this.BX.Bizproc.Workflow || {}, BX, BX.Event);
//# sourceMappingURL=legacy-comments.bundle.js.map
