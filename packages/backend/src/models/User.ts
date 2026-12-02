import {
  prop,
  getModelForClass,
  type Ref,
  index,
  pre,
  modelOptions,
  Severity,
} from '@typegoose/typegoose';
import mongoose, { Types } from 'mongoose';
import type { PostSection } from '@models/Post';
import type { PasswordHashParams } from '@utils/password';
import { USER_MAX_AVATAR_LENGTH, USER_MAX_BIO_LENGTH } from '@constants/index';

export interface UserTemplate {
  sections: PostSection[];
  tags: string[];
  title: string;
  /** When the template was last written, so a client holding a draft of its own
   * can tell which of the two is the newer one. Absent on templates last saved
   * before it started being stamped. */
  updatedAt?: Date;
}

export interface PopulatedAuthor extends Pick<User, 'login' | 'avatar'> {
  _id: Types.ObjectId;
}

export function normalizeLogin(login: string) {
  return login.trim();
}

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

@index({ login: 1 }, { unique: true, background: true })
@index({ email: 1 }, { unique: true, background: true })
@pre<User>('save', function normalizeUserFields() {
  if (this.login) {
    this.login = normalizeLogin(this.login);
  }
  if (this.email) {
    this.email = normalizeEmail(this.email);
  }
})
@modelOptions({
  schemaOptions: {
    timestamps: true,
    toJSON: {
      versionKey: false,
    },
  },
})
export class User {
  @prop({ required: true })
  public login!: string;

  @prop({ required: true })
  public email!: string;

  @prop({ required: true })
  public hash!: string;

  /** A path under `/uploads`, written by the avatar endpoint. Rows created
   * before avatars were downloaded still hold an absolute third party url,
   * which the pattern keeps accepting so they survive an unrelated update. */
  @prop({
    match: [/^(https?:\/\/|\/uploads\/)/, '{VALUE} is not an url'],
    maxlength: USER_MAX_AVATAR_LENGTH,
    default: '',
  })
  public avatar!: string;

  @prop({ maxlength: USER_MAX_BIO_LENGTH, default: '' })
  public bio!: string;

  /** video files start muted as they scroll into view.
   * Absent on accounts created before the setting existed, which read it as on. */
  @prop({ default: true })
  public autoplayVideos!: boolean;

  @prop({ required: true })
  public salt!: string;

  /** How `hash` was derived, absent on users created before it was stored
   * This allows users to gradually migrate to the new hashParams
   */
  @prop({
    allowMixed: Severity.ALLOW,
    type: () => mongoose.Schema.Types.Mixed,
  })
  public hashParams?: PasswordHashParams;

  @prop({ default: 0 })
  public rating!: number;

  @prop({ default: 0 })
  public followersAmount!: number;

  @prop({ type: () => String, default: [] })
  public tagsFollowed!: string[];

  @prop({ type: () => String, default: [] })
  public tagsIgnored!: string[];

  @prop({ ref: () => User, default: [] })
  public usersFollowed!: Ref<User>[];

  @prop({
    default: {
      title: '',
      tags: [],
      sections: [],
    },
    allowMixed: Severity.ALLOW,
    type: () => mongoose.Schema.Types.Mixed,
  })
  public template!: UserTemplate;

  @prop()
  public createdAt!: Date;

  /** When the user last signed in, absent for users who never signed in since
   * it started being tracked */
  @prop()
  public lastLoginAt?: Date;
}

export function isUserFollowed(
  usersFollowed: Types.ObjectId[] | undefined,
  id: string,
): boolean {
  if (!usersFollowed) {
    return false;
  }

  return usersFollowed.some((el) => el.toString() === id);
}

export function isAuthorPopulated(
  author: Types.ObjectId | PopulatedAuthor,
): author is PopulatedAuthor {
  return (
    author != null &&
    typeof author === 'object' &&
    !(author instanceof Types.ObjectId)
  );
}

export const UserModel = getModelForClass(User);
