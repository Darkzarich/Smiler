import { millisecondsToMinutes } from 'date-fns';
import {
  COMMENT_MAX_BODY_LENGTH,
  COMMENT_TIME_TO_UPDATE,
  POST_MAX_UPLOAD_IMAGE_SIZE,
  POST_TIME_TO_UPDATE,
  POST_TITLE_MAX_LENGTH,
  USER_MAX_BIO_LENGTH,
  VOTE_LOOKUP_MAX_IDS,
} from '@constants/index';

export const ERRORS = {
  NOT_FOUND: 'Not Found',
  INVALID_REQUEST_DATA: 'The request contains invalid or malformed data',
  INVALID_ID: 'Must be a valid id: 24 hexadecimal characters',
  RESOURCE_CONFLICT: 'This operation conflicts with an existing resource',
  UNAUTHORIZED: 'Auth is required for this operation. Please sign in.',
  CSRF_INVALID: 'Invalid or missing CSRF token',

  AUTH_INVALID_CREDENTIALS: 'Invalid email or password',
  AUTH_FIELDS_REQUIRED: 'All fields must be filled.',
  AUTH_PASSWORD_TOO_SHORT: 'Password length must be not less than 6',
  AUTH_LOGIN_WRONG_LENGTH: 'Login length must be 3-15 symbols',
  AUTH_INVALID_EMAIL: 'Email must be valid',
  AUTH_PASSWORDS_NOT_EQUAL: "The passwords don't match",
  AUTH_CONFLICT: 'This email or login is already associated with an account',
  AUTH_EMAIL_ALREADY_EXISTS: 'This email is already registered',
  AUTH_LOGIN_ALREADY_EXISTS: 'This login is already taken',

  USER_NOT_FOUND: 'User is not found',
  USER_CANT_FOLLOW_OWN: 'You cannot follow yourself',
  USER_CANT_FOLLOW_ALREADY_FOLLOWED: 'You cannot follow the same author twice',
  USER_CANT_UNFOLLOW_NOT_FOLLOWED: "You're not following this author",
  USER_CANT_UNFOLLOW_OWN: 'You cannot unfollow yourself',
  USER_AVATAR_INVALID: 'Invalid avatar image url',
  USER_AVATAR_URL_REQUIRED: 'Avatar image url is required',
  USER_UPDATE_FIELD_INVALID: 'User update fields must be strings',
  USER_UPDATE_AUTOPLAY_INVALID: 'Autoplay must be on or off',
  USER_BIO_MAX_LENGTH_EXCEEDED: `Bio can't be longer than ${USER_MAX_BIO_LENGTH} characters`,

  TARGET_IS_NOT_RATED: "It's not yet rated by the current user",
  VOTE_LOOKUP_IDS_REQUIRED: 'At least one id must be specified',
  VOTE_LOOKUP_TOO_MANY_IDS: `Can't look up more than ${VOTE_LOOKUP_MAX_IDS} ids at once`,
  AUTHOR_NOT_FOUND: 'Author is not found',

  COMMENT_SHOULD_NOT_BE_EMPTY: 'Comment should not be empty',
  COMMENT_PARENT_COMMENT_NOT_FOUND: 'Parent commentary is not found',
  COMMENT_NOT_FOUND: 'Comment is not found',
  COMMENT_CANT_RATE_OWN: 'Cannot rate your own comment',
  COMMENT_CANT_RATE_ALREADY_RATED:
    'Cannot rate a comment you have already rated',
  COMMENT_CANT_DELETE_NOT_OWN: 'You can delete only your own comments',
  COMMENT_CANT_EDIT_NOT_OWN: 'You can edit only your own comments',
  COMMENT_CANT_EDIT_WITH_REPLIES:
    'You cannot edit a comment if someone already replied to it',
  COMMENT_CAN_EDIT_WITHIN_TIME: `You can update comment only within the first ${millisecondsToMinutes(COMMENT_TIME_TO_UPDATE)} min`,
  COMMENT_CAN_DELETE_WITHIN_TIME: `You can delete comment only within the first ${millisecondsToMinutes(COMMENT_TIME_TO_UPDATE)} min`,
  COMMENT_LIMIT_PARAM_EXCEEDED: "Limit can't be more than 30",
  COMMENT_BODY_MAX_LENGTH_EXCEEDED: `Comment body can't be longer than ${COMMENT_MAX_BODY_LENGTH} characters`,

  POST_NOT_FOUND: 'Post is not found',
  POST_LIMIT_PARAM_EXCEEDED: "Limit can't be more than 15",
  POST_CANT_DELETE_NOT_OWN_POST: 'You can delete only your own posts',
  POST_CANT_DELETE_WITH_COMMENTS: 'You cannot delete post with comments',
  POST_CAN_DELETE_WITHIN_TIME: `You can delete post only within the first ${millisecondsToMinutes(POST_TIME_TO_UPDATE)} min`,
  POST_CAN_EDIT_WITHIN_TIME: `You can edit post only within the first ${millisecondsToMinutes(POST_TIME_TO_UPDATE)} min`,
  POST_CANT_EDIT_NOT_OWN: 'You can edit only your own posts',
  POST_CANT_RATE_ALREADY_RATED: 'Cannot rate a post you have already rated',
  POST_CANT_RATE_OWN: 'Cannot rate your own post',
  POST_ID_REQUIRED: 'Post id must be specified',
  POST_TITLE_REQUIRED: 'Title is required',
  POST_TITLE_MAX_LENGTH_EXCEEDED: `Title can't be longer than ${POST_TITLE_MAX_LENGTH} characters`,
  POST_SECTIONS_REQUIRED: 'At least one section is required',
  POST_TAGS_REQUIRED: 'At least one tag is required',
  POST_TAG_INVALID: 'Tag must contain at least one letter or number',
  POST_MAX_TAGS_EXCEEDED: 'Exceeded max amount of tags',
  POST_TAG_MAX_LEN_EXCEEDED: 'Exceeded max length of a tag',
  POST_SECTIONS_MAX_EXCEEDED: 'Exceeded max amount of sections',
  POST_SECTIONS_MAX_LENGTH_EXCEEDED: 'Exceeded max length of a section',
  POST_UNSUPPORTED_SECTION_TYPE:
    'Unsupported section type. Supported types are: "text", "pic", "vid"',
  POST_TEXT_SECTION_CONTENT_REQUIRED: 'Text section content is required',
  POST_TEXT_SECTIONS_CONTENT_MAX_LENGTH_EXCEEDED:
    'Exceeded max length of text sections content',
  POST_PIC_SECTION_URL_REQUIRED: 'Picture URL is required',
  POST_PIC_SECTION_URL_INVALID: 'Invalid picture URL',
  POST_VIDEO_SECTION_URL_REQUIRED: 'Video link is required',
  POST_VIDEO_SECTION_URL_INVALID:
    'Video link must point to a supported video site or to an .mp4, .webm, .mov or .ogv file',
  POST_MAX_UPLOAD_IMAGE_SIZE_EXCEEDED: `Uploaded image is too large. Max allowed size is ${POST_MAX_UPLOAD_IMAGE_SIZE / 1024 / 1024}MB`,
  PAGINATION_INVALID_LIMIT: 'Limit must be a positive integer',
  PAGINATION_INVALID_OFFSET: 'Offset must be a non-negative integer',
  PAGINATION_INVALID_CURSOR: 'Cursor is malformed',
  PAGINATION_CURSOR_NOT_SUPPORTED:
    'This list cannot be paginated by cursor, use offset instead',
  PAGINATION_CURSOR_WITH_OFFSET: "Cursor and offset can't be used together",
  RATING_INVALID: 'Rating must be a valid number',
  POST_SEARCH_INVALID_DATE: 'Invalid date',
  POST_INVALID_ATTACHMENT_EXTENSION:
    'Invalid image attachment. Only jpg, jpeg, png, gif, webp, and avif are allowed.',
  POST_INVALID_ATTACHMENT_FORM:
    'The upload must contain one picture and no other fields.',
  UPLOAD_REQUEST_TOO_LARGE: 'The upload request is too large',

  EXTERNAL_IMAGE_URL_REQUIRED: 'An image url is required',
  EXTERNAL_IMAGE_URL_INVALID:
    'This image url cannot be downloaded. Use a public http or https link.',
  EXTERNAL_IMAGE_UNREACHABLE:
    'The image could not be downloaded from that url. Please try a different one.',
  EXTERNAL_IMAGE_NOT_AN_IMAGE:
    'That url did not return an image. Only jpg, jpeg, png, gif, webp, and avif are allowed.',
  EXTERNAL_IMAGE_TOO_MANY_REDIRECTS:
    'That url redirected too many times. Please use a direct link to the image.',

  SECTION_NOT_FOUND: 'Section with given hash is not found',
  SECTION_NOT_FILE:
    'This operation cannot be done because this section is not type of picture or not a file',
  TEMPLATE_CANT_SEE_NOT_OWN: 'Can see only your own template',
  TEMPLATE_CANT_SAVE_NOT_OWN: 'Can save template only for yourself',
};
