/**
 * @module call/calls/monitoring/monitoring-sender
 */
jn.define('call/calls/monitoring/monitoring-sender', (require, exports, module) => {
	const REQUEST_TIMEOUT_MS = 10000;

	class MonitoringSender
	{
		static send(data, url, token)
		{
			if (!url || !data)
			{
				return;
			}

			try
			{
				const xhr = new XMLHTTPRequest();
				xhr.open('POST', url, true);
				xhr.timeout = REQUEST_TIMEOUT_MS;
				xhr.setRequestHeader('Content-Type', 'application/json');

				if (token)
				{
					xhr.setRequestHeader('Authorization', `Bearer ${token}`);
				}

				xhr.onerror = () => {};
				xhr.ontimeout = () => {};

				xhr.send(data);
			}
			catch (error)
			{
				// Fire-and-forget
			}
		}
	}

	module.exports = { MonitoringSender };
});
