/**
 * @module settings-v2/diagnostic-log/src/export
 */
jn.define('settings-v2/diagnostic-log/src/export', (require, exports, module) => {
	const COPY_LIMIT = 200_000;
	const LINE_SEPARATOR = '\n';
	const FIELD_SEPARATOR = '\t';
	const MS_IN_MINUTE = 60000;
	const MINUTES_IN_HOUR = 60;

	const pad = (value, length = 2) => String(value).padStart(length, '0');

	const getDeviceOffsetMinutes = (time) => -new Date(time).getTimezoneOffset();

	const formatOffset = (offsetMinutes) => {
		const sign = offsetMinutes < 0 ? '-' : '+';
		const minutes = Math.abs(offsetMinutes);

		return `${sign}${pad(Math.floor(minutes / MINUTES_IN_HOUR))}:${pad(minutes % MINUTES_IN_HOUR)}`;
	};

	const formatTime = (time, offsetMinutes) => {
		// UTC fields of the shifted moment are the wall clock at the offset
		const shifted = new Date(time + offsetMinutes * MS_IN_MINUTE);
		const date = [
			pad(shifted.getUTCFullYear(), 4),
			pad(shifted.getUTCMonth() + 1),
			pad(shifted.getUTCDate()),
		].join('-');
		const clock = [
			pad(shifted.getUTCHours()),
			pad(shifted.getUTCMinutes()),
			pad(shifted.getUTCSeconds()),
		].join(':');

		return `${date}T${clock}.${pad(shifted.getUTCMilliseconds(), 3)}${formatOffset(offsetMinutes)}`;
	};

	/**
	 * @param {{ time: number, name: string, data: string }} record
	 * @param {number} [offsetMinutes] local time offset from UTC, the device one at the record time by default
	 * @return {string}
	 */
	const formatRecordLine = ({ time, name, data }, offsetMinutes = getDeviceOffsetMinutes(time)) => {
		return [formatTime(time, offsetMinutes), name, data].join(FIELD_SEPARATOR);
	};

	/**
	 * Takes records from the newest down while their lines fit whole; the text keeps them in ascending time order.
	 *
	 * @param {number} [limit]
	 * @return {{
	 *     add: function({ time: number, name: string, data: string }): boolean,
	 *     finish: function(number): { text: string, copied: number, total: number },
	 * }}
	 */
	const createExportDraft = (limit = COPY_LIMIT) => {
		const newestFirstLines = [];
		let length = -LINE_SEPARATOR.length;
		let isFull = false;

		return {
			/**
			 * @param {{ time: number, name: string, data: string }} record older than every record added before it
			 * @return {boolean} whether the record is taken; after the first refusal none is
			 */
			add(record)
			{
				if (isFull)
				{
					return false;
				}

				const line = formatRecordLine(record);
				const nextLength = length + LINE_SEPARATOR.length + line.length;
				isFull = nextLength > limit;
				if (!isFull)
				{
					newestFirstLines.push(line);
					length = nextLength;
				}

				return !isFull;
			},

			/**
			 * @param {number} total records of the period, taken or not
			 * @return {{ text: string, copied: number, total: number }}
			 */
			finish(total)
			{
				const copied = newestFirstLines.length;

				return {
					text: [...newestFirstLines].reverse().join(LINE_SEPARATOR),
					copied,
					// The period is counted by a query of its own, so a record written meanwhile
					// must not leave the total below the copy.
					total: Math.max(total, copied),
				};
			},
		};
	};

	/**
	 * Lines in ascending time order; a text over the limit keeps the newest records that fit whole.
	 *
	 * @param {Array<{ time: number, name: string, data: string }>} records in any order
	 * @param {number} [limit]
	 * @return {{ text: string, copied: number, total: number }}
	 */
	const buildExport = (records, limit = COPY_LIMIT) => {
		const draft = createExportDraft(limit);
		[...records]
			.sort((first, second) => first.time - second.time)
			.reverse()
			.every((record) => draft.add(record))
		;

		return draft.finish(records.length);
	};

	module.exports = {
		COPY_LIMIT,
		buildExport,
		createExportDraft,
		formatRecordLine,
	};
});
