import rootConfig from '../../../../../../playwright.config';

const baseURL = new URL(rootConfig.use?.baseURL ?? 'http://localhost');
// Chef 1.18 unit tests do not forward ignoreHTTPSErrors to the browser context.
if (baseURL.hostname.endsWith('.bx.lan'))
{
	baseURL.protocol = 'http:';
}

export default {
	...rootConfig,
	use: {
		...rootConfig.use,
		baseURL: baseURL.toString(),
	},
};
