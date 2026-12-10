// The class of intranet is passed at the click: intranet may be absent from the portal or its extension not loaded.
// Nothing of the button is shown: the loader stays off and the hint goes to the clicked element of the spaces.
export function createSpacesControlButtonClass(ControlButton: Function): Function
{
	return class SpacesControlButton extends ControlButton
	{
		hintBindElement: ?HTMLElement = null;

		// The events only add a comment after a meeting or a post made from the menu of the button, which is not shown.
		// The subscription in the top window would keep every instance of the reloaded frame of the spaces.
		subscribeEvents()
		{}

		showLoader()
		{}

		hideLoader()
		{}

		showHintPopup(message)
		{
			const button = this.button;
			this.button = this.hintBindElement ?? button;
			try
			{
				super.showHintPopup(message);
			}
			finally
			{
				this.button = button;
			}
		}
	};
}
