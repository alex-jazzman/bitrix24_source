import { Type } from 'main.core';

// eslint-disable-next-line no-control-regex
const AttributeWhitespaces = /[\u0000-\u0020\u00A0\u1680\u180E\u2000-\u2029\u205F\u3000]/g;
const HttpUrl = /^https?:\/\//i;
const MailtoUrl = /^mailto:/i;
const ProtocolRelativeUrl = /^\/\//;
const ExplicitScheme = /^[a-z][\d+.a-z-]*:/i;
const EncodedControlCharacter = /%(?:0[\da-f]|1[\da-f]|7f)/i;
const EmailAddress = /^[\p{L}=_0-9a-z+~'!$&*^`|#%/?{}-]+(?:\.[\p{L}=_0-9a-z+~'!$&*^`|#%/?{}-]+)*@(?:[\p{L}a-z0-9-]+\.)+[\p{L}a-z0-9-]{2,20}$/iu;

export class CheckListUrl
{
	static sanitize(url: string): string
	{
		if (!Type.isStringFilled(url))
		{
			return '';
		}

		const normalizedUrl = url.replaceAll(AttributeWhitespaces, '');
		if (MailtoUrl.test(normalizedUrl))
		{
			return url === normalizedUrl ? this.sanitizeMailtoUrl(url) : '';
		}

		return this.sanitizeHttpUrl(normalizedUrl);
	}

	static sanitizeMailtoUrl(url: string): string
	{
		const email = url.slice('mailto:'.length);
		const hasValidEmail = MailtoUrl.test(url)
			&& [...email].length <= 320
			&& EmailAddress.test(email)
			&& !EncodedControlCharacter.test(email)
		;

		return hasValidEmail ? url.replaceAll('?', '%3F').replaceAll('#', '%23') : '';
	}

	static sanitizeHttpUrl(url: string): string
	{
		const httpUrl = this.prepareHttpUrl(url);
		if (!httpUrl)
		{
			return '';
		}

		try
		{
			const parsedUrl = new URL(httpUrl);
			const hasAllowedProtocol = parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:';
			const hasValidHost = parsedUrl.hostname.includes('.') || parsedUrl.hostname === 'localhost';

			return hasAllowedProtocol && hasValidHost ? httpUrl : '';
		}
		catch
		{
			return '';
		}
	}

	static prepareHttpUrl(url: string): string
	{
		if (HttpUrl.test(url))
		{
			return url;
		}

		if (ProtocolRelativeUrl.test(url))
		{
			return `https:${url}`;
		}

		if (ExplicitScheme.test(url))
		{
			return '';
		}

		return `https://${url}`;
	}
}
