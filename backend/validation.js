// Input validation shared by the API routes. Functions that validate return an error
// message for the client, or null when the input is acceptable.

const VALID_PRIORITIES = ['Low', 'Medium', 'High'];
const VALID_STATUSES = ['Todo', 'In Progress', 'Completed'];

// Fields a client may set. Only these names are ever placed into SQL text.
const TASK_FIELDS = ['title', 'description', 'priority', 'status', 'due_date'];

// Largest value of a PostgreSQL INTEGER column
const MAX_INT = 2147483647;

// Returns the number if value is a whole number from 1 to max, otherwise null
function parsePositiveInt(value, max = MAX_INT) {
  return /^[1-9]\d*$/.test(value) && Number(value) <= max ? Number(value) : null;
}

// PostgreSQL text cannot contain the NUL character; sending one makes the query fail
function hasNullChar(value) {
  return value.includes('\0');
}

// True only for a real calendar date written as YYYY-MM-DD (rejects e.g. 2026-02-30)
function isValidDateString(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }

  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function validateStatus(status) {
  return VALID_STATUSES.includes(status)
    ? null
    : `status must be one of: ${VALID_STATUSES.join(', ')}`;
}

function validatePriority(priority) {
  return VALID_PRIORITIES.includes(priority)
    ? null
    : `priority must be one of: ${VALID_PRIORITIES.join(', ')}`;
}

// Returns an error unless body is a JSON object holding only the allowed fields
function validateFields(body, allowed) {
  // body is undefined when the request was not sent as JSON
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return 'Request body must be a JSON object';
  }

  const unsupported = Object.keys(body).filter((key) => !allowed.includes(key));
  return unsupported.length > 0
    ? `Unsupported field(s): ${unsupported.join(', ')}. Allowed: ${allowed.join(', ')}`
    : null;
}

// Emails are stored and compared in this form, so case and stray spaces do not matter
function normalizeEmail(email) {
  return email.trim().toLowerCase();
}

function validateRegistration(body) {
  const error = validateFields(body, ['name', 'email', 'password']);
  if (error) return error;

  const { name, email, password } = body;

  if (typeof name !== 'string' || name.trim() === '' || hasNullChar(name)) {
    return 'name is required and must be a non-empty string';
  }
  if ([...name.trim()].length > 100) {
    return 'name must be 100 characters or fewer';
  }
  if (
    typeof email !== 'string' ||
    hasNullChar(email) ||
    normalizeEmail(email).length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(email))
  ) {
    return 'email must be a valid email address';
  }
  if (typeof password !== 'string' || [...password].length < 8) {
    return 'password must be at least 8 characters';
  }
  // bcrypt silently ignores anything beyond 72 bytes, and may stop at a NUL character
  if (Buffer.byteLength(password) > 72) {
    return 'password must be 72 bytes or fewer';
  }
  if (hasNullChar(password)) {
    return 'password contains an invalid character';
  }

  return null;
}

// Checks only that credentials were sent; whether they are right is decided by login
function validateLogin(body) {
  const error = validateFields(body, ['email', 'password']);
  if (error) return error;

  const { email, password } = body;
  const isText = (value) => typeof value === 'string' && value !== '' && !hasNullChar(value);

  return isText(email) && isText(password) ? null : 'email and password are required';
}

// Validates the body of a create request, or of an update when partial is true.
// A create requires title and treats null in any other field as "use the default".
// An update checks only the fields sent, where null clears description or due_date.
function validateTaskBody(body, { partial = false } = {}) {
  const fieldError = validateFields(body, TASK_FIELDS);
  if (fieldError) return fieldError;

  if (partial && Object.keys(body).length === 0) {
    return 'Request body must contain at least one field to update';
  }

  const { title, description, priority, status, due_date } = body;
  // Whether an optional field has a value that needs checking
  const provided = (field) => (partial ? field in body : body[field] != null);
  const orNull = partial ? ' or null' : '';

  if (!partial || 'title' in body) {
    if (typeof title !== 'string' || title.trim() === '') {
      return partial
        ? 'title must be a non-empty string'
        : 'title is required and must be a non-empty string';
    }
    // Spread counts characters as VARCHAR(255) does: an emoji is one, not two
    if ([...title.trim()].length > 255) {
      return 'title must be 255 characters or fewer';
    }
    if (hasNullChar(title)) {
      return 'title contains an invalid character';
    }
  }

  if (provided('description') && description !== null) {
    if (typeof description !== 'string') {
      return `description must be a string${orNull}`;
    }
    if (hasNullChar(description)) {
      return 'description contains an invalid character';
    }
  }

  if (provided('priority')) {
    const error = validatePriority(priority);
    if (error) return error;
  }

  if (provided('status')) {
    const error = validateStatus(status);
    if (error) return error;
  }

  if (
    provided('due_date') &&
    due_date !== null &&
    (typeof due_date !== 'string' || !isValidDateString(due_date))
  ) {
    return `due_date must be a valid date in YYYY-MM-DD format${orNull}`;
  }

  return null;
}

module.exports = {
  TASK_FIELDS,
  parsePositiveInt,
  hasNullChar,
  validateStatus,
  validatePriority,
  validateTaskBody,
  normalizeEmail,
  validateRegistration,
  validateLogin,
};
