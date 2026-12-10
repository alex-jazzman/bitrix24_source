/**
 * @module calendar/event-view-form/fields/guest-link-buttons
 */
jn.define('calendar/event-view-form/fields/guest-link-buttons', (require, exports, module) => {
	const { PureComponent } = require('layout/pure-component');
	const { Loc } = require('loc');
	const { Color, Indent } = require('tokens');
	const { Type } = require('type');
	const { copyToClipboard } = require('utils/copy');
	const { showErrorToast } = require('toast');
	const { PerfPoint } = require('debug/prism');

	const { Button, ButtonDesign, ButtonSize } = require('ui-system/form/buttons/button');
	const { Text4, Text5 } = require('ui-system/typography/text');
	const { EventAjax } = require('calendar/ajax');

	const store = require('statemanager/redux/store');
	const { eventGuestLinkChanged } = require('calendar/statemanager/redux/slices/events');

	/**
	 * Guest link field for the event view form.
	 * Shows either a link with a "Copy" button (when guestLinkUrl is present)
	 * or a "Get link" button (when guestLinkUrl is null and the user has rights).
	 *
	 * The field is hidden entirely when guestLinkAvailable is false.
	 */
	class GuestLinkButtonsField extends PureComponent
	{
		constructor(props)
		{
			super(props);

			this.state = {
				loading: false,
				guestLinkUrl: props.guestLinkUrl ?? null,
			};

			this.handleGetLink = this.handleGetLink.bind(this);
			this.handleCopy = this.handleCopy.bind(this);
		}

		getId()
		{
			return this.props.id;
		}

		isReadOnly()
		{
			return this.props.readOnly;
		}

		isRequired()
		{
			return false;
		}

		isEmpty()
		{
			return !this.isVisible();
		}

		isHidden()
		{
			return !this.isVisible();
		}

		isVisible()
		{
			return Boolean(this.props.guestLinkAvailable);
		}

		get eventId()
		{
			return this.props.eventId;
		}

		componentWillReceiveProps(nextProps)
		{
			if (nextProps.guestLinkUrl !== this.props.guestLinkUrl)
			{
				this.setState({ guestLinkUrl: nextProps.guestLinkUrl ?? null });
			}
		}

		render()
		{
			if (!this.isVisible())
			{
				return null;
			}

			const { guestLinkUrl } = this.state;

			return View(
				{
					testId: this.props.testId,
					style: {
						paddingVertical: Indent.M.toNumber(),
					},
				},
				this.renderTitle(),
				Type.isStringFilled(guestLinkUrl)
					? this.renderLinkWithCopy(guestLinkUrl)
					: this.renderGetLinkButton(),
			);
		}

		renderTitle()
		{
			if (!Type.isStringFilled(this.props.title))
			{
				return null;
			}

			return Text5({
				testId: 'calendar-event-view-form-guest-link-title',
				text: this.props.title,
				color: Color.base4,
				style: {
					marginBottom: Indent.S.toNumber(),
				},
			});
		}

		renderLinkWithCopy(url)
		{
			return View(
				{
					style: {
						flexDirection: 'column',
					},
				},
				Text4({
					testId: 'calendar-event-view-form-guest-link-url',
					text: url,
					color: Color.base2,
					numberOfLines: 1,
					ellipsize: 'end',
					style: {
						marginBottom: Indent.S.toNumber(),
					},
				}),
				Button({
					testId: 'calendar-event-view-form-guest-link-copy',
					text: Loc.getMessage('M_CALENDAR_EVENT_VIEW_FORM_GUEST_LINK_COPY'),
					design: ButtonDesign.OUTLINE,
					size: ButtonSize.M,
					onClick: this.handleCopy,
				}),
			);
		}

		renderGetLinkButton()
		{
			return Button({
				testId: 'calendar-event-view-form-guest-link-get',
				text: Loc.getMessage('M_CALENDAR_EVENT_VIEW_FORM_GUEST_LINK_GET'),
				design: ButtonDesign.TINTED,
				size: ButtonSize.M,
				loading: this.state.loading,
				disabled: this.state.loading,
				onClick: this.handleGetLink,
			});
		}

		handleCopy()
		{
			const { guestLinkUrl } = this.state;

			if (!Type.isStringFilled(guestLinkUrl))
			{
				return;
			}

			copyToClipboard(
				guestLinkUrl,
				Loc.getMessage('M_CALENDAR_EVENT_VIEW_FORM_GUEST_LINK_COPIED'),
			).catch(() => {
				// Error toast is already shown by copyToClipboard
			});
		}

		handleGetLink()
		{
			if (this.state.loading)
			{
				return;
			}

			this.setState({ loading: true });

			const point = new PerfPoint('Calendar Get Guest Link', 'getEventGuestLink').start();

			EventAjax.getEventGuestLink(this.eventId)
				.then((response) => {
					if (response.status !== 'success')
					{
						const errorText = response?.errors?.[0]?.message ?? null;

						showErrorToast(errorText ? { message: errorText } : undefined);
						this.setState({ loading: false });
						point.end();

						return;
					}

					const url = response?.data?.url ?? null;

					this.setState({ loading: false, guestLinkUrl: url });
					this.persistGuestLinkUrl(url);
					point.end();
				})
				.catch(() => {
					showErrorToast();
					this.setState({ loading: false });
					point.end();
				});
		}

		persistGuestLinkUrl(url)
		{
			if (!Type.isStringFilled(url) || !this.props.storeEventId)
			{
				return;
			}

			store.dispatch(
				eventGuestLinkChanged({
					eventId: this.props.storeEventId,
					guestLinkUrl: url,
				}),
			);
		}
	}

	module.exports = {
		GuestLinkButtonsField: (props) => new GuestLinkButtonsField(props),
	};
});
