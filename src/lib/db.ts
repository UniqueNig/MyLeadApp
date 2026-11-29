import mongoose from "mongoose";

import { getAppEnv } from "@/lib/env";

type MongooseCache = {
  connection: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
};

declare global {
  // Keep one connection across development hot reloads.
  var __leadOutreachMongoose: MongooseCache | undefined;
}

const cache = (globalThis.__leadOutreachMongoose ??= {
  connection: null,
  promise: null,
});

export async function connectToDatabase() {
  if (cache.connection?.connection.readyState === 1) {
    return cache.connection;
  }

  const { MONGODB_URI } = getAppEnv();
  if (!MONGODB_URI) {
    throw new Error("MONGODB_URI is not configured.");
  }

  if (cache.connection?.connection.readyState === 0) {
    cache.promise = null;
  }

  cache.promise ??= mongoose
    .connect(MONGODB_URI, { serverSelectionTimeoutMS: 10_000 })
    .then((connection) => connection)
    .catch((error: unknown) => {
      cache.promise = null;
      throw error;
    });

  cache.connection = await cache.promise;
  return cache.connection;
}
