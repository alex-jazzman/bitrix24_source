import { Dom, Event, Loc, Reflection, Tag, Text, Type } from 'main.core';
import { type BaseEvent, EventEmitter } from 'main.core.events';
import { Popup, PopupWindowButton, type PopupTarget } from 'main.popup';

import 'ui.design-tokens';
import GuideConditionColor from './guide-condition-color';
import { Step } from './step';
import { type GuideFinalButton, type GuideOptions } from './types';

type HelperWindow = Window & {
	BX: {
		Helper?: { show(url: string): void };
		UI: { InfoHelper: { show(code: string | null): void } };
	};
};

type GuideLayout = {
	overlay: HTMLElement | null;
	element: SVGElement | null;
	title: HTMLElement | null;
	text: HTMLElement | null;
	link: HTMLElement | null;
	closeIcon: { right: string; top: string };
	btnContainer: HTMLElement | null;
	nextBtn: HTMLElement | null;
	backBtn: HTMLElement | null;
	content: HTMLElement | null;
	finalContent: HTMLElement | null;
	counter: HTMLElement | null;
	currentCounter: HTMLElement | null;
	counterItems: HTMLElement[];
	cursor?: HTMLElement | null;
};

export class Guide extends Event.EventEmitter
{
	static ConditionColor = GuideConditionColor;

	declare steps: Step[];
	declare id: string;
	declare autoSave: boolean;
	declare popup: Popup | null;
	declare layout: GuideLayout;
	declare buttons: GuideFinalButton[] | '';
	declare onEvents: boolean;
	declare currentStepIndex: number;
	declare targetPos: DOMRect | null;
	declare clickOnBackBtn: boolean;
	private declare timeoutIds: number[];
	private declare targetClick: { node: HTMLElement; handler: (event: MouseEvent) => void } | null;
	declare helper: { show(url: string): void } | undefined;
	declare targetContainer: HTMLElement | null;
	declare overlay: boolean;
	declare canShowWithoutTarget: boolean;
	declare finalStep: boolean;
	declare finalText: string;
	declare finalTitle: string;
	declare simpleMode: boolean;
	declare cursorPaddingTop: number;

	constructor(options: GuideOptions = {} as GuideOptions)
	{
		super(options);
		options = Type.isPlainObject(options) ? options : {} as GuideOptions;

		/** @var {Step[]}*/
		this.steps = [];
		if (Array.isArray(options.steps))
		{
			options.steps.forEach(step => {
				this.steps.push(new Step(step));
			});
		}

		if (this.steps.length < 1)
		{
			throw new Error("BX.UI.Tour.Guide: 'steps' argument is required.");
		}

		this.id = "ui-tour-guide-" + Text.getRandom();
		this.setId(options.id);

		this.autoSave = false;

		this.popup = null;
		this.layout = {
			overlay: null,
			element: null,
			title: null,
			text: null,
			link: null,
			closeIcon: { right : '0', top : '0' },
			btnContainer: null,
			nextBtn: null,
			backBtn: null,
			content: null,
			finalContent: null,
			counter: null,
			currentCounter: null,
			counterItems: []
		};
		this.buttons = options.buttons || "";
		this.onEvents = options.onEvents || false;
		this.currentStepIndex = 0;
		this.targetPos = null;
		this.clickOnBackBtn = false;
		this.targetClick = null;
		this.timeoutIds = [];
		this.helper = (top as HelperWindow).BX.Helper;
		this.targetContainer = Type.isDomNode(options.targetContainer) ? options.targetContainer : null;
		this.overlay = Type.isBoolean(options.overlay) ? options.overlay : true;
		this.canShowWithoutTarget = Type.isBoolean(options.canShowWithoutTarget) ? options.canShowWithoutTarget : true;

		this.finalStep = options.finalStep || false;
		this.finalText = options.finalText || "";
		this.finalTitle = options.finalTitle || "";

		this.simpleMode = options.simpleMode || false;

		this.setAutoSave(options.autoSave);

		const events = Type.isPlainObject(options.events) ? options.events : {};
		for (let eventName in events)
		{
			let cb = Type.isFunction(events[eventName]) ? events[eventName] : Reflection.getClass(events[eventName]);
			if (cb)
			{
				this.subscribe((this.constructor as typeof Guide).getFullEventName(eventName), () => {
					cb();
				});
			}
		}

		Event.bind(window, "resize", this.handleResizeWindow.bind(this));
	}

	/**
	 * @public
	 * @returns {string}
	 */
	getId(): string
	{
		return this.id;
	}

	setId(id: string | undefined): void
	{
		if (Type.isString(id) && id !== '')
		{
			this.id = id;
		}
	}

	/**
	 * @public
	 * @returns {Boolean}
	 */
	getAutoSave(): boolean
	{
		return this.autoSave;
	}

	setAutoSave(mode: boolean | undefined): void
	{
		if (Type.isBoolean(mode))
		{
			this.autoSave = mode;
		}
	}

	save(): void
	{
		const optionName = "view_date_" + this.getId();
		BX.userOptions.save("ui-tour", optionName, null, Math.floor(Date.now() / 1000));
		BX.userOptions.send(null);
	}

	/**
	 * @public
	 */
	start(): void
	{
		this.emit((this.constructor as typeof Guide).getFullEventName("onStart"), {guide: this});

		if (this.getAutoSave())
		{
			this.save();
		}

		if (this.overlay)
		{
			this.setOverlay();
		}

		const popup = this.getPopup();
		popup.show();

		if (this.popup!.getPopupContainer())
		{
			Dom.removeClass(this.popup!.getPopupContainer(), "popup-window-ui-tour-opacity");
		}

		this.showStep();

		Dom.addClass(this.layout.backBtn, "ui-tour-popup-btn-hidden");

		if (this.getCurrentStep()!.getTarget())
		{
			Dom.addClass(this.getCurrentStep()!.getTarget(), "ui-tour-selector");
		}
	}

	/**
	 * @public
	 */
	close(): void
	{
		if (this.currentStepIndex === this.steps.length && this.onEvents)
			return;

		this.clearStepTimeouts();
		this.closeStep();

		this.emit((this.constructor as typeof Guide).getFullEventName("onFinish"), { guide: this});

		if (this.popup)
		{
			this.popup.destroy();
		}

		if (this.layout.cursor)
		{
			Dom.remove(this.layout.cursor);
			this.layout.cursor = null;
		}

		if (this.onEvents)
		{
			this.increaseCurrentStepIndex();
		}

		Dom.remove(this.layout.overlay);
		Dom.removeClass(document.body, "ui-tour-body-overflow");

		if (this.getCurrentStep() && this.getCurrentStep()!.getTarget())
		{
			this.getCurrentStep()!.getTarget()!.classList.remove("ui-tour-selector");
		}

		this.layout.overlay = null;
		this.layout.element = null;
		this.layout.title = null;
		this.layout.text = null;
		this.layout.link = null;
		this.layout.btnContainer = null;
		this.layout.nextBtn = null;
		this.layout.backBtn = null;
		this.layout.content = null;
		this.layout.finalContent = null;
		this.layout.counter = null;
		this.layout.currentCounter = null;
		this.layout.counterItems = [];
		this.popup = null;
	}

	/**
	 * @private
	 */
	showStep(): void
	{
		this.adjustEvents();

		Dom.removeClass(this.popup!.getPopupContainer(), "popup-window-ui-tour-opacity");

		if (this.layout.element)
		{
			Dom.removeClass(this.layout.element, "ui-tour-overlay-element-opacity");
		}

		if (this.layout.backBtn)
		{
			this.setStepTimeout(() => {
				if (this.layout.backBtn)
				{
					this.layout.backBtn.style.display = "block";
				}
			}, 200);
		}

		if (this.overlay)
		{
			this.setOverlayElementForm();
		}

		if(this.getCurrentStep())
		{
			this.setCoords(this.getCurrentStep()!.getTarget());
		}
		this.setPopupData();
	}

	/**
	 * @public
	 */
	showNextStep(): void
	{
		if (
			this.currentStepIndex === this.steps.length
			|| (!this.canShowWithoutTarget && !this.getCurrentStep()!.isTargetVisible())
		)
		{
			return;
		}

		if (this.getCurrentStep()!.getCursorMode())
		{
			this.showCursor();
		}
		else
		{
			const popup = this.getPopup();
			popup.show();

			if (popup.getPopupContainer())
			{
				Dom.removeClass(popup.getPopupContainer(), "popup-window-ui-tour-opacity");
			}

			if(this.getCurrentStep())
			{
				this.setCoords(this.getCurrentStep()!.getTarget());
			}
			this.setPopupData();
		}

		this.adjustEvents();

		if (this.getCurrentStep() && this.getCurrentStep()!.getTarget())
		{
			Dom.addClass(this.getCurrentStep()!.getTarget(), 'ui-tour-selector');
		}
	}
	/**
	 * @private
	 */
	adjustEvents(): void
	{
		let currentStep = this.getCurrentStep()!;
		currentStep.emit((currentStep.constructor as typeof Step).getFullEventName("onShow"), {
			step: currentStep,
			guide: this,
		});

		this.unbindTargetClick();

		const target = currentStep.getTarget();
		if (target)
		{
			const clickEvent = (e: MouseEvent) => {
				if (this.targetClick?.handler === clickEvent)
				{
					this.unbindTargetClick();
				}

				if (e.isTrusted) {
					this.close();
				}
				EventEmitter.emit('UI.Tour.Guide:clickTarget', this);
			};

			Event.bind(target, 'click', clickEvent);
			this.targetClick = { node: target, handler: clickEvent };

			const targetPosWindow = Dom.getPosition(target);
			if (!this.isTargetVisible(targetPosWindow))
			{
				this.scrollToTarget(targetPosWindow);
			}
		}
	}
	/**
	 * Delayed step updates are dropped once the tour is closed.
	 * @private
	 */
	private setStepTimeout(callback: () => void, delay: number): void
	{
		const timeoutId = window.setTimeout(() => {
			this.timeoutIds = this.timeoutIds.filter((id) => id !== timeoutId);
			callback();
		}, delay);
		this.timeoutIds.push(timeoutId);
	}

	/**
	 * @private
	 */
	private clearStepTimeouts(): void
	{
		this.timeoutIds.forEach((timeoutId) => window.clearTimeout(timeoutId));
		this.timeoutIds = [];
	}

	/**
	 * Unbinds from the node the handler was bound to: a selector or function target may resolve to another node now.
	 * @private
	 */
	private unbindTargetClick(): void
	{
		if (this.targetClick)
		{
			Event.unbind(this.targetClick.node, 'click', this.targetClick.handler);
			this.targetClick = null;
		}
	}

	/**
	 * @private
	 */
	closeStep(): void
	{
		this.unbindTargetClick();

		const currentStep = this.getCurrentStep();
		if (currentStep)
		{
			currentStep.emit((currentStep.constructor as typeof Step).getFullEventName("onClose"), {
				step : currentStep,
				guide: this
			});

			const target = currentStep.getTarget();
			if (target)
			{
				Dom.removeClass(target, "ui-tour-selector")
			}
		}
	}

	setPopupPosition(): void
	{
		if (!this.getCurrentStep()!.getTarget()
			|| this.targetPos === null
			|| this.getCurrentStep()!.getPosition() === 'center')
		{
			this.getPopup().setBindElement(null);
			this.getPopup().setOffset({ offsetLeft: 0, offsetTop: 0});
			this.getPopup().setAngle(false);
			// The popup keeps the bind options of the previous step, so the ones it was created with are restored.
			this.getPopup().adjustPosition({ forceTop: true, forceLeft: true, forceBindPosition: true });

			return;
		}

		let offsetLeft = 0;
		let offsetTop = -15;
		let angleOffset = 0;
		let anglePosition: 'top' | 'left' | 'right' = "top";

		const bindOptions: { forceTop: boolean; forceLeft: boolean; forceBindPosition: boolean; position?: 'top' } = {
			forceTop: true,
			forceLeft: true,
			forceBindPosition: true
		};

		const popupWidth = this.getPopup().getPopupContainer().offsetWidth;
		const clientWidth = document.documentElement.clientWidth;

		if (this.getCurrentStep()!.getPosition() === "right")
		{
			anglePosition = "left";
			offsetLeft = this.targetPos.width + 30;
			offsetTop = this.targetPos.height + this.getAreaPadding();

			if ((this.targetPos.left + offsetLeft + popupWidth) > clientWidth)
			{
				let left = this.targetPos.left - popupWidth;
				if (left > 0)
				{
					offsetLeft = -popupWidth - 30;
					anglePosition = "right";
				}
			}
		}
		else if (this.getCurrentStep()!.getPosition() === "left")
		{
			anglePosition = "right";
			offsetLeft = - this.targetPos.width - (popupWidth - this.targetPos.width) - 40;
			offsetTop = this.targetPos.height + this.getAreaPadding();

			if ((this.targetPos.right + offsetLeft + popupWidth) < clientWidth)
			{
				let left =  this.targetPos.left - popupWidth;
				if (left < 0)
				{
					offsetLeft = this.targetPos.width  + 40;
					anglePosition = "left";
				}
			}
		}
		else // top || bottom
		{
			bindOptions.forceLeft = false;
			bindOptions.forceTop = false;

			if (this.getCurrentStep()!.getPosition() === 'top')
			{
				// The popup mirrors the offsets below and moves under the target when there is no room above.
				bindOptions.position = 'top';
			}

			if (this.getCurrentStep()!.getRounded())
			{
				if (!this.onEvents && this.layout.element)
				{
					offsetTop = - (Number(this.layout.element.getAttribute("r")) - this.targetPos.height / 2 + 10);
				}
				angleOffset = 0;
				offsetLeft = this.targetPos.width / 2;
			}
			else if (this.targetPos.width < 30)
			{
				offsetLeft = this.targetPos.width / 2;
				offsetTop = -15;
				angleOffset = 0;
			}
			else
			{
				offsetLeft = 25;

				if (!this.onEvents && this.layout.element)
				{
					const elementHeight = Number(this.layout.element.getAttribute("height"));
					offsetTop = - (elementHeight / 2 - this.targetPos.height / 2 + 10);
				}
				else
				{
					offsetTop = 0;
				}

				angleOffset = 0;
			}
		}

		let bindElement: HTMLElement | Window | null = this.getCurrentStep()!.getTarget();

		if(this.getCurrentStep()!.getPosition() === 'center')
			bindElement = window;

		this.getPopup().setBindElement(bindElement as PopupTarget);
		this.getPopup().setOffset({offsetLeft: offsetLeft, offsetTop: -offsetTop});
		this.getPopup().setAngle({position: anglePosition, offset: angleOffset});
		this.getPopup().adjustPosition(bindOptions);

	}

	/**
	 * @private
	 */
	setOverlay(): void
	{
		this.layout.overlay = Tag.render`
			<svg class="ui-tour-overlay" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" preserveAspectRatio="none">
				<mask id="hole">
					<defs>
						<filter id="ui-tour-filter">
							<feGaussianBlur stdDeviation="0"/>
						</filter>
					</defs>
					<rect x="0" y="0" width="100%" height="100%" fill="white"></rect>
					<rect id="rect" class="ui-tour-overlay-element ui-tour-overlay-element-rect" x="1035.5" y="338" width="422" rx="2" ry="2" height="58" filter="url(#ui-tour-filter)"></rect>
					<circle id="circle" class="ui-tour-overlay-element ui-tour-overlay-element-circle" cx="10" cy="10" r="10" filter="url(#ui-tour-filter)"></circle>
				</mask>
				<rect x="0" y="0" width="100%" height="100%" fill="#000" mask="url(#hole)"></rect>
			</svg>
		`;

		Dom.addClass(document.body, 'ui-tour-body-overflow');
		if (this.targetContainer)
		{
			Dom.append(this.layout.overlay, this.targetContainer);
		}
		else
		{
			Dom.append(this.layout.overlay, document.body);
		}

		this.setOverlayElementForm();
	}

	setOverlayElementForm(): SVGElement | null
	{
		if (this.getCurrentStep()!.getRounded())
		{
			this.layout.overlay!.querySelector<SVGElement>(".ui-tour-overlay-element-rect")!.style.display = "none";
			this.layout.overlay!.querySelector<SVGElement>(".ui-tour-overlay-element-circle")!.style.display = "block";
			this.layout.element = this.layout.overlay!.querySelector<SVGElement>(".ui-tour-overlay-element-circle");
		}
		else
		{
			this.layout.overlay!.querySelector<SVGElement>(".ui-tour-overlay-element-circle")!.style.display = "none";
			this.layout.overlay!.querySelector<SVGElement>(".ui-tour-overlay-element-rect")!.style.display = "block";
			this.layout.element = this.layout.overlay!.querySelector<SVGElement>(".ui-tour-overlay-element-rect");
		}

		return this.layout.element;
	}

	handleResizeWindow(): void
	{
		if (this.layout.element && this.getCurrentStep())
		{
			this.setCoords(this.getCurrentStep()!.getTarget());
		}

	}

	/**
	 * @private
	 * @param {Element} node
	 */
	setCoords(node: HTMLElement | null): void
	{
		if (!node)
		{
			if(this.layout.element)
			{
				this.layout.element.style.display = "none";
			}
			return;
		}

		this.targetPos = node.getBoundingClientRect();

		if (this.layout.element)
		{
			this.layout.element.style.display = "block";

			if (this.getCurrentStep()!.getRounded())
			{
				this.layout.element.setAttribute('cx', String(this.targetPos.left + this.targetPos.width / 2));
				this.layout.element.setAttribute('cy', String(this.targetPos.top + this.targetPos.height / 2));
				this.layout.element.setAttribute('r', String(this.targetPos.width / 2 + this.getAreaPadding()));
			}
			else
			{
				this.layout.element.setAttribute('x', String(this.targetPos.left - this.getAreaPadding()));
				this.layout.element.setAttribute('y', String(this.targetPos.top - this.getAreaPadding()));
				this.layout.element.setAttribute('width', String(this.targetPos.width + this.getAreaPadding()*2));
				this.layout.element.setAttribute('height', String(this.targetPos.height + this.getAreaPadding()*2));
			}
		}
	}

	getAreaPadding(): number
	{
		let padding = 15;
		const areaPadding = this.getCurrentStep()!.getAreaPadding() as number;
		if (areaPadding >= 0)
		{
			padding = areaPadding;
		}

		return padding;
	}

	/**
	 * @private
	 */
	increaseCurrentStepIndex(): void
	{
		this.currentStepIndex++;

		if (this.currentStepIndex + 1 === this.steps.length && !this.finalStep && !this.onEvents)
		{
			this.setStepTimeout(() => {
				this.layout.nextBtn!.textContent = Loc.getMessage("JS_UI_TOUR_BUTTON_CLOSE") as string;
			}, 200);
		}
	}

	/**
	 * @private
	 */
	reduceCurrentStepIndex(): void
	{
		if (this.currentStepIndex === 0)
		{
			return;
		}

		if (this.currentStepIndex < this.steps.length && !this.finalStep)
		{
			this.setStepTimeout(() => {
				this.layout.nextBtn!.textContent = Loc.getMessage("JS_UI_TOUR_BUTTON") as string;
			}, 200);
		}

		this.currentStepIndex--;
	}

	/**
	 * @public
	 */
	getPopup(): Popup
	{
		if (!this.popup)
		{
			const step = this.getCurrentStep();
			let bindElement = step ? step.getTarget() : window;

			let className = 'popup-window-ui-tour popup-window-ui-tour-opacity';

			this.onEvents
				? className = className + ' popup-window-ui-tour-animate'
				: null;

			let buttons: PopupWindowButton[] = [];

			if(this.getCurrentStep() && this.getCurrentStep()!.getButtons().length > 0)
			{
				this.getCurrentStep()!.getButtons().forEach((item)=> {
					buttons.push(new PopupWindowButton({
						text: item.text,
						className: 'ui-btn ui-btn-sm ui-btn-primary ui-btn-round',
						events: {
							click: (Type.isFunction(item.event) ? item.event : null) as (event: Event) => void,
						}
					}))
				})
			}

			const popupWidth = this.onEvents ? 280 : 420;

			this.popup = new Popup({
				targetContainer: this.targetContainer as HTMLElement,
				content: this.getContent(),
				bindElement: bindElement as PopupTarget,
				className: className,
				autoHide: this.onEvents ? false : true,
				offsetTop: 15,
				width: popupWidth,
				closeIcon: true,
				noAllPaddings: true,
				bindOptions: {
					forceTop: true,
					forceLeft: true,
					forceBindPosition: true
				},
				events: {
					onBeforeShow: () => {
						if (this.getCurrentStep())
						{
							const currentStep = this.getCurrentStep()!;
							currentStep.emit(
								(currentStep.constructor as typeof Step).getFullEventName('onBeforeShow'),
								{
									step: currentStep,
									guide: this,
								},
							);
						}
					},
					onPopupClose : (popup: BaseEvent | Popup) => {
						if (popup instanceof Popup && !popup.isDestroyed() && this.onEvents)
							EventEmitter.emit('UI.Tour.Guide:onPopupClose', this);

						this.close();
					},
				},
				buttons,
			});

			this.setPopupCondition();
		}

		return this.popup;
	}

	/**
	 * The popup is shared by all steps, so the condition of the previous step is replaced.
	 */
	private setPopupCondition(): void
	{
		const container = this.popup!.getPopupContainer();
		[...container.classList]
			.filter((className) => className.startsWith('--condition'))
			.forEach((className) => Dom.removeClass(container, className));
		container
			.querySelectorAll<HTMLElement>('.ui-tour-popup-condition-top, .ui-tour-popup-condition-bottom')
			.forEach((node) => Dom.remove(node));

		const condition = this.getCurrentStep()?.getCondition();
		if (!condition)
		{
			return;
		}

		const color = Type.isString(condition) ? condition : condition.color;
		if (Type.isStringFilled(color))
		{
			Dom.addClass(container, `--condition-${this.getConditionColorName(color)}`);
		}

		const top = Type.isString(condition) || condition.top !== false;
		if (top)
		{
			Dom.addClass(container, '--condition');
			Dom.append(
				Tag.render`
					<div class="ui-tour-popup-condition-top">
						<div class="ui-tour-popup-condition-angle"></div>
					</div>
				`,
				this.popup!.getContentContainer(),
			);
		}

		if (Type.isString(condition) || condition.bottom !== false)
		{
			Dom.append(
				Tag.render`<div class="ui-tour-popup-condition-bottom"></div>`,
				this.popup!.getContentContainer(),
			);
		}
	}

	/**
	 * Accepts both a color name ('warning') and a Guide.ConditionColor constant ('--condition-warning').
	 * @private
	 */
	private getConditionColorName(color: string): string
	{
		return color.toLowerCase().replace(/^--condition-/, '');
	}

	/**
	 * @private
	 */
	getContent(): HTMLElement
	{
		if (!this.layout.content)
		{
			let iconNode: HTMLElement | string = '';
			const iconSrc = this.getCurrentStep()?.getIconSrc();
			if (iconSrc)
			{
				iconNode = Tag.render`
					<div
						class="ui-tour-popup-icon"
						style="background-image: url(${encodeURI(iconSrc)});"
					></div>
				`;
			}

			let linkNode: HTMLElement | string = '';
			if (
				this.steps.some((step: Step) => step.getLink())
				|| this.steps.some((step: Step) => step.getArticle())
				|| this.steps.some((step: Step) => step.getInfoHelperCode())
			)
			{
				linkNode = this.getLink();
			}

			this.layout.content = Tag.render`
				<div
					class="ui-tour-popup ${this.simpleMode ? 'ui-tour-popup-simple' : ''} ${this.onEvents ? 'ui-tour-popup-events' : ''}"
					style="${iconNode ? 'padding-left: 13px;' : ''};"
				>
					${iconNode}
					<div>
						${this.getTitle()}
						<div class="ui-tour-popup-content">
							${this.getText()}
							${linkNode}
						</div>
						${linkNode}
						<div class="ui-tour-popup-footer">
							<div class="ui-tour-popup-index">
								${this.onEvents ? '' : this.getCounterItems()}
								${this.onEvents ? '' : this.getCurrentCounter()}
							</div>
								${this.onEvents ? '' : this.getBtnContainer()}
						</div>
					</div>
				</div>
			`;
		}

		return this.layout.content as HTMLElement;
	}

	/**
	 * @private
	 */
	setPopupData(): void
	{
		Event.unbindAll(this.layout.link, 'click');

		this.getTitle().innerHTML = this.getCurrentStep()!.getTitle() as string;
		this.getText().innerHTML = this.getCurrentStep()!.getText() as string;

		if (
			this.getCurrentStep()!.getArticle()
			|| this.getCurrentStep()!.getLink()
			|| this.getCurrentStep()!.getInfoHelperCode()
		)
		{
			Dom.removeClass(this.layout.link, 'ui-tour-popup-link-hide');

			if (this.getCurrentStep()!.getArticle())
			{
				Event.bind(this.layout.link!, 'click', this.handleClickLink.bind(this));
			}
			else if (this.getCurrentStep()!.getInfoHelperCode())
			{
				Event.bind(this.layout.link!, 'click', this.handleInfoHelperCodeClickLink.bind(this));
			}

			if (this.getCurrentStep()!.getLink())
			{
				this.getLink().setAttribute('href', this.getCurrentStep()!.getLink());
			}
		}
		else {
			Dom.addClass(this.layout.link,  "ui-tour-popup-link-hide");
		}

		this.getCurrentCounter().textContent = (Loc.getMessage("JS_UI_TOUR_STEP_INDEX_TEXT") as string)
			.replace('#NUMBER#', String(this.currentStepIndex + 1))
			.replace('#NUMBER_TOTAL#', String(this.steps.length));

		this.setPopupCondition();

		for (let i = 0; i < this.steps.length; i++)
		{
			if (this.layout.counterItems[i])
			{
				Dom.removeClass(this.layout.counterItems[i], 'ui-tour-popup-index-item-current');
				Dom.removeClass(this.layout.counterItems[i], 'ui-tour-popup-index-item-passed');
			}

			if (i === this.currentStepIndex)
			{
				Dom.addClass(this.layout.counterItems[i], 'ui-tour-popup-index-item-current');
			}
			else if (i < this.currentStepIndex)
			{
				Dom.addClass(this.layout.counterItems[i], 'ui-tour-popup-index-item-passed')
			}
		}

		this.setPopupPosition();
	}

	/**
	 * @public
	 */
	handleClickLink(event?: MouseEvent): void
	{
		event?.preventDefault();

		if (!this.helper)
		{
			this.helper = (top as HelperWindow).BX.Helper;
		}

		const article = this.getCurrentStep()!.getArticle();
		const anchor = this.getCurrentStep()!.getArticleAnchor();

		// eslint-disable-next-line sonarjs/no-nested-template-literals
		const url = `redirect=detail&code=${article}${anchor ? `&anchor=${anchor}` : ''}`;

		this.helper!.show(url);
	}

	handleInfoHelperCodeClickLink(event?: MouseEvent): void
	{
		event?.preventDefault();

		if (Reflection.getClass('BX.UI.InfoHelper.show'))
		{
			const helper = (top as HelperWindow).BX.UI.InfoHelper;
			helper.show(this.getCurrentStep()!.getInfoHelperCode());
		}
	}

	/**
	 * @public
	 */
	getTitle(): HTMLElement
	{
		if (this.layout.title === null)
		{
			this.layout.title = Tag.render`
				<div class="ui-tour-popup-title"></div>
			`;
		}

		return this.layout.title as HTMLElement;
	}

	/**
	 * @public
	 */
	getText(): HTMLElement
	{
		if (this.layout.text === null)
		{
			this.layout.text = Tag.render`
				<div class="ui-tour-popup-text"></div>
			`;
		}

		return this.layout.text as HTMLElement;
	}

	/**
	 * @public
	 */
	getLink(): HTMLElement
	{
		if (!this.layout.link)
		{
			const title = this.steps[this.currentStepIndex].getLinkTitle() ?? Loc.getMessage('JS_UI_TOUR_LINK');
			this.layout.link = Tag.render`
				<a target="_blank" href="" class="ui-tour-popup-link">
					${title}
				</a>
			`;
		}

		return this.layout.link as HTMLElement;
	}

	/**
	 * @public
	 */
	getCurrentCounter(): HTMLElement
	{
		if (this.layout.currentCounter === null)
		{
			this.layout.currentCounter = Tag.render`
				<span class="ui-tour-popup-counter">
					${(Loc.getMessage("JS_UI_TOUR_STEP_INDEX_TEXT") as string)
						.replace('#NUMBER#', String(this.currentStepIndex + 1))
						.replace('#NUMBER_TOTAL#', String(this.steps.length))}
				</span>
			`;
		}

		return this.layout.currentCounter as HTMLElement;
	}

	/**
	 * @private
	 */
	getNextBtnCaption(): string
	{
		if (this.simpleMode)
		{
			return Loc.getMessage("JS_UI_TOUR_BUTTON_SIMPLE") as string;
		}

		if (this.currentStepIndex + 1 === this.steps.length && !this.finalStep && !this.onEvents)
		{
			return Loc.getMessage("JS_UI_TOUR_BUTTON_CLOSE") as string;
		}

		return Loc.getMessage("JS_UI_TOUR_BUTTON") as string;
	}

	/**
	 * @private
	 */
	getBtnContainer(): HTMLElement
	{
		if (this.layout.btnContainer === null)
		{
			this.layout.btnContainer = Tag.render`
				<div class="ui-tour-popup-btn-block"></div>
			`;

			this.layout.nextBtn = Tag.render`
				<button id="next" class="ui-tour-popup-btn-next">
					${this.getNextBtnCaption()}
				</button>
			`;


			this.layout.backBtn = Tag.render`
				<button id="back" class="ui-tour-popup-btn-back">
				</button>
			`;

			Dom.append(this.layout.backBtn, this.layout.btnContainer);
			Dom.append(this.layout.nextBtn, this.layout.btnContainer);

			Event.bind(this.layout.nextBtn!, "click", this.handleClickOnNextBtn.bind(this));
			Event.bind(this.layout.backBtn!, "click", this.handleClickOnBackBtn.bind(this));

		}

		return this.layout.btnContainer as HTMLElement;
	}

	getCounterItems(): HTMLElement
	{
		if (this.layout.counter === null)
		{
			this.layout.counter = Tag.render`
				<span class="ui-tour-popup-index-items">
				</span>
			`;
		}

		this.layout.counterItems = [];

		for (let i = 0; i < this.steps.length; i++)
		{
			const currentStepIndex = Tag.render`
				<span class="ui-tour-popup-index-item">
				</span>
			`;

			this.layout.counterItems.push(currentStepIndex);
			Dom.append(currentStepIndex, this.layout.counter);
		}

		return this.layout.counter as HTMLElement;
	}

	/**
	 * @returns {Step}
	 */
	getCurrentStep(): Step | undefined
	{
		return this.steps[this.currentStepIndex];
	}

	/**
	 * @returns {Step}
	 */
	getPreviousStep(): Step | undefined
	{
		if (this.steps[this.currentStepIndex - 1])
		{
			return this.steps[this.currentStepIndex - 1];
		}
	}

	handleClickOnNextBtn(): void
	{
		Dom.addClass(this.layout.element, "ui-tour-overlay-element-opacity");
		Dom.addClass(this.popup!.getPopupContainer(), "popup-window-ui-tour-opacity");

		this.clickOnBackBtn = false;
		if (this.getCurrentStep())
		{
			this.closeStep();
		}

		this.increaseCurrentStepIndex();

		if (this.getCurrentStep() && this.getCurrentStep()!.getTarget())
		{
			Dom.addClass(this.getCurrentStep()!.getTarget(), 'ui-tour-selector');
		}

		if (this.currentStepIndex === this.steps.length)
		{
			if (this.finalStep)
			{
				this.setFinalStep();
			}
			else
			{
				this.close();
			}
		}
		else
		{
			this.setStepTimeout(() => {
				this.showStep();
			}, 200);

			if (Dom.hasClass(this.layout.backBtn, 'ui-tour-popup-btn-hidden'))
			{
				Dom.removeClass(this.layout.backBtn, 'ui-tour-popup-btn-hidden');
			}
		}

	}

	handleClickOnBackBtn(): void
	{
		Dom.addClass(this.layout.element, "ui-tour-overlay-element-opacity");
		Dom.addClass(this.popup!.getPopupContainer(), "popup-window-ui-tour-opacity");

		this.closeStep();
		this.reduceCurrentStepIndex();

		if (this.currentStepIndex === 0)
		{
			Dom.addClass(this.layout.backBtn, 'ui-tour-popup-btn-hidden');
		}

		this.clickOnBackBtn = true;
		this.setStepTimeout(() => {
			this.layout.backBtn!.style.display = "none";
			this.showStep();
		}, 200);

		if (this.getCurrentStep()!.getTarget())
		{
			Dom.addClass(this.getCurrentStep()!.getTarget(), 'ui-tour-selector');
		}
	}

	setFinalStep(): void
	{
		if (this.layout.element)
		{
			this.layout.element.style.display = "none";
		}
		this.getPopup().destroy();

		const finalPopup = this.getFinalPopup();
		finalPopup.show();
		Dom.addClass(finalPopup.getPopupContainer(), "popup-window-ui-tour-final-show");
	}

	/**
	 * @public
	 */
	getFinalPopup(): Popup
	{
		this.popup = new Popup({
			content: this.getFinalContent(),
			className: 'popup-window-ui-tour-final',
			offsetTop: this.onEvents ? 0 : 15,
			offsetLeft: 35,
			maxWidth: 430,
			minWidth: 300
		});

		return this.popup;
	}

	getFinalContent(): HTMLElement
	{
		if (!this.layout.finalContent)
		{
			this.layout.finalContent = Tag.render`
				<div class="ui-tour-popup --final">
					<div class="ui-tour-popup-title">
						${this.finalTitle}
					</div>
					<div class="ui-tour-popup-content">
						<div class="ui-tour-popup-text">
							${this.finalText}
						</div>
					</div>
					<div class="ui-tour-popup-footer-btn">
						${this.getFinalBtn()}
					</div>
				</div>
			`;
		}

		return this.layout.finalContent as HTMLElement;
	}

	getFinalBtn(): HTMLElement[]
	{
		const buttons = [];

		if (this.buttons !== "")
		{
			for (let i = 0; i < this.buttons.length; i++)
			{
				let btn = Tag.render`
					<button class="${this.buttons[i].class}" onclick="${this.buttons[i].events?.click}">
					${this.buttons[i].text}
					</button>
				`;

				buttons.push(btn);
			}
		}
		else
		{
			let btn = Tag.render`
				<button class="ui-btn ui-btn-sm ui-btn-primary ui-btn-round" onclick="${this.close.bind(this)}">
				${Loc.getMessage("JS_UI_TOUR_BUTTON_CLOSE")}
				</button>
			`;

			buttons.push(btn);
		}

		return buttons;
	}

	/**
	 * @private
	 */
	isTargetVisible(node: { top: number; left: number; bottom: number; right: number }): boolean
	{
		const { documentElement, body } = document;

		// Dom.getPosition() gives document coordinates, so the page scroll is subtracted before the viewport check.
		// The scroll math is copied from getPageScroll() of main.core (internal, not exported); keep it in sync.
		const scrollTop = Math.max(
			window.pageYOffset || 0,
			documentElement ? documentElement.scrollTop : 0,
			body ? body.scrollTop : 0,
		);
		const scrollLeft = Math.max(
			window.pageXOffset || 0,
			documentElement ? documentElement.scrollLeft : 0,
			body ? body.scrollLeft : 0,
		);

		const viewportHeight = window.innerHeight || (documentElement ? documentElement.clientHeight : 0);
		const viewportWidth = window.innerWidth || (documentElement ? documentElement.clientWidth : 0);

		return (
			node.top - scrollTop >= 0
			&& node.left - scrollLeft >= 0
			&& node.bottom - scrollTop <= viewportHeight
			&& node.right - scrollLeft <= viewportWidth
		);
	}

	/**
	 * @private
	 */
	scrollToTarget(target: { y: number }): void
	{
		window.scrollTo(0, target.y - this.getAreaPadding());
	}

	/**
	 * @private
	 */
	static getFullEventName(shortName: string): string
	{
		return "UI.Tour.Guide:" + shortName;
	}

	showCursor(): void
	{
		this.setCursorPos();

		this.setStepTimeout(() => {
			this.animateCursor();
		}, 1000);
	}

	getCursor(): HTMLElement
	{
		if (!this.layout.cursor)
		{
			this.layout.cursor = Tag.render`
				<div class="ui-tour-cursor"></div>
			`;
			Event.bind(this.layout.cursor!, 'transitionend', () => {
				this.getCurrentStep()!.initTargetEvent();
			});
			Dom.append(this.layout.cursor, document.body);
		}

		return this.layout.cursor as HTMLElement;
	}

	setCursorPos(): void
	{
		const targetPos = this.getCurrentStep()!.getTargetPos()!;

		let left = targetPos.left + targetPos.width / 2;

		if (left < 0)
		{
			left = 0;
		}

		this.cursorPaddingTop = 30;
		let top = targetPos.bottom + this.cursorPaddingTop;

		if (top < 0)
		{
			top = 0;
		}

		Dom.adjust(this.getCursor(), {
			style: {
				top: top + 'px',
				left: left + 'px'
			}
		});

	}

	animateCursor(): void
	{
		const adjustment = this.cursorPaddingTop + this.getCurrentStep()!.getTargetPos()!.height / 2;
		this.layout.cursor!.style.transform = 'translateY(-' + adjustment + 'px)';
	}
}
