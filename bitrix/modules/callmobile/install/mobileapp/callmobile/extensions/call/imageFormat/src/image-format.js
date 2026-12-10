/**
 * @module call/imageFormat/src/image-format
 */
jn.define('call/imageFormat/src/image-format', (require, exports, module) => {
	const MIN_WEBP_IOS_VERSION = [5, 6, 77];

	function parseVersion(appVersion)
	{
		if (typeof appVersion !== 'string')
		{
			return null;
		}

		const [versionToken] = appVersion.trim().split(/\s+/);
		const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(versionToken);
		if (!match)
		{
			return null;
		}

		const version = match.slice(1).map(Number);

		return version.every(Number.isSafeInteger) ? version : null;
	}

	function isVersionGreaterThanOrEqual(version, minimumVersion)
	{
		for (let index = 0; index < minimumVersion.length; index++)
		{
			if (version[index] !== minimumVersion[index])
			{
				return version[index] > minimumVersion[index];
			}
		}

		return true;
	}

	function getImageExtension(platform, appVersion)
	{
		if (platform === 'android')
		{
			return 'webp';
		}

		if (platform !== 'ios')
		{
			return 'png';
		}

		const version = parseVersion(appVersion);
		if (!version)
		{
			return 'png';
		}

		return isVersionGreaterThanOrEqual(version, MIN_WEBP_IOS_VERSION) ? 'webp' : 'png';
	}

	module.exports = { getImageExtension };
});
