/**
 * @module calendar/in-app-url/routes
 */
jn.define('calendar/in-app-url/routes', (require, exports, module) => {
	const { Loc } = require('loc');
	const { requireLazy } = require('require-lazy');
	const { openPortalPage } = require('in-app-url/portal-page');
	const { runAction } = require('rest/transport');
	const { showErrorToast } = require('toast');
	const { Type } = require('type');

	const GET_EVENT_BY_MESSAGE_ACTION = 'calendarmobile.event.getEventByMessageId';
	const MESSAGE_ID_PATTERN = /^\d+$/;
	const EVENT_NOT_FOUND_CODE = 'EVENT_NOT_FOUND';

	/**
	 * @param {InAppUrl} inAppUrl
	 */
	module.exports = (inAppUrl) => {
		// EVENT_ID routes stay declared before the MID ones: a link that already carries the event
		// keeps opening the card without asking the server
		inAppUrl.register('/company/personal/user/:userId/calendar/\\?EVENT_ID=:eventId(?:&EVENT_DATE=:eventDate)?', eventOpenHandler)
			.name('calendar:event:user');
		inAppUrl.register('/workgroups/group/:groupId/calendar/\\?EVENT_ID=:eventId(?:&EVENT_DATE=:eventDate)?', eventOpenHandler)
			.name('calendar:event:group');
		inAppUrl.register('/contacts/personal/user/:userId/calendar/\\?EVENT_ID=:eventId(?:&EVENT_DATE=:eventDate)?', eventOpenHandler)
			.name('calendar:event:extranet:user');
		inAppUrl.register('/calendar/\\?EVENT_ID=:eventId(?:&EVENT_DATE=:eventDate)?', eventOpenHandler)
			.name('calendar:event:company');
		inAppUrl.addRoute('/company/personal/user/:userId/calendar/\\?MID=:messageId')
			.handler(eventOpenByMessageHandler)
			.name('calendar:event:message:user');
		inAppUrl.addRoute('/workgroups/group/:groupId/calendar/\\?MID=:messageId')
			.handler(eventOpenByMessageHandler)
			.name('calendar:event:message:group');
		inAppUrl.addRoute('/contacts/personal/user/:userId/calendar/\\?MID=:messageId')
			.handler(eventOpenByMessageHandler)
			.name('calendar:event:message:extranet:user');
		inAppUrl.addRoute('/calendar/\\?MID=:messageId')
			.handler(eventOpenByMessageHandler)
			.name('calendar:event:message:company');
		inAppUrl.register('calendar/ics/\\?EVENT_ID=:eventId', downloadIcsHandler)
			.name('calendar:event:ics');
	};

	const eventOpenHandler = async (params, { queryParams, url }) => {
		const eventParams = {};
		const resolveParams = ['EVENT_ID', 'EVENT_DATE'];
		resolveParams.forEach((param) => {
			const value = queryParams[param];
			if (value)
			{
				eventParams[param] = value;
			}
		});

		const { Entry } = await requireLazy('calendar:entry');

		void Entry.openEventViewForm({
			eventId: Number(eventParams.EVENT_ID),
			eventDate: eventParams.EVENT_DATE || '',
		});
	};

	const eventOpenByMessageHandler = async (_, { queryParams, url, context }) => {
		const messageId = parseMessageId(queryParams.MID);
		const lookup = messageId === null ? {} : await resolveEventByMessage(messageId);

		// the portal page would answer the very same refusal, so the link says it right here
		if (lookup.notAvailable)
		{
			showErrorToast(
				{ message: Loc.getMessage('M_CALENDAR_IN_APP_URL_EVENT_NOT_AVAILABLE') },
				context?.parentWidget,
			);

			return;
		}

		const opened = lookup.eventParams ? await openEventView(lookup.eventParams) : false;
		if (!opened)
		{
			openPortalPage(url, context);
		}
	};

	/**
	 * A link carries the message id as plain decimal digits, so the raw value is checked instead of
	 * its Number(): 0x2A, 4e1, "+42" and 1e21 all pass Number.isInteger and would reach the server.
	 *
	 * @param {?string} rawMessageId
	 * @return {?number}
	 */
	const parseMessageId = (rawMessageId) => {
		if (!MESSAGE_ID_PATTERN.test(rawMessageId ?? ''))
		{
			return null;
		}

		const messageId = Number(rawMessageId);

		return Number.isSafeInteger(messageId) && messageId > 0 ? messageId : null;
	};

	/**
	 * Three outcomes the caller tells apart: params of the event to open, a refusal by the event
	 * itself, and everything else — a failure the portal page still has a chance to survive.
	 *
	 * @param {number} messageId
	 * @return {Promise<{eventParams?: ?{eventId: number, eventDate?: string}, notAvailable?: boolean}>}
	 */
	const resolveEventByMessage = async (messageId) => {
		try
		{
			const response = await runAction(GET_EVENT_BY_MESSAGE_ACTION, {
				data: { messageId },
			});

			return { eventParams: toEventViewParams(response?.data) };
		}
		catch (error)
		{
			if (isEventNotFound(error))
			{
				return { notAvailable: true };
			}

			console.error('calendar/in-app-url: unable to resolve the event by its message', error);

			return {};
		}
	};

	/**
	 * The event is deleted or invisible to the user. The transport already prints such an answer
	 * itself, so reporting it as a failure once more buries the refusals that do need looking into.
	 *
	 * @param {?{errors?: Array<{code?: string}>}} error
	 * @return {boolean}
	 */
	const isEventNotFound = (error) => Boolean(
		error?.errors?.some(({ code }) => code === EVENT_NOT_FOUND_CODE),
	);

	/**
	 * @param {?{eventId?: number|string, eventDate?: string}} [data]
	 * @return {?{eventId: number, eventDate?: string}}
	 */
	const toEventViewParams = (data) => {
		const eventId = Number(data?.eventId);
		if (!Number.isInteger(eventId) || eventId <= 0)
		{
			return null;
		}

		// the date keys a single instance of a series, so anything but a filled string is dropped
		// the same way an unconfirmed id is
		const eventDate = data?.eventDate;

		return Type.isStringFilled(eventDate)
			? { eventId, eventDate }
			: { eventId };
	};

	/**
	 * @param {{eventId: number, eventDate?: string}} eventParams
	 * @return {Promise<boolean>}
	 */
	const openEventView = async (eventParams) => {
		try
		{
			const { Entry } = await requireLazy('calendar:entry');

			await Entry.openEventViewForm(eventParams);

			return true;
		}
		catch (error)
		{
			console.error('calendar/in-app-url: unable to open the event card', error);

			return false;
		}
	};

	const downloadIcsHandler = ({ eventId }) => (
		BXMobileApp.Events.postToComponent('calendar::event::ics', { eventId })
	);
});
