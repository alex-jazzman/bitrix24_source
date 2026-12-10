/**
 * @module diagnostic-log/src/store
 */
jn.define('diagnostic-log/src/store', (require, exports, module) => {
	const TABLE_NAME = 'b_mobile_diagnostic_log_v1';
	const TABLE_FIELDS = [
		{ name: 'scope', type: 'text', index: true },
		{ name: 'time', type: 'integer', index: true },
		{ name: 'name', type: 'text' },
		{ name: 'data', type: 'text' },
	];
	const LIMITS = {
		maxRecords: 5000,
		maxNameLength: 100,
		maxDataLength: 2000,
	};
	const TRUNCATED_MARK = '…[truncated]';
	// Spelled out instead of a row value: row values need SQLite 3.15, which older Android versions lack.
	const OLDER_THAN_KEY = 'AND (time < ? OR (time = ? AND rowid < ?))';

	// Explicit ranges: the Android runtime has no Unicode property escapes.
	// eslint-disable-next-line no-control-regex
	const CONTROL_CHARACTERS = /[\u0000-\u001F\u007F-\u009F]/g;
	const MAX_SINGLE_UNIT_CODE_POINT = 0xFFFF;

	const startsSurrogatePair = (value, index) => value.codePointAt(index) > MAX_SINGLE_UNIT_CODE_POINT;

	const cutToLength = (value, maxLength) => {
		if (value.length <= maxLength)
		{
			return value;
		}

		let end = maxLength - TRUNCATED_MARK.length;
		// A lone surrogate does not survive the native text binding.
		if (startsSurrogatePair(value, end - 1))
		{
			end -= 1;
		}

		return `${value.slice(0, end)}${TRUNCATED_MARK}`;
	};

	/**
	 * @param {{
	 *     table: DatabaseTable,
	 *     tableName: string,
	 *     scope: string,
	 *     limits?: { maxRecords: number, maxNameLength: number, maxDataLength: number },
	 * }} options
	 */
	const createStore = ({ table, tableName, scope, limits = LIMITS }) => {
		if (typeof tableName !== 'string' || tableName === '')
		{
			throw new TypeError('createStore needs the tableName of the table');
		}

		const execute = (query, values) => table.executeSql({ query, values });

		return {
			/**
			 * @param {{ time: number, name: string, data: string }} record
			 * @return {Promise<void>}
			 */
			async add({ time, name, data })
			{
				await table.add({
					scope,
					time,
					name: cutToLength(name.replaceAll(CONTROL_CHARACTERS, ' '), limits.maxNameLength),
					data: cutToLength(data, limits.maxDataLength),
				}, false);
			},

			/**
			 * @return {Promise<void>}
			 */
			async trim()
			{
				await execute(
					`
						DELETE FROM ${tableName}
						WHERE scope = ? AND rowid IN (
							SELECT rowid FROM ${tableName}
							WHERE scope = ?
							ORDER BY time DESC, rowid DESC
							LIMIT -1 OFFSET ?
						)
					`,
					[scope, scope, limits.maxRecords],
				);
			},

			/**
			 * @param {{ from: number, to: number }} period milliseconds, both bounds included
			 * @return {Promise<Array<{ time: number, name: string, data: string }>>}
			 */
			async getRecords({ from, to })
			{
				const { rows } = await execute(
					`
						SELECT time, name, data FROM ${tableName}
						WHERE scope = ? AND time >= ? AND time <= ?
						ORDER BY time, rowid
					`,
					[scope, from, to],
				);

				return rows.map(([time, name, data]) => ({ time, name, data }));
			},

			/**
			 * The newest records of the period first; `before` continues after the last record of the previous page.
			 *
			 * @param {{
			 *     from: number,
			 *     to: number,
			 *     limit: number,
			 *     before?: { time: number, rowid: number } | null,
			 * }} request milliseconds, both bounds included
			 * @return {Promise<Array<{ time: number, name: string, data: string, rowid: number }>>}
			 */
			async getNewestRecords({ from, to, limit, before = null })
			{
				const { rows } = await execute(
					`
						SELECT time, name, data, rowid FROM ${tableName}
						WHERE scope = ? AND time >= ? AND time <= ? ${before ? OLDER_THAN_KEY : ''}
						ORDER BY time DESC, rowid DESC
						LIMIT ?
					`,
					before
						? [scope, from, to, before.time, before.time, before.rowid, limit]
						: [scope, from, to, limit],
				);

				return rows.map(([time, name, data, rowid]) => ({ time, name, data, rowid }));
			},

			/**
			 * @return {Promise<number>}
			 */
			async count()
			{
				const { rows } = await execute(`SELECT COUNT(*) FROM ${tableName} WHERE scope = ?`, [scope]);

				return rows[0][0];
			},

			/**
			 * @param {{ from: number, to: number }} period milliseconds, both bounds included
			 * @return {Promise<number>}
			 */
			async countPeriod({ from, to })
			{
				const { rows } = await execute(
					`SELECT COUNT(*) FROM ${tableName} WHERE scope = ? AND time >= ? AND time <= ?`,
					[scope, from, to],
				);

				return rows[0][0];
			},

			/**
			 * @return {Promise<void>}
			 */
			async clear()
			{
				await table.delete({ scope });
			},
		};
	};

	module.exports = { TABLE_NAME, TABLE_FIELDS, LIMITS, createStore };
});
