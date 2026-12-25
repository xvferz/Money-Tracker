import * as Crypto from 'expo-crypto';
import { generateUUID } from './id';

export async function createPinHash(pin: string): Promise<{ hash: string; salt: string }> {
  const salt = generateUUID();
  const hash = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${salt}:${pin}`
  );
  return { hash, salt };
}

export async function verifyPin(pin: string, expectedHash: string, salt: string): Promise<boolean> {
  if (!expectedHash || !salt) return false;
  const computed = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${salt}:${pin}`
  );
  return computed === expectedHash;
}
