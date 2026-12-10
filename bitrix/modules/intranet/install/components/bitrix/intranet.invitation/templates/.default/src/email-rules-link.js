import { Event, Loc, Tag } from 'main.core';

const EMAIL_ALIAS_NOT_ALLOWED_ERROR_CODE = 'EMAIL_ALIAS_NOT_ALLOWED';
const HELPDESK_ARTICLE_CODE = '29308848';

export function createEmailRulesLink(error: ?{ code?: string }): ?HTMLElement
{
	if (error?.code !== EMAIL_ALIAS_NOT_ALLOWED_ERROR_CODE)
	{
		return null;
	}

	const link = Tag.render`
		<a href="#" class="ui-link ui-link-dashed" data-testid="invitation-email-rules-more">
			${Loc.getMessage('INTRANET_INVITE_DIALOG_EMAIL_RULES_MORE')}
		</a>
	`;
	Event.bind(link, 'click', (event) => {
		event.preventDefault();
		top.BX.Helper?.show(`redirect=detail&code=${HELPDESK_ARTICLE_CODE}`);
	});

	return link;
}
