import { cookies } from 'next/headers';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { createUser, getUserByUsername, getUserById } from './db';

const SESSION_COOKIE = 'session';

// Simple in-memory session store (in production, use Redis or database)
const sessions = new Map<string, string>(); // sessionId -> userId

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function register(username: string, password: string): Promise<{ success: boolean; error?: string }> {
  const existing = getUserByUsername(username);
  if (existing) {
    return { success: false, error: 'Username already exists' };
  }

  const hashedPassword = await hashPassword(password);
  const userId = uuidv4();

  try {
    createUser(userId, username, hashedPassword);
    return { success: true };
  } catch {
    return { success: false, error: 'Failed to create user' };
  }
}

export async function login(username: string, password: string): Promise<{ success: boolean; error?: string; sessionId?: string }> {
  const user = getUserByUsername(username);
  if (!user) {
    return { success: false, error: 'Invalid credentials' };
  }

  const valid = await verifyPassword(password, user.password);
  if (!valid) {
    return { success: false, error: 'Invalid credentials' };
  }

  const sessionId = uuidv4();
  sessions.set(sessionId, user.id);

  return { success: true, sessionId };
}

export function logout(sessionId: string) {
  sessions.delete(sessionId);
}

export async function getSession(): Promise<{ userId: string; username: string } | null> {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get(SESSION_COOKIE)?.value;

  if (!sessionId) return null;

  const userId = sessions.get(sessionId);
  if (!userId) return null;

  const user = getUserById(userId);
  if (!user) return null;

  return { userId: user.id, username: user.username };
}

export function getSessionFromId(sessionId: string): string | null {
  return sessions.get(sessionId) || null;
}

export { SESSION_COOKIE };
