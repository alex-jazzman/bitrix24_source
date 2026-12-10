var diskufMenuNumber = 0;
window.DiskActionFileMenu = function(id, bindElement, buttons)
{
	var trigger = BX(bindElement);
	diskufMenuNumber++;
	BX.PopupMenu.show('bx-viewer-wd-popup' + diskufMenuNumber + '_' + id, trigger, buttons,
		{
			angle: {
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

	return false;
};