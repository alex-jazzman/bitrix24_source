/**
 * Custom code postMessage responder: the frame side of the bridge to the editor.
 *
 * Runs inside the sandboxed custom code frame (sandbox="allow-scripts" + srcdoc), whose origin is
 * opaque. It stays framework independent - no main.core - because the portal kernel is not reliably
 * loadable in that context, the same reason the device preview responder is vanilla.
 *
 * The helper is NOT a security boundary: the untrusted source shares the document with it and may
 * break it, which degrades editing of this block only. The block id cannot be embedded in this
 * cacheable asset, so the mounting code hands it over through a global.
 *
 * The helper reads no cookies and no storages on purpose: in an opaque origin every such access
 * throws, and an uncaught exception would abort the rest of the script. Every listener body is
 * wrapped as well, so a failure of one command never stops the others.
 */
(function() {
	"use strict";

	var PROTOCOL = "landing.custom-code";
	var VERSION = 1;

	var ACTION_READY = "ready";
	var ACTION_SIZE = "size";
	var ACTION_ERROR = "error";
	var ACTION_NAVIGATE = "navigate";
	var ACTION_PICK = "pick";

	var ACTION_INIT = "init";
	var ACTION_PICK_MODE = "pickMode";
	var ACTION_SCROLL_TO = "scrollTo";

	var MODE_FULLPAGE = "fullpage";
	var FRAGMENT_ATTRIBUTE = "data-custom-code-fragment";
	var MESSAGE_LIMIT = 500;

	var blockId = Number(window.landingCustomCodeBlockId) || 0;

	var mode = "block";
	var knownFragments = [];
	var pickEnabled = false;
	var pickedNode = null;
	var pickUpdateRequested = false;
	var lastHeight = 0;

	function guarded(handler)
	{
		return function(event) {
			try
			{
				handler(event);
			}
			catch (error) {}
		};
	}

	function send(action, payload)
	{
		var message = {
			protocol: PROTOCOL,
			version: VERSION,
			blockId: blockId,
			action: action,
			payload: payload || {}
		};

		try
		{
			// the message goes to the parent window only, and a named target origin is unusable:
			// inside the device preview the parent is opaque too, while its location still reports
			// the address it was loaded from, so any named target would be silently dropped
			window.parent.postMessage(message, "*");
		}
		catch (error) {}
	}

	function trim(value)
	{
		return String(value).slice(0, MESSAGE_LIMIT);
	}

	// the document is measured by the body box: the root element is always at least as tall as the
	// frame, so measuring it would keep the height that the parent has already applied
	function measureHeight()
	{
		var body = document.body;
		if (!body)
		{
			return 0;
		}

		var styles = window.getComputedStyle(body);
		var margins = (parseFloat(styles.marginTop) || 0) + (parseFloat(styles.marginBottom) || 0);

		return Math.ceil(Math.max(body.getBoundingClientRect().height + margins, body.scrollHeight));
	}

	function reportSize()
	{
		if (mode === MODE_FULLPAGE)
		{
			return;
		}

		var height = measureHeight();
		if (height <= 0 || height === lastHeight)
		{
			return;
		}

		lastHeight = height;
		send(ACTION_SIZE, { height: height });
	}

	function watchSize()
	{
		if (typeof window.ResizeObserver === "function" && document.body)
		{
			new window.ResizeObserver(guarded(reportSize)).observe(document.body);
		}

		window.addEventListener("resize", guarded(reportSize));
		window.addEventListener("load", guarded(reportSize));
	}

	function findLink(node)
	{
		while (node && node !== document)
		{
			if (node.nodeType === 1 && node.tagName === "A" && node.hasAttribute("href"))
			{
				return node;
			}

			node = node.parentNode;
		}

		return null;
	}

	function scrollToName(name)
	{
		var decoded = name;
		try
		{
			decoded = decodeURIComponent(name);
		}
		catch (error) {}

		if (decoded === "")
		{
			window.scrollTo(0, 0);

			return;
		}

		var target = document.getElementById(decoded);
		if (!target)
		{
			var named = document.getElementsByName(decoded);
			target = named.length > 0 ? named[0] : null;
		}

		if (target && target.scrollIntoView)
		{
			target.scrollIntoView({ behavior: "smooth", block: "start" });
		}
	}

	// srcdoc inherits the base address of the hosting document, so the default navigation of any
	// link - an inner anchor included - would load a portal page into the frame
	function handleLinkClick(event)
	{
		if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey)
		{
			return;
		}

		var link = findLink(event.target);
		if (!link)
		{
			return;
		}

		var href = link.getAttribute("href");
		if (href === null || href === "")
		{
			return;
		}

		event.preventDefault();

		if (href.charAt(0) === "#")
		{
			scrollToName(href.slice(1));

			return;
		}

		var url = String(link.href || "");
		if (url !== "")
		{
			send(ACTION_NAVIGATE, { url: url });
		}
	}

	function isKnownFragment(name)
	{
		if (typeof name !== "string" || name === "")
		{
			return false;
		}

		if (knownFragments.length === 0)
		{
			return true;
		}

		for (var i = 0; i < knownFragments.length; i++)
		{
			if (knownFragments[i] === name)
			{
				return true;
			}
		}

		return false;
	}

	function resolveFragment(node)
	{
		while (node && node.nodeType)
		{
			if (node.nodeType === 1 && node.hasAttribute(FRAGMENT_ATTRIBUTE)
				&& isKnownFragment(node.getAttribute(FRAGMENT_ATTRIBUTE)))
			{
				return node;
			}

			node = node.parentNode;
		}

		return null;
	}

	function sendPick(node)
	{
		var rect = node.getBoundingClientRect();

		send(ACTION_PICK, {
			fragment: node.getAttribute(FRAGMENT_ATTRIBUTE),
			rect: {
				top: rect.top,
				left: rect.left,
				width: rect.width,
				height: rect.height
			}
		});
	}

	function pick(node)
	{
		if (!node)
		{
			return;
		}

		pickedNode = node;
		sendPick(node);
	}

	function handlePickClick(event)
	{
		event.preventDefault();
		event.stopPropagation();
		pick(resolveFragment(event.target));
	}

	function handlePickHover(event)
	{
		var node = resolveFragment(event.target);
		if (node && node !== pickedNode)
		{
			pick(node);
		}
	}

	// the rectangle lives in the coordinates of this frame, so any scroll or resize invalidates it
	function schedulePickUpdate()
	{
		if (!pickEnabled || !pickedNode || pickUpdateRequested)
		{
			return;
		}

		pickUpdateRequested = true;

		var schedule = window.requestAnimationFrame || function(callback) {
			return window.setTimeout(callback, 16);
		};

		schedule(guarded(function() {
			pickUpdateRequested = false;
			if (pickEnabled && pickedNode)
			{
				sendPick(pickedNode);
			}
		}));
	}

	function setPickMode(enabled)
	{
		pickEnabled = enabled;
		if (!enabled)
		{
			pickedNode = null;
		}
	}

	function applyInit(payload)
	{
		mode = payload.mode === MODE_FULLPAGE ? MODE_FULLPAGE : "block";
		knownFragments = [];

		if (Object.prototype.toString.call(payload.fragments) === "[object Array]")
		{
			for (var i = 0; i < payload.fragments.length; i++)
			{
				if (typeof payload.fragments[i] === "string")
				{
					knownFragments.push(payload.fragments[i]);
				}
			}
		}

		reportSize();
	}

	// the document of this frame is built by the hosting page, so its only correspondent is the
	// parent window itself; a command of any other window is not ours whatever origin it claims
	function handleCommand(event)
	{
		if (event.source !== window.parent)
		{
			return;
		}

		var data = event.data;
		if (!data || typeof data !== "object")
		{
			return;
		}

		if (data.protocol !== PROTOCOL || data.version !== VERSION || Number(data.blockId) !== blockId)
		{
			return;
		}

		var payload = (data.payload && typeof data.payload === "object") ? data.payload : {};

		if (data.action === ACTION_INIT)
		{
			applyInit(payload);
		}
		else if (data.action === ACTION_PICK_MODE)
		{
			setPickMode(payload.enabled === true);
		}
		else if (data.action === ACTION_SCROLL_TO)
		{
			if (typeof payload.fragment === "string" && isKnownFragment(payload.fragment))
			{
				var nodes = document.querySelectorAll("[" + FRAGMENT_ATTRIBUTE + "]");
				for (var i = 0; i < nodes.length; i++)
				{
					if (nodes[i].getAttribute(FRAGMENT_ATTRIBUTE) === payload.fragment)
					{
						nodes[i].scrollIntoView({ behavior: "smooth", block: "start" });
						break;
					}
				}
			}
		}
	}

	window.addEventListener("message", guarded(handleCommand));

	window.addEventListener("error", guarded(function(event) {
		send(ACTION_ERROR, {
			message: trim(event.message === undefined ? event.type : event.message),
			source: trim(event.filename || ""),
			line: Number(event.lineno) || 0
		});
	}));

	window.addEventListener("unhandledrejection", guarded(function(event) {
		var reason = event.reason;
		var message = (reason && reason.message) ? reason.message : reason;

		send(ACTION_ERROR, { message: trim(message), source: "", line: 0 });
	}));

	document.addEventListener("click", guarded(function(event) {
		if (pickEnabled)
		{
			handlePickClick(event);
		}
	}), true);

	document.addEventListener("click", guarded(function(event) {
		if (!pickEnabled)
		{
			handleLinkClick(event);
		}
	}));

	document.addEventListener("mouseover", guarded(function(event) {
		if (pickEnabled)
		{
			handlePickHover(event);
		}
	}));

	window.addEventListener("scroll", guarded(schedulePickUpdate), true);
	window.addEventListener("resize", guarded(schedulePickUpdate));

	document.addEventListener("DOMContentLoaded", guarded(function() {
		watchSize();
		reportSize();
	}));

	send(ACTION_READY, {});
})();
