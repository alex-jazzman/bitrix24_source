/**
 * @module im/messenger/db/update/updater
 */
jn.define('im/messenger/db/update/updater', (require, exports, module) => {
	const { Type } = require('type');
	const { OptionTable } = require('im/messenger/db/table');
	const { Feature } = require('im/messenger/lib/feature');

	const { updaterQueryBuilder } = require('im/messenger/db/update/update-query-builder');

	/**
	 * @class Updater
	 */
	class Updater
	{
		#connection;

		constructor()
		{
			this.#connection = new OptionTable();
		}

		get transactionMode()
		{
			return {
				deferred: 'DEFERRED',
				immediate: 'IMMEDIATE',
				exclusive: 'EXCLUSIVE',
			}
		}

		/**
		 * @param options
		 * @param {String} options.query
		 * @param {Array} options.values
		 * @return {Promise<*>}
		 */
		async executeSql(options)
		{
			return this.#connection.executeSql(options);
		}

		async executeSqlPretty(options)
		{
			const result = await this.#connection.executeSql(options);

			const {
				columns,
				rows,
			} = result;

			const tableData = rows.map((row) => {
				const rowObject = {};
				row.forEach((cell, index) => {
					rowObject[columns[index]] = cell;
				});

				return rowObject;
			});

			// eslint-disable-next-line no-console
			console.table(tableData);
		}

		/**
		 * @param {string} tableName
		 * @return {Promise<*>}
		 */
		async getTableInfo(tableName)
		{
			return this.executeSql({
				query: `PRAGMA table_info(${tableName});`,
			});
		}

		/**
		 * @param tableName
		 * @return {Promise<void>}
		 */
		async printTableInfo(tableName)
		{
			const tableInfo = await this.getTableInfo(tableName);
			const {
				columns,
				rows,
			} = tableInfo;

			const tableData = rows.map((row) => {
				const rowObject = {};
				row.forEach((cell, index) => {
					rowObject[columns[index]] = cell;
				});

				return rowObject;
			});

			// eslint-disable-next-line no-console
			console.table(tableData);
		}

		/**
		 * @param {string} tableName
		 * @return {Promise<boolean>}
		 */
		async isTableExists(tableName)
		{
			const result = await this.executeSql({
				query: "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?",
				values: [tableName],
			});

			if (
				result
				&& Type.isArrayFilled(result.rows)
				&& Type.isArrayFilled(result.rows[0])
				&& result.rows[0][0] === tableName
			)
			{
				return true;
			}

			return false;
		}

		/**
		 * @param {string} tableName
		 * @param {string} columnName
		 * @return {Promise<boolean>}
		 */
		async isColumnExists(tableName, columnName)
		{
			const result = await this.getTableInfo(tableName);

			if (
				result
				&& Type.isArrayFilled(result.rows)
			)
			{
				const columnIndex = result.rows.findIndex((row) => row[1] === columnName);

				return columnIndex !== -1;
			}

			return false;
		}

		/**
		 * @param {string} tableName
		 * @param {string} columnName
		 * @param {string} value
		 * @return {Promise<number>}
		 */
		async getRowsCountWithValue(tableName, columnName, value)
		{
			const isColumnExists = await this.isColumnExists(tableName, columnName);
			if (!isColumnExists)
			{
				console.error(`${this.constructor.name}.getRowsCountWithValue: column is not exist: ${columnName}`);

				return 0;
			}

			const query = `SELECT COUNT(*) FROM ${tableName} WHERE ${columnName} = ?`;

			const countValue = await this.executeSql({
				query,
				values: [value],
			});

			if (!countValue && !Type.isArrayFilled(countValue.rows?.[0]))
			{
				return 0;
			}

			return countValue.rows[0][0];
		}

		/**
		 * @param {string} tableName
		 * @param {string} columnName
		 * @param {string} value
		 * @return {Promise<boolean>}
		 */
		async deleteRowsWithValue(tableName, columnName, value)
		{
			try
			{
				const query = `DELETE FROM ${tableName} WHERE ${columnName} = ?`;

				await this.executeSql({
					query,
					values: [value],
				});
			}
			catch (error)
			{
				console.error(`${this.constructor.name}.deleteRowsWithValue ${tableName} ${columnName} ${value} catch:`, error);

				return false;
			}

			return true;
		}

		/**
		 * @param {string} tableName
		 * @param {string} columnName
		 * @return {Promise<boolean>}
		 */
		async isIndexExists(tableName, columnName)
		{
			const indexName = await this.getIndexName(tableName, columnName);

			return Type.isStringFilled(indexName);
		}

		/**
		 * @param {string} tableName
		 * @param {string} columnName
		 * @return {Promise<*|null>}
		 */
		async getIndexName(tableName, columnName)
		{
			const result = await this.executeSql({
				query: `SELECT name FROM sqlite_master WHERE type = 'index' AND sql LIKE '%${tableName}%' and sql LIKE '%${columnName}%';`,
			});

			if (Type.isArrayFilled(result.rows) && Type.isStringFilled(result.rows[0][0]))
			{
				return result.rows[0][0];
			}

			return null;
		}

		/**
		 * @param {string} tableName
		 * @param {string|Array<string>} columnName one column, or the columns of a composite index in
		 * the order they are filtered by
		 * @param {boolean} unique
		 * @return {Promise<*>}
		 */
		async createIndex(tableName, columnName, unique)
		{
			const columnList = Array.isArray(columnName) ? columnName : [columnName];
			const indexType = (Type.isBoolean(unique) && unique === true) ? 'UNIQUE' : '';
			const indexName = `${columnList.join('_')}_${tableName}_idx`;

			return this.executeSql({
				query: `CREATE ${indexType} INDEX IF NOT EXISTS ${indexName} ON ${tableName}(${columnList.join(', ')})`,
			});
		}

		/**
		 * @param {string} tableName
		 * @param {string} columnName
		 * @return {Promise<boolean>}
		 */
		async dropIndex(tableName, columnName)
		{
			const indexName = await this.getIndexName(tableName, columnName);
			if (Type.isStringFilled(indexName))
			{
				await this.executeSql({
					query: `DROP INDEX ${indexName};`,
				});

				return true;
			}

			return false;
		}

		/**
		 * @param {string} tableName
		 * @return {Promise<*>}
		 */
		async truncateTable(tableName)
		{
			return this.executeSql({
				query: `DELETE FROM ${tableName}`,
			});
		}

		/**
		 * @param {string} tableName
		 * @return {Promise<*>}
		 */
		async dropTable(tableName)
		{
			return this.executeSql({
				query: `DROP TABLE ${tableName}`,
			});
		}

		async startTransaction(transactionMode = this.transactionMode.deferred)
		{
			if (!(Object.values(this.transactionMode).includes(transactionMode)))
			{
				throw new Error(`${this.constructor.name}.startTransaction: unknown transactionMode: ${transactionMode}`);
			}

			return this.executeSql({
				query: `BEGIN ${transactionMode} TRANSACTION`,
			});
		}

		async rollbackTransaction()
		{
			return this.executeSql({
				query: 'ROLLBACK TRANSACTION',
			});
		}

		async commitTransaction()
		{
			return this.executeSql({
				query: 'COMMIT TRANSACTION',
			});
		}

		/**
		 * @desc Creates the table by the schema of its own class. The native DatabaseTable emits the
		 * DDL, so the columns and indexes come from getFields() and cannot drift away from the class.
		 * @param {typeof Table} TableClass
		 * @return {Promise<void>}
		 */
		async createTable(TableClass)
		{
			const table = new TableClass();

			// the native call goes around executeSql, which every other statement here is guarded by
			if (!table.isSupported || !Feature.isLocalStorageEnabled)
			{
				return;
			}

			table.createDatabaseTableInstance();
		}

		/**
		 * @param {typeof Table} TableClass
		 * @param {string} columnName
		 */
		async addColumnIfNotExists(TableClass, columnName)
		{
			const table = new TableClass();
			const isColumnExist = await this.isColumnExists(table.getName(), columnName);
			if (isColumnExist)
			{
				return;
			}

			try
			{
				const query = updaterQueryBuilder.addColumn(table, columnName);

				await this.executeSql({
					query,
				});
			}
			catch (error)
			{
				console.error(error);

				throw error;
			}
		}

		/**
		 * @param {typeof Table} TableClass
		 * @param {string} columnName
		 */
		async addColumn(TableClass, columnName)
		{
			const table = new TableClass();
			try
			{
				const query = updaterQueryBuilder.addColumn(table, columnName);

				await this.executeSql({
					query,
				});
			}
			catch (error)
			{
				console.error(error);

				throw error;
			}
		}

		/**
		 * @param {typeof Table} TableClass
		 * @param {() => Promise} callback
		 * @return {Promise<void>}
		 */
		async ifTableExists(TableClass, callback)
		{
			const table = new TableClass();
			const isTableExists = await this.isTableExists(table.getName());
			if (isTableExists)
			{
				await callback();
			}
		}

		/**
		 * @param {typeof Table} TableClass
		 * @param {() => Promise} callback
		 * @return {Promise<void>}
		 */
		async ifTableNotExists(TableClass, callback)
		{
			const table = new TableClass();
			const isTableExists = await this.isTableExists(table.getName());
			if (!isTableExists)
			{
				await callback();
			}
		}

		/**
		 * @param {typeof Table} TableClass
		 * @param {string} columnName
		 * @param {() => Promise} callback
		 * @return {Promise<void>}
		 */
		async ifColumnExists(TableClass, columnName, callback)
		{
			const table = new TableClass();
			const isColumnExist = await this.isColumnExists(table.getName(), columnName);
			if (isColumnExist)
			{
				await callback();
			}
		}

		/**
		 * @param {typeof Table} TableClass
		 * @param {string} columnName
		 * @param {() => Promise} callback
		 * @return {Promise<void>}
		 */
		async ifColumnNotExists(TableClass, columnName, callback)
		{
			const table = new TableClass();
			const isColumnExist = await this.isColumnExists(table.getName(), columnName);
			if (!isColumnExist)
			{
				await callback();
			}
		}
	}

	module.exports = {
		Updater,
	};
});
