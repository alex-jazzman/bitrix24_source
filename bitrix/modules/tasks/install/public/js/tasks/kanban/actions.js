(function() {

	"use strict";

	BX.namespace("BX.Tasks.Kanban");

	const MOVE_TASKS_CHUNK_SIZE = 50;

	/**
	 * Multiple actions for CRM Kanban.
	 * @constructor
	 */
	BX.Tasks.Kanban.Actions = //function()
	{
		/**
		 * Notify by message code (if exists).
		 * @param {Strings} code Message code.
		 * @param {Object params Some params.
		 * @return {void}
		 */
		notifySimpleAction: function(code, params)
		{
			code = "TASKS_KANBAN_PANEL_" + code;
			if (typeof BX.message[code] !== "undefined")
			{
				var mess = BX.message[code];
				if (BX.type.isPlainObject(params))
				{
					for (var k in params)
					{
						mess = mess.replace(
							"#" + k + "#",
							params[k]
						);
					}
				}
				BX.UI.Notification.Center.notify({
					content: mess
				});
			}
		},

		/**
		 * Some simple action.
		 * @param {BX.Tasks.Kanban.Grid} grid
		 * @param {Object} params
		 * @param {boolean} disableNotify
		 * @returns {void}
		 */
		simpleAction: function(grid, params, disableNotify)
		{
			const action = params.action;
			params.groupAction = "Y";
			params.taskId = grid.getSelectedItemIds();

			grid.ajax(action, params).then(
				(response) => {
					const data = response.data;
					const error = response.errors.pop();

					if (data && !error)
					{
						grid.clearSelection();
						if (!disableNotify)
						{
							grid.onApplyFilter();
						}
						this.notifySimpleAction(
							params.action.toUpperCase(),
							params
						);
					}
					else if (error)
					{
						BX.Kanban.Utils.showErrorDialog(error.message, true);
					}
				},
				(response) => {
					BX.Kanban.Utils.showErrorDialog("Error: " + response.errors[0].message, true);
				}
			);
		},

		/**
		 * Moves selected tasks to a stage.
		 * @param {BX.Tasks.Kanban.Grid} grid
		 * @param {Array<number|string>} taskIds
		 * @param {number|string} columnId
		 * @param {string} eventGuid
		 * @param {boolean} completeWithChecklist
		 * @returns {Promise}
		 */
		moveTasks(grid, taskIds, columnId, eventGuid = '', completeWithChecklist = false)
		{
			const normalizedTaskIds = [...new Set(
				(Array.isArray(taskIds) ? taskIds : [])
					.map((taskId) => parseInt(taskId, 10))
					.filter((taskId) => taskId > 0),
			)];
			const chunks = [];
			for (let index = 0; index < normalizedTaskIds.length; index += MOVE_TASKS_CHUNK_SIZE)
			{
				chunks.push(normalizedTaskIds.slice(index, index + MOVE_TASKS_CHUNK_SIZE));
			}

			const result = {
				data: {
					notAllowedTaskIds: [],
					warningText: '',
				},
				errors: [],
			};

			return chunks.reduce((sequence, chunk) => {
				return sequence.then(() => {
					if (result.errors.length > 0)
					{
						return result;
					}

					const requestData = {
						itemId: chunk,
						columnId,
						groupAction: 'Y',
					};
					if (eventGuid !== '')
					{
						requestData.eventGuid = eventGuid;
					}
					if (completeWithChecklist)
					{
						requestData.completeWithChecklist = true;
					}

					return grid.ajax('moveTask', requestData).then((response) => {
						const data = response && response.data ? response.data : {};
						const errors = response && Array.isArray(response.errors) ? response.errors : [];
						result.data.notAllowedTaskIds.push(...(
							Array.isArray(data.notAllowedTaskIds) ? data.notAllowedTaskIds : []
						));
						if (data.warningText)
						{
							result.data.warningText = String(data.warningText);
						}
						result.errors.push(...errors);

						return result;
					});
				});
			}, Promise.resolve(result));
		},

		/**
		 * Changes task deadline.
		 * @param {BX.Tasks.Kanban.Grid} grid
		 * @param {Element} node Node element.
		 * @returns {void}
		 */
		deadline: function(grid, node)
		{
			BX.calendar({
				node: node,//BX.proxy_context,
				bTime: true,
				bCompatibility: false,
				callback: function(data)
				{
					var format = BX.date.convertBitrixFormat(BX.message("FORMAT_DATETIME"));
					this.simpleAction(grid, {
							action: "deadlineTask",
							deadline: BX.date.format(format, data)
						}
					);
				}.bind(this)
			});
		},

		/**
		 * Changes task deadline.
		 * @param {BX.Tasks.Kanban.Grid} grid
		 * @param {Element} node Node element.
		 * @param {string} action Action type.
		 * @param {string} mode Work mode.
		 * @returns {void}
		 */
		member: function(grid, node, action, mode)
		{
			if (typeof mode === "undefined")
			{
				mode = "user";
			}
			var selector = new BX.Tasks.Integration.Socialnetwork.NetworkSelector({
				scope: node,
				id: action,
				mode: mode,
				query: false,
				useSearch: true,
				useAdd: false,
				parent: this,
				popupOffsetTop: 5,
				popupOffsetLeft: 40
			});
			selector.bindEvent("item-selected", function(data)
			{
				var sendData = {
					action: action
				};
				if (mode === "group")
				{
					sendData["groupId"] = data["id"];
				}
				else if (mode === "user")
				{
					sendData["userId"] = data["id"];
				}
				sendData["entityName"] = data["nameFormatted"];
				this.simpleAction(grid, sendData);
				selector.close();
			}.bind(this));
			selector.open();
		}
	};

})();
