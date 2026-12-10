/**
 * Storage/cookie/history neutraliser for the custom code frame.
 *
 * The frame is sandboxed without allow-same-origin, so its origin is opaque and any access
 * to document.cookie, Window.localStorage or history.pushState throws a DOMException - and
 * one uncaught exception aborts the whole surrounding script block of the generated markup.
 *
 * Replaces the blocked APIs with in-memory stand-ins scoped to one page view. Framework
 * independent (no main.core); injected by the mounter as the first line of the srcdoc,
 * before any user code.
 */
(function() {
	"use strict";

	function isBlocked(probe)
	{
		try
		{
			probe();

			return false;
		}
		catch (e)
		{
			return true;
		}
	}

	function installCookieJar()
	{
		var jar = {};

		function serialize()
		{
			var pairs = [];
			for (var name in jar)
			{
				if (Object.prototype.hasOwnProperty.call(jar, name))
				{
					pairs.push(name + "=" + jar[name]);
				}
			}

			return pairs.join("; ");
		}

		function isExpired(attributes)
		{
			var maxAge = /(?:^|;)\s*max-age\s*=\s*(-?\d+)/i.exec(attributes);
			if (maxAge)
			{
				return Number(maxAge[1]) <= 0;
			}

			var expires = /(?:^|;)\s*expires\s*=\s*([^;]+)/i.exec(attributes);
			if (expires)
			{
				var time = Date.parse(expires[1]);

				return !isNaN(time) && time <= Date.now();
			}

			return false;
		}

		Object.defineProperty(document, "cookie", {
			configurable: true,
			get: serialize,
			set: function(value) {
				var raw = String(value);
				var separator = raw.indexOf(";");
				var pair = separator === -1 ? raw : raw.slice(0, separator);
				var attributes = separator === -1 ? "" : raw.slice(separator);

				var delimiter = pair.indexOf("=");
				if (delimiter < 1)
				{
					return;
				}

				var name = pair.slice(0, delimiter).trim();
				if (name === "")
				{
					return;
				}

				if (isExpired(attributes))
				{
					delete jar[name];

					return;
				}

				jar[name] = pair.slice(delimiter + 1).trim();
			}
		});
	}

	function createMemoryStorage()
	{
		var map = {};

		function keys()
		{
			return Object.keys(map);
		}

		var storage = {
			getItem: function(key) {
				key = String(key);

				return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null;
			},
			setItem: function(key, value) {
				map[String(key)] = String(value);
			},
			removeItem: function(key) {
				delete map[String(key)];
			},
			clear: function() {
				map = {};
			},
			key: function(index) {
				var all = keys();
				var position = Number(index);

				return position >= 0 && position < all.length ? all[position] : null;
			}
		};

		Object.defineProperty(storage, "length", {
			get: function() {
				return keys().length;
			}
		});

		return storage;
	}

	// a request-like object that fails asynchronously: user code sees a regular error event
	// instead of a synchronous DOMException killing its whole script block
	function createFailingIdbRequest()
	{
		var request = {
			readyState: "pending",
			result: undefined,
			error: null,
			onsuccess: null,
			onerror: null,
			onupgradeneeded: null,
			onblocked: null,
			addEventListener: function(type, listener) {
				if (type === "error")
				{
					this.onerror = listener;
				}
			},
			removeEventListener: function() {}
		};

		setTimeout(function() {
			request.readyState = "done";
			try
			{
				request.error = new DOMException("IndexedDB is not available in this sandbox", "SecurityError");
			}
			catch (e)
			{
				request.error = { name: "SecurityError" };
			}
			if (typeof request.onerror === "function")
			{
				request.onerror({ target: request, type: "error" });
			}
		}, 0);

		return request;
	}

	function installIndexedDbStub()
	{
		var stub = {
			open: createFailingIdbRequest,
			deleteDatabase: createFailingIdbRequest,
			databases: function() {
				return Promise.resolve([]);
			},
			cmp: function() {
				return 0;
			}
		};

		try
		{
			Object.defineProperty(window, "indexedDB", {
				configurable: true,
				value: stub
			});
		}
		catch (e)
		{
			// the property is not configurable in this engine: leave the native object
		}
	}

	function installHistorySilencer()
	{
		["pushState", "replaceState"].forEach(function(name) {
			var original = History.prototype[name];
			if (typeof original !== "function")
			{
				return;
			}
			History.prototype[name] = function() {
				try
				{
					return original.apply(this, arguments);
				}
				catch (e)
				{
					// opaque origin: swallow silently, SPA routers keep running
				}
			};
		});
	}

	if (isBlocked(function() {
		return document.cookie;
	}))
	{
		installCookieJar();
	}

	["localStorage", "sessionStorage"].forEach(function(name) {
		if (isBlocked(function() {
			return window[name];
		}))
		{
			Object.defineProperty(window, name, {
				configurable: true,
				value: createMemoryStorage()
			});
		}
	});

	installIndexedDbStub();
	installHistorySilencer();
})();
