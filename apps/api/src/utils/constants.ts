// Build allowed origins based on environment

import { env } from "./env";

const tunnelUrl = (env.CLOUDFLARE_TUNNEL || env.NGROK_URL).replace(/\/$/, "");

export const allowedOrigins =
  env.STAGE === "production"
    ? [
        `https://${env.ROOT_DOMAIN}`,
        `https://www.${env.ROOT_DOMAIN}`,
        `https://app.${env.ROOT_DOMAIN}`,
      ]
    : env.ROOT_DOMAIN
      ? [
          `https://${env.STAGE}.${env.ROOT_DOMAIN}`,
          `https://app-${env.STAGE}.${env.ROOT_DOMAIN}`,
        ]
      : [
          `http://localhost:${env.PORT}`,
          "http://localhost:5173",
          ...(tunnelUrl ? [tunnelUrl] : []),
        ];

export const betterAuthUrl =
  env.STAGE === "production"
    ? `https://api.${env.ROOT_DOMAIN}`
    : env.ROOT_DOMAIN
      ? `https://api-${env.STAGE}.${env.ROOT_DOMAIN}`
      : tunnelUrl || `http://localhost:${env.PORT}`;

export const isDeployed = env.ROOT_DOMAIN && env.STAGE;
