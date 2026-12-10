module.exports = {
	input: 'src/screenshoter.js',
	output: 'dist/screenshoter.bundle.js',
	namespace: 'BX.Landing',
	plugins: {
		resolve: true,
		custom: [
			{
				name: 'post-build-hacks',
				transform(code, id) {
					if (String(id).includes('html-to-image'))
					{
						code = String(code)
							.replace(/(fetch\(.*?)\)/ig, '$1, {mode: \'no-cors\'})')
							.replace(
								/let href = (.*)?;/,
								String.raw`
									var href = url;
									const portalOrigin = window.location.origin;
									const portalImagePath = BX.Type.isStringFilled(url) && url.startsWith(portalOrigin + '/')
										? url.slice(portalOrigin.length).split(/[?#]/, 1)[0]
										: '';
									const isPortalResizeImage = /^\/b\d+\/resize_cache\/\d+\/[a-f0-9]{32}\/v1\/common\//i
										.test(portalImagePath)
										&& /\.(?:svg|png|jpe?g|gif|webp)$/i.test(portalImagePath);

									if (
										isPortalResizeImage
										|| (
											BX.Type.isStringFilled(url)
											&& url.startsWith('http')
											&& !url.startsWith(portalOrigin)
											&& (
												url.endsWith('.svg')
												|| url.endsWith('.png')
												|| url.endsWith('.jpg')
												|| url.endsWith('.gif')
											)
										)
									)
									{
										url = BX.Uri.addParam('/bitrix/tools/landing/proxy.php', {
											sessid: BX.bitrix_sessid(),
											url: isPortalResizeImage ? encodeURIComponent(url) : url,
										});
									}
								`
							);
					}

					return {code};
				},
			},
		],
	},
	protected: true,
};