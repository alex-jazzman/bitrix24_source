import { Loc } from 'main.core';
import OldInvoiceWarningAlertContent from './old-invoice-warning';

export class OldInvoiceExportOnlyWarningAlertContent extends OldInvoiceWarningAlertContent
{
	getTitleText(): string
	{
		return Loc.getMessage('CRM_OLD_INVOICE_EXPORT_ONLY_WARNING_TITLE');
	}

	getText(): string
	{
		const replacements = {
			'[helpdeskLink]': '<a class="crm-old-layout-helpdesk-link">',
			'[/helpdeskLink]': '</a>',
		};

		const daysUntilDisable = this.getDaysUntilDisable();
		if (daysUntilDisable === 0)
		{
			return Loc.getMessage('CRM_OLD_INVOICE_EXPORT_ONLY_WARNING_TEXT_LESS_THAN_DAY', replacements);
		}
		const languageId = (Loc.getMessage('LANGUAGE_ID') || 'en').split('\uFEFF')[0] || 'en';
		const locale = languageId === 'kz' ? 'kk-KZ' : languageId;

		return Loc.getMessagePlural(
			'CRM_OLD_INVOICE_EXPORT_ONLY_WARNING_TEXT',
			daysUntilDisable,
			{
				...replacements,
				'#DAYS_UNTIL_DISABLE#': new Intl.NumberFormat(locale).format(daysUntilDisable),
			},
		);
	}

	getConfirmationMessage(): string
	{
		return Loc.getMessage('CRM_OLD_INVOICE_EXPORT_ONLY_CONFIRM_MESSAGE');
	}
}
