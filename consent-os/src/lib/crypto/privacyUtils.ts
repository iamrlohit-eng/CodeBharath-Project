import crypto from 'crypto';

export const ERASED_PLACEHOLDER = '[ERASED]';

export function generateUserShaKey(userId: string): string {
  return crypto
    .createHash('sha256')
    .update(userId, 'utf8')
    .digest('hex')
    .slice(0, 12)
    .toUpperCase();
}

export function maskName(name: string): string {
  if (!name || name === ERASED_PLACEHOLDER) {
    return name;
  }

  return name.replace(/\S+/g, (part) =>
    part.length > 2 ? `${part.slice(0, 2)}${'*'.repeat(part.length - 2)}` : part
  );
}

export function maskEmail(email: string): string {
  if (!email || email === ERASED_PLACEHOLDER) {
    return email;
  }

  const atIndex = email.indexOf('@');
  if (atIndex <= 0) {
    return '**';
  }

  const localPart = email.slice(0, atIndex);
  const domainPart = email.slice(atIndex + 1);
  const visiblePrefix = localPart.slice(0, Math.min(2, localPart.length));

  return `${visiblePrefix}**@${domainPart}`;
}

export function maskPhone(phone: string): string {
  if (!phone || phone === ERASED_PLACEHOLDER) {
    return phone;
  }

  const trimmed = phone.trim();
  if (trimmed.length <= 4) {
    return `${trimmed.slice(0, 1)}**`;
  }

  return `${trimmed.slice(0, 2)}**${trimmed.slice(-2)}`;
}
