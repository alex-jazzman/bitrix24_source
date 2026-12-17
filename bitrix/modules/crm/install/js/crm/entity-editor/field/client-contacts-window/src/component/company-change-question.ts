import { Loc, Text } from 'main.core';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';

export type CompanyChangeAnswer = 'all' | 'window' | null;

/**
 * The question on a change of the company when the card has contacts out of the block:
 * "Yes, unbind" - 'all', "Keep bound" - 'window', closed without a choice - null.
 */
export class CompanyChangeQuestion
{
	static ask(): Promise<CompanyChangeAnswer>
	{
		return new Promise((resolve) => {
			let isSettled = false;
			const settle = (answer: CompanyChangeAnswer): void => {
				if (isSettled)
				{
					return;
				}

				isSettled = true;
				resolve(answer);
			};

			// the text of the question describes the dialog: it is in the content container of the popup
			const popupId = `crm-client-contacts-window-company-change-${Text.getRandom().toLowerCase()}`;
			const messageBox = MessageBox.create({
				// the title goes to the popup as text, the message as markup
				title: Loc.getMessage('CRM_CLIENT_CONTACTS_WINDOW_COMPANY_CHANGE_TITLE'),
				message: Text.encode(Loc.getMessage('CRM_CLIENT_CONTACTS_WINDOW_COMPANY_CHANGE_TEXT') ?? ''),
				yesCaption: Loc.getMessage('CRM_CLIENT_CONTACTS_WINDOW_UNBIND_ALL'),
				noCaption: Loc.getMessage('CRM_CLIENT_CONTACTS_WINDOW_KEEP_INVISIBLE'),
				buttons: MessageBoxButtons.YES_NO,
				useAirDesign: true,
				onYes: () => {
					settle('all');

					return true;
				},
				onNo: () => {
					settle('window');

					return true;
				},
				popupOptions: {
					id: popupId,
					ariaDescribedBy: `popup-window-content-${popupId}`,
					// the focus leaves the search field of the company under the dialog
					focusTrap: { initialFocus: 'container' },
					closeIcon: true,
					closeByEsc: true,
					events: {
						onClose: () => settle(null),
					},
				},
			});
			messageBox.show();
		});
	}
}
