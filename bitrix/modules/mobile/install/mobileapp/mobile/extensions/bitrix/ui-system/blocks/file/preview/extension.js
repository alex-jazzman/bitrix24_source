/**
 * @module ui-system/blocks/file/preview
 */
jn.define('ui-system/blocks/file/preview', (require, exports, module) => {
	const { IconView } = require('ui-system/blocks/icon');
	const { DiskIcon } = require('assets/icons/disk');
	const { FileType } = require('assets/icons');
	const { Color, Component } = require('tokens');
	const { withCurrentDomain } = require('utils/url');
	const { SafeImage } = require('layout/ui/safe-image');
	const { transparent } = require('utils/color');
	const { PropTypes } = require('utils/validation');
	const { createTestIdGenerator } = require('utils/test');

	/**
	 * @param {FilePreviewProps} props
	 * @return {View}
	 */
	function FilePreview(props)
	{
		PropTypes.validate(FilePreview.propTypes, props, 'FilePreview');

		const getTestId = createTestIdGenerator({ context: { props } });
		const size = props.size ?? 40;
		const isVideo = props.type === FileType.VIDEO;
		const onClick = props.onClick ?? null;

		return View(
			{
				testId: getTestId(),
				style: {
					position: 'relative',
					width: size,
					height: size,
				},
			},
			SafeImage({
				withShimmer: true,
				style: {
					width: size,
					height: size,
					borderRadius: Component.elementSCorner.toNumber(),
					borderColor: transparent(Color.base0.toHex(), 0.12),
					borderWidth: 1,
				},
				wrapperStyle: {
					position: 'absolute',
					top: 0,
					left: 0,
				},
				resizeMode: 'cover',
				uri: withCurrentDomain(props.previewUrl),
				clickable: Boolean(onClick),
				onClick,
			}),
			isVideo && View(
				{
					style: {
						bottom: 3,
						right: 3,
						position: 'absolute',
					},
					onClick,
				},
				IconView({
					testId: getTestId('video-icon'),
					size: 8,
					color: null,
					icon: DiskIcon.PLAY_FILLED,
				}),
			),
		);
	}

	FilePreview.propTypes = {
		testId: PropTypes.string.isRequired,
		previewUrl: PropTypes.string.isRequired,
		size: PropTypes.number,
		type: PropTypes.number,
		onClick: PropTypes.func,
	};

	module.exports = { FilePreview };
});
