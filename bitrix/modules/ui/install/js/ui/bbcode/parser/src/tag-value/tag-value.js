// Tag values both conversion directions agree on.
export const CODE_LANGUAGE_REGEX = /^[\w#+.-]{1,32}$/;
export const CELL_SPAN_REGEX = /^[1-9]\d{0,3}$/;
export const IMAGE_SIZE_REGEX = /^[1-9]\d{0,4}$/;
// The tokenizer strips one such pair of quotes from a tag value.
export const WRAPPING_QUOTES_REGEX = /^["'].*["']$/;
