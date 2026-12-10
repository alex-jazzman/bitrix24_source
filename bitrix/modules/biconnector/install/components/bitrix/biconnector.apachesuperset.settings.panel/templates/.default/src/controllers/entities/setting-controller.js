/* eslint-disable no-underscore-dangle */
import { Type, Dom, Event, Loc, Tag } from 'main.core';
import { ApacheSupersetAnalytics } from 'biconnector.apache-superset-analytics';
import { EventEmitter, BaseEvent } from 'main.core.events';
import type { AnalyticInfo } from './analytic-info';

const SidePanel = BX.SidePanel;

const SAVE_REASON_ID = 'biconnector-superset-settings-save-reason';
const SAVE_REASON_PHRASES = {
	'no-changes': 'BICONNECTOR_SUPERSET_SETTINGS_SAVE_NO_CHANGES_ARIA',
	'need-group': 'BICONNECTOR_SUPERSET_SETTINGS_SAVE_NEED_GROUP_ARIA',
};

type SaveReason = 'no-changes' | 'need-group' | null;

const saveButtonsBound: WeakSet<HTMLElement> = new WeakSet();

/**
 * The tool panel disables its save natively, which takes it out of Tab. The unavailable save keeps
 * the look of a disabled button but stays focusable with `aria-disabled`, the way the form of the report does.
 */
function setSaveUnavailable(button: ?HTMLElement, isUnavailable: boolean): void
{
	if (!Type.isDomNode(button))
	{
		return;
	}

	if (!saveButtonsBound.has(button))
	{
		saveButtonsBound.add(button);
		// A click on the unavailable save (a mouse, Enter or Space) does not reach the save of the tool panel.
		Event.bind(button, 'click', (event: MouseEvent) => {
			if (button.getAttribute('aria-disabled') === 'true')
			{
				event.preventDefault();
				event.stopImmediatePropagation();
			}
		}, { capture: true });
	}

	if (isUnavailable)
	{
		// eslint-disable-next-line no-param-reassign
		button.disabled = false;
	}

	Dom.attr(button, 'aria-disabled', isUnavailable ? 'true' : null);
}

/**
 * Why the save is unavailable is its description.
 * Returns the id of the node with the reason, or null when the reason is taken off.
 */
function describeSaveButton(button: ?HTMLElement, reason: SaveReason): ?string
{
	if (!Type.isDomNode(button))
	{
		return null;
	}

	let reasonNode = button.ownerDocument.getElementById(SAVE_REASON_ID);
	if (reason === null)
	{
		button.removeAttribute('aria-describedby');
		reasonNode?.remove();

		return null;
	}

	if (!reasonNode)
	{
		reasonNode = Tag.render`<span id="${SAVE_REASON_ID}" hidden></span>`;
		Dom.insertAfter(reasonNode, button);
	}

	reasonNode.textContent = Loc.getMessage(SAVE_REASON_PHRASES[reason]) ?? '';
	Dom.attr(button, 'aria-describedby', SAVE_REASON_ID);

	return SAVE_REASON_ID;
}

export class SettingController extends BX.UI.EntityEditorController
{
	analytic: AnalyticInfo;
	constructor(id, settings)
	{
		super();

		this.initialize(id, settings);
		this.analytic = settings.config?.dashboardAnalyticInfo ?? {};

		EventEmitter.subscribeOnce('BX.UI.EntityEditor:onInit', (event: BaseEvent) => {
			const [editor] = event.getData();
			editor?._toolPanel.disableSaveButton();
			SettingController.setSaveReason(editor, 'no-changes');
			this.tryFocusSection(editor);
		});

		// The tool panel sends them by BX.onCustomEvent on the window, so they come to the global target.
		EventEmitter.subscribe('onEntityEditorToolbarSaveButtonDisabled', (event: BaseEvent) => {
			const [toolPanel] = event.getCompatData();
			setSaveUnavailable(toolPanel?._editButton, true);
		});

		EventEmitter.subscribe('onEntityEditorToolbarSaveButtonEnabled', (event: BaseEvent) => {
			const [toolPanel] = event.getCompatData();
			setSaveUnavailable(toolPanel?._editButton, false);
			describeSaveButton(toolPanel?._editButton, null);
		});

		EventEmitter.subscribeOnce('BX.UI.EntityEditor:onControlChange', (event: BaseEvent) => {
			const [editor] = event.getData();
			editor?._toolPanel.enableSaveButton();
		});

		EventEmitter.subscribeOnce('BX.UI.EntityEditor:onCancel', (event: BaseEvent) => {
			const [, eventArguments] = event.getData();
			eventArguments.enableCloseConfirmation = false;
		});

		EventEmitter.subscribeOnce('BX.UI.EntityEditor:onSave', (event: BaseEvent) => {
			const [, eventArguments] = event.getData();
			eventArguments.enableCloseConfirmation = false;
		});
	}

	static setSaveReason(editor, reason: SaveReason): ?string
	{
		return describeSaveButton(editor?._toolPanel?._editButton, reason);
	}

	onAfterSave()
	{
		let analyticOptions;
		if (Type.isStringFilled(this.analytic.type))
		{
			analyticOptions = {
				type: this.analytic.type.toLowerCase(),
				p1: ApacheSupersetAnalytics.buildAppIdForAnalyticRequest(this.analytic.appId),
				p2: this.analytic.id,
				c_element: 'grid_menu',
				status: 'success',
			};
		}
		else
		{
			analyticOptions = {
				c_element: 'grid_settings',
				status: 'success',
			};
		}

		ApacheSupersetAnalytics.sendAnalytics('edit', 'report_settings', analyticOptions);
		this?._editor?._modeSwitch.reset();

		this.#sendOnSaveEvent();
		this.innerCancel();
	}

	#sendOnSaveEvent(): void
	{
		const datasetTypingValue = this?._editor?._model?.getField?.('DATASET_TYPING_ENABLED');
		const previousSlider = BX.SidePanel.Instance.getPreviousSlider(BX.SidePanel.Instance.getSliderByWindow(window));
		const parent = previousSlider ? previousSlider.getWindow() : top;
		if (!parent.BX.Event)
		{
			return;
		}

		parent.BX.Event.EventEmitter.emit(
			'BX.BIConnector.Settings:onAfterSave',
			{
				datasetTypingEnabled: datasetTypingValue === 'Y',
			},
		);
	}

	innerCancel()
	{
		SidePanel.Instance.close();
	}

	tryFocusSection(editor): void
	{
		const slider = BX.SidePanel.Instance.getSliderByWindow(window);
		const sliderData = slider?.getData?.();
		const focusSection = (sliderData && Type.isFunction(sliderData.get))
			? sliderData.get('focusSection')
			: null
		;

		if (!Type.isStringFilled(focusSection))
		{
			return;
		}

		const editorContainer = editor?.getContainer();
		const sectionWrapper = editorContainer?.querySelector(`[data-cid="${focusSection}"]`);
		const highlightContainer = sectionWrapper?.querySelector('.ui-entity-editor-section-edit') ?? sectionWrapper;

		if (!Type.isDomNode(highlightContainer))
		{
			return;
		}

		highlightContainer.scrollIntoView({ block: 'start', behavior: 'smooth' });

		Dom.addClass(highlightContainer, '--founded-item');
		setTimeout(() => {
			Dom.removeClass(highlightContainer, '--founded-item');
			Dom.addClass(highlightContainer, '--after-founded-item');
			setTimeout(() => {
				Dom.removeClass(highlightContainer, '--after-founded-item');
			}, 5000);
		}, 1000);
	}
}
