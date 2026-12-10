import { Type } from 'main.core';

const companyTitleFieldNames = [
	'RQ_COMPANY_NAME',
	'RQ_COMPANY_FULL_NAME',
	'RQ_NAME',
];
const maxCompanyTitleLength = 255;

function normalizeTitle(value): string
{
	if (!Type.isString(value))
	{
		return '';
	}

	return [...value.trim()].slice(0, maxCompanyTitleLength).join('');
}

export function getCompanyTitle(autocompleteData): string
{
	const fields = autocompleteData?.fields ?? {};
	for (const fieldName of companyTitleFieldNames)
	{
		const title = normalizeTitle(fields[fieldName]);
		if (title !== '')
		{
			return title;
		}
	}

	return normalizeTitle(autocompleteData?.title);
}

export function resolveCompanyTitle(
	currentTitle: string,
	autocompleteData,
	wasAutofilled: boolean,
): { isAutofilled: boolean, shouldUpdate: boolean, title: string }
{
	const title = getCompanyTitle(autocompleteData);
	const hasManualTitle = normalizeTitle(currentTitle) !== '' && !wasAutofilled;
	if (hasManualTitle)
	{
		return {
			isAutofilled: false,
			shouldUpdate: false,
			title: currentTitle,
		};
	}

	if (title !== '')
	{
		return {
			isAutofilled: true,
			shouldUpdate: true,
			title,
		};
	}

	return {
		isAutofilled: false,
		shouldUpdate: wasAutofilled && currentTitle !== '',
		title: '',
	};
}
