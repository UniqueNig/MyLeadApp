import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { loadEnvConfig } from "@next/env";
import { emitKeypressEvents } from "node:readline";
import process from "node:process";

loadEnvConfig(process.cwd());

function readHidden(prompt) {
  const input = process.stdin;
  const output = process.stdout;
  if (!input.isTTY || typeof input.setRawMode !== "function") {
    throw new Error("Run this command in an interactive terminal.");
  }

  emitKeypressEvents(input);
  const previousRawMode = input.isRaw ?? false;

  return new Promise((resolve, reject) => {
    let value = "";

    function cleanup() {
      input.off("keypress", onKeypress);
      input.setRawMode(previousRawMode);
      input.pause();
      output.write("\n");
    }

    function onKeypress(character, key = {}) {
      if (key.ctrl && key.name === "c") {
        cleanup();
        reject(new Error("Password setup was cancelled."));
        return;
      }
      if (key.name === "return" || key.name === "enter") {
        cleanup();
        resolve(value);
        return;
      }
      if (key.name === "backspace") {
        value = Array.from(value).slice(0, -1).join("");
        return;
      }
      if (!key.ctrl && !key.meta && character) value += character;
    }

    output.write(prompt);
    input.setRawMode(true);
    input.resume();
    input.on("keypress", onKeypress);
  });
}

async function main() {
  const mongoUri = process.env.MONGODB_URI?.trim();
  if (!mongoUri) {
    throw new Error("MONGODB_URI is missing. Add it to .env.local first.");
  }

  const password = await readHidden("New owner password (12–72 UTF-8 bytes): ");
  const confirmation = await readHidden("Confirm new owner password: ");
  const passwordBytes = Buffer.byteLength(password, "utf8");
  if (password !== confirmation) {
    throw new Error("The passwords did not match. No database change was made.");
  }
  if (passwordBytes < 12 || passwordBytes > 72) {
    throw new Error(
      "Use a password between 12 and 72 UTF-8 bytes. No database change was made.",
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10_000 });
  const credentials = mongoose.connection.collection("owner_credentials");
  await credentials.createIndex({ key: 1 }, { unique: true });
  const now = new Date();
  await credentials.updateOne(
    { key: "owner" },
    {
      $set: { passwordHash, updatedAt: now },
      $setOnInsert: { key: "owner", createdAt: now },
    },
    { upsert: true },
  );

  console.log("Owner password hash saved to MongoDB. Plaintext was not stored.");
}

main()
  .catch((error) => {
    console.error(
      error instanceof Error
        ? error.message
        : "Password setup failed. Check the local MongoDB connection and try again.",
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
