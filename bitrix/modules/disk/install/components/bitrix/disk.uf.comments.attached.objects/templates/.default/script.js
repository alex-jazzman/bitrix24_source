BX.namespace("BX.Disk");
BX.Disk.CommentsAttachedObjectClass = (function ()
{
	var CommentsAttachedObjectClass = function (parameters)
	{
		this.containerId = parameters.containerId;
		this.menuButtonsByFile = parameters.menuButtonsByFile || {};
		this.selectorToFindMoreLinks = parameters.selectorToFindMoreLinks;
		this.container = BX(this.containerId);

		this.setEvents();
	};

	CommentsAttachedObjectClass.prototype.setEvents = function ()
	{
		if(!BX.Disk.isEmptyObject(this.selectorToFindMoreLinks))
		{
			BX.bindDelegate(this.container, "click", this.selectorToFindMoreLinks, BX.delegate(this.openMenu, this));
		}
	};

	var counterMenu = 0;
	CommentsAttachedObjectClass.prototype.openMenu = function (event)
	{
		var target = event.srcElement || event.target;
		var trigger = (target && target.tagName === 'BUTTON')
			? target
			: BX.findParent(target, { tagName: 'button' }, this.container)
		;
		var fileId = trigger ? trigger.getAttribute('bx-attach-id') : null;
		if(!fileId)
		{
			return;
		}
		counterMenu++;

		BX.PopupMenu.show(
			'bx-viewer-wd-popup' + fileId + '_' + counterMenu,
			trigger,
			this.menuButtonsByFile[fileId],
			{
				angle:
				{
					position: 'top',
					offset: 25
				},
				autoHide: true,
				focusTrap: {
					initialFocus: 'container'
				},
				events: {
					onPopupShow: function()
					{
						trigger.setAttribute('aria-expanded', 'true');
					},
					onPopupClose: function()
					{
						trigger.setAttribute('aria-expanded', 'false');
					}
				}
			}
		);

		return BX.PreventDefault(event);
	};

	return CommentsAttachedObjectClass;
})();