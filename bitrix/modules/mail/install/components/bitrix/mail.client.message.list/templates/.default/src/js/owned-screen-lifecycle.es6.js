export function destroyOwnedMailer(owner)
{
	const mailer = owner.mailer;
	if (!mailer)
	{
		return;
	}

	owner.mailer = null;
	mailer.destroy();
}
