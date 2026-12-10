/**
 * @module call/calls/monitoring/monitoring-formatter
 */
jn.define('call/calls/monitoring/monitoring-formatter', (require, exports, module) => {
	class MonitoringFormatter
	{
		static format(batch)
		{
			const lines = [];
			const keys = Object.keys(batch);

			for (let i = 0; i < keys.length; i++)
			{
				const entry = batch[keys[i]];
				if (entry.values.length === 0)
				{
					continue;
				}
				lines.push(JSON.stringify(entry));
			}

			if (lines.length === 0)
			{
				return '';
			}

			// The separator is appended after the last series too — the receiver parses the stream line by line,
			// and the web client sends it the same way (call/install/js/call/core/src/call_api.js).
			return `${lines.join('\r\n')}\r\n`;
		}
	}

	module.exports = { MonitoringFormatter };
});
