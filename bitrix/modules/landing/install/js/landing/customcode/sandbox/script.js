/**
 * Custom code block sandbox mounter.
 *
 * The server prints the block source as a JSON payload inside the block container and never as an
 * iframe attribute. This script reads the payload and hands it to the frame through the srcdoc
 * property, so the source is never parsed as markup of the hosting page.
 *
 * The frame is sandboxed without allow-same-origin, which gives it an opaque origin: the untrusted
 * code cannot reach the portal document, its cookies or its REST. Framework independent (no
 * main.core) - it runs on the public page as well as in the editor.
 */
(function() {
	"use strict";

	var CONTAINER_SELECTOR = "[data-custom-code-sandbox]";
	var PAYLOAD_SELECTOR = "script[type=\"application/json\"][data-custom-code-sandbox-payload]";
	var MOUNTED_ATTRIBUTE = "data-custom-code-sandbox-mounted";

	// Never extend with allow-same-origin, allow-top-navigation or allow-popups-to-escape-sandbox:
	// each of them hands the untrusted code a way back to the portal document.
	var FRAME_SANDBOX = "allow-scripts";

	// The parent cannot measure an opaque-origin document, so the height is a fixed default until
	// the frame reports its own size over a dedicated protocol.
	var FRAME_HEIGHT = "600px";

	function readSource(container)
	{
		var payloadNode = container.querySelector(PAYLOAD_SELECTOR);
		if (!payloadNode)
		{
			return null;
		}

		var source;
		try
		{
			source = JSON.parse(payloadNode.textContent);
		}
		catch (e)
		{
			return null;
		}

		return typeof source === "string" ? source : null;
	}

	function createFrame(source)
	{
		var frame = document.createElement("iframe");

		frame.className = "landing-custom-code-sandbox__frame";
		frame.setAttribute("sandbox", FRAME_SANDBOX);
		frame.style.display = "block";
		frame.style.width = "100%";
		frame.style.height = FRAME_HEIGHT;
		frame.style.border = "0";
		frame.srcdoc = source;

		return frame;
	}


	function mount(container)
	{
		if (container.hasAttribute(MOUNTED_ATTRIBUTE))
		{
			return;
		}

		var source = readSource(container);
		if (source === null)
		{
			return;
		}

		container.setAttribute(MOUNTED_ATTRIBUTE, "");
		container.appendChild(createFrame(source));
	}

	function mountAll()
	{
		var containers = document.querySelectorAll(CONTAINER_SELECTOR);
		Array.prototype.forEach.call(containers, mount);
	}

	if (document.readyState === "loading")
	{
		document.addEventListener("DOMContentLoaded", mountAll);
	}
	else
	{
		mountAll();
	}
})();
