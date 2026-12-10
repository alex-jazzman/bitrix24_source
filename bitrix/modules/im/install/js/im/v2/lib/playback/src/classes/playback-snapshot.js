import { type ImModelFile } from 'im.v2.model';

export type RecordAddress = {
	messageId: string | number,
	fileId: string | number,
};

export const getRecordKey = ({ messageId, fileId }: RecordAddress): string => {
	return `${messageId}:${fileId}`;
};

export type PlaybackTrack = {
	fileId: string,
	src: string,
	messageId: string | number,
	scope: string,
	dialogId: string,
	chatId: number,
	authorId: number,
	authorName: string,
	fileName: string,
	isVideoNote: boolean,
	isVoiceNote: boolean,
	status: string,
	waveformIndex: number | null,
};

export type TrackSource = {
	file: ImModelFile,
	src: string,
	messageId: string | number,
	scope: string,
	dialogId: string,
	authorId: number,
	waveformIndex: number | null,
};

// The download policy takes a video note's urlDownload away but keeps watching it through urlShow
export const getRecordSource = (file: ImModelFile): string => {
	if (file.isVideoNote)
	{
		return file.urlShow || file.urlDownload;
	}

	return file.urlDownload;
};

export const buildPlaybackTrack = (source: TrackSource): PlaybackTrack => {
	const { file, src, messageId, scope, dialogId, authorId, waveformIndex } = source;

	return {
		fileId: file.id,
		src,
		messageId,
		scope,
		dialogId,
		chatId: file.chatId,
		authorId,
		authorName: file.authorName,
		fileName: file.name,
		isVideoNote: file.isVideoNote,
		isVoiceNote: file.isVoiceNote,
		status: file.status,
		waveformIndex,
	};
};

export class PlaybackSnapshot
{
	fileId: string;
	src: string;
	messageId: string | number;
	scope: string;
	dialogId: string;
	chatId: number;
	authorId: number;
	authorName: string;
	fileName: string;
	isVideoNote: boolean;
	isVoiceNote: boolean;
	status: string;
	waveformIndex: number | null;
	duration: number | null = null;

	constructor(track: PlaybackTrack)
	{
		this.fileId = track.fileId;
		this.src = track.src;
		this.messageId = track.messageId;
		this.scope = track.scope;
		this.dialogId = track.dialogId;
		this.chatId = track.chatId;
		this.authorId = track.authorId;
		this.authorName = track.authorName;
		this.fileName = track.fileName;
		this.isVideoNote = track.isVideoNote;
		this.isVoiceNote = track.isVoiceNote;
		this.status = track.status;
		this.waveformIndex = track.waveformIndex;
	}
}
