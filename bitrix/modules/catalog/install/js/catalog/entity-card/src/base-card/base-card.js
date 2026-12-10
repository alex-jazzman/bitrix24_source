import {Dom, Event, Tag, Text, Type} from "main.core";
import {EventEmitter} from "main.core.events";
import TabManager from "../tab/manager";

const EDITOR_CANCEL_EVENTS = ['BX.UI.EntityEditor:onCancel', 'BX.Crm.EntityEditor:onCancel'];

export class BaseCard
{
	constructor(id, settings = {})
	{
		this.id = Type.isStringFilled(id) ? id : Text.getRandom();
		this.entityId = Text.toInteger(settings.entityId) || 0;
		this.settings = settings;
		this.container = document.getElementById(settings.containerId);

		this.initializeTabManager();
		this.checkFadeOverlay();
		this.subscribeToEscapeCancel();
	}

	initializeTabManager()
	{
		return new TabManager(this.id, {
			container: document.getElementById(this.settings.tabContainerId),
			menuContainer: document.getElementById(this.settings.tabMenuContainerId),
			data: this.settings.tabs || []
		});
	}

	checkFadeOverlay()
	{
		if (this.entityId <= 0)
		{
			this.overlay = Tag.render`<div class="catalog-entity-overlay"></div>`;
			Dom.append(this.overlay, this.container);

			if (window === window.top)
			{
				this.overlay.style.position = 'absolute';
				this.overlay.style.top = this.overlay.style.left = this.overlay.style.right = '-15px';
			}
		}
	}

	/**
	 * An always visible tool panel of the editor takes Esc for cancelling the changes and keeps it
	 * from the slider even when there is nothing to cancel. Then Esc closes the slider.
	 */
	subscribeToEscapeCancel()
	{
		this.isEscapePressed = false;
		Event.bind(window, 'keydown', (event: KeyboardEvent) => {
			if (event.key !== 'Escape')
			{
				return;
			}

			this.isEscapePressed = true;
			setTimeout(() => {
				this.isEscapePressed = false;
			});
		}, { capture: true });

		EDITOR_CANCEL_EVENTS.forEach((eventName) => {
			EventEmitter.subscribe(eventName, (event) => {
				const [editor, eventArgs] = event.getCompatData();
				this.closeSliderOnEscapeCancel(editor, eventArgs);
			});
		});
	}

	closeSliderOnEscapeCancel(editor, eventArgs): boolean
	{
		if (!this.isEscapePressed || !Type.isObject(eventArgs) || !this.isNothingToCancel(editor))
		{
			return false;
		}

		const slider = top.BX?.SidePanel?.Instance?.getSliderByWindow(window);
		if (!slider || !slider.isOpen() || !slider.canCloseByEsc())
		{
			return false;
		}

		eventArgs.cancel = true;
		slider.close();

		return true;
	}

	isNothingToCancel(editor): boolean
	{
		const editorContainer = Type.isFunction(editor?.getContainer) ? editor.getContainer() : null;
		if (Type.isDomNode(this.container) && Type.isDomNode(editorContainer) && !this.container.contains(editorContainer))
		{
			return false;
		}

		return Type.isFunction(editor?.isToolPanelAlwaysVisible)
			&& editor.isToolPanelAlwaysVisible()
			&& !editor.hasChangedControls()
			&& !editor.hasChangedControllers()
		;
	}
}
