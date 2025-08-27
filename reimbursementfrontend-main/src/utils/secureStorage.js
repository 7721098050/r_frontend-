import CryptoJS from "crypto-js";
import { openDB } from "idb";

// This is a placeholder secret key. In a real application, this should be
// an environment variable or loaded securely.
const SECRET_KEY = "c02d8215de90df52a29aacd73ec9d78743f5f793fbc6fbafb5d7249298905dbb";
let memoryStore = { user: null, token: null };

async function openSecureDB() {
  return await openDB("SecureAppDB", 1, {
    upgrade(db) {
      if (!db.objectStoreNames.contains("secureStore")) {
        db.createObjectStore("secureStore");
      }
    },
  });
}

// Save data to both in-memory cache and IndexedDB
export async function saveSecure(key, value) {
  memoryStore[key] = value;
  try {
    const encrypted = CryptoJS.AES.encrypt(JSON.stringify(value), SECRET_KEY).toString();
    const db = await openSecureDB();
    await db.put("secureStore", encrypted, key);
  } catch (error) {
    console.error(`Failed to save data for key '${key}' securely:`, error);
  }
}

// Load data from IndexedDB and cache it in memory
export async function loadSecure(key) {
  if (memoryStore[key]) {
    return memoryStore[key];
  }
  try {
    const db = await openSecureDB();
    const encrypted = await db.get("secureStore", key);
    if (encrypted) {
      const bytes = CryptoJS.AES.decrypt(encrypted, SECRET_KEY);
      memoryStore[key] = JSON.parse(bytes.toString(CryptoJS.enc.Utf8));
    }
  } catch (error) {
    console.error(`Failed to load data for key '${key}' securely:`, error);
    memoryStore[key] = null;
  }
  return memoryStore[key];
}

// Clears all data from secure storage (IndexedDB)
export async function clearSecureData() {
  memoryStore = { user: null, token: null };
  try {
    const db = await openSecureDB();
    await db.clear("secureStore");
  } catch (error) {
    console.error("Failed to clear secure storage:", error);
  }
}

// A utility function to load both user and token at once
export async function getStoredAuth() {
  const user = await loadSecure("user");
  const token = await loadSecure("token");
  return { user, token };
}
