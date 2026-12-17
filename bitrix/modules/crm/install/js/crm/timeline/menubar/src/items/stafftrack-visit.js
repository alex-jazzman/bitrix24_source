import { Dom, Loc, Runtime, Tag, Type } from 'main.core';
import Item from '../item';

import './stafftrack-visit.css';

const DEFAULT_EXTENSION = 'stafftrack.delivery-visit';
// The common slider of the tariffs: the visits are available from the Professional tariff
const TARIFF_SLIDER_CODE = 'limit_why_pay_tariff';

/**
 * The item «Visit» of a deal: the form of a new visit of the module of visits (stafftrack) inside the timeline.
 * The new activity comes to the timeline by its pull event.
 */
export default class StaffTrackVisit extends Item
{
	#form: ?Object = null;
	#isLoading: boolean = false;

	supportsLayout(): Boolean
	{
		return !this.#isTariffRestricted();
	}

	showSlider(): void
	{
		Runtime.loadExtension('ui.info-helper')
			.then(({ FeaturePromotersRegistry }) => {
				FeaturePromotersRegistry.getPromoter({ code: TARIFF_SLIDER_CODE }).show();
			})
			.catch((error) => {
				console.error(error);
			})
		;
	}

	createLayout(): HTMLElement
	{
		const container = Tag.render`<div class="crm-entity-stream-content-new-detail --focus --hidden"></div>`;
		Dom.addClass(container, 'crm-entity-stream-content-new-stafftrack-visit');

		return container;
	}

	onShow(): void
	{
		void this.#mountForm();
	}

	async #mountForm(): Promise<void>
	{
		if (this.#form || this.#isLoading)
		{
			return;
		}

		this.#isLoading = true;
		const VisitForm = await this.#loadVisitForm();
		this.#isLoading = false;

		if (!VisitForm)
		{
			this.showNotify(Loc.getMessage('CRM_TIMELINE_MENUBAR_STAFFTRACK_VISIT_LOAD_ERROR'));
			this.emitLoadFailedEvent();

			return;
		}

		const container = this.getContainer();
		if (!container || this.#form)
		{
			return;
		}

		const formContainer = Tag.render`<div class="crm-entity-stream-content-new-stafftrack-visit-form"></div>`;
		Dom.append(formContainer, container);

		this.#form = new VisitForm({
			dealId: this.#getDealId(),
			onSaved: () => this.#finishEdit(),
			onCancel: () => this.#finishEdit(),
		});
		this.#form.mount(formContainer);
	}

	async #loadVisitForm(): Promise<?Function>
	{
		try
		{
			const exports = await Runtime.loadExtension(this.getSetting('extension', DEFAULT_EXTENSION));

			return Type.isFunction(exports?.VisitForm) ? exports.VisitForm : null;
		}
		catch (error)
		{
			console.error(error);

			return null;
		}
	}

	#finishEdit(): void
	{
		this.#destroyForm();
		this.emitFinishEditEvent();

		// the menu bar keeps the item shown when it is the first one, then a new form is opened at once
		if (this.isVisible())
		{
			void this.#mountForm();
		}
	}

	#destroyForm(): void
	{
		this.#form?.destroy();
		this.#form = null;

		const container = this.getContainer();
		if (container)
		{
			Dom.clean(container);
		}
	}

	#getDealId(): number
	{
		const dealId = Number(this.getSetting('dealId', 0));

		return dealId > 0 ? dealId : this.getEntityId();
	}

	#isTariffRestricted(): boolean
	{
		return this.getSetting('isTariffRestricted', false) === true;
	}
}
