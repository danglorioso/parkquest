/** Whether a value has the shape of a Clerk user ID, such as "user_2abc123". */
export const isUserId = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 255 && /^user_[A-Za-z0-9]+$/.test(value);
