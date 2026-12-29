/// <reference path="../../.sst/platform/config.d.ts" />

const dayInSeconds = 24 * 60 * 60;

export const ingestionDeadLetterQueue = new sst.aws.Queue(
  "IngestionDeadLetterQueue",
  {
    transform: {
      queue: {
        sqsManagedSseEnabled: true,
        messageRetentionSeconds: 14 * dayInSeconds,
      },
    },
  },
);

export const ingestionQueue = new sst.aws.Queue("IngestionQueue", {
  visibilityTimeout: "120 seconds",
  dlq: {
    queue: ingestionDeadLetterQueue.arn,
    retry: 5,
  },
  transform: {
    queue: {
      sqsManagedSseEnabled: true,
      messageRetentionSeconds: 4 * dayInSeconds,
      delaySeconds: 0,
    },
  },
});
