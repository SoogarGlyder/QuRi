import "server-only";
import mongoose, { type ConnectOptions } from "mongoose";

import { getDatabaseConfig, type DatabaseConfig } from "@/core/config/env";
import { DatabaseConnectionError } from "@/core/errors/database-connection-error";
import { EnvironmentValidationError } from "@/core/errors/environment-validation-error";
import { createLogger, serializeError, type Logger } from "@/core/observability/logger";

type MongooseInstance = typeof mongoose;

interface MongooseCache {
  connection: MongooseInstance | null;
  pendingConnection: Promise<MongooseInstance> | null;
  hasRegisteredListeners: boolean;
}

declare global {
  // eslint-disable-next-line no-var
  var mongooseCache: MongooseCache | undefined;
}

interface DatabaseConnectorDependencies {
  readonly mongooseInstance: MongooseInstance;
  readonly logger: Logger;
  readonly loadConfig: () => DatabaseConfig;
  readonly cache: MongooseCache;
}

function getGlobalCache(): MongooseCache {
  globalThis.mongooseCache ??= {
    connection: null,
    pendingConnection: null,
    hasRegisteredListeners: false,
  };

  return globalThis.mongooseCache;
}

function buildConnectOptions(config: DatabaseConfig): ConnectOptions {
  return {
    bufferCommands: false,
    autoIndex: !config.isProduction,
    maxPoolSize: config.maxPoolSize,
    serverSelectionTimeoutMS: config.serverSelectionTimeoutMs,
    socketTimeoutMS: config.socketTimeoutMs,
    ...(config.ipFamily !== undefined && { family: config.ipFamily }),
  };
}

export function createDatabaseConnector({
  mongooseInstance,
  logger,
  loadConfig,
  cache,
}: DatabaseConnectorDependencies): () => Promise<MongooseInstance> {
  function registerConnectionListeners(): void {
    if (cache.hasRegisteredListeners) return;

    const { connection } = mongooseInstance;

    connection.on("connected", () => {
      logger.info("MongoDB connection established.");
    });
    connection.on("error", (error: Error) => {
      logger.error("MongoDB connection error.", { error: serializeError(error) });
    });
    connection.on("disconnected", () => {
      logger.warn("MongoDB connection lost.");
    });

    cache.hasRegisteredListeners = true;
  }

  async function openConnection(): Promise<MongooseInstance> {
    try {
      const config = loadConfig();

      registerConnectionListeners();
      mongooseInstance.set("sanitizeFilter", true);

      logger.info("Opening new MongoDB connection.");

      return await mongooseInstance.connect(
        config.uri,
        buildConnectOptions(config),
      );
    } catch (error) {
      logger.error("Failed to open MongoDB connection.", {
        error: serializeError(error),
      });

      if (error instanceof EnvironmentValidationError) throw error;

      throw new DatabaseConnectionError("Failed to connect to MongoDB.", {
        cause: error,
      });
    }
  }

  return async function connectToDatabase(): Promise<MongooseInstance> {
    if (cache.connection) return cache.connection;

    cache.pendingConnection ??= openConnection();

    try {
      cache.connection = await cache.pendingConnection;
      return cache.connection;
    } catch (error) {
      cache.pendingConnection = null;
      throw error;
    }
  };
}

/**
 * Cache disimpan di `globalThis` agar koneksi bertahan melewati HMR (development)
 * dan dipakai ulang antar invocation pada instance serverless yang sama (Vercel).
 * Tanpa ini, setiap reload/invocation membuka koneksi baru dan menghabiskan
 * limit koneksi MongoDB.
 */
export const connectToDatabase = createDatabaseConnector({
  mongooseInstance: mongoose,
  logger: createLogger("mongodb"),
  loadConfig: getDatabaseConfig,
  cache: getGlobalCache(),
});