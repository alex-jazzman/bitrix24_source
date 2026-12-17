if (typeof(BX.CrmActivityTodo) === 'undefined')
{
	BX.CrmActivityTodo = function(settings)
	{
		this._ccontainer = settings.ccontainer || 'crm-activity-todo-items';
		this._citem = settings.citem || 'crm-activity-todo-item';
		this._clink = settings.clink || 'crm-activity-todo-link --active';
		this._ccheck = settings.ccheck || 'crm-activity-todo-check';
		this._ajaxPath = settings.ajax_path || '/bitrix/components/bitrix/crm.activity.todo/ajax.php';
		this._activityId = 0;

		//bind click on activity title
		var activityLink = BX.findChild(BX(this._ccontainer), { class: this._clink }, true, true);
		if (activityLink)
		{
			for (i=0; i<activityLink.length; i++)
			{
				BX.bind(activityLink[i], 'click', BX.delegate(this._clickTitleHandler, this));
			}
		}
		//bind click on checkbox
		var activityCheck = BX.findChild(BX(this._ccontainer), { class: this._ccheck }, true, true);
		if (activityCheck)
		{
			for (i=0; i<activityCheck.length; i++)
			{
				BX.bind(activityCheck[i], 'click', BX.delegate(this._clickCheckHandler, this));
			}
		}
	};
	BX.CrmActivityTodo.prototype =
	{
		_getParent: function(proxy)
		{
			return BX.findParent(proxy, { class: this._citem });
		},
		_completeActivity(context, parent)
		{
			const id = BX.Dom.attr(parent, 'data-id');
			const ownerId = BX.Dom.attr(parent, 'data-ownerid');
			const ownerTypeId = BX.Dom.attr(parent, 'data-ownertypeid');
			const providerId = BX.Dom.attr(parent, 'data-providerid');

			const params = {
				action: 'complete',
				id,
				ownerid: ownerId,
				ownertypeid: ownerTypeId,
				completed: 1,
				providerId,
				sessid: BX.bitrix_sessid(),
			};

			void BX.ajax({
				method: 'POST',
				dataType: 'json',
				url: this._ajaxPath,
				data: params,
				onsuccess: (data) => {
					if (data.error)
					{
						BX.UI.Notification.Center.notify({
							content: data.error,
							autoHideDelay: 5000,
						});

						context.checked = false;

						return;
					}

					const eventParams = [
						id,
						ownerId,
						ownerTypeId,
						parseInt(BX.Dom.attr(parent, 'deadlined'), 10) === 1,
					];

					BX.onCustomEvent('onCrmActivityTodoChecked', eventParams);

					context.disabled = true;
					BX.Dom.addClass(parent, 'crm-activity-todo-item-completed');
				},
			});
		},
		_clickTitleHandler: function(e)
		{
			this._activityId = BX.data(this._getParent(BX.proxy_context), 'id');
			if (BX.data(this._getParent(BX.proxy_context), 'icon') === 'tasks' && typeof window['taskIFramePopup'] !== 'undefined')
			{
				window['taskIFramePopup'].view(BX.data(this._getParent(BX.proxy_context), 'associatedid'), window['tasksIFrameList']);
			}
			else if (BX.CrmActivityEditor && BX.CrmActivityEditor.items['kanban_activity_editor'])
			{
				// @TODO: preload activity? or loader?
				BX.CrmActivityEditor.items['kanban_activity_editor'].viewActivity(this._activityId);
			}
			BX.PreventDefault(e);
		},
		_clickCheckHandler: function(event)
		{
			if (BX.proxy_context.checked)
			{
				var context = BX.proxy_context;
				var parent = this._getParent(context);

				if (BX.data(parent, 'icon') === 'chat')
				{
					BX.UI.Dialogs.MessageBox.show({
						title: BX.message('CRM_ACTIVITY_TODO_OPENLINE_COMPLETE_CONF_TITLE'),
						message: BX.message('CRM_ACTIVITY_TODO_OPENLINE_COMPLETE_CONF'),
						modal: true,
						okCaption: BX.message('CRM_ACTIVITY_TODO_OPENLINE_COMPLETE_CONF_OK_TEXT'),
						buttons: BX.UI.Dialogs.MessageBoxButtons.OK_CANCEL,
						onOk: (messageBox) => {
							this._completeActivity(context, parent)

							messageBox.close();
						},
						onCancel: (messageBox) => {
							var activityCheck = BX.findChild(BX(this._ccontainer), { class: this._ccheck }, true, true);
							if (activityCheck)
							{
								for (var i = 0; i < activityCheck.length; i++)
								{
									activityCheck[i].checked = false; // reset check
								}
							}

							messageBox.close();
						},
					});
				}
				else
				{
					this._completeActivity(context, parent);
				}
			}
		}
	};
	BX.CrmActivityTodo._self = null;
	BX.CrmActivityTodo.create = function(settings)
	{
		this._self = new BX.CrmActivityTodo(settings || {});
		return this._self;
	};
}
