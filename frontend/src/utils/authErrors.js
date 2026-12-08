
export function getAuthErrorMessage(err, mode = 'login') {
  const status = err.response?.status;
  const detail = err.response?.data?.detail;

  // Login failures should not reveal whether an email exists.
  if (mode === 'login' && status === 401) {
    return 'Invalid email or password. Please try again.';
  }

  if (mode === 'register' && status === 409) {
    return 'An account with this email already exists. Please login instead.';
  }

  // FastAPI/Pydantic validation errors.
  if (Array.isArray(detail)) {
    return detail.map((item) => {
      const field = item.loc?.at(-1);

      if (field === 'email') {
        return 'Please enter a valid email address.';
      }

      if (field === 'password') {
        const message = item.msg || '';

        if (message.toLowerCase().includes('uppercase')) {
          return 'Password must contain an uppercase letter.';
        }
        if (message.toLowerCase().includes('lowercase')) {
          return 'Password must contain a lowercase letter.';
        }
        if (message.toLowerCase().includes('number')) {
          return 'Password must contain a number.';
        }
        if (message.toLowerCase().includes('special')) {
          return 'Password must contain a special character.';
        }

        return message.replace(/^Value error,\s*/i, '');
      }

      if (field === 'full_name') {
        return 'Please enter a valid full name.';
      }

      return item.msg || 'Please check your input.';
    }).join(' ');
  }

  if (typeof detail === 'string') {
    return detail;
  }

  if (!err.response) {
    return 'Cannot connect to the server. Please check your connection.';
  }

  if (status >= 500) {
    return 'Server error. Please try again later.';
  }

  return mode === 'login'
    ? 'Unable to login. Please try again.'
    : 'Registration failed. Please try again.';
}


