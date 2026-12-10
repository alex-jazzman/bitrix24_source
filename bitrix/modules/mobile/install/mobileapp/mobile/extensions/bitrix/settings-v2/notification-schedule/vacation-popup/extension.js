/**
 * @module settings-v2/notification-schedule/vacation-popup
 */
jn.define('settings-v2/notification-schedule/vacation-popup', (require, exports, module) => {
	const { makeLibraryImagePath } = require('asset-manager');
	const { PureComponent } = require('layout/pure-component');
	const { Box, BoxFooter } = require('ui-system/layout/box');
	const { Button, ButtonDesign, ButtonSize } = require('ui-system/form/buttons/button');
	const { Text3 } = require('ui-system/typography/text');
	const { Color, Indent } = require('tokens');
	const { Loc } = require('loc');

	const VACATION_IMAGE_SIZE = 190;
	const VACATION_IMAGE_URI = makeLibraryImagePath(
		'holliday.png',
		'notification-schedule',
		undefined,
		false,
	);

	const parseCalendarDate = (value) => {
		const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
		if (!match)
		{
			return null;
		}

		const parts = {
			year: Number(match[1]),
			month: Number(match[2]),
			day: Number(match[3]),
		};
		const localDate = new Date(0);
		localDate.setFullYear(parts.year, parts.month - 1, parts.day);
		localDate.setHours(12, 0, 0, 0);
		if (
			localDate.getFullYear() !== parts.year
			|| localDate.getMonth() !== parts.month - 1
			|| localDate.getDate() !== parts.day
		)
		{
			return null;
		}

		return { ...parts, localDate };
	};

	const formatCalendarDate = (value, formatter = null) => {
		const parsed = parseCalendarDate(value);
		if (parsed === null)
		{
			return null;
		}

		if (typeof formatter === 'function')
		{
			return formatter(parsed);
		}

		try
		{
			const languageId = typeof env !== 'undefined' ? env.languageId : 'ru';

			return new Intl.DateTimeFormat(languageId, {
				day: 'numeric',
				month: 'long',
			}).format(parsed.localDate);
		}
		catch
		{
			return `${String(parsed.day).padStart(2, '0')}.${String(parsed.month).padStart(2, '0')}.${parsed.year}`;
		}
	};

	const createVacationPopupFooter = ({ onConfigure, onDismiss }) => BoxFooter(
		{ testId: 'vacation-popup-actions' },
		Button({
			testId: 'vacation-popup-configure',
			text: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_VACATION_CONFIGURE'),
			design: ButtonDesign.FILLED,
			size: ButtonSize.L,
			stretched: true,
			onClick: onConfigure,
		}),
		Button({
			testId: 'vacation-popup-dismiss',
			text: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_VACATION_DISMISS'),
			design: ButtonDesign.PLAIN_NO_ACCENT,
			size: ButtonSize.L,
			stretched: true,
			onClick: onDismiss,
		}),
	);

	class VacationPopup extends PureComponent
	{
		constructor(props)
		{
			super(props);
			this.mounted = false;
			this.handled = false;
		}

		componentDidMount()
		{
			this.mounted = true;
		}

		componentWillUnmount()
		{
			this.mounted = false;
		}

		render()
		{
			const dateTo = formatCalendarDate(this.props.dateTo, this.props.dateFormatter);
			const description = Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_VACATION_DESCRIPTION', {
				'#DATE_TO#': dateTo ?? this.props.dateTo,
			});

			return Box(
				{
					testId: 'vacation-popup-view',
					withScroll: true,
					footer: createVacationPopupFooter({
						onConfigure: this.configure,
						onDismiss: this.dismiss,
					}),
					scrollProps: {
						testId: 'vacation-popup-scroll',
					},
				},
				View(
					{
						testId: 'vacation-popup-content',
						style: {
							alignItems: 'center',
							paddingTop: Indent.M.toNumber(),
							paddingHorizontal: Indent.XL3.toNumber(),
							paddingBottom: Indent.XL3.toNumber(),
						},
					},
					View(
						{
							testId: 'vacation-popup-graphic',
							style: {
								width: VACATION_IMAGE_SIZE,
								height: VACATION_IMAGE_SIZE,
								alignItems: 'center',
								justifyContent: 'center',
							},
						},
						Image({
							testId: 'vacation-popup-image',
							uri: VACATION_IMAGE_URI,
							resizeMode: 'contain',
							style: {
								width: VACATION_IMAGE_SIZE,
								height: VACATION_IMAGE_SIZE,
							},
						}),
					),
					Text3({
						testId: 'vacation-popup-description',
						text: description,
						color: Color.base1,
						style: { textAlign: 'center', marginTop: Indent.XL.toNumber() },
					}),
				),
			);
		}

		configure = async () => {
			if (!this.mounted || this.handled)
			{
				return;
			}

			this.handled = true;
			await this.props.onConfigure();
		};

		dismiss = async () => {
			if (!this.mounted || this.handled)
			{
				return;
			}

			this.handled = true;
			await this.props.onDismiss();
		};
	}

	module.exports = {
		VacationPopup,
		createVacationPopupFooter,
		formatCalendarDate,
		parseCalendarDate,
	};
});
