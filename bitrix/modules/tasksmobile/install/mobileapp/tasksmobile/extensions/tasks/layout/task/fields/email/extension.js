/**
 * @module tasks/layout/task/fields/email
 */
jn.define('tasks/layout/task/fields/email', (require, exports, module) => {
	const { Loc } = require('loc');
	const { inAppUrl } = require('in-app-url');
	const { PureComponent } = require('layout/pure-component');
	// the module object, not the function out of it: the toast is replaced in tests,
	// and a binding captured here would keep pointing at the original
	const toast = require('toast');
	// same reason as the toast above: the clipboard helper is replaced in tests
	const copy = require('utils/copy');
	const { Color, Indent } = require('tokens');
	const { IconView, Icon } = require('ui-system/blocks/icon');
	const { Text4, Text5 } = require('ui-system/typography/text');
	const { Moment } = require('utils/date');
	const { longDate } = require('utils/date/formats');
	const { Type } = require('type');
	const { isTaskEmailValid } = require('tasks/layout/task/fields/email/loader');

	// Type.isStringFilled only rejects an empty string, and a letter reaches the card with whatever
	// its sender put in the header: a subject of spaces alone would take the place of "no subject".
	const hasText = (value) => Type.isStringFilled(value) && value.trim() !== '';

	const getEmailTitle = (title) => (
		hasText(title)
			? title
			: Loc.getMessage('TASKSMOBILE_LAYOUT_TASK_FIELDS_EMAIL_NO_SUBJECT')
	);

	// a sender reaches the card as its header was written: a name with the address in angle brackets,
	// a bare address, or a name alone - and only an address is worth putting in the clipboard
	const senderEmailAddress = (from) => {
		if (!hasText(from))
		{
			return null;
		}

		const [, addressInBrackets] = from.match(/<([^<>]+)>\s*$/) ?? [];
		const address = (addressInBrackets ?? from).trim();

		return address.includes('@') ? address : null;
	};

	const formatEmailDate = (timestamp) => (
		Type.isNumber(timestamp)
			? Moment.createFromTimestamp(timestamp).format(longDate())
			: ''
	);

	/**
	 * @extends {PureComponent<EmailFieldProps>}
	 */
	class EmailFieldClass extends PureComponent
	{
		getId()
		{
			return this.props.id;
		}

		isEmpty()
		{
			return !isTaskEmailValid(this.props.email);
		}

		isReadOnly()
		{
			return true;
		}

		isRequired()
		{
			return false;
		}

		validate()
		{
			return true;
		}

		isValid()
		{
			return true;
		}

		hasUploadingFiles()
		{
			return false;
		}

		render()
		{
			const {
				email,
				testId = 'task-email',
				style = {},
			} = this.props;

			if (!isTaskEmailValid(email))
			{
				return View({ testId, style: { display: 'none' } });
			}

			return View(
				{
					testId,
					style,
				},
				this.renderHeader(email, testId),
				this.renderSender(email, testId),
				this.renderMessage(email, testId),
			);
		}

		// inAppUrl.open() returns false on success paths as well and reports its own failures,
		// so only a throw from the platform call is left to report here
		async openEmail(link)
		{
			try
			{
				await inAppUrl.open(link);
			}
			catch
			{
				toast.showErrorToast({
					message: Loc.getMessage('TASKSMOBILE_LAYOUT_TASK_FIELDS_EMAIL_OPEN_ERROR'),
				});
			}
		}

		renderHeader(email, testId)
		{
			return View(
				{
					testId: `${testId}-header`,
					style: {
						flexDirection: 'row',
						alignItems: 'center',
					},
				},
				Text5({
					testId: `${testId}-title`,
					text: Loc.getMessage('TASKSMOBILE_LAYOUT_TASK_FIELDS_EMAIL_TITLE'),
					color: Color.base3,
					numberOfLines: 1,
					ellipsize: 'end',
					style: { flex: 1 },
				}),
				Text5({
					testId: `${testId}-date`,
					text: formatEmailDate(email.dateTs),
					color: Color.base3,
					numberOfLines: 1,
					ellipsize: 'end',
					style: {
						flexShrink: 1,
						marginLeft: Indent.L.toNumber(),
					},
				}),
			);
		}

		// copyToClipboard() shows the user both the success and the refusal itself, and rethrows what
		// it has already reported: the field only keeps that rejection from surfacing a second time
		async copySenderAddress(address)
		{
			await copy
				.copyToClipboard(address, Loc.getMessage('TASKSMOBILE_LAYOUT_TASK_FIELDS_EMAIL_ADDRESS_COPIED'))
				.catch(() => null);
		}

		renderSender(email, testId)
		{
			const address = senderEmailAddress(email.from);

			return View(
				{
					testId: `${testId}-sender-row`,
					onLongClick: address ? () => this.copySenderAddress(address) : undefined,
					style: {
						flexDirection: 'row',
						alignItems: 'center',
						marginTop: Indent.L.toNumber(),
					},
				},
				IconView({
					testId: `${testId}-sender-icon`,
					icon: Icon.PERSON,
					color: Color.accentMainPrimary,
					size: 24,
					style: { marginRight: Indent.M.toNumber() },
				}),
				Text4({
					testId: `${testId}-sender`,
					text: email.from || '',
					color: Color.base1,
					numberOfLines: 1,
					ellipsize: 'end',
					style: { flex: 1 },
				}),
			);
		}

		renderMessage(email, testId)
		{
			return View(
				{
					testId: `${testId}-message-row`,
					style: {
						flexDirection: 'row',
						// two lines of text next to the icon: centring would sink it between subject and preview
						alignItems: 'flex-start',
						marginTop: Indent.L.toNumber(),
					},
				},
				IconView({
					testId: `${testId}-message-icon`,
					icon: Icon.MAIL,
					color: Color.accentMainPrimary,
					size: 24,
					style: { marginRight: Indent.M.toNumber() },
				}),
				View(
					{ style: { flex: 1 } },
					View(
						{
							testId: `${testId}-subject-container`,
							onClick: () => this.openEmail(email.link),
						},
						Text4({
							testId: `${testId}-subject`,
							text: getEmailTitle(email.title),
							color: Color.base1,
							numberOfLines: 1,
							ellipsize: 'end',
						}),
					),
					Text5({
						testId: `${testId}-preview`,
						text: email.preview || '',
						color: Color.base3,
						numberOfLines: 1,
						ellipsize: 'end',
					}),
				),
			);
		}
	}

	/** @type {function(EmailFieldProps): EmailFieldClass} */
	const EmailField = (props) => new EmailFieldClass(props);

	module.exports = {
		EmailField,
		EmailFieldClass,
	};
});
