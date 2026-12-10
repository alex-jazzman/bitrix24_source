import { Type } from 'main.core';

export function normalizeDiskFileInfo(info: Record<string, unknown>): Record<string, unknown>
{
	if (!Type.isPlainObject(info))
	{
		return info;
	}

	if (info.treatImageAsFile === true && info.isImage === true)
	{
		return { ...info, isImage: false };
	}

	if (!Type.isStringFilled(info.serverPreviewUrl) || Type.isStringFilled(info.previewUrl))
	{
		return info;
	}

	return {
		...info,
		previewUrl: info.serverPreviewUrl,
		previewWidth: info.serverPreviewWidth,
		previewHeight: info.serverPreviewHeight,
	};
}
