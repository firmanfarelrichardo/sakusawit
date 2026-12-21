import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCb);
const KEY_LENGTH = 64;

export async function hashPassword(plain: string): Promise<string> {
    const salt = randomBytes(16).toString('hex');
    const derived = (await scrypt(plain, salt, KEY_LENGTH)) as Buffer;
    return `scrypt$${salt}$${derived.toString('hex')}`;
}

export async function verifyPassword(plain: string, storedHash: string): Promise<boolean> {
    const parts = storedHash.split('$');
    if (parts.length !== 3 || parts[0] !== 'scrypt') {
        return false;
    }

    const [, salt, hexKey] = parts;
    const expected = Buffer.from(hexKey, 'hex');
    const actual = (await scrypt(plain, salt, expected.length)) as Buffer;

    if (expected.length !== actual.length) {
        return false;
    }

    return timingSafeEqual(expected, actual);
}
