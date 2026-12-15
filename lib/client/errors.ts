/** An error whose message is safe and useful to show to the user as is. */
export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserError";
  }
}

export function messageOf(e: unknown, fallback: string): string {
  if (e instanceof UserError) return e.message;
  return fallback;
}
