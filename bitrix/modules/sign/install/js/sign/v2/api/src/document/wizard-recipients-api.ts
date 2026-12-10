import { post } from '../request';

const ENDPOINT = 'sign.api_v1.B2e.Document.WizardRecipients';

export class WizardRecipientsApi
{
	preview(input)
	{
		return post(`${ENDPOINT}.preview`, input);
	}

	prepareHandOutOnly(input)
	{
		return post(`${ENDPOINT}.prepareHandOutOnly`, input);
	}

	run(input)
	{
		return post(`${ENDPOINT}.run`, input);
	}

	status(requestId)
	{
		return post(`${ENDPOINT}.status`, { requestId });
	}

	findByDocuments(documentIds)
	{
		return post(`${ENDPOINT}.findByDocuments`, { documentIds });
	}
}
