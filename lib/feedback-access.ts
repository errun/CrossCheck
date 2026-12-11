const adminUsername = "rfpai";

export function feedbackAdminPassword() {
  const password = process.env.RFPAI_FEEDBACK_ADMIN_PASSWORD;
  return password && password.length >= 24 ? password : null;
}

export async function canReadFeedback(header: string | null) {
  const password = feedbackAdminPassword();
  if (!password || !header || header.length > 1024) return false;

  const match = /^Basic ([A-Za-z0-9+/]+={0,2})$/i.exec(header);
  if (!match) return false;

  let credentials: string;
  try {
    credentials = atob(match[1]);
  } catch {
    return false;
  }

  const encode = new TextEncoder();
  const [actual, expected] = await Promise.all([
    crypto.subtle.digest("SHA-256", encode.encode(credentials)),
    crypto.subtle.digest("SHA-256", encode.encode(adminUsername + ":" + password)),
  ]);
  const left = new Uint8Array(actual);
  const right = new Uint8Array(expected);
  let difference = 0;
  for (let i = 0; i < left.length; i++) difference |= left[i] ^ right[i];
  return difference === 0;
}
