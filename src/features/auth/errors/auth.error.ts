export class PasswordHashingError extends Error {
  override readonly name = "PasswordHashingError";
}

export class SessionCreationError extends Error {
  override readonly name = "SessionCreationError";
}

export class AuthorizationError extends Error {
  override readonly name = "AuthorizationError";
}